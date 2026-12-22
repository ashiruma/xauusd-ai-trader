"""
Kronos Forecast Provider Service (Zero-Lookahead Replay + Live GPU Inference).

Provides strictly causal Kronos probabilistic forecasts to trading strategies:
- Backtest / Research Mode: serves precomputed causal forecasts from CSV cache.
  For an H1 forecast indexed by left-labeled bar open time `h1_open`, the bar
  closes at `h1_open + 1 hour`. Therefore, at any M15 evaluation timestamp `ts`,
  the latest strictly closed H1 bar has `h1_open <= floor_hour(ts) - 1 hour`.
- Live / Paper Runtime Mode: lazily loads the fine-tuned (or pretrained) Kronos
  checkpoint on GPU/CPU and computes a fresh Monte Carlo distribution once per
  newly closed H1 bar (or M15 bar if configured), failing closed on any error.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List, Optional, Sequence

import pandas as pd

from data.models import Candle, TimeFrame
from kronos_engine.dataset import FEATURE_COLS, TIME_COLS, build_future_timestamps
from kronos_engine.forecaster import (
    DEFAULT_MODEL_ID,
    DEFAULT_TOKENIZER_ID,
    KronosForecast,
    load_forecasts_map,
    summarize_trajectories,
)

logger = logging.getLogger(__name__)

DEFAULT_FINETUNED_DIR = Path("kronos_engine/checkpoints/xauusd_kronos_small_h1/best_model")
DEFAULT_H1_CACHE = Path("kronos_engine/cache/xauusd_h1_finetuned_forecasts.csv")
DEFAULT_H1_ZEROSHOT_CACHE = Path("kronos_engine/cache/xauusd_h1_zeroshot_forecasts.csv")


def _to_utc_ts(dt: datetime) -> pd.Timestamp:
    ts = pd.Timestamp(dt)
    if ts.tzinfo is None:
        return ts.tz_localize("UTC")
    return ts.tz_convert("UTC")


def strictly_closed_h1_open(eval_time: datetime) -> pd.Timestamp:
    """
    Return the left-labeled open timestamp of the latest H1 bar that has fully
    closed BEFORE `eval_time`.
    Example:
      - eval_time = 2026-06-01 11:00 UTC -> closed H1 bar is 10:00 (covers 10:00..10:59)
      - eval_time = 2026-06-01 11:45 UTC -> closed H1 bar is 10:00 (11:00 bar is still forming
        until 11:45 candle closes; at 11:45 bar close, 11:00..11:59 just finished).
    Wait: in BacktestEngine, candle.timestamp is the bar OPEN time, and evaluate() runs
    at the CLOSE of that M15 candle!
      - M15 candle timestamp 10:45 closes at 11:00 -> H1 bar 10:00 is NOW closed!
      - M15 candle timestamp 11:00 closes at 11:15 -> H1 bar 10:00 is closed; 11:00 is still open.
    To be 100% conservative across both tick-time and bar-open-time conventions,
    we compute `(eval_time + 15min)` floored to hour minus 1 hour ONLY when strictly safe,
    OR simply use `floor_hour(eval_time) - 1 hour` which is strictly closed under EVERY
    convention (even at bar open)!
    """
    ts = _to_utc_ts(eval_time)
    return ts.floor("h") - pd.Timedelta(hours=1)


class KronosForecastProvider:
    """Dual-mode provider for strictly causal Kronos probabilistic forecasts."""

    def __init__(
        self,
        h1_cache_path: Optional[str | Path] = None,
        m15_cache_path: Optional[str | Path] = None,
        model_path: Optional[str | Path] = None,
        tokenizer_path: str = DEFAULT_TOKENIZER_ID,
        enable_live_inference: bool = False,
        lookback: int = 128,
        pred_len: int = 8,
        sample_count: int = 16,
        temperature: float = 0.85,
        top_p: float = 0.90,
    ):
        self.lookback = lookback
        self.pred_len = pred_len
        self.sample_count = sample_count
        self.temperature = temperature
        self.top_p = top_p
        self.enable_live_inference = enable_live_inference
        self.tokenizer_path = tokenizer_path

        if model_path is not None:
            self.model_path = str(model_path)
        elif DEFAULT_FINETUNED_DIR.exists():
            self.model_path = str(DEFAULT_FINETUNED_DIR)
        else:
            self.model_path = DEFAULT_MODEL_ID

        self._h1_map: Dict[pd.Timestamp, KronosForecast] = {}
        self._h1_sorted_ts: List[pd.Timestamp] = []
        self._m15_map: Dict[pd.Timestamp, KronosForecast] = {}
        self._live_engine = None
        self._last_live_h1_ts: Optional[pd.Timestamp] = None
        self._last_live_forecast: Optional[KronosForecast] = None

        resolved_h1 = Path(h1_cache_path) if h1_cache_path is not None else (
            DEFAULT_H1_CACHE if DEFAULT_H1_CACHE.exists() else DEFAULT_H1_ZEROSHOT_CACHE
        )
        if resolved_h1 and resolved_h1.exists():
            self.load_h1_cache(resolved_h1)

        if m15_cache_path is not None and Path(m15_cache_path).exists():
            self.load_m15_cache(m15_cache_path)

    def load_h1_cache(self, path: str | Path) -> int:
        raw = load_forecasts_map(path)
        self._h1_map = {_to_utc_ts(pd.Timestamp(k)): v for k, v in raw.items()}
        self._h1_sorted_ts = sorted(self._h1_map.keys())
        return len(self._h1_map)

    def load_m15_cache(self, path: str | Path) -> int:
        raw = load_forecasts_map(path)
        self._m15_map = {_to_utc_ts(pd.Timestamp(k)): v for k, v in raw.items()}
        return len(self._m15_map)

    def get_h1_forecast(
        self,
        eval_time: datetime,
        max_staleness_hours: int = 4,
        closed_h1_candles: Optional[Sequence[Candle]] = None,
    ) -> Optional[KronosForecast]:
        """
        Return the most recent strictly closed H1 Kronos forecast available at `eval_time`.
        Never returns a forecast from an H1 bar that has not yet closed.
        """
        target_open = strictly_closed_h1_open(eval_time)

        # 1. Exact cache lookup first (zero-lookahead)
        fc = self._h1_map.get(target_open)
        if fc is not None:
            return fc

        # 2. Fallback to nearest preceding cached H1 bar within max_staleness_hours
        #    (handles market closures / weekend gaps cleanly without lookahead)
        if self._h1_sorted_ts:
            import bisect

            pos = bisect.bisect_right(self._h1_sorted_ts, target_open) - 1
            if pos >= 0:
                nearest_ts = self._h1_sorted_ts[pos]
                age_hours = (target_open - nearest_ts).total_seconds() / 3600.0
                if 0.0 <= age_hours <= max_staleness_hours:
                    return self._h1_map[nearest_ts]

        # 3. Live GPU/CPU inference if enabled and closed H1 candles are provided
        if self.enable_live_inference and closed_h1_candles and len(closed_h1_candles) >= self.lookback:
            return self._infer_live_h1(closed_h1_candles, target_open)

        return None

    def get_m15_forecast(self, eval_time: datetime) -> Optional[KronosForecast]:
        """Exact strictly causal M15 forecast lookup for `eval_time`."""
        ts = _to_utc_ts(eval_time)
        return self._m15_map.get(ts)

    def _infer_live_h1(
        self,
        closed_h1_candles: Sequence[Candle],
        target_open: pd.Timestamp,
    ) -> Optional[KronosForecast]:
        # Strictly filter candles to <= target_open to guarantee zero lookahead
        eligible = [c for c in closed_h1_candles if _to_utc_ts(c.timestamp) <= target_open]
        if len(eligible) < self.lookback:
            return None

        latest_ts = _to_utc_ts(eligible[-1].timestamp)
        if self._last_live_h1_ts == latest_ts and self._last_live_forecast is not None:
            return self._last_live_forecast

        try:
            if self._live_engine is None:
                from kronos_engine.forecaster import KronosProbabilisticEngine

                self._live_engine = KronosProbabilisticEngine(
                    model_path=self.model_path,
                    tokenizer_path=self.tokenizer_path,
                )

            window = eligible[-self.lookback :]
            rows = []
            for c in window:
                ts = _to_utc_ts(c.timestamp)
                typ = (c.open + c.high + c.low + c.close) * 0.25
                rows.append(
                    {
                        "timestamp": ts,
                        "open": c.open,
                        "high": c.high,
                        "low": c.low,
                        "close": c.close,
                        "volume": c.volume,
                        "amount": c.volume * typ,
                        "minute": ts.minute,
                        "hour": ts.hour,
                        "weekday": ts.weekday(),
                        "day": ts.day,
                        "month": ts.month,
                    }
                )
            df_win = pd.DataFrame(rows)
            forecasts = self._live_engine.forecast_indices(
                df=df_win,
                indices=[len(df_win) - 1],
                lookback=self.lookback,
                pred_len=self.pred_len,
                freq_minutes=60,
                timeframe="H1",
                sample_count=self.sample_count,
                temperature=self.temperature,
                top_p=self.top_p,
                batch_size=1,
            )
            if forecasts:
                self._last_live_h1_ts = latest_ts
                self._last_live_forecast = forecasts[0]
                return forecasts[0]
        except Exception as exc:
            logger.warning("Kronos live H1 inference failed closed: %s", exc)
        return None
