"""
Tests for realistic offshore broker latency and spread-widening simulation in backtest/engine.py.
Validates:
1. Default execution_latency_ms parameter = 150.0ms.
2. Price drift calculation on order fills.
3. Spread-widening penalty during high-volatility candles (ATR > 2x 20-period average).
4. run_comparative_backtest generates structured comparison metrics and formatted report.
"""

from datetime import datetime, timezone, timedelta
import pytest

from data.models import Candle, TimeFrame
from data.feed import MarketDataEngine
from backtest.engine import BacktestEngine


def test_backtest_engine_latency_defaults_and_custom():
    engine_default = BacktestEngine()
    assert engine_default.execution_latency_ms == 150.0

    engine_custom = BacktestEngine(execution_latency_ms=250.0)
    assert engine_custom.execution_latency_ms == 250.0


def test_spread_widening_penalty_during_high_volatility():
    # Construct synthetic candles where initial 60+ bars are low vol, followed by high-volatility spike
    candles = []
    base_time = datetime(2026, 1, 1, 0, 0, tzinfo=timezone.utc)
    base_price = 2650.0

    # 65 bars with small range ($1.00 ATR)
    for i in range(65):
        c_time = base_time + timedelta(minutes=15 * i)
        candles.append(Candle(
            symbol="XAUUSD",
            timeframe=TimeFrame.M15,
            timestamp=c_time,
            open=base_price,
            high=base_price + 0.50,
            low=base_price - 0.50,
            close=base_price + 0.10,
            volume=100.0,
        ))

    # Next 15 bars with huge range ($10.00 ATR > 2x average)
    for i in range(65, 80):
        c_time = base_time + timedelta(minutes=15 * i)
        candles.append(Candle(
            symbol="XAUUSD",
            timeframe=TimeFrame.M15,
            timestamp=c_time,
            open=base_price,
            high=base_price + 5.0,
            low=base_price - 5.0,
            close=base_price + 2.0,
            volume=500.0,
        ))

    engine = BacktestEngine(initial_balance=50000.0, execution_latency_ms=150.0)
    res = engine.run(candles)
    assert "high_volatility_candles_encountered" in res
    assert res["high_volatility_candles_encountered"] > 0
    assert "total_drift_points" in res


def test_price_drift_impact_between_zero_and_realistic_latency():
    # Generate 150 synthetic candles
    sim_data = MarketDataEngine.generate_synthetic_data(num_days=3, base_price=2650.0)
    candles = sim_data.get_candles(TimeFrame.M15, 150)

    engine_zero = BacktestEngine(initial_balance=100000.0, execution_latency_ms=0.0)
    res_zero = engine_zero.run(candles)

    engine_real = BacktestEngine(initial_balance=100000.0, execution_latency_ms=150.0)
    res_real = engine_real.run(candles)

    assert res_zero["execution_latency_ms"] == 0.0
    assert res_real["execution_latency_ms"] == 150.0
    assert res_zero["total_drift_points"] == 0.0
    # If trades occurred in realistic run, drift was tracked
    if res_real["total_trades"] > 0:
        assert res_real["total_drift_points"] >= 0.0


def test_comparative_backtest_report_generation():
    sim_data = MarketDataEngine.generate_synthetic_data(num_days=4, base_price=2650.0)
    candles = sim_data.get_candles(TimeFrame.M15, 200)

    engine = BacktestEngine(initial_balance=100000.0)
    report = engine.run_comparative_backtest(candles, realistic_latency_ms=150.0)

    assert "execution_latency_ms" in report
    assert report["execution_latency_ms"] == 150.0
    assert "zero_latency" in report
    assert "realistic_latency" in report
    assert "comparison" in report
    assert "pnl_delta_usd" in report["comparison"]
    assert "formatted_report" in report

    fmt = report["formatted_report"]
    assert "Zero-Latency (0ms)" in fmt
    assert "Realistic (150ms)" in fmt
    assert "Institutional out-of-sample validity" in fmt.lower() or "institutional" in fmt.lower()
