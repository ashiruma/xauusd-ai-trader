"""
Strict Chronological In-Sample Fine-Tuning for Kronos-small on XAUUSD.

Enforces zero leakage:
- Training windows are drawn strictly from the chronological TRAIN partition (first 50%).
- Validation windows are drawn strictly from the chronological VAL partition (next 25%).
- The locked OOS partition (final 25%) is never loaded during fine-tuning.
- Uses frozen KronosTokenizer and low-LR AdamW + AMP FP16 to preserve Kronos's
  pretrained financial prior while adapting autoregressive token dynamics to XAUUSD.
"""

from __future__ import annotations

import json
import time
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
import torch
from torch.utils.data import Dataset, DataLoader

from kronos_engine.dataset import (
    DEFAULT_M15_CSV,
    FEATURE_COLS,
    TIME_COLS,
    compute_partition_bounds,
    load_m15_dataframe,
    resample_ohlcv,
)
from kronos_engine.forecaster import DEFAULT_MODEL_ID, DEFAULT_TOKENIZER_ID


@dataclass
class FinetuneConfig:
    csv_path: str = str(DEFAULT_M15_CSV)
    timeframe: str = "H1"  # "H1" or "M15" or "MULTI"
    model_id: str = DEFAULT_MODEL_ID
    tokenizer_id: str = DEFAULT_TOKENIZER_ID
    output_dir: str = "kronos_engine/checkpoints/xauusd_kronos_small_h1"
    lookback: int = 128
    predict_window: int = 12
    stride: int = 2
    clip: float = 5.0
    train_ratio: float = 0.50
    val_ratio: float = 0.25
    batch_size: int = 16
    epochs: int = 6
    learning_rate: float = 3e-5
    weight_decay: float = 0.02
    grad_clip: float = 1.0
    seed: int = 42
    max_train_windows: int = 4000
    max_val_windows: int = 1200


class CausalWindowDataset(Dataset):
    """Fixed-length strictly causal OHLCV+time windows normalized per window."""

    def __init__(
        self,
        df: pd.DataFrame,
        window_len: int,
        stride: int = 1,
        clip: float = 5.0,
        max_windows: Optional[int] = None,
    ):
        self.clip = float(clip)
        self.window_len = int(window_len)
        feat = df[FEATURE_COLS].to_numpy(dtype=np.float32)
        stamp = df[TIME_COLS].to_numpy(dtype=np.float32)
        self.feat = feat
        self.stamp = stamp

        max_start = len(df) - self.window_len
        if max_start < 0:
            raise ValueError(f"Dataframe length {len(df)} < window_len {self.window_len}")

        starts = list(range(0, max_start + 1, max(1, stride)))
        if max_windows is not None and len(starts) > max_windows:
            # Uniform deterministic subsample across the split (preserves temporal coverage)
            idx = np.linspace(0, len(starts) - 1, max_windows, dtype=int)
            starts = [starts[i] for i in idx]
        self.starts = starts

    def __len__(self) -> int:
        return len(self.starts)

    def __getitem__(self, i: int) -> Tuple[torch.Tensor, torch.Tensor]:
        s = self.starts[i]
        e = s + self.window_len
        x = self.feat[s:e]
        xs = self.stamp[s:e]

        mean = np.mean(x, axis=0, keepdims=True)
        std = np.std(x, axis=0, keepdims=True)
        x_norm = np.clip((x - mean) / (std + 1e-5), -self.clip, self.clip)
        return torch.from_numpy(x_norm), torch.from_numpy(xs)


def _slice_by_timestamps(
    df: pd.DataFrame,
    start_ts: pd.Timestamp,
    end_ts: pd.Timestamp,
    inclusive_end: bool = True,
) -> pd.DataFrame:
    if inclusive_end:
        mask = (df["timestamp"] >= start_ts) & (df["timestamp"] <= end_ts)
    else:
        mask = (df["timestamp"] >= start_ts) & (df["timestamp"] < end_ts)
    return df.loc[mask].reset_index(drop=True)


def run_finetune(cfg: FinetuneConfig) -> Dict[str, object]:
    from kronos_engine.model import Kronos, KronosTokenizer

    torch.manual_seed(cfg.seed)
    np.random.seed(cfg.seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(cfg.seed)

    device = torch.device("cuda:0" if torch.cuda.is_available() else "cpu")
    use_amp = device.type == "cuda"

    df_m15 = load_m15_dataframe(cfg.csv_path)
    bounds = compute_partition_bounds(df_m15, train_ratio=cfg.train_ratio, val_ratio=cfg.val_ratio)

    if cfg.timeframe.upper() == "H1":
        df_tf = resample_ohlcv(df_m15, "1h")
    elif cfg.timeframe.upper() == "M15":
        df_tf = df_m15
    else:
        raise ValueError(f"Unsupported timeframe for single-stream finetune: {cfg.timeframe}")

    # Strictly align split timestamps to the canonical M15 partition boundaries
    # Leave a clean buffer so no training window touches a validation candle.
    train_df = _slice_by_timestamps(df_tf, bounds.train_start_ts, bounds.train_end_ts, inclusive_end=True)
    val_df = _slice_by_timestamps(df_tf, bounds.val_start_ts, bounds.val_end_ts, inclusive_end=True)

    window_len = cfg.lookback + cfg.predict_window + 1
    train_ds = CausalWindowDataset(
        train_df,
        window_len=window_len,
        stride=cfg.stride,
        clip=cfg.clip,
        max_windows=cfg.max_train_windows,
    )
    val_ds = CausalWindowDataset(
        val_df,
        window_len=window_len,
        stride=max(1, cfg.stride),
        clip=cfg.clip,
        max_windows=cfg.max_val_windows,
    )

    train_loader = DataLoader(
        train_ds,
        batch_size=cfg.batch_size,
        shuffle=True,
        drop_last=True,
        num_workers=0,
        pin_memory=use_amp,
    )
    val_loader = DataLoader(
        val_ds,
        batch_size=cfg.batch_size,
        shuffle=False,
        drop_last=False,
        num_workers=0,
        pin_memory=use_amp,
    )

    tokenizer = KronosTokenizer.from_pretrained(cfg.tokenizer_id).to(device).eval()
    for p in tokenizer.parameters():
        p.requires_grad_(False)

    model = Kronos.from_pretrained(cfg.model_id).to(device)

    @torch.no_grad()
    def evaluate_loss() -> Tuple[float, float, float]:
        model.eval()
        tot_loss = 0.0
        tot_s1 = 0.0
        tot_s2 = 0.0
        n_batches = 0
        for bx, bs in val_loader:
            bx = bx.to(device, non_blocking=True)
            bs = bs.to(device, non_blocking=True)
            with torch.amp.autocast(device_type="cuda", dtype=torch.float16, enabled=use_amp):
                tok0, tok1 = tokenizer.encode(bx, half=True)
                s1_logits, s2_logits = model(
                    tok0[:, :-1],
                    tok1[:, :-1],
                    bs[:, :-1, :],
                    use_teacher_forcing=True,
                    s1_targets=tok0[:, 1:],
                )
                loss, s1_l, s2_l = model.head.compute_loss(
                    s1_logits.float(), s2_logits.float(), tok0[:, 1:], tok1[:, 1:]
                )
            tot_loss += float(loss.item())
            tot_s1 += float(s1_l.item())
            tot_s2 += float(s2_l.item())
            n_batches += 1
        denom = max(n_batches, 1)
        return tot_loss / denom, tot_s1 / denom, tot_s2 / denom

    zero_shot_val_loss, zs_s1, zs_s2 = evaluate_loss()
    print(
        f"[FINETUNE] Device={device} TF={cfg.timeframe} "
        f"TrainWindows={len(train_ds)} ValWindows={len(val_ds)} "
        f"ZeroShotValLoss={zero_shot_val_loss:.4f} (s1={zs_s1:.4f}, s2={zs_s2:.4f})",
        flush=True,
    )

    optimizer = torch.optim.AdamW(
        model.parameters(),
        lr=cfg.learning_rate,
        betas=(0.9, 0.95),
        weight_decay=cfg.weight_decay,
    )
    total_steps = max(1, len(train_loader) * cfg.epochs)
    scheduler = torch.optim.lr_scheduler.OneCycleLR(
        optimizer,
        max_lr=cfg.learning_rate,
        total_steps=total_steps,
        pct_start=0.10,
        div_factor=5.0,
        final_div_factor=20.0,
    )
    scaler = torch.amp.GradScaler("cuda", enabled=use_amp)

    out_dir = Path(cfg.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    best_model_dir = out_dir / "best_model"

    best_val_loss = zero_shot_val_loss
    best_epoch = 0
    # Always persist zero-shot baseline initially if nothing beats it
    model.save_pretrained(best_model_dir)

    history: List[Dict[str, float]] = []
    t0 = time.time()

    for epoch in range(1, cfg.epochs + 1):
        ep_t0 = time.time()
        model.train()
        tr_loss_sum = 0.0
        tr_batches = 0

        for bx, bs in train_loader:
            bx = bx.to(device, non_blocking=True)
            bs = bs.to(device, non_blocking=True)

            with torch.no_grad():
                tok0, tok1 = tokenizer.encode(bx, half=True)

            optimizer.zero_grad(set_to_none=True)
            with torch.amp.autocast(device_type="cuda", dtype=torch.float16, enabled=use_amp):
                s1_logits, s2_logits = model(
                    tok0[:, :-1],
                    tok1[:, :-1],
                    bs[:, :-1, :],
                    use_teacher_forcing=True,
                    s1_targets=tok0[:, 1:],
                )
                loss, _, _ = model.head.compute_loss(
                    s1_logits.float(), s2_logits.float(), tok0[:, 1:], tok1[:, 1:]
                )

            scaler.scale(loss).backward()
            scaler.unscale_(optimizer)
            torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=cfg.grad_clip)
            scaler.step(optimizer)
            scaler.update()
            scheduler.step()

            tr_loss_sum += float(loss.item())
            tr_batches += 1

        avg_tr = tr_loss_sum / max(tr_batches, 1)
        val_loss, val_s1, val_s2 = evaluate_loss()
        ep_sec = time.time() - ep_t0

        improved = val_loss < best_val_loss
        if improved:
            best_val_loss = val_loss
            best_epoch = epoch
            model.save_pretrained(best_model_dir)

        row = {
            "epoch": epoch,
            "train_loss": round(avg_tr, 5),
            "val_loss": round(val_loss, 5),
            "val_s1_loss": round(val_s1, 5),
            "val_s2_loss": round(val_s2, 5),
            "seconds": round(ep_sec, 2),
            "saved_best": improved,
        }
        history.append(row)
        print(
            f"[EPOCH {epoch}/{cfg.epochs}] train={avg_tr:.4f} val={val_loss:.4f} "
            f"(s1={val_s1:.4f}, s2={val_s2:.4f}) time={ep_sec:.1f}s {'[BEST]' if improved else ''}",
            flush=True,
        )

    summary = {
        "config": asdict(cfg),
        "partitions": bounds.summary(),
        "device": str(device),
        "train_windows": len(train_ds),
        "val_windows": len(val_ds),
        "zero_shot_val_loss": round(zero_shot_val_loss, 5),
        "best_val_loss": round(best_val_loss, 5),
        "best_epoch": best_epoch,
        "val_loss_improvement": round(zero_shot_val_loss - best_val_loss, 5),
        "total_seconds": round(time.time() - t0, 2),
        "best_model_dir": str(best_model_dir),
        "history": history,
    }
    (out_dir / "finetune_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary
