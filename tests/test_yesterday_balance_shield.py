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
    assert max_pts == 230.0


def test_below_yesterday_caps_recovery_to_one_position(coord):
    ok, _, reason = coord.evaluate_yesterday_balance_guard(131.26, 131.40, 1, 26.0, NOW)
    assert ok is False
    assert "single-position" in reason


def test_small_surplus_locks_green_day_so_stop_cannot_breach_yesterday(coord):
    # +$1.50 above yesterday: a full stop would drop below $133.84, so trading must lock
    ok, _, reason = coord.evaluate_yesterday_balance_guard(135.34, 135.34, 0, 26.0, NOW)
    assert ok is False
    assert "Green-day" in reason
    # Lock persists for the rest of the UTC day
    ok2, _, _ = coord.evaluate_yesterday_balance_guard(134.00, 134.00, 0, 26.0, NOW)
    assert ok2 is False


def test_daily_goal_reached_locks_trading(coord):
    ok, _, reason = coord.evaluate_yesterday_balance_guard(138.52, 138.52, 0, 26.0, NOW)
    assert ok is False
    assert "secured" in reason


def test_shielded_stop_never_risks_below_yesterday(coord):
    coord.yesterday_closing_balance = 100.0
    # surplus $3.90 < goal $4.00; 60% risk budget = $2.34 minus friction $0.34 -> 200 pts
    ok, max_pts, _ = coord.evaluate_yesterday_balance_guard(103.90, 103.90, 0, 26.0, NOW)
    assert ok is True
    worst_loss = max_pts * 0.01 + 0.34
    assert 103.90 - worst_loss > 100.0


def test_broker_eet_timestamp_normalized_to_utc():
    from execution.mt5_adapter import MT5ExecutionAdapter
    a = MT5ExecutionAdapter()
    a._broker_utc_offset_sec = 7200
    assert a.broker_ts_to_utc(1793788200 + 7200) == datetime(2026, 11, 4, 10, 30, tzinfo=timezone.utc)
