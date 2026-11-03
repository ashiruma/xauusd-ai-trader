"""
Tests for the restored OCT19_PROVEN decision core (legacy_oct19/).
"""

from datetime import datetime, timedelta, timezone

import pytest

import legacy_oct19
from config.settings import OrderSide, MarketRegimeType, SessionName, settings
from data.models import FusedSignal


def _state(coord):
    ms = coord.state_engine.build_current_state() if coord.latest_market_state is None else coord.latest_market_state
    return ms.model_copy(update={
        "timestamp": datetime.now(timezone.utc),
        "current_price": 4020.0,
        "spread_points": 20.0,
        "session": SessionName.LONDON,
        "regime": MarketRegimeType.TREND_UP,
    })


def _signal(ms, sl_dist=3.0):
    return FusedSignal(
        signal_id="T_OCT19", timestamp=ms.timestamp, symbol="XAUUSD", side=OrderSide.BUY,
        entry=4020.0, stop_loss=4020.0 - sl_dist, take_profit=4020.0 + 2 * sl_dist,
        risk_reward=2.0, confidence=0.8, strategy_id="XAU_TREND_PULLBACK",
        market_regime=ms.regime, reasons=["test"], expiry=ms.timestamp + timedelta(hours=1), is_valid=True,
    )


@pytest.fixture
def oct19_coordinator(monkeypatch):
    monkeypatch.setattr(settings, "engine_profile", "OCT19_PROVEN")
    from service import TradingCoordinator
    coord = TradingCoordinator()
    coord.risk_engine.set_emergency_stop(False, "test")
    coord.risk_engine.reset_drawdown_baseline(135.0)
    coord.risk_engine._recent_signals.clear()
    return coord


def test_oct19_profile_uses_original_strategy_stack(oct19_coordinator):
    assert oct19_coordinator.use_oct19_core is True
    assert [s.strategy_id for s in oct19_coordinator.strategies] == [
        "XAU_TREND_PULLBACK", "XAU_LIQUIDITY_SWEEP", "XAU_SESSION_BREAKOUT", "XAU_MEAN_REVERSION",
    ]
    assert oct19_coordinator.fusion_engine.strategy_weights["XAU_LIQUIDITY_SWEEP"] == 1.35


def test_oct19_risk_approves_original_stop_width(oct19_coordinator):
    ms = _state(oct19_coordinator)
    decision = legacy_oct19.legacy_evaluate(
        oct19_coordinator.risk_engine, signal=_signal(ms, 3.0), market_state=ms,
        account_equity=135.0, open_positions_count=0, is_broker_connected=True,
    )
    assert decision.approved, decision.reason
    assert decision.lot_size >= 0.01


def test_oct19_allows_multiple_concurrent_trades(oct19_coordinator):
    ms = _state(oct19_coordinator)
    decision = legacy_oct19.legacy_evaluate(
        oct19_coordinator.risk_engine, signal=_signal(ms), market_state=ms,
        account_equity=135.0, open_positions_count=2, is_broker_connected=True,
    )
    assert decision.approved, decision.reason


def test_oct19_risk_caps_concurrent_positions_at_setting(oct19_coordinator):
    ms = _state(oct19_coordinator)
    decision = legacy_oct19.legacy_evaluate(
        oct19_coordinator.risk_engine, signal=_signal(ms), market_state=ms,
        account_equity=135.0, open_positions_count=settings.risk.max_open_positions, is_broker_connected=True,
    )
    assert not decision.approved
    assert decision.rejection_code == "REJECT_MAX_POSITIONS"


def test_oct19_respects_shared_emergency_stop(oct19_coordinator):
    oct19_coordinator.risk_engine.set_emergency_stop(True, "operator halt")
    ms = _state(oct19_coordinator)
    decision = legacy_oct19.legacy_evaluate(
        oct19_coordinator.risk_engine, signal=_signal(ms), market_state=ms,
        account_equity=135.0, open_positions_count=0, is_broker_connected=True,
    )
    oct19_coordinator.risk_engine.set_emergency_stop(False, "reset")
    assert decision.rejection_code == "REJECT_EMERGENCY_STOP"


def test_mt5_single_thread_executor_affinity_and_reentrancy(monkeypatch):
    """
    Every real MT5 call across 16 concurrent caller threads must execute on the
    exact same OS thread ID, and nested re-entrant calls must not self-deadlock.
    """
    from concurrent.futures import ThreadPoolExecutor
    import threading
    import execution.mt5_adapter as mt5_mod

    monkeypatch.setattr(mt5_mod, "_is_mock_mt5", lambda: False)

    seen_tids = set()

    def _nested_call():
        inner_tid = mt5_mod.run_on_mt5_thread(lambda: threading.get_ident(), timeout=2.0)
        outer_tid = threading.get_ident()
        assert inner_tid == outer_tid
        return outer_tid

    with ThreadPoolExecutor(max_workers=16) as callers:
        futures = [callers.submit(lambda: mt5_mod.run_on_mt5_thread(_nested_call, timeout=2.0)) for _ in range(32)]
        for f in futures:
            seen_tids.add(f.result(timeout=5.0))

    assert len(seen_tids) == 1


def test_mt5_empty_closed_deals_cache_prevents_redundant_ipc(monkeypatch):
    """Empty closed-deal lists ([]) must be cached for _deals_cache_ttl instead of hammering MT5 IPC."""
    import types
    import execution.mt5_adapter as mt5_mod

    calls = {"history": 0}
    stub_mt5 = types.SimpleNamespace(
        terminal_info=lambda: types.SimpleNamespace(connected=True, trade_allowed=True),
        history_deals_get=lambda d1, d2: (calls.__setitem__("history", calls["history"] + 1) or []),
    )
    monkeypatch.setattr(mt5_mod, "mt5", stub_mt5)
    monkeypatch.setattr(mt5_mod, "MT5_AVAILABLE", True)

    adapter = mt5_mod.MT5ExecutionAdapter()
    adapter._deals_cache_ttl = 15.0
    assert adapter.get_closed_deals(days=2) == []
    assert adapter.get_closed_deals(days=2) == []
    assert adapter.get_closed_deals(days=2) == []
    assert calls["history"] == 1
