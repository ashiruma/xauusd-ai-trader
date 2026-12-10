"""Phase 1 reliability regressions. All MT5 calls are mocked; no order reaches a broker."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest

import execution.mt5_adapter as mt5_module
from config.settings import MarketRegimeType, OrderSide, SessionName, TradingMode, settings
from data.models import FusedSignal, MarketState, Order, OrderStatus, Position
from engine_profiles import PROFILE_DEFINITIONS, build_profile_components
from legacy_oct19.position_sizer import PositionSizer as LegacyPositionSizer
from risk.account_eligibility import BrokerSymbolSpecs
from risk.multi_account_governor import multi_account_governor
from risk.position_sizer import PositionSizer
from risk.risk_engine import RiskEngine
settings.trading_mode = TradingMode.PAPER
from service import TradingCoordinator


class FakeMT5Terminal:
    ORDER_TYPE_BUY = 0
    ORDER_TYPE_SELL = 1
    ORDER_TIME_GTC = 0
    TRADE_ACTION_DEAL = 1
    TRADE_RETCODE_DONE = 10009
    TRADE_RETCODE_DONE_PARTIAL = 10010
    TRADE_RETCODE_PLACED = 10008
    DEAL_ENTRY_IN = 0
    DEAL_ENTRY_OUT = 1
    DEAL_ENTRY_INOUT = 2
    DEAL_ENTRY_OUT_BY = 3
    DEAL_TYPE_BUY = 0
    DEAL_TYPE_SELL = 1

    def __init__(self):
        self.position_response = ()
        self.deals_response = ()
        self.order_result = None
        self.sent_request = None
        self.last_error_value = (0, "ok")

    def positions_get(self, symbol=None, ticket=None):
        if ticket is not None:
            return tuple(p for p in (self.position_response or ()) if getattr(p, "ticket", None) == ticket)
        return self.position_response

    def history_deals_get(self, date_from, date_to):
        return self.deals_response

    def last_error(self):
        return self.last_error_value

    def symbol_info_tick(self, symbol):
        return SimpleNamespace(ask=2000.02, bid=2000.00)

    def order_send(self, request):
        self.sent_request = request
        return self.order_result


def make_adapter(monkeypatch, fake=None):
    fake = fake or FakeMT5Terminal()
    monkeypatch.setattr(mt5_module, "mt5", fake)
    monkeypatch.setattr(mt5_module, "MT5_AVAILABLE", True)
    monkeypatch.setattr(mt5_module, "run_on_mt5_thread", lambda fn, timeout=1.0: fn())
    adapter = mt5_module.MT5ExecutionAdapter()
    adapter._connected = True
    adapter.is_connected = lambda: True
    adapter.is_cent_account = lambda: False
    return adapter, fake


def make_position(ticket=501, symbol="XAUUSD", volume=0.1, sl=1990.0, comment=""):
    return SimpleNamespace(
        ticket=ticket, symbol=symbol, type=0, volume=volume,
        price_open=2000.0, price_current=2001.0, sl=sl, tp=2020.0,
        profit=1.0, magic=7211, time=int(datetime.now(timezone.utc).timestamp()),
        comment=comment,
    )


def make_signal(now, side=OrderSide.BUY, signal_id="SIG_DRAWDOWN_01"):
    entry = 2000.0
    sl = 1999.0 if side == OrderSide.BUY else 2001.0
    tp = 2002.0 if side == OrderSide.BUY else 1998.0
    return FusedSignal(
        signal_id=signal_id, timestamp=now, symbol="XAUUSD", side=side,
        entry=entry, stop_loss=sl, take_profit=tp, risk_reward=2.0,
        confidence=0.9, strategy_id="XAU_TREND_PULLBACK",
        market_regime=MarketRegimeType.TREND_UP if side == OrderSide.BUY else MarketRegimeType.TREND_DOWN,
        reasons=["mocked reliability regression"], expiry=now + timedelta(minutes=10), is_valid=True,
    )


def make_market(now):
    return MarketState(
        timestamp=now, symbol="XAUUSD", current_price=2000.0,
        bid=1999.99, ask=2000.01, spread_points=2.0,
        atr_14=1.0, rsi_14=50.0, ema_9=2000.1, ema_21=2000.0,
        ema_50=1999.5, ema_200=1998.0, session=SessionName.NEW_YORK,
        regime=MarketRegimeType.TREND_UP, trend_description="test",
        open_positions_count=1,
    )


def test_mt5_position_query_none_preserves_cache_and_fails_closed(monkeypatch):
    adapter, fake = make_adapter(monkeypatch)
    cached = Position(
        ticket=501, symbol="XAUUSD", side=OrderSide.BUY, lots=0.1,
        entry_price=2000.0, current_price=2001.0, stop_loss=1990.0,
        take_profit=2020.0, floating_pnl=1.0, magic_number=7211,
        open_time=datetime.now(timezone.utc),
    )
    adapter._positions_cache = [cached]
    fake.position_response = None
    fake.last_error_value = (5001, "mock positions failure")

    returned = adapter.get_open_positions()
    state = adapter.get_position_state_status()

    assert returned == [cached]
    assert state["verified"] is False
    assert state["stale"] is True
    assert "positions_get failed" in state["last_error"]
    assert state["last_error_at"] is not None


def test_mt5_position_query_empty_is_verified_empty(monkeypatch):
    adapter, fake = make_adapter(monkeypatch)
    fake.position_response = ()

    assert adapter.get_open_positions() == []
    assert adapter.get_position_state_status()["verified"] is True


def test_stale_cached_positions_are_not_treated_as_fresh(monkeypatch):
    adapter, _ = make_adapter(monkeypatch)
    adapter._positions_cache = []
    adapter._positions_cache_ts = 1.0
    adapter._positions_cache_ttl = 0.5
    adapter._position_snapshot_verified = True

    state = adapter.get_position_state_status()

    assert state["verified"] is False
    assert state["stale"] is True
    assert "stale" in state["last_error"].lower()
    assert state["last_error_at"] is not None


def test_failed_history_retrieval_is_none_and_marked_unverified(monkeypatch):
    adapter, fake = make_adapter(monkeypatch)
    fake.deals_response = None
    fake.last_error_value = (5002, "mock history failure")

    assert adapter.get_closed_deals(days=2) is None
    state = adapter.get_history_state_status()
    assert state["verified"] is False
    assert "history_deals_get returned None" in state["last_error"]
    assert state["last_error_at"] is not None


def test_failed_history_does_not_reset_daily_risk_state(monkeypatch):
    today = datetime.now(timezone.utc).date()
    risk = SimpleNamespace(
        daily_pnl=-17.25, daily_total_trades=3,
        processed_deal_ids={101, 102}, risk_state_ready=True,
    )
    coordinator = object.__new__(TradingCoordinator)
    coordinator.mt5_adapter = SimpleNamespace(
        is_connected=lambda: True,
        get_closed_deals=lambda days: None,
        get_history_state_status=lambda: {"verified": False, "last_error": "history unavailable"},
    )
    coordinator._deals_bootstrapped = True
    coordinator._bootstrapped_day = today
    coordinator._last_deal_sync_ts = 0.0
    coordinator._history_sync_verified = True
    coordinator._processed_closed_tickets = set()
    coordinator.risk_engine = risk

    assert coordinator.sync_broker_closed_deals(bootstrap=True) is None
    assert risk.daily_pnl == pytest.approx(-17.25)
    assert risk.daily_total_trades == 3
    assert risk.processed_deal_ids == {101, 102}
    assert coordinator._history_sync_verified is False


def test_successful_empty_history_is_distinct_from_failure(monkeypatch):
    adapter, fake = make_adapter(monkeypatch)
    fake.deals_response = ()

    assert adapter.get_closed_deals(days=2) == []
    assert adapter.get_history_state_status()["verified"] is True


def test_multiple_partial_exits_reconcile_entry_exit_costs(monkeypatch):
    adapter, fake = make_adapter(monkeypatch)
    now = datetime.now(timezone.utc)
    entry_ts = int((now - timedelta(hours=1)).timestamp())
    exit1_ts = int((now - timedelta(minutes=20)).timestamp())
    exit2_ts = int((now - timedelta(minutes=5)).timestamp())
    fake.deals_response = (
        SimpleNamespace(ticket=1, position_id=77, entry=0, type=0, volume=0.04, price=2000.0,
                         profit=0.0, commission=-0.12, swap=-0.02, fee=-0.02,
                         time=entry_ts, time_msc=entry_ts * 1000, symbol="XAUUSD", comment="XAU_TREND|SIG_PARTIAL"),
        SimpleNamespace(ticket=2, position_id=77, entry=1, type=1, volume=0.01, price=2001.0,
                         profit=10.0, commission=-0.06, swap=-0.01, fee=-0.01,
                         time=exit1_ts, time_msc=exit1_ts * 1000, symbol="XAUUSD", comment="PARTIAL"),
        SimpleNamespace(ticket=3, position_id=77, entry=1, type=1, volume=0.03, price=2002.0,
                         profit=30.0, commission=-0.18, swap=-0.04, fee=-0.03,
                         time=exit2_ts, time_msc=exit2_ts * 1000, symbol="XAUUSD", comment="CLOSED"),
    )

    events = adapter.get_closed_deals(days=180)

    assert events is not None and len(events) == 2
    assert [event["deal_id"] for event in events] == [3, 2]
    assert sorted(event["position_closed"] for event in events) == [False, True]
    assert sum(event["pnl"] for event in events) == pytest.approx(39.51, abs=0.02)
    assert sum(event["commission"] for event in events) == pytest.approx(-0.36, abs=0.01)
    assert sum(event["swap"] for event in events) == pytest.approx(-0.07, abs=0.01)
    assert sum(event["fee"] for event in events) == pytest.approx(-0.06, abs=0.01)
    assert all(event["position_realized_pnl"] == pytest.approx(39.51) for event in events)


def test_duplicate_history_rows_are_not_processed_twice(monkeypatch):
    adapter, fake = make_adapter(monkeypatch)
    now = datetime.now(timezone.utc)
    entry_ts = int((now - timedelta(minutes=10)).timestamp())
    exit_ts = int((now - timedelta(minutes=1)).timestamp())
    entry = SimpleNamespace(ticket=501, position_id=88, entry=0, type=0, volume=0.01,
                            price=2000.0, profit=0.0, commission=0.0, swap=0.0,
                            time=entry_ts, time_msc=entry_ts * 1000, symbol="XAUUSD", comment="ENTRY")
    exit_deal = SimpleNamespace(ticket=502, position_id=88, entry=1, type=1, volume=0.01,
                                price=2001.0, profit=1.0, commission=0.0, swap=0.0,
                                time=exit_ts, time_msc=exit_ts * 1000, symbol="XAUUSD", comment="EXIT")
    fake.deals_response = (entry, exit_deal, exit_deal)

    events = adapter.get_closed_deals(days=2)

    assert events is not None and len(events) == 1
    assert events[0]["deal_id"] == 502


def test_aggregate_open_risk_includes_spread_slippage_and_commission():
    from service import TradingCoordinator

    specs = BrokerSymbolSpecs(
        symbol="XAUUSD.m", contract_size=100.0, point_size=0.01,
        min_volume=0.01, max_volume=100.0, volume_step=0.01,
        currency="USD", quote_timestamp=datetime.now(timezone.utc),
        estimated_spread_points=20.0, slippage_allowance_points=10.0,
        commission_per_lot_usd=6.0,
    )

    cost = TradingCoordinator._estimated_cost_per_lot_usd(
        specs, contract_size=100.0, point_size=0.01,
        account_currency_to_usd=1.0, observed_spread_points=25.0,
    )

    assert cost == pytest.approx(41.0)


def test_minimum_lot_over_nominal_budget_is_rejected_by_both_sizers():
    args = dict(
        account_equity=100.0, entry_price=2000.0, stop_loss=1995.0,
        risk_pct=2.0, risk_ceiling_pct=2.0, contract_size=100.0,
        point_size=0.01, min_lot=0.01, max_lot=10.0, lot_step=0.01,
        commission_per_lot=6.0, spread_points=0.0, slippage_points=0.0,
        allow_min_lot_override=True,
    )
    current = PositionSizer.calculate_lot_size(**args)
    legacy = LegacyPositionSizer.calculate_lot_size(**args)
    assert current[0] == 0.0
    assert legacy[0] == 0.0
    assert current[1] > 2.0


def test_usc_account_sizing_uses_cent_conversion_and_actual_specs(monkeypatch):
    adapter, _ = make_adapter(monkeypatch)
    account = SimpleNamespace(currency="USC", balance=10000.0, equity=10000.0,
                              margin_free=9000.0, login=123, server="demo", trade_mode=0)
    normalized = adapter._update_account_cache_from_obj(account)
    assert normalized["equity"] == pytest.approx(100.0)
    assert normalized["currency"] == "USC"

    specs = BrokerSymbolSpecs(
        symbol="XAUUSD.c", contract_size=100.0, point_size=0.01,
        min_volume=0.01, max_volume=100.0, volume_step=0.01,
        currency="USC", account_currency_to_usd=1.0,
        quote_timestamp=datetime.now(timezone.utc), estimated_spread_points=0.0,
        commission_per_lot_usd=6.0, slippage_allowance_points=0.0,
    )
    lots, risk_usd, _ = PositionSizer.calculate_worst_case_lot_size(
        account_equity=normalized["equity"], entry_price=2000.0, stop_loss=1999.0,
        symbol_specs=specs, risk_pct=2.0, risk_ceiling_pct=2.0,
    )
    assert lots == pytest.approx(0.01)
    assert risk_usd == pytest.approx(1.06)
    assert risk_usd <= 2.0


def test_mt5_partial_fill_records_actual_volume_ids_and_stop_coverage(monkeypatch):
    fake = FakeMT5Terminal()
    adapter, fake = make_adapter(monkeypatch, fake)
    adapter.is_trade_allowed = lambda: True
    adapter.matches_configured_account = lambda: True
    adapter.get_verified_account_mode = lambda: "DEMO"
    adapter._get_filling_type = lambda: 0
    monkeypatch.setattr(settings, "expected_account_mode", "DEMO")
    monkeypatch.setattr(settings, "execution_enabled", True)
    fake.order_result = SimpleNamespace(
        retcode=fake.TRADE_RETCODE_DONE_PARTIAL, order=900, deal=901,
        position=700, volume=0.015, price=2000.01,
    )
    signal_id = "SIG_PARTIAL_00001"
    comment = f"{'XAU_TREND_PULLBACK'[:10]}|{signal_id[:12]}"
    fake.position_response = (make_position(ticket=700, symbol=adapter._symbol, volume=0.015, sl=1990.0, comment=comment),)
    order = Order(
        order_id="ORD_PHASE1_PARTIAL", signal_id=signal_id,
        strategy_id="XAU_TREND_PULLBACK", magic_number=7211,
        symbol=adapter._symbol, side=OrderSide.BUY, lot_size=0.04,
        requested_price=2000.0, stop_loss=1990.0, take_profit=2020.0,
        created_at=datetime.now(timezone.utc),
    )

    result = adapter.submit_order(order)

    assert fake.sent_request is not None
    assert result.status == OrderStatus.PARTIALLY_FILLED
    assert result.actual_volume == pytest.approx(0.015)
    assert result.lot_size == pytest.approx(0.015)
    assert result.broker_order_id == 900
    assert result.broker_deal_id == 901
    assert result.position_ticket == 700
    assert result.ticket == 700
    assert result.protective_stop_verified is True
    assert adapter.get_position_state_status()["verified"] is True


def test_close_position_rejects_missing_ticket_without_broker_query(monkeypatch):
    adapter, fake = make_adapter(monkeypatch)

    result = adapter.close_position(None)

    assert result is None
    assert fake.sent_request is None


def test_risk_state_and_daily_lockout_recover_after_restart(tmp_path):
    state_file = tmp_path / "risk_state.json"
    now = datetime.now(timezone.utc)
    first = RiskEngine(state_path=str(state_file))
    first.load_or_initialize_baseline("acct-phase1", 250.0, now=now)
    first.daily_pnl = -13.25
    first.daily_total_trades = 2
    first.processed_deal_ids = {1001, 1002}
    first.trip_daily_entry_lockout("Realized daily loss threshold", current_time=now, account_id="acct-phase1")

    second = RiskEngine(state_path=str(state_file))
    second.load_or_initialize_baseline("acct-phase1", 236.75, now=now + timedelta(minutes=1))

    assert second.daily_pnl == pytest.approx(-13.25)
    assert second.daily_total_trades == 2
    assert second.processed_deal_ids == {1001, 1002}
    assert second.daily_entry_locked is True
    assert second.daily_entry_lockout_reason == "Realized daily loss threshold"


def test_daily_equity_drawdown_locks_new_entries_without_closing_open_positions(monkeypatch, tmp_path):
    now = datetime.now(timezone.utc)
    monkeypatch.setattr(settings.risk, "max_daily_realized_loss_pct", None)
    monkeypatch.setattr(settings.risk, "max_daily_equity_drawdown_pct", 5.0)
    monkeypatch.setattr(settings.risk, "max_daily_loss_pct", 3.0)
    monkeypatch.setattr(settings.risk, "daily_entry_lockout_enabled", True)
    monkeypatch.setattr(settings.risk, "daily_loss_activate_emergency_stop", False)
    monkeypatch.setattr(settings.risk, "session_restrictions_enabled", False)

    engine = RiskEngine(state_path=str(tmp_path / "drawdown.json"))
    engine._emergency_stop = False
    engine.current_day = now.date()
    engine.daily_starting_equity = 1000.0
    engine.peak_equity = 1000.0
    engine.daily_pnl = 0.0
    signal = make_signal(now)
    market = make_market(now)

    decision = engine.evaluate(
        signal=signal, market_state=market, account_equity=940.0,
        open_positions_count=1, is_broker_connected=True, account_id="acct-dd",
    )

    assert decision.approved is False
    assert decision.rejection_code == "REJECT_MAX_DAILY_LOSS"
    assert "Daily equity drawdown" in decision.reason
    assert engine.daily_entry_locked is True
    assert engine._emergency_stop is False
    # RiskEngine has no close-position side effect: the existing position remains in caller state.
    assert market.open_positions_count == 1


def test_runtime_and_backtest_profiles_share_registered_strategy_identity():
    for profile_name, definition in PROFILE_DEFINITIONS.items():
        strategies, _fusion = build_profile_components(profile_name)
        assert tuple(strategy.strategy_id for strategy in strategies) == definition.strategy_ids
        assert definition.position_sizer == "risk.position_sizer.PositionSizer"
        assert definition.risk_evaluator == "risk.risk_engine.RiskEngine.evaluate"
    report = (Path(__file__).resolve().parents[1] / "reports" / "phase1_configuration_comparison.md").read_text(encoding="utf-8")
    assert "OCT19_PROVEN" in report and "CURRENT" in report
    assert "No production profile was changed" in report
