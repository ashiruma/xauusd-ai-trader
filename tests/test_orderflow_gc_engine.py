"""
Comprehensive tests for CME COMEX GC Order Flow Engine, Databento/Tradovate
protocol parsers, EFP Basis Mapper, Model 05 strategy confluence, API endpoints,
and throttled UI component.
"""

import asyncio
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from api.app import app
from config.settings import MarketRegimeType, OrderSide, SessionName, settings
from data.models import CandidateSetup, MarketState
from orderflow.engine import (
    AbsorptionDetector,
    DomTracker,
    EfpBasisMapper,
    OrderFlowEngine,
    VolumeProfileEngine,
)
from orderflow.feeds import (
    DatabentoGCFeed,
    DatabentoReplayFeed,
    OrderFlowFeedManager,
    PaxgProxySandboxFeed,
    TradovateGCFeed,
    TradovateHandshakeError,
    classify_databento_record,
    parse_binance_agg_trade,
    parse_binance_depth_payload,
    parse_databento_mbp10_record,
    parse_sockjs_frame,
    parse_tradovate_md_message,
    perform_tradovate_md_handshake,
)
from orderflow.models import (
    AggressorSide,
    DataSourceClass,
    DomLevel,
    DomSnapshot,
    FeedGranularity,
    OrderFlowTradePrint,
)
from risk.risk_engine import risk_engine as global_risk_engine
from service import TradingCoordinator, coordinator
from strategy.orderflow_confluence import OrderFlowConfluenceStrategy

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


def _market_state(ts: datetime, spot: float = 4162.00) -> MarketState:
    return MarketState(
        timestamp=ts,
        symbol="XAUUSD",
        current_price=spot,
        bid=spot - 0.12,
        ask=spot + 0.12,
        spread_points=24.0,
        atr_14=2.20,
        rsi_14=51.0,
        ema_9=spot - 0.8,
        ema_21=spot - 2.0,
        ema_50=spot - 5.0,
        ema_200=spot - 18.0,
        recent_swing_high=spot + 8.0,
        recent_swing_low=spot - 4.0,
        previous_day_high=spot + 12.0,
        previous_day_low=spot - 10.0,
        asian_range_high=spot + 4.0,
        asian_range_low=spot - 6.0,
        session=SessionName.LONDON,
        regime=MarketRegimeType.RANGE,
        trend_description="Balanced auction near HVN",
        open_positions_count=0,
    )


def test_efp_basis_mapper_translation_and_staleness():
    t0 = datetime(2026, 11, 29, 14, 0, 0, tzinfo=timezone.utc)
    mapper = EfpBasisMapper(window=5, max_stale_seconds=10.0)
    mapper.update_gc(4176.50, t0)
    mapper.update_spot(4162.00, t0)

    snap = mapper.current_basis(now=t0 + timedelta(seconds=2))
    assert snap.is_valid is True
    assert snap.basis_offset == pytest.approx(14.50)
    assert mapper.gc_to_spot(4174.50, now=t0 + timedelta(seconds=2)) == pytest.approx(4160.00)
    assert mapper.spot_to_gc(4160.00, now=t0 + timedelta(seconds=2)) == pytest.approx(4174.50)

    stale = mapper.current_basis(now=t0 + timedelta(seconds=25))
    assert stale.is_valid is False


def test_volume_profile_poc_value_area_hvn_lvn_and_delta():
    t0 = datetime(2026, 11, 29, 14, 0, 0, tzinfo=timezone.utc)
    vp = VolumeProfileEngine(symbol="GC.n.0", tick_size=0.10, value_area_pct=0.70, hvn_prominence_ratio=1.35)

    # Lower HVN cluster around 4172.0 (strong buy delta)
    for px, sz, side in [
        (4171.8, 20, AggressorSide.SELL),
        (4171.9, 35, AggressorSide.BUY),
        (4172.0, 140, AggressorSide.BUY),
        (4172.1, 45, AggressorSide.BUY),
        # Low-volume trough (LVN) at 4174.5
        (4174.5, 5, AggressorSide.BUY),
        # Upper HVN cluster at 4177.0
        (4176.9, 30, AggressorSide.SELL),
        (4177.0, 110, AggressorSide.SELL),
        (4177.1, 25, AggressorSide.SELL),
    ]:
        vp.add_trade(OrderFlowTradePrint(timestamp=t0, symbol="GC.n.0", price=px, size=sz, aggressor_side=side))

    snap = vp.snapshot()
    assert snap.poc_price == pytest.approx(4172.0)
    assert 4172.0 in snap.hvn_prices
    assert 4177.0 in snap.hvn_prices
    assert 4174.5 in snap.lvn_prices
    assert snap.val_price <= snap.poc_price <= snap.vah_price
    assert snap.total_volume == 410
    assert snap.cumulative_delta == (35 + 140 + 45 + 5) - (20 + 30 + 110 + 25)

    # New UTC day resets session profile
    vp.add_trade(OrderFlowTradePrint(timestamp=t0 + timedelta(days=1), symbol="GC.n.0", price=4180.0, size=10, aggressor_side=AggressorSide.BUY))
    assert vp.snapshot().total_volume == 10


def test_dom_tracker_persistence_and_spoof_reset():
    t0 = datetime(2026, 11, 29, 14, 0, 0, tzinfo=timezone.utc)
    tracker = DomTracker(tick_size=0.10, wall_min_contracts=25, min_persistence_seconds=2.0)

    def _snap(ts, bid_sz):
        return DomSnapshot(
            timestamp=ts,
            symbol="GC.n.0",
            best_bid=4172.0,
            best_ask=4172.1,
            bids=[DomLevel(price=4172.0, size=bid_sz, side="BID")],
            asks=[DomLevel(price=4172.1, size=10, side="ASK")],
            source="TEST",
        )

    s1 = tracker.update(_snap(t0, 60))
    assert s1.bids[0].is_persistent_wall is False
    assert s1.bids[0].persistence_seconds == pytest.approx(0.0)

    s2 = tracker.update(_snap(t0 + timedelta(seconds=2.5), 60))
    assert s2.bids[0].is_persistent_wall is True
    assert s2.bids[0].persistence_seconds == pytest.approx(2.5)

    # Spoof pull (< 50% of threshold) resets persistence timer
    s3 = tracker.update(_snap(t0 + timedelta(seconds=3.0), 5))
    assert s3.bids[0].is_persistent_wall is False
    s4 = tracker.update(_snap(t0 + timedelta(seconds=3.5), 60))
    assert s4.bids[0].persistence_seconds == pytest.approx(0.0)
    assert s4.bids[0].is_persistent_wall is False


def test_absorption_detector_three_conditions_and_breakthrough_guard():
    t0 = datetime(2026, 11, 29, 14, 0, 0, tzinfo=timezone.utc)
    detector = AbsorptionDetector(tick_size=0.10, min_aggressive_volume=40, max_advance_ticks=2, min_reversal_ticks=2)
    mapper = EfpBasisMapper()
    mapper.update_gc(4172.0, t0)
    mapper.update_spot(4157.5, t0)

    dom = DomSnapshot(
        timestamp=t0 + timedelta(seconds=3),
        symbol="GC.n.0",
        best_bid=4172.0,
        best_ask=4172.1,
        bids=[DomLevel(price=4172.0, size=75, side="BID", persistence_seconds=3.0, is_persistent_wall=True)],
        asks=[DomLevel(price=4172.1, size=12, side="ASK")],
        source="TEST",
    )

    # Aggressive sellers hit persistent bid wall at 4172.0 -> 4171.9 (1 tick advance <= 2)
    assert detector.process_trade(
        OrderFlowTradePrint(timestamp=t0 + timedelta(seconds=4), symbol="GC.n.0", price=4172.0, size=25, aggressor_side=AggressorSide.SELL),
        dom, [4172.0], mapper,
    ) is None
    assert detector.process_trade(
        OrderFlowTradePrint(timestamp=t0 + timedelta(seconds=5), symbol="GC.n.0", price=4171.9, size=25, aggressor_side=AggressorSide.SELL),
        dom, [4172.0], mapper,
    ) is None

    # Price reverses upward by >= 2 ticks above wall (4172.2) -> triggers BULLISH_ABSORPTION
    evt = detector.process_trade(
        OrderFlowTradePrint(timestamp=t0 + timedelta(seconds=7), symbol="GC.n.0", price=4172.2, size=8, aggressor_side=AggressorSide.BUY),
        dom, [4172.0], mapper,
    )
    assert evt is not None
    assert evt.side == "BULLISH_ABSORPTION"
    assert evt.level_price == pytest.approx(4171.9)
    assert evt.spot_mapped_price == pytest.approx(4157.4)
    assert evt.aggressive_volume == 50
    assert evt.net_advance_ticks == 1
    assert evt.reversal_ticks == 2
    assert evt.hvn_aligned is True

    # Breakthrough past max_advance_ticks (> 2 ticks -> 4171.6) must NOT trigger absorption
    detector.process_trade(
        OrderFlowTradePrint(timestamp=t0 + timedelta(seconds=10), symbol="GC.n.0", price=4172.0, size=45, aggressor_side=AggressorSide.SELL),
        dom, [4172.0], mapper,
    )
    detector.process_trade(
        OrderFlowTradePrint(timestamp=t0 + timedelta(seconds=11), symbol="GC.n.0", price=4171.6, size=15, aggressor_side=AggressorSide.SELL),
        dom, [4172.0], mapper,
    )
    false_evt = detector.process_trade(
        OrderFlowTradePrint(timestamp=t0 + timedelta(seconds=12), symbol="GC.n.0", price=4172.3, size=10, aggressor_side=AggressorSide.BUY),
        dom, [4172.0], mapper,
    )
    assert false_evt is None


def test_databento_and_tradovate_protocol_parsers_and_fail_closed_feeds(monkeypatch):
    # 1. Databento DBN fixed-point MBP-10 record
    dbn_record = {
        "ts_event": 1796047200_000_000_000,
        "action": "T",
        "side": "B",
        "price": 4172_500_000_000,
        "size": 12,
        "levels": [
            {"bid_px": 4172_400_000_000, "bid_sz": 34, "ask_px": 4172_500_000_000, "ask_sz": 18},
            {"bid_px": 4172_300_000_000, "bid_sz": 55, "ask_px": 4172_600_000_000, "ask_sz": 42},
        ],
    }
    dom_snap, trade_print = parse_databento_mbp10_record(dbn_record, symbol="GC.n.0")
    assert dom_snap is not None
    assert dom_snap.best_bid == pytest.approx(4172.40)
    assert dom_snap.best_ask == pytest.approx(4172.50)
    assert dom_snap.bids[1].size == 55
    assert trade_print is not None
    assert trade_print.price == pytest.approx(4172.50)
    assert trade_print.size == 12
    assert trade_print.aggressor_side == AggressorSide.BUY

    # 2. Tradovate SockJS frame
    inner_json = json.dumps({
        "e": "md",
        "d": {
            "doms": [{
                "timestamp": "2026-11-29T14:00:01.250Z",
                "bids": [{"price": 4172.0, "size": 48}],
                "offers": [{"price": 4172.1, "size": 31}],
            }],
            "quotes": [{
                "timestamp": "2026-11-29T14:00:01.300Z",
                "entries": {
                    "Bid": {"price": 4172.0, "size": 48},
                    "Offer": {"price": 4172.1, "size": 31},
                    "Trade": {"price": 4172.0, "size": 15},
                },
            }],
        },
    })
    sockjs_frame = "a" + json.dumps([inner_json])
    t_doms, t_trades = parse_tradovate_md_message(sockjs_frame, symbol="GCG7")
    assert len(t_doms) == 1
    assert t_doms[0].bids[0].size == 48
    assert t_doms[0].asks[0].price == pytest.approx(4172.1)
    assert len(t_trades) == 1
    assert t_trades[0].aggressor_side == AggressorSide.SELL
    assert t_trades[0].size == 15

    # 3. Connectors fail closed when credentials/package missing
    eng = OrderFlowEngine()
    monkeypatch.setattr(settings.orderflow, "databento_api_key", None)
    monkeypatch.delenv("DATABENTO_API_KEY", raising=False)
    assert DatabentoGCFeed(eng).start() is False
    assert eng.is_l2_live() is False

    monkeypatch.setattr(settings.orderflow, "tradovate_username", None)
    assert TradovateGCFeed(eng).start() is False
    assert eng.is_l2_live() is False


def test_model05_orderflow_confluence_strategy_live_vs_offline():
    eng = OrderFlowEngine()
    strat = OrderFlowConfluenceStrategy(of_engine=eng)
    t0 = datetime(2026, 11, 29, 14, 0, 0, tzinfo=timezone.utc)
    ms = _market_state(t0, spot=4157.80)

    # Offline L2 feed -> must fail closed and return None
    assert strat.evaluate(ms) is None

    # Populate live CME GC Volume Profile (HVN @ 4172.0 and upper HVN @ 4177.0), EFP basis +14.50
    eng.set_feed_status("databento", True, "Connected")
    eng.update_spot_price(4157.50, t0)

    # Seed resting DOM wall at t0 then persist >= 2.5s
    dom_init = DomSnapshot(
        timestamp=t0,
        symbol="GC.n.0",
        best_bid=4172.0,
        best_ask=4172.1,
        bids=[DomLevel(price=4172.0, size=80, side="BID")],
        asks=[DomLevel(price=4172.1, size=15, side="ASK")],
        source="DATABENTO",
    )
    eng.on_dom(dom_init)
    dom_persisted = dom_init.model_copy(update={"timestamp": t0 + timedelta(seconds=3)})
    eng.on_dom(dom_persisted)

    # Seed Volume Profile HVN @ 4172.0 and opposing HVN @ 4177.0
    for px, sz, side in [
        (4171.9, 25, AggressorSide.SELL),
        (4172.0, 120, AggressorSide.BUY),
        (4174.5, 4, AggressorSide.BUY),
        (4177.0, 100, AggressorSide.SELL),
    ]:
        eng.on_trade(OrderFlowTradePrint(timestamp=t0 + timedelta(seconds=3), symbol="GC.n.0", price=px, size=sz, aggressor_side=side))

    # Aggressive sell sweep into 4172.0 -> 4171.9 followed by reversal to 4172.3
    eng.on_trade(OrderFlowTradePrint(timestamp=t0 + timedelta(seconds=4), symbol="GC.n.0", price=4171.9, size=45, aggressor_side=AggressorSide.SELL))
    eng.on_trade(OrderFlowTradePrint(timestamp=t0 + timedelta(seconds=6), symbol="GC.n.0", price=4172.3, size=10, aggressor_side=AggressorSide.BUY))

    ms_live = _market_state(t0 + timedelta(seconds=6), spot=4157.80)
    setup = strat.evaluate(ms_live)
    assert setup is not None
    assert setup.strategy_id == "XAU_ORDERFLOW_ABSORPTION"
    assert setup.side == OrderSide.BUY
    assert setup.stop_loss < 4157.40  # strictly beyond spot-mapped absorption extreme
    assert setup.risk_reward >= 1.8
    assert "OrderFlow Bullish Absorption" in setup.reason


def test_coordinator_orderflow_wall_filter_and_api_snapshot(monkeypatch):
    t0 = datetime(2026, 11, 29, 14, 0, 0, tzinfo=timezone.utc)
    coord = TradingCoordinator()
    ms = _market_state(t0, spot=4157.50)

    buy_setup = CandidateSetup(
        strategy_id="XAU_TREND_PULLBACK",
        symbol="XAUUSD",
        side=OrderSide.BUY,
        entry=4157.50,
        stop_loss=4155.50,
        take_profit=4161.50,
        risk_reward=2.0,
        reason="Test pullback",
        timestamp=t0,
        expiry=t0 + timedelta(hours=1),
    )

    try:
        # REQUIRE_ORDERFLOW blocks when L2 feed is offline
        monkeypatch.setattr(settings.orderflow, "enabled", True)
        monkeypatch.setattr(settings.orderflow, "strategy_gate_mode", "REQUIRE_ORDERFLOW")
        coord.orderflow_engine.set_feed_status("none", False, "Offline")
        assert coord._passes_orderflow_filter(buy_setup, ms) is False

        # Live persistent ASK wall directly above entry blocks BUY
        monkeypatch.setattr(settings.orderflow, "strategy_gate_mode", "CONFIRM_WHEN_LIVE")
        coord.orderflow_engine.set_feed_status("databento", True, "Live")
        coord.orderflow_engine.update_spot_price(4157.50, t0)
        coord.orderflow_engine.on_dom(DomSnapshot(
            timestamp=t0 - timedelta(seconds=4),
            symbol="GC.n.0",
            best_bid=4172.0,
            best_ask=4172.1,
            bids=[DomLevel(price=4172.0, size=10, side="BID")],
            asks=[DomLevel(price=4172.1, size=90, side="ASK")],
            source="DATABENTO",
        ))
        coord.orderflow_engine.on_dom(DomSnapshot(
            timestamp=t0,
            symbol="GC.n.0",
            best_bid=4172.0,
            best_ask=4172.1,
            bids=[DomLevel(price=4172.0, size=10, side="BID")],
            asks=[DomLevel(price=4172.1, size=90, side="ASK")],
            source="DATABENTO",
        ))
        assert coord._passes_orderflow_filter(buy_setup, ms) is False

        # Endpoints return live orderflow snapshot cleanly
        client = TestClient(app)
        r1 = client.get("/api/orderflow/snapshot")
        assert r1.status_code == 200
        assert "granularity" in r1.json()

        r2 = client.get("/api/terminal/snapshot")
        assert r2.status_code == 200
        assert "orderflow" in r2.json()
    finally:
        coord.orderflow_engine.set_feed_status("none", False, "No L2 orderflow provider configured")
        coord.orderflow_engine.volume_profile.reset()
        coord.orderflow_engine.dom_tracker._latest = None
        coord.orderflow_engine.dom_tracker._wall_first_seen.clear()
        coord.orderflow_engine._last_dom_ts = None
        coord.orderflow_engine._last_trade_ts = None
        coord.orderflow_engine.latest_gc_price = None


def test_orderflow_panel_ui_throttled_and_zero_emojis():
    panel_src = (PROJECT_ROOT / "components" / "terminal" / "OrderFlowPanel.tsx").read_text(encoding="utf-8")
    assert "requestAnimationFrame" in panel_src
    assert "tabular-nums" in panel_src
    assert "L2_DEPTH_AND_TRADES" in panel_src
    assert "CME COMEX GC Order Flow Offline" in panel_src
    assert "CME_LIVE" in panel_src
    assert "CME_REPLAY" in panel_src
    assert "PROXY_SANDBOX" in panel_src
    assert "databento_replay" in panel_src
    assert "paxg_sandbox" in panel_src

    tv_src = (PROJECT_ROOT / "components" / "terminal" / "TradingViewTerminal.tsx").read_text(encoding="utf-8")
    assert "orderFlowSnapshot?.tradeable" in tv_src
    cockpit_src = (PROJECT_ROOT / "components" / "terminal" / "CockpitTerminal.tsx").read_text(encoding="utf-8")
    assert "isTradeableCmeLive" in cockpit_src


def test_databento_record_classification_and_flat_mbp10_fields():
    class SymbolMappingMsg:
        instrument_id = 12345
        stype_out_symbol = "GCG7"

    class SystemMsg:
        msg = "Heartbeat"

    class ErrorMsg:
        err = "Entitlement expired"

    assert classify_databento_record(SymbolMappingMsg()) == "SYMBOL_MAPPING"
    assert classify_databento_record(SystemMsg()) == "SYSTEM"
    assert classify_databento_record(ErrorMsg()) == "ERROR"
    assert classify_databento_record({"rtype": 0x16}) == "SYMBOL_MAPPING"
    assert classify_databento_record({"rtype": 0x0A, "bid_px_00": 4172_000_000_000}) == "DATA"

    # Flat MBP-10 fields (DBNStore Python style) with book add action "A" (not a trade!)
    flat_record = SimpleNamespace(
        ts_event=1796047200_000_000_000,
        action="A",
        side="B",
        price=4172_000_000_000,
        size=30,
        bid_px_00=4172_000_000_000,
        bid_sz_00=30,
        ask_px_00=4172_100_000_000,
        ask_sz_00=15,
        bid_px_01=4171_900_000_000,
        bid_sz_01=45,
        ask_px_01=4172_200_000_000,
        ask_sz_01=22,
    )
    dom_snap, trade_print = parse_databento_mbp10_record(flat_record, symbol="GC.n.0")
    assert dom_snap is not None
    assert dom_snap.best_bid == pytest.approx(4172.00)
    assert dom_snap.best_ask == pytest.approx(4172.10)
    assert len(dom_snap.bids) == 2
    assert dom_snap.bids[1].size == 45
    assert trade_print is None  # book update must NOT be mistaken for an aggressor trade


def test_tradovate_strict_sockjs_handshake_and_rejection():
    class _FakeSockJS:
        def __init__(self, incoming):
            self.incoming = list(incoming)
            self.sent = []

        async def send(self, msg):
            self.sent.append(msg)

        async def recv(self):
            if not self.incoming:
                await asyncio.sleep(0.05)
                raise asyncio.TimeoutError()
            return self.incoming.pop(0)

    assert parse_sockjs_frame("o") == ("open", [])
    assert parse_sockjs_frame("h") == ("heartbeat", [])
    kind, payloads = parse_sockjs_frame('a["{\\"s\\":200,\\"i\\":0}"]')
    assert kind == "array" and payloads == [{"s": 200, "i": 0}]

    # 1. Valid SockJS open -> authorize (200) -> subscribeDOM/Quote (200) + buffered MD frame
    buffered_md = "a" + json.dumps([json.dumps({"e": "md", "d": {"doms": []}})])
    ws_ok = _FakeSockJS([
        "o",
        'a[{"s":200,"i":0,"d":{"userId":1}}]',
        buffered_md,
        'a[{"s":200,"i":1,"d":{"subscriptionId":11}},{"s":200,"i":2,"d":{"subscriptionId":12}}]',
    ])
    res = asyncio.run(perform_tradovate_md_handshake(ws_ok, "tok-xyz", "GCG7", timeout=1.0))
    assert res["acks"][1]["s"] == 200
    assert res["acks"][2]["s"] == 200
    assert res["buffered_frames"] == [buffered_md]
    assert ws_ok.sent[0] == "authorize\n0\n\ntok-xyz"
    assert "md/subscribeDOM\n1" in ws_ok.sent[1]
    assert "md/subscribeQuote\n2" in ws_ok.sent[2]

    # 2. Missing CME entitlement (s=403) on subscribeDOM must raise immediately
    ws_denied = _FakeSockJS([
        "o",
        'a[{"s":200,"i":0,"d":{}}]',
        'a[{"s":403,"i":1,"d":"Market data entitlement required"},{"s":200,"i":2,"d":{}}]',
    ])
    with pytest.raises(TradovateHandshakeError, match="s=403"):
        asyncio.run(perform_tradovate_md_handshake(ws_denied, "tok-xyz", "GCG7", timeout=1.0))

    # 3. Socket close frame during handshake must raise cleanly
    ws_closed = _FakeSockJS(["o", 'c[1008,"Unauthorized"]'])
    with pytest.raises(TradovateHandshakeError, match="closed"):
        asyncio.run(perform_tradovate_md_handshake(ws_closed, "tok-xyz", "GCG7", timeout=1.0))


def test_databento_replay_feed_and_non_tradeable_isolation(monkeypatch):
    monkeypatch.setattr(settings.orderflow, "enabled", True)
    monkeypatch.setattr(settings.orderflow, "replay_speed", 0.0)

    class SymbolMappingMsg:
        instrument_id = 99
        stype_out_symbol = "GCZ6"

    class SystemMsg:
        msg = "Replay start"

    base_ns = 1791986400_000_000_000  # Historical Oct 2026 timestamp

    def _mbp(offset_s: int, action: str = "A", side: str = "B", px: float = 0.0, size: int = 0):
        return {
            "rtype": 0x0A,
            "ts_event": base_ns + offset_s * 1_000_000_000,
            "action": action,
            "side": side,
            "price": int(round(px * 1_000_000_000)),
            "size": size,
            "levels": [
                {"bid_px": 4172_000_000_000, "bid_sz": 80, "ask_px": 4172_100_000_000, "ask_sz": 14},
                {"bid_px": 4171_900_000_000, "bid_sz": 35, "ask_px": 4172_200_000_000, "ask_sz": 20},
            ],
        }

    records = [
        SymbolMappingMsg(),
        SystemMsg(),
        _mbp(0),
        _mbp(4),  # establishes 4s persistent bid wall at 4172.0 (80ct >= 25ct, 4s >= 2s)
        _mbp(5, action="T", side="A", px=4172.0, size=25),  # aggressive SELL sweep
        _mbp(6, action="T", side="A", px=4171.9, size=25),  # +25ct = 50ct, <= 1t advance
        _mbp(8, action="T", side="B", px=4172.2, size=10),  # reversal >= 2 ticks -> BULLISH_ABSORPTION
    ]

    eng = OrderFlowEngine()
    replay = DatabentoReplayFeed(eng, records_factory=lambda: records, sleep_fn=lambda _: None, label="gc_oct_sample.dbn")
    stats = replay.run_once(paced=False)

    assert stats["symbol_mappings"] == 1
    assert stats["system_msgs"] == 1
    assert stats["data_records"] == 5
    assert stats["trades"] == 3
    assert stats["absorption_events"] == 1

    # Attempt to push today's spot price into replay engine must NOT fabricate an EFP basis
    eng.update_spot_price(4160.0)
    replay_snap = eng.get_snapshot()  # uses capture's own data clock when now=None
    assert replay_snap.data_source_class == DataSourceClass.CME_REPLAY
    assert replay_snap.tradeable is False
    assert replay_snap.connected is True
    assert replay_snap.replay_progress_pct == pytest.approx(100.0)
    assert replay_snap.basis.is_valid is False

    # Wall-clock callers (live trading loop) see historical replay as stale/not live
    wall_snap = eng.get_snapshot(now=datetime.now(timezone.utc))
    assert wall_snap.connected is False

    # Strategy refuses non-tradeable replay snapshots
    strat = OrderFlowConfluenceStrategy(of_engine=eng)
    t_hist = datetime.fromtimestamp(base_ns / 1_000_000_000.0 + 8.0, tz=timezone.utc)
    assert strat.evaluate(_market_state(t_hist, spot=4157.5)) is None

    # Fail-closed when replay file does not exist
    monkeypatch.setattr(settings.orderflow, "replay_file_path", "Z:/nonexistent/capture.dbn.zst")
    assert DatabentoReplayFeed(OrderFlowEngine()).start() is False


def test_paxg_sandbox_parser_and_non_tradeable_isolation(monkeypatch):
    t0 = datetime(2026, 11, 29, 15, 0, 0, tzinfo=timezone.utc)
    depth_msg = {
        "stream": "paxgusdt@depth10@100ms",
        "data": {
            "lastUpdateId": 1001,
            "bids": [["4160.04", "0.50"], ["4160.01", "0.40"]],
            "asks": [["4160.11", "0.35"], ["4160.19", "0.15"]],
        },
    }
    dom = parse_binance_depth_payload(depth_msg, symbol_label="PAXGUSDT", tick_size=0.10, size_scale=100.0, ts=t0)
    assert dom is not None
    # Floor-binned bids merge to 4160.0 (90 scaled units); ceil-binned asks merge to 4160.2 (50 units) -> uncrossed!
    assert dom.bids[0].price == pytest.approx(4160.00)
    assert dom.bids[0].size == 90
    assert dom.asks[0].price == pytest.approx(4160.20)
    assert dom.asks[0].size == 50

    sell_trade = parse_binance_agg_trade(
        {"stream": "paxgusdt@aggTrade", "data": {"e": "aggTrade", "p": "4160.00", "q": "0.45", "T": 1796050800000, "m": True}},
        size_scale=100.0,
    )
    buy_trade = parse_binance_agg_trade(
        {"stream": "paxgusdt@aggTrade", "data": {"e": "aggTrade", "p": "4160.20", "q": "0.12", "T": 1796050801000, "m": False}},
        size_scale=100.0,
    )
    assert sell_trade is not None and sell_trade.aggressor_side == AggressorSide.SELL and sell_trade.size == 45
    assert buy_trade is not None and buy_trade.aggressor_side == AggressorSide.BUY and buy_trade.size == 12

    eng = OrderFlowEngine()
    feed = PaxgProxySandboxFeed(eng)
    state = {"seen": False}
    feed.ingest_frame(depth_msg, state)
    eng.update_spot_price(4159.80, datetime.now(timezone.utc))
    snap = eng.get_snapshot()
    assert snap.provider == "paxg_sandbox"
    assert snap.data_source_class == DataSourceClass.PROXY_SANDBOX
    assert snap.connected is True
    assert snap.tradeable is False
    assert snap.basis.is_valid is True

    # Quiet market: an older trade (>30s ago) must NOT mark a live streaming DOM offline
    assert buy_trade is not None
    now_q = datetime.now(timezone.utc)
    eng.on_trade(buy_trade.model_copy(update={"timestamp": now_q - timedelta(seconds=45)}))
    eng.on_dom(dom.model_copy(update={"timestamp": now_q}))
    assert eng.is_l2_live(now=now_q + timedelta(seconds=1)) is True

    # Model 05 and Coordinator REQUIRE_ORDERFLOW must NEVER trade off PROXY_SANDBOX
    strat = OrderFlowConfluenceStrategy(of_engine=eng)
    assert strat.evaluate(_market_state(datetime.now(timezone.utc), spot=4159.80)) is None

    coord = TradingCoordinator()
    orig_provider = coord.orderflow_engine.provider
    try:
        coord.orderflow_engine.set_feed_status("paxg_sandbox", True, "Proxy test", futures_symbol="PAXGUSDT")
        coord.orderflow_engine.on_dom(dom.model_copy(update={"timestamp": datetime.now(timezone.utc)}))
        monkeypatch.setattr(settings.orderflow, "enabled", True)
        monkeypatch.setattr(settings.orderflow, "strategy_gate_mode", "REQUIRE_ORDERFLOW")
        buy_setup = CandidateSetup(
            strategy_id="XAU_TREND_PULLBACK",
            symbol="XAUUSD",
            side=OrderSide.BUY,
            entry=4159.80,
            stop_loss=4157.80,
            take_profit=4163.80,
            risk_reward=2.0,
            reason="Test proxy guard",
            timestamp=datetime.now(timezone.utc),
            expiry=datetime.now(timezone.utc) + timedelta(hours=1),
        )
        assert coord._passes_orderflow_filter(buy_setup, _market_state(datetime.now(timezone.utc), spot=4159.80)) is False
    finally:
        coord.orderflow_engine.reset_state()
        coord.orderflow_engine.set_feed_status(orig_provider, False, "No L2 orderflow provider configured")
