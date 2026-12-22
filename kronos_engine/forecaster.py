"""
Probabilistic Kronos Forecaster & Monte Carlo Distribution Extractor.

Instead of collapsing Kronos's autoregressive samples to a single noisy point average,
this module retains all N Monte Carlo OHLC trajectories and extracts:
- Directional consensus probabilities net of realistic XAUUSD transaction friction
- Signal-to-noise ratio (expected move / forecast dispersion)
- Return quantiles (q10, q25, q50, q75, q90)
- Expected excursion asymmetry (MFE / MAE ratios)
- Path-level first-passage barrier probabilities (P(TP before SL) for 1.5R & 2.0R)
"""

from __future__ import annotations

from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
import pandas as pd

from kronos_engine.dataset import (
    FEATURE_COLS,
    TIME_COLS,
    build_future_timestamps,
)


DEFAULT_TOKENIZER_ID = "NeoQuasar/Kronos-Tokenizer-base"
DEFAULT_MODEL_ID = "NeoQuasar/Kronos-small"


@dataclass(frozen=True)
class KronosForecast:
    timestamp_iso: str
    timeframe: str
    current_close: float
    pred_len: int
    sample_count: int
    expected_move_usd: float
    median_move_usd: float
    std_move_usd: float
    signal_to_noise: float
    prob_up: float
    prob_down: float
    q10_move_usd: float
    q25_move_usd: float
    q75_move_usd: float
    q90_move_usd: float
    buy_mfe_q50_usd: float
    buy_mae_q75_usd: float
    sell_mfe_q50_usd: float
    sell_mae_q75_usd: float
    expected_range_usd: float
    prob_buy_tp2r: float
    prob_sell_tp2r: float
    buy_expected_r: float
    sell_expected_r: float

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def summarize_trajectories(
    trajectories: np.ndarray,
    current_close: float,
    timestamp_iso: str,
    timeframe: str = "M15",
    friction_usd: float = 0.35,
    barrier_sl_usd: Optional[float] = None,
    barrier_rr: float = 2.0,
) -> KronosForecast:
    """
    Summarize Monte Carlo OHLC trajectories of shape (sample_count, pred_len, 6).
    Channel order: [open, high, low, close, volume, amount].
    """
    if trajectories.ndim != 3 or trajectories.shape[-1] < 4:
        raise ValueError(f"Expected trajectories shape (N, H, >=4), got {trajectories.shape}")

    sample_count, pred_len, _ = trajectories.shape
    highs = trajectories[:, :, 1]
    lows = trajectories[:, :, 2]
    closes = trajectories[:, :, 3]

    # Enforce geometric sanity per candle in case tokenizer decoding has minor noise
    highs = np.maximum(highs, np.maximum(trajectories[:, :, 0], closes))
    lows = np.minimum(lows, np.minimum(trajectories[:, :, 0], closes))

    terminal_moves = closes[:, -1] - current_close
    expected_move = float(np.mean(terminal_moves))
    median_move = float(np.median(terminal_moves))
    std_move = float(np.std(terminal_moves))
    snr = float(expected_move / max(std_move, 1e-4))

    prob_up = float(np.mean(terminal_moves > friction_usd))
    prob_down = float(np.mean(terminal_moves < -friction_usd))

    q10, q25, q75, q90 = np.percentile(terminal_moves, [10, 25, 75, 90])

    max_highs = np.max(highs, axis=1)
    min_lows = np.min(lows, axis=1)

    buy_mfe = np.maximum(0.0, max_highs - current_close)
    buy_mae = np.maximum(0.0, current_close - min_lows)
    sell_mfe = buy_mae
    sell_mae = buy_mfe

    buy_mfe_q50 = float(np.median(buy_mfe))
    buy_mae_q75 = float(np.percentile(buy_mae, 75))
    sell_mfe_q50 = float(np.median(sell_mfe))
    sell_mae_q75 = float(np.percentile(sell_mae, 75))
    expected_range = float(np.median(max_highs - min_lows))

    # First-passage barrier simulation across Monte Carlo paths
    if barrier_sl_usd is None or barrier_sl_usd <= 0:
        sl_dist = max(1.50, 0.45 * expected_range)
    else:
        sl_dist = float(barrier_sl_usd)
    tp_dist = sl_dist * barrier_rr

    buy_tp_hits = 0
    buy_sl_hits = 0
    sell_tp_hits = 0
    sell_sl_hits = 0
    buy_r_sum = 0.0
    sell_r_sum = 0.0

    buy_entry = current_close + friction_usd * 0.5
    sell_entry = current_close - friction_usd * 0.5
    buy_sl_px = buy_entry - sl_dist
    buy_tp_px = buy_entry + tp_dist
    sell_sl_px = sell_entry + sl_dist
    sell_tp_px = sell_entry - tp_dist

    for k in range(sample_count):
        # Conservative tie-breaking: SL checked before TP within same bar
        b_res = None
        s_res = None
        for h in range(pred_len):
            hi = highs[k, h]
            lo = lows[k, h]
            if b_res is None:
                if lo <= buy_sl_px:
                    b_res = -1.0
                    buy_sl_hits += 1
                elif hi >= buy_tp_px:
                    b_res = barrier_rr
                    buy_tp_hits += 1
            if s_res is None:
                if hi >= sell_sl_px:
                    s_res = -1.0
                    sell_sl_hits += 1
                elif lo <= sell_tp_px:
                    s_res = barrier_rr
                    sell_tp_hits += 1
            if b_res is not None and s_res is not None:
                break

        if b_res is None:
            b_res = float((closes[k, -1] - buy_entry) / sl_dist)
        if s_res is None:
            s_res = float((sell_entry - closes[k, -1]) / sl_dist)
        buy_r_sum += b_res
        sell_r_sum += s_res

    prob_buy_tp2r = float(buy_tp_hits / max(sample_count, 1))
    prob_sell_tp2r = float(sell_tp_hits / max(sample_count, 1))
    buy_expected_r = float(buy_r_sum / max(sample_count, 1))
    sell_expected_r = float(sell_r_sum / max(sample_count, 1))

    return KronosForecast(
        timestamp_iso=timestamp_iso,
        timeframe=timeframe,
        current_close=round(float(current_close), 4),
        pred_len=int(pred_len),
        sample_count=int(sample_count),
        expected_move_usd=round(expected_move, 4),
        median_move_usd=round(median_move, 4),
        std_move_usd=round(std_move, 4),
        signal_to_noise=round(snr, 4),
        prob_up=round(prob_up, 4),
        prob_down=round(prob_down, 4),
        q10_move_usd=round(float(q10), 4),
        q25_move_usd=round(float(q25), 4),
        q75_move_usd=round(float(q75), 4),
        q90_move_usd=round(float(q90), 4),
        buy_mfe_q50_usd=round(buy_mfe_q50, 4),
        buy_mae_q75_usd=round(buy_mae_q75, 4),
        sell_mfe_q50_usd=round(sell_mfe_q50, 4),
        sell_mae_q75_usd=round(sell_mae_q75, 4),
        expected_range_usd=round(expected_range, 4),
        prob_buy_tp2r=round(prob_buy_tp2r, 4),
        prob_sell_tp2r=round(prob_sell_tp2r, 4),
        buy_expected_r=round(buy_expected_r, 4),
        sell_expected_r=round(sell_expected_r, 4),
    )


class KronosProbabilisticEngine:
    """
    GPU-accelerated batched wrapper around KronosTokenizer + Kronos.
    Supports both pretrained HuggingFace checkpoints and locally fine-tuned XAUUSD checkpoints.
    """

    def __init__(
        self,
        model_path: str = DEFAULT_MODEL_ID,
        tokenizer_path: str = DEFAULT_TOKENIZER_ID,
        device: Optional[str] = None,
        max_context: int = 512,
        clip: float = 5.0,
    ):
        import torch
        from kronos_engine.model import Kronos, KronosTokenizer, KronosPredictor

        self.model_path = model_path
        self.tokenizer_path = tokenizer_path
        if device is None:
            device = "cuda:0" if torch.cuda.is_available() else "cpu"
        self.device = device
        self.max_context = max_context

        self.tokenizer = KronosTokenizer.from_pretrained(tokenizer_path)
        self.model = Kronos.from_pretrained(model_path)
        self.predictor = KronosPredictor(
            model=self.model,
            tokenizer=self.tokenizer,
            device=self.device,
            max_context=max_context,
            clip=clip,
        )

    def forecast_indices(
        self,
        df: pd.DataFrame,
        indices: Sequence[int],
        lookback: int = 128,
        pred_len: int = 8,
        freq_minutes: int = 15,
        timeframe: str = "M15",
        sample_count: int = 16,
        temperature: float = 0.85,
        top_p: float = 0.90,
        batch_size: int = 8,
        friction_usd: float = 0.35,
        barrier_atr_mult: float = 1.25,
        barrier_rr: float = 2.0,
        seed: int = 42,
        progress_cb=None,
    ) -> List[KronosForecast]:
        """
        Strictly causal batched rolling forecasts at every bar index `t` in `indices`.
        At bar index `t`, the model ONLY sees `df.iloc[t - lookback + 1 : t + 1]`.
        """
        import torch

        torch.manual_seed(seed)
        if torch.cuda.is_available():
            torch.cuda.manual_seed_all(seed)

        feat_arr = df[FEATURE_COLS].to_numpy(dtype=np.float32)
        time_arr = df[TIME_COLS].to_numpy(dtype=np.float32)
        timestamps = df["timestamp"].tolist()
        closes = df["close"].to_numpy(dtype=np.float64)
        highs = df["high"].to_numpy(dtype=np.float64)
        lows = df["low"].to_numpy(dtype=np.float64)

        # Causal Wilder-like rolling TR mean for barrier sizing
        prev_close = np.roll(closes, 1)
        prev_close[0] = closes[0]
        tr = np.maximum(
            highs - lows,
            np.maximum(np.abs(highs - prev_close), np.abs(lows - prev_close)),
        )
        atr_14 = pd.Series(tr).rolling(14, min_periods=1).mean().to_numpy(dtype=np.float64)

        valid_indices = [int(idx) for idx in indices if int(idx) >= lookback - 1]
        results: List[KronosForecast] = []

        total = len(valid_indices)
        for start in range(0, total, batch_size):
            batch_idx = valid_indices[start : start + batch_size]
            x_list = []
            xs_list = []
            ys_list = []
            for idx in batch_idx:
                win_start = idx - lookback + 1
                win_end = idx + 1
                x_list.append(feat_arr[win_start:win_end])
                xs_list.append(time_arr[win_start:win_end])
                ys_list.append(build_future_timestamps(timestamps[idx], pred_len, freq_minutes))

            x_batch = np.stack(x_list, axis=0)
            xs_batch = np.stack(xs_list, axis=0)
            ys_batch = np.stack(ys_list, axis=0)

            trajs = self.predictor.predict_distribution_arrays(
                x_batch=x_batch,
                x_stamp_batch=xs_batch,
                y_stamp_batch=ys_batch,
                pred_len=pred_len,
                T=temperature,
                top_k=0,
                top_p=top_p,
                sample_count=sample_count,
                verbose=False,
                use_amp=True,
            )

            for j, idx in enumerate(batch_idx):
                sl_usd = max(1.80, min(12.0, float(atr_14[idx]) * barrier_atr_mult))
                fc = summarize_trajectories(
                    trajectories=trajs[j],
                    current_close=float(closes[idx]),
                    timestamp_iso=timestamps[idx].isoformat(),
                    timeframe=timeframe,
                    friction_usd=friction_usd,
                    barrier_sl_usd=sl_usd,
                    barrier_rr=barrier_rr,
                )
                results.append(fc)

            if progress_cb is not None:
                progress_cb(min(start + batch_size, total), total)

        return results


def save_forecasts_csv(forecasts: Sequence[KronosForecast], path: str | Path) -> Path:
    out_path = Path(path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    df = pd.DataFrame([f.to_dict() for f in forecasts])
    df.to_csv(out_path, index=False)
    return out_path


def load_forecasts_map(path: str | Path) -> Dict[str, KronosForecast]:
    csv_path = Path(path)
    if not csv_path.exists():
        return {}
    df = pd.read_csv(csv_path)
    out: Dict[str, KronosForecast] = {}
    for row in df.to_dict(orient="records"):
        fc = KronosForecast(**row)
        out[fc.timestamp_iso] = fc
    return out
