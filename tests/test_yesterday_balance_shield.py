"""
Daily Capital Growth Invariant: today_closing_balance > yesterday_closing_balance.
Reproduces the live #1200533810 ledger of 2026-11-04 (yesterday $133.84, current $131.26).
"""

from datetime import datetime, timezone

import pytest

from config.settings import settings


@pytest.fixture
def coord(monkeypatch):
    monkeypatch.setattr(settings, "engine_profile", "OCT19_PROVEN")
    from service import TradingCoordinator
    c = TradingCoordinator()
    c.yesterday_closing_balance = 133.84
    c._green_day_locked_date = None
    c._green_day_lock_reason = None
    return c


NOW = datetime(2026, 11, 4, 10, 35, tzinfo=timezone.utc)


def test_below_yesterday_does_not_lock_and_allows_recovery(coord):
    ok, max_pts, _ = coord.evaluate_yesterday_balance_guard(131.26, 131.26, 0, 26.0, NOW)
    assert ok is True
    assert max_pts == 1200.0


def test_below_yesterday_caps_recovery_to_one_position(coord):
    coord.yesterday_closing_balance = 95.0
    ok, _, reason = coord.evaluate_yesterday_balance_guard(85.00, 85.00, 1, 26.0, NOW)
    assert ok is False
    assert "single-position" in reason


def test_healthy_account_allows_multiple_concurrent_positions(coord):
    # Accounts healthy enough (>= $100) allow concurrent scaling (up to 2 in recovery, 3 in growth tier)
    ok, max_pts, _ = coord.evaluate_yesterday_balance_guard(131.26, 131.26, 1, 26.0, NOW)
    assert ok is True
    assert max_pts == 1200.0

    ok_cap, _, reason = coord.evaluate_yesterday_balance_guard(131.26, 131.26, 2, 26.0, NOW)
    assert ok_cap is False
    assert "Recovery discipline active" in reason


def test_small_surplus_allows_multi_trade_compounding(coord):
    # +$1.50 above yesterday: does not lock; allows multi-trade compounding up to daily goal/5 wins
    ok, max_pts, reason = coord.evaluate_yesterday_balance_guard(135.34, 135.34, 0, 26.0, NOW)
    assert ok is True
    assert max_pts == 350.0
    assert "ELIGIBLE_MULTI_TRADE_SCALPING" in reason


def test_daily_goal_reached_locks_trading(coord):
    # 10% daily goal on $133.84 is ~$13.38. Balance $150.00 is +$16.16 surplus -> target secured
    ok, _, reason = coord.evaluate_yesterday_balance_guard(150.00, 150.00, 0, 26.0, NOW)
    assert ok is False
    assert "secured" in reason


def test_max_daily_wins_locks_trading(coord):
    # 5 wins with >= $5.00 surplus locks the day
    ok, _, reason = coord.evaluate_yesterday_balance_guard(139.84, 139.84, 0, 26.0, NOW, daily_profitable_trades=5)
    assert ok is False
    assert "secured" in reason


def test_shielded_stop_never_risks_below_yesterday(coord):
    coord.yesterday_closing_balance = 100.0
    ok, max_pts, _ = coord.evaluate_yesterday_balance_guard(103.90, 103.90, 0, 26.0, NOW)
    assert ok is True
    assert max_pts == 350.0


def test_broker_eet_timestamp_normalized_to_utc():
    from execution.mt5_adapter import MT5ExecutionAdapter
    a = MT5ExecutionAdapter()
    a._broker_utc_offset_sec = 7200
    assert a.broker_ts_to_utc(1793788200 + 7200) == datetime(2026, 11, 4, 10, 30, tzinfo=timezone.utc)


def test_broker_time_is_dst_aware_across_october_change():
    from data.broker_time import broker_naive_to_utc, broker_offset_seconds
    # Summer (EEST, UTC+3): broker Monday 01:00 == Sunday 22:00 UTC (gold weekly open)
    assert broker_naive_to_utc(datetime(2026, 9, 28, 1, 0)) == datetime(2026, 9, 27, 22, 0, tzinfo=timezone.utc)
    # Winter (EET, UTC+2): broker 12:30 on 2026-11-04 == 10:30 UTC
    assert broker_naive_to_utc(datetime(2026, 11, 4, 12, 30)) == datetime(2026, 11, 4, 10, 30, tzinfo=timezone.utc)
    summer_epoch = datetime(2026, 9, 1, 12, 0, tzinfo=timezone.utc).timestamp()
    winter_epoch = datetime(2026, 11, 4, 12, 0, tzinfo=timezone.utc).timestamp()
    assert broker_offset_seconds(summer_epoch) == 10800
    assert broker_offset_seconds(winter_epoch) == 7200
