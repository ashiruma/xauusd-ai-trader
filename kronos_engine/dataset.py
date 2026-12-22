"""
Strict Chronological XAUUSD Dataset & Partition Manager for Kronos.

Enforces physical chronological isolation between:
- TRAIN (first 50%): discovery, feature engineering, Kronos fine-tuning
- VAL   (next 25%): early stopping, threshold calibration, model selection
- OOS   (final 25%): strictly locked out-of-sample evaluation (never used for fitting)

Zero look-ahead bias guarantee:
- Higher-timeframe bars (H1, H4) are resampled strictly from closed constituent M15 bars.
- Every rolling window at bar index `t` uses only candles `<= t`.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

from data.models import Candle, TimeFrame

DEFAULT_M15_CSV = Path("data/historical/xauusd_justmarkets_m15_full.csv")

FEATURE_COLS = ["open", "high", "low", "close", "volume", "amount"]
TIME_COLS = ["minute", "hour", "weekday", "day", "month"]


@dataclass(frozen=True)
class PartitionBounds:
    total_bars: int
    train_start: int
    train_end: int
    val_start: int
    val_end: int
    oos_start: int
    oos_end: int
    train_start_ts: pd.Timestamp
    train_end_ts: pd.Timestamp
    val_start_ts: pd.Timestamp
    val_end_ts: pd.Timestamp
    oos_start_ts: pd.Timestamp
    oos_end_ts: pd.Timestamp

    def summary(self) -> Dict[str, str]:
        return {
            "total_bars": str(self.total_bars),
            "train": f"[{self.train_start}:{self.train_end}] ({self.train_end - self.train_start} bars) {self.train_start_ts} -> {self.train_end_ts}",
            "val": f"[{self.val_start}:{self.val_end}] ({self.val_end - self.val_start} bars) {self.val_start_ts} -> {self.val_end_ts}",
            "oos": f"[{self.oos_start}:{self.oos_end}] ({self.oos_end - self.oos_start} bars) {self.oos_start_ts} -> {self.oos_end_ts}",
        }


def load_m15_dataframe(csv_path: str | Path = DEFAULT_M15_CSV) -> pd.DataFrame:
    """Load real JustMarkets M15 XAUUSD OHLCV data and compute Kronos features."""
    path = Path(csv_path)
    if not path.exists():
        raise FileNotFoundError(f"Historical M15 CSV not found: {path}")

    df = pd.read_csv(path)
    ts_col = "time" if "time" in df.columns else "timestamps"
    df["timestamp"] = pd.to_datetime(df[ts_col], utc=True)
    df = df.sort_values("timestamp").drop_duplicates(subset=["timestamp"]).reset_index(drop=True)

    for col in ["open", "high", "low", "close"]:
        df[col] = df[col].astype(np.float64)
    if "volume" not in df.columns:
        df["volume"] = 0.0
    else:
        df["volume"] = df["volume"].fillna(0.0).astype(np.float64)

    # Kronos expects `amount` = volume * typical_price when volume is present.
    typical_price = (df["open"] + df["high"] + df["low"] + df["close"]) * 0.25
    df["amount"] = df["volume"] * typical_price

    # Extract Kronos temporal features (UTC)
    df["minute"] = df["timestamp"].dt.minute.astype(np.float32)
    df["hour"] = df["timestamp"].dt.hour.astype(np.float32)
    df["weekday"] = df["timestamp"].dt.weekday.astype(np.float32)
    df["day"] = df["timestamp"].dt.day.astype(np.float32)
    df["month"] = df["timestamp"].dt.month.astype(np.float32)

    if df[FEATURE_COLS].isnull().values.any():
        df[FEATURE_COLS] = df[FEATURE_COLS].ffill().bfill()

    return df


def resample_ohlcv(df_m15: pd.DataFrame, rule: str = "1h") -> pd.DataFrame:
    """
    Resample M15 dataframe to strictly aligned higher-timeframe OHLCV bars (e.g. '1h', '4h').
    Label is the bar open timestamp (left-closed, left-labeled), matching MT5 / BacktestEngine.
    """
    indexed = df_m15.set_index("timestamp")
    agg = indexed.resample(rule, label="left", closed="left").agg(
        {
            "open": "first",
            "high": "max",
            "low": "min",
            "close": "last",
            "volume": "sum",
        }
    ).dropna(subset=["open", "high", "low", "close"]).reset_index()

    typical_price = (agg["open"] + agg["high"] + agg["low"] + agg["close"]) * 0.25
    agg["amount"] = agg["volume"] * typical_price
    agg["minute"] = agg["timestamp"].dt.minute.astype(np.float32)
    agg["hour"] = agg["timestamp"].dt.hour.astype(np.float32)
    agg["weekday"] = agg["timestamp"].dt.weekday.astype(np.float32)
    agg["day"] = agg["timestamp"].dt.day.astype(np.float32)
    agg["month"] = agg["timestamp"].dt.month.astype(np.float32)
    return agg


def compute_partition_bounds(
    df: pd.DataFrame,
    train_ratio: float = 0.50,
    val_ratio: float = 0.25,
) -> PartitionBounds:
    """Compute strict chronological partition boundaries (default 50% train / 25% val / 25% OOS)."""
    n = len(df)
    if n < 100:
        raise ValueError(f"Insufficient bars for partitioning: {n}")
    train_end = int(n * train_ratio)
    val_end = int(n * (train_ratio + val_ratio))

    return PartitionBounds(
        total_bars=n,
        train_start=0,
        train_end=train_end,
        val_start=train_end,
        val_end=val_end,
        oos_start=val_end,
        oos_end=n,
        train_start_ts=df["timestamp"].iloc[0],
        train_end_ts=df["timestamp"].iloc[train_end - 1],
        val_start_ts=df["timestamp"].iloc[train_end],
        val_end_ts=df["timestamp"].iloc[val_end - 1],
        oos_start_ts=df["timestamp"].iloc[val_end],
        oos_end_ts=df["timestamp"].iloc[n - 1],
    )


def dataframe_to_candles(
    df: pd.DataFrame,
    timeframe: TimeFrame = TimeFrame.M15,
    symbol: str = "XAUUSD",
) -> List[Candle]:
    """Convert OHLCV dataframe into typed Velarion Candle objects."""
    candles: List[Candle] = []
    for row in df.itertuples(index=False):
        ts = row.timestamp
        if isinstance(ts, pd.Timestamp):
            dt = ts.to_pydatetime()
        else:
            dt = ts
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        candles.append(
            Candle(
                symbol=symbol,
                timeframe=timeframe,
                timestamp=dt,
                open=float(row.open),
                high=float(row.high),
                low=float(row.low),
                close=float(row.close),
                volume=float(row.volume),
            )
        )
    return candles


def build_future_timestamps(last_ts: pd.Timestamp, pred_len: int, freq_minutes: int) -> np.ndarray:
    """
    Generate deterministic future timestamp feature array [pred_len, 5] starting at
    last_ts + freq_minutes (skipping weekend closure Saturday/Sunday UTC if crossed).
    Strictly causal: depends only on last_ts.
    """
    stamps = np.zeros((pred_len, 5), dtype=np.float32)
    cur = last_ts
    step = pd.Timedelta(minutes=freq_minutes)
    generated = 0
    while generated < pred_len:
        cur = cur + step
        # Spot gold is closed from Friday 22:00 UTC to Sunday 22:00 UTC
        wd = cur.weekday()
        hr = cur.hour
        if (wd == 4 and hr >= 22) or wd == 5 or (wd == 6 and hr < 22):
            continue
        stamps[generated, 0] = cur.minute
        stamps[generated, 1] = cur.hour
        stamps[generated, 2] = wd
        stamps[generated, 3] = cur.day
        stamps[generated, 4] = cur.month
        generated += 1
    return stamps
