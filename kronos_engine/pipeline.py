"""
End-to-End Kronos XAUUSD Pipeline CLI.

Subcommands:
  verify-gpu       Verify PyTorch CUDA on local GPU and benchmark Kronos-small latency
  cache-zeroshot   Precompute strictly causal rolling H1 zero-shot Monte Carlo forecasts
  finetune         Fine-tune Kronos-small strictly on chronological TRAIN split (50%)
  cache-finetuned  Precompute strictly causal rolling H1 fine-tuned Monte Carlo forecasts
  audit-forecasts  Compare Zero-Shot vs Fine-Tuned forecast quality on TRAIN and VAL (never OOS)
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

from kronos_engine.dataset import (
    DEFAULT_M15_CSV,
    compute_partition_bounds,
    load_m15_dataframe,
    resample_ohlcv,
)
from kronos_engine.evaluator import evaluate_forecast_quality
from kronos_engine.finetune import FinetuneConfig, run_finetune
from kronos_engine.forecaster import (
    DEFAULT_MODEL_ID,
    DEFAULT_TOKENIZER_ID,
    KronosProbabilisticEngine,
    load_forecasts_map,
    save_forecasts_csv,
)
from kronos_engine.service import (
    DEFAULT_FINETUNED_DIR,
    DEFAULT_H1_CACHE,
    DEFAULT_H1_ZEROSHOT_CACHE,
)


def cmd_verify_gpu(_args) -> None:
    import torch

    print(f"PyTorch: {torch.__version__}")
    print(f"CUDA available: {torch.cuda.is_available()}")
    if torch.cuda.is_available():
        print(f"Device: {torch.cuda.get_device_name(0)}")
        props = torch.cuda.get_device_properties(0)
        print(f"VRAM: {props.total_memory / (1024**3):.2f} GB")

    df_m15 = load_m15_dataframe()
    df_h1 = resample_ohlcv(df_m15, "1h")
    print(f"Loaded M15={len(df_m15)}, H1={len(df_h1)}")

    t0 = time.time()
    engine = KronosProbabilisticEngine(
        model_path=DEFAULT_MODEL_ID,
        tokenizer_path=DEFAULT_TOKENIZER_ID,
    )
    print(f"Loaded Kronos-small + Tokenizer in {time.time() - t0:.2f}s on {engine.device}")

    t1 = time.time()
    sample_indices = list(range(200, 216))
    fcs = engine.forecast_indices(
        df=df_h1,
        indices=sample_indices,
        lookback=128,
        pred_len=8,
        freq_minutes=60,
        timeframe="H1",
        sample_count=16,
        batch_size=8,
    )
    elapsed = time.time() - t1
    print(
        f"Benchmarked {len(fcs)} H1 bars (lookback=128, pred_len=8, sample_count=16) "
        f"in {elapsed:.2f}s ({elapsed / max(len(fcs), 1):.3f}s/bar)"
    )
    print("Sample forecast:", json.dumps(fcs[0].to_dict(), indent=2))


def _cache_h1(
    model_path: str,
    out_csv: Path,
    lookback: int,
    pred_len: int,
    sample_count: int,
    batch_size: int,
    temperature: float,
    top_p: float,
    include_oos: bool,
) -> None:
    df_m15 = load_m15_dataframe()
    bounds = compute_partition_bounds(df_m15)
    df_h1 = resample_ohlcv(df_m15, "1h")

    if include_oos:
        eligible_mask = np.ones(len(df_h1), dtype=bool)
    else:
        eligible_mask = (df_h1["timestamp"] <= bounds.val_end_ts).to_numpy()

    indices = [i for i in range(lookback - 1, len(df_h1)) if eligible_mask[i]]
    print(
        f"[CACHE] model={model_path} out={out_csv} total_h1={len(df_h1)} "
        f"target_bars={len(indices)} include_oos={include_oos}",
        flush=True,
    )

    engine = KronosProbabilisticEngine(
        model_path=model_path,
        tokenizer_path=DEFAULT_TOKENIZER_ID,
    )
    t0 = time.time()
    last_log = t0

    def _progress(done: int, total: int) -> None:
        nonlocal last_log
        now = time.time()
        if done == total or (now - last_log) >= 15.0:
            rate = done / max(now - t0, 1e-6)
            eta = (total - done) / max(rate, 1e-6)
            print(
                f"  progress: {done}/{total} ({done / total * 100:.1f}%) "
                f"rate={rate:.2f} bars/s ETA={eta:.0f}s",
                flush=True,
            )
            last_log = now

    forecasts = engine.forecast_indices(
        df=df_h1,
        indices=indices,
        lookback=lookback,
        pred_len=pred_len,
        freq_minutes=60,
        timeframe="H1",
        sample_count=sample_count,
        temperature=temperature,
        top_p=top_p,
        batch_size=batch_size,
        progress_cb=_progress,
    )
    save_forecasts_csv(forecasts, out_csv)
    print(f"[CACHE] Saved {len(forecasts)} forecasts to {out_csv} in {time.time() - t0:.1f}s", flush=True)


def cmd_cache_zeroshot(args) -> None:
    _cache_h1(
        model_path=DEFAULT_MODEL_ID,
        out_csv=Path(args.out),
        lookback=args.lookback,
        pred_len=args.pred_len,
        sample_count=args.samples,
        batch_size=args.batch_size,
        temperature=args.temperature,
        top_p=args.top_p,
        include_oos=args.include_oos,
    )


def cmd_cache_finetuned(args) -> None:
    model_path = args.model_path or str(DEFAULT_FINETUNED_DIR)
    _cache_h1(
        model_path=model_path,
        out_csv=Path(args.out),
        lookback=args.lookback,
        pred_len=args.pred_len,
        sample_count=args.samples,
        batch_size=args.batch_size,
        temperature=args.temperature,
        top_p=args.top_p,
        include_oos=args.include_oos,
    )


def cmd_finetune(args) -> None:
    cfg = FinetuneConfig(
        timeframe=args.timeframe,
        output_dir=args.output_dir,
        lookback=args.lookback,
        predict_window=args.pred_len,
        stride=args.stride,
        batch_size=args.batch_size,
        epochs=args.epochs,
        learning_rate=args.lr,
    )
    summary = run_finetune(cfg)
    print(json.dumps(summary, indent=2))


def cmd_audit_forecasts(args) -> None:
    df_m15 = load_m15_dataframe()
    bounds = compute_partition_bounds(df_m15)
    df_h1 = resample_ohlcv(df_m15, "1h")

    for label, path in [("ZERO_SHOT", Path(args.zeroshot)), ("FINETUNED", Path(args.finetuned))]:
        if not path.exists():
            print(f"[{label}] Not found: {path}")
            continue
        fmap = load_forecasts_map(path)
        all_fcs = list(fmap.values())
        train_fcs = [f for f in all_fcs if pd.Timestamp(f.timestamp_iso) <= bounds.train_end_ts]
        val_fcs = [
            f
            for f in all_fcs
            if bounds.val_start_ts <= pd.Timestamp(f.timestamp_iso) <= bounds.val_end_ts
        ]
        print(f"\n=== {label} ({path}) ===")
        print("TRAIN:", json.dumps(evaluate_forecast_quality(df_h1, train_fcs, horizon=args.pred_len), indent=2))
        print("VAL:  ", json.dumps(evaluate_forecast_quality(df_h1, val_fcs, horizon=args.pred_len), indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description="Kronos XAUUSD Pipeline CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("verify-gpu")

    for name, default_out in [
        ("cache-zeroshot", str(DEFAULT_H1_ZEROSHOT_CACHE)),
        ("cache-finetuned", str(DEFAULT_H1_CACHE)),
    ]:
        p = sub.add_parser(name)
        p.add_argument("--out", default=default_out)
        p.add_argument("--model-path", default="")
        p.add_argument("--lookback", type=int, default=128)
        p.add_argument("--pred-len", type=int, default=8)
        p.add_argument("--samples", type=int, default=16)
        p.add_argument("--batch-size", type=int, default=8)
        p.add_argument("--temperature", type=float, default=0.85)
        p.add_argument("--top-p", type=float, default=0.90)
        p.add_argument("--include-oos", action="store_true")

    pf = sub.add_parser("finetune")
    pf.add_argument("--timeframe", default="H1")
    pf.add_argument("--output-dir", default="kronos_engine/checkpoints/xauusd_kronos_small_h1")
    pf.add_argument("--lookback", type=int, default=128)
    pf.add_argument("--pred-len", type=int, default=12)
    pf.add_argument("--stride", type=int, default=2)
    pf.add_argument("--batch-size", type=int, default=16)
    pf.add_argument("--epochs", type=int, default=6)
    pf.add_argument("--lr", type=float, default=3e-5)

    pa = sub.add_parser("audit-forecasts")
    pa.add_argument("--zeroshot", default=str(DEFAULT_H1_ZEROSHOT_CACHE))
    pa.add_argument("--finetuned", default=str(DEFAULT_H1_CACHE))
    pa.add_argument("--pred-len", type=int, default=8)

    args = parser.parse_args()
    if args.cmd == "verify-gpu":
        cmd_verify_gpu(args)
    elif args.cmd == "cache-zeroshot":
        cmd_cache_zeroshot(args)
    elif args.cmd == "cache-finetuned":
        cmd_cache_finetuned(args)
    elif args.cmd == "finetune":
        cmd_finetune(args)
    elif args.cmd == "audit-forecasts":
        cmd_audit_forecasts(args)


if __name__ == "__main__":
    main()
