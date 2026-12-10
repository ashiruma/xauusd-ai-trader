"""
Regression tests verifying orderflow-trading-playbook alignment across
execution guards, R-multiple tracking, pre-trade risk visibility,
backtest profile parity, and honest L1 terminal UI telemetry.
"""

from datetime import datetime, timedelta, timezone
from pathlib import Path
import uuid

import pytest
from fastapi.testclient import TestClient

from api.app import app
from backtest.engine import BacktestEngine
from config.settings import MarketRegimeType, OrderSide, SessionName, TradingMode, settings
from data.models import FusedSignal, MarketState, OrderStatus, Position
from execution.paper_adapter import PaperExecutionAdapter
from risk.multi_account_governor import multi_account_governor
from risk.risk_engine import RiskEngine, risk_engine as global_risk_engine
from service import TradingCoordinator, coordinator


PROJECT_ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture(autouse=True)
def _preserve_global_risk_engine():
    """Snapshot and restore global risk_engine state so coordinator tests stay isolated."""
    snapshot = {
        "_emergency_stop": global_risk_engine._emergency_stop,
        "_emergency_reason": global_risk_engine._emergency_reason,
        "_recent_signals": dict(global_risk_engine._recent_signals),
        "_mitigated_zones": list(global_risk_engine._mitigated_zones),
        "initial_equity": global_risk_engine.initial_equity,
        "peak_equity": global_risk_engine.peak_equity,
        "daily_starting_equity": global_risk_engine.daily_starting_equity,
        "daily_pnl": global_risk_engine.daily_pnl,
        "daily_profitable_trades": global_risk_engine.daily_profitable_trades,
        "is_daily_profit_locked": global_risk_engine.is_daily_profit_locked,
        "consecutive_losses": global_risk_engine.consecutive_losses,
        "cooldown_until": global_risk_engine.cooldown_until,
        "current_day": global_risk_engine.current_day,
    }
    try:
        yield
    finally:
        global_risk_engine._emergency_stop = snapshot["_emergency_stop"]
        global_risk_engine._emergency_reason = snapshot["_emergency_reason"]
        global_risk_engine._recent_signals = dict(snapshot["_recent_signals"])
        global_risk_engine._mitigated_zones = list(snapshot["_mitigated_zones"])
        global_risk_engine.initial_equity = snapshot["initial_equity"]
        global_risk_engine.peak_equity = snapshot["peak_equity"]
        global_risk_engine.daily_starting_equity = snapshot["daily_starting_equity"]
        global_risk_engine.daily_pnl = snapshot["daily_pnl"]
        global_risk_engine.daily_profitable_trades = snapshot["daily_profitable_trades"]
        global_risk_engine.is_daily_profit_locked = snapshot["is_daily_profit_locked"]
        global_risk_engine.consecutive_losses = snapshot["consecutive_losses"]
        global_risk_engine.cooldown_until = snapshot["cooldown_until"]
        global_risk_engine.current_day = snapshot["current_day"]


def _sample_market_state(now: datetime) -> MarketState:
    return MarketState(
        timestamp=now,
        symbol="XAUUSD",
        current_price=4162.00,
        bid=4161.88,
        ask=4162.12,
        spread_points=24.0,
        atr_14=2.20,
        rsi_14=52.0,
        ema_9=4161.00,
        ema_21=4159.50,
        ema_50=4156.00,
        ema_200=4140.00,
        recent_swing_high=4168.00,
        recent_swing_low=4159.50,
        previous_day_high=4175.00,
        previous_day_low=4148.00,
        asian_range_high=4164.00,
        asian_range_low=4155.00,
        session=SessionName.LONDON,
        regime=MarketRegimeType.TREND_UP,
        trend_description="Confirmed bullish continuation",
        open_positions_count=0,
    )


def test_structural_sl_never_truncated_inside_invalidation_extreme(monkeypatch):
    """
    Playbook SL rule: never silently pull SL inward inside the invalidation extreme.
    If a structural SL exceeds the active dollar-shield cap even after stepping lot down,
    the coordinator must reject/skip the entry rather than cutting inside the stop level.
    """
    monkeypatch.setattr(settings, "engine_profile", "CURRENT")
    monkeypatch.setattr(settings, "trading_mode", TradingMode.PAPER)
    monkeypatch.setattr(settings.risk, "allow_min_lot_override", True)

    coord = TradingCoordinator()
    coord.risk_engine = RiskEngine(initial_equity=200.0)
    coord.paper_adapter = PaperExecutionAdapter(initial_balance=200.0)
    coord.execution_adapter = coord.paper_adapter
    coord.paper_adapter.update_market_quote(4161.88, 4162.12)
    coord.risk_engine.set_emergency_stop(False, "test")

    now = datetime(2026, 11, 4, 10, 0, tzinfo=timezone.utc)
    ms = _sample_market_state(now)
    coord.latest_market_state = ms

    acc_id = str(getattr(settings.mt5, "login", None) or "ACTIVE").strip()
    prev_sess = multi_account_governor._accounts.get(acc_id)
    try:
        multi_account_governor._accounts.pop(acc_id, None)
        # Daily realized profit = +$2.40 -> green-day shield max_safe_risk = $1.44 (144 pts @ 0.01L)
        multi_account_governor.record_account_trade(acc_id, pnl=2.40, current_date=now.date(), exit_time=now - timedelta(minutes=10))

        # Case 1: Structural SL is 190 pts ($1.90) > 144 pts shield cap -> must skip, NOT cut SL to $1.44
        wide_sig = FusedSignal(
            signal_id=f"SIG_{uuid.uuid4().hex[:8]}",
            timestamp=now,
            symbol="XAUUSD",
            side=OrderSide.BUY,
            entry=4162.00,
            stop_loss=4160.10,
            take_profit=4165.80,
            risk_reward=2.0,
            confidence=0.85,
            strategy_id="XAU_ICT_SMC_CONFLUENCE",
            market_regime=MarketRegimeType.TREND_UP,
            reasons=["Test wide structural stop"],
            expiry=now + timedelta(minutes=30),
            is_valid=True,
        )
        coord.latest_fused_signal = wide_sig
        rejected_order = coord._evaluate_and_execute_signal(wide_sig)
        assert rejected_order is None
        assert len(coord.paper_adapter.get_open_positions()) == 0

        # Case 2: Structural SL is 120 pts ($1.20) <= 144 pts -> must preserve exact 4160.80 SL
        valid_sig = wide_sig.model_copy(
            update={
                "signal_id": f"SIG_{uuid.uuid4().hex[:8]}",
                "stop_loss": 4160.80,
                "take_profit": 4164.40,
            }
        )
        coord.latest_fused_signal = valid_sig
        filled_order = coord._evaluate_and_execute_signal(valid_sig)
        assert filled_order is not None
        assert filled_order.status == OrderStatus.FILLED
        assert filled_order.stop_loss == pytest.approx(4160.80)
    finally:
        if prev_sess is not None:
            multi_account_governor._accounts[acc_id] = prev_sess
        else:
            multi_account_governor._accounts.pop(acc_id, None)


def test_manage_open_positions_tracks_initial_r_from_sl_and_never_widens(monkeypatch):
    """
    1.0R ratchet must anchor to the initial protective stop distance (not TP/2),
    persist across post-BE SL updates, and never widen SL on adverse ticks.
    """
    monkeypatch.setattr(settings, "engine_profile", "CURRENT")
    monkeypatch.setattr(settings, "trading_mode", TradingMode.PAPER)
    monkeypatch.setattr(settings.risk, "enable_immediate_positive_lock", False)
    monkeypatch.setattr(settings.risk, "enable_r_multiple_ratchet", True)
    monkeypatch.setattr(settings.risk, "r_multiple_ratchet_trigger", 1.00)
    monkeypatch.setattr(settings.risk, "r_multiple_ratchet_lock", 0.40)
    monkeypatch.setattr(settings.risk, "enable_break_even", True)
    monkeypatch.setattr(settings.risk, "break_even_trigger_points", 300.0)
    monkeypatch.setattr(settings.risk, "enable_trailing_stop", False)

    coord = TradingCoordinator()
    coord.paper_adapter = PaperExecutionAdapter(initial_balance=1000.0)
    coord.execution_adapter = coord.paper_adapter

    # Initial SL is $2.00 (200 pts), TP is $8.00 (4.0R -> TP/2 would falsely be $4.00 / 400 pts)
    pos = Position(
        ticket=88001,
        symbol="XAUUSD",
        side=OrderSide.BUY,
        lots=0.05,
        entry_price=4000.00,
        current_price=4000.00,
        stop_loss=3998.00,
        take_profit=4008.00,
        floating_pnl=0.0,
        magic_number=108824,
        open_time=datetime.now(timezone.utc),
    )
    coord.paper_adapter._positions[88001] = pos

    # Move +210 pts ($2.10 > true 1.0R of $2.00, well below TP/2 of $4.00) -> +0.40R lock = 4000.80
    mods = coord.manage_open_positions(current_bid=4002.10, current_ask=4002.35)
    assert len(mods) == 1
    assert coord.paper_adapter._positions[88001].stop_loss == pytest.approx(4000.80)
    assert coord._initial_risk_dist_by_ticket[88001] == pytest.approx(2.00)

    # Adverse move must NEVER widen stop loss back below 4000.80
    mods_adverse = coord.manage_open_positions(current_bid=4000.90, current_ask=4001.15)
    assert mods_adverse == []
    assert coord.paper_adapter._positions[88001].stop_loss == pytest.approx(4000.80)


def test_signals_and_snapshot_expose_pretrade_risk_and_l1_policy(monkeypatch):
    client = TestClient(app)
    now = datetime.now(timezone.utc)
    orig_sig = coordinator.latest_fused_signal
    orig_state = coordinator.latest_market_state
    orig_adapter = coordinator.execution_adapter
    orig_paper = coordinator.paper_adapter

    monkeypatch.setattr(settings, "trading_mode", TradingMode.PAPER)
    monkeypatch.setattr(settings.risk, "allow_min_lot_override", True)
    paper = PaperExecutionAdapter(initial_balance=500.0)
    coordinator.paper_adapter = paper
    coordinator.execution_adapter = paper
    coordinator.orderflow_engine.reset_state()
    coordinator.orderflow_engine.set_feed_status("none", False, "No L2 orderflow provider configured")

    try:
        coordinator.latest_market_state = _sample_market_state(now)
        coordinator.latest_fused_signal = FusedSignal(
            signal_id="SIG_PREVIEW_01",
            timestamp=now,
            symbol="XAUUSD",
            side=OrderSide.BUY,
            entry=4162.00,
            stop_loss=4160.00,
            take_profit=4166.00,
            risk_reward=2.0,
            confidence=0.82,
            strategy_id="XAU_ICT_SMC_CONFLUENCE",
            market_regime=MarketRegimeType.TREND_UP,
            reasons=["Pre-trade risk visibility check"],
            expiry=now + timedelta(hours=1),
            is_valid=True,
        )

        sig_res = client.get("/api/signals/latest")
        assert sig_res.status_code == 200
        sig_data = sig_res.json()
        preview = sig_data["risk_preview"]
        assert preview is not None
        assert preview["lot_size"] >= 0.01
        assert preview["stop_distance_points"] == pytest.approx(200.0)
        assert preview["tick_value_per_lot"] == pytest.approx(1.0)
        assert preview["risk_usd"] > 0

        snap_res = client.get("/api/terminal/snapshot")
        assert snap_res.status_code == 200
        snap_data = snap_res.json()
        policy = snap_data["status"]["risk_policy"]
        assert policy["feed_granularity"] == "L1_TOP_OF_BOOK"
        assert policy["max_daily_loss_pct"] == settings.risk.max_daily_loss_pct
        assert policy["break_even_trigger_points"] >= settings.risk.break_even_trigger_points
    finally:
        coordinator.latest_fused_signal = orig_sig
        coordinator.latest_market_state = orig_state
        coordinator.execution_adapter = orig_adapter
        coordinator.paper_adapter = orig_paper


def test_backtest_engine_honors_engine_profile():
    oct19_engine = BacktestEngine(initial_balance=10000.0, engine_profile="OCT19_PROVEN")
    assert oct19_engine.engine_profile == "OCT19_PROVEN"
    assert [s.strategy_id for s in oct19_engine.strategies] == [
        "XAU_TREND_PULLBACK",
        "XAU_LIQUIDITY_SWEEP",
        "XAU_SESSION_BREAKOUT",
        "XAU_MEAN_REVERSION",
    ]

    current_engine = BacktestEngine(initial_balance=10000.0, engine_profile="CURRENT")
    assert current_engine.engine_profile == "CURRENT"
    assert len(current_engine.strategies) == 6


def test_terminal_ui_no_synthetic_dom_and_exposes_pretrade_risk():
    cockpit_src = (PROJECT_ROOT / "components" / "terminal" / "CockpitTerminal.tsx").read_text(encoding="utf-8")
    assert "L2 DOM DEPTH UNAVAILABLE" in cockpit_src
    assert "UNREALIZED P&amp;L" in cockpit_src
    assert "tabular-nums" in cockpit_src
    assert "Math.floor(45 + i * 18)" not in cockpit_src
    assert "JUSTMARKETS / MT5 / COMEX" not in cockpit_src

    tv_src = (PROJECT_ROOT / "components" / "terminal" / "TradingViewTerminal.tsx").read_text(encoding="utf-8")
    assert "Lot Size" in tv_src
    assert "Tick Value" in tv_src
    assert "Est. Risk" in tv_src
    assert "L1 BBO / M15" in tv_src
    assert "5.0% Max Daily Loss Ceiling" not in tv_src
    assert "Lock +15 Pips Into Profit" not in tv_src
