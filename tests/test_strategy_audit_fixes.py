"""
Regression tests for strategy, regime, backtest causality, async conflict veto,
MT5 invalid-stops precheck, and H1MacroBreakoutStrategy daily lock hardening.
"""

from datetime import datetime, timedelta, timezone
import time
import types
import pytest

from config.settings import MarketRegimeType, OrderSide, SessionName, TradingMode, settings
from data.models import (
    AISignalDecision,
    Candle,
    CandidateSetup,
    MarketState,
    Order,
    OrderStatus,
    TimeFrame,
)
from backtest.engine import BacktestEngine
from state.regime import MarketRegimeEngine
from state.structure import MarketStructureAnalyzer
from strategy.liquidity_sweep import LiquiditySweepStrategy as CurrentLiquiditySweep
from legacy_oct19.liquidity_sweep import LiquiditySweepStrategy as LegacyLiquiditySweep
from strategy.h1_macro_breakout import H1MacroBreakoutStrategy
from service import TradingCoordinator
import execution.mt5_adapter as mt5_mod


def test_regime_classifier_identifies_true_range_and_never_routes_blowoffs_to_range():
    # 1. Compressed EMA21/EMA50 separation with normal RSI -> genuine RANGE
    reg_range, _ = MarketRegimeEngine.classify_regime(
        current_price=4100.5,
        ema_9=4100.3,
        ema_21=4100.8,
        ema_50=4100.0,
        ema_200=4095.0,
        atr_14=6.0,
        historical_atr_mean=6.0,
        rsi_14=51.0,
        is_news_active=False,
    )
    assert reg_range == MarketRegimeType.RANGE

    # 2. Extreme bullish blow-off (RSI 86 in uptrend) must NOT be misclassified as RANGE
    reg_bull_ext, _ = MarketRegimeEngine.classify_regime(
        current_price=4140.0,
        ema_9=4130.0,
        ema_21=4120.0,
        ema_50=4105.0,
        ema_200=4150.0,  # not stacked_bull so bull_rsi_cap = 82.0
        atr_14=6.0,
        historical_atr_mean=6.0,
        rsi_14=86.0,
        is_news_active=False,
    )
    assert reg_bull_ext == MarketRegimeType.UNCERTAIN

    # 3. Extreme bearish crash (RSI 14 in downtrend) must NOT be misclassified as RANGE
    reg_bear_ext, _ = MarketRegimeEngine.classify_regime(
        current_price=4060.0,
        ema_9=4070.0,
        ema_21=4080.0,
        ema_50=4095.0,
        ema_200=4050.0,  # not stacked_bear so bear_rsi_floor = 18.0
        atr_14=6.0,
        historical_atr_mean=6.0,
        rsi_14=14.0,
        is_news_active=False,
    )
    assert reg_bear_ext == MarketRegimeType.UNCERTAIN


def test_asian_session_range_excludes_london_0700_overlap():
    day = datetime(2026, 12, 8, 0, 0, tzinfo=timezone.utc)
    candles = [
        Candle(
            symbol="XAUUSD",
            timeframe=TimeFrame.M15,
            timestamp=day.replace(hour=3, minute=0),
            open=4100.0,
            high=4110.0,
            low=4095.0,
            close=4105.0,
            volume=100.0,
        ),
        Candle(
            symbol="XAUUSD",
            timeframe=TimeFrame.M15,
            timestamp=day.replace(hour=6, minute=45),
            open=4105.0,
            high=4112.0,
            low=4098.0,
            close=4108.0,
            volume=100.0,
        ),
        # 07:15 UTC is already LONDON session and must NOT widen Asian range
        Candle(
            symbol="XAUUSD",
            timeframe=TimeFrame.M15,
            timestamp=day.replace(hour=7, minute=15),
            open=4108.0,
            high=4135.0,
            low=4080.0,
            close=4130.0,
            volume=300.0,
        ),
    ]
    ah, al = MarketStructureAnalyzer.calculate_asian_session_range(
        candles, day.replace(hour=7, minute=30)
    )
    assert ah == pytest.approx(4112.0)
    assert al == pytest.approx(4095.0)


@pytest.mark.parametrize("strat_cls", [CurrentLiquiditySweep, LegacyLiquiditySweep])
def test_liquidity_sweep_requires_actual_level_touch(strat_cls):
    now = datetime(2026, 12, 8, 9, 0, tzinfo=timezone.utc)
    base_state = MarketState(
        timestamp=now,
        symbol="XAUUSD",
        current_price=4101.2,
        bid=4101.1,
        ask=4101.3,
        spread_points=20.0,
        atr_14=5.0,
        rsi_14=42.0,
        ema_9=4103.0,
        ema_21=4104.0,
        ema_50=4100.0,
        ema_200=4080.0,
        previous_day_low=4100.0,
        session=SessionName.LONDON,
        regime=MarketRegimeType.TREND_UP,
        trend_description="Test",
        last_candle_open=4101.0,
        last_candle_high=4102.0,
        last_candle_low=4100.8,  # Never touched or swept 4100.0
        last_candle_close=4101.2,
        open_positions_count=0,
    )
    strat = strat_cls()
    assert strat.evaluate(base_state) is None

    # Once candle actually touches/sweeps <= 4100.0 and reclaims, setup is valid
    swept_state = base_state.model_copy(update={"last_candle_low": 4099.7})
    setup = strat.evaluate(swept_state)
    assert setup is not None
    assert setup.side == OrderSide.BUY


def test_backtest_engine_prevents_over_open_hindsight_trailing_fills(monkeypatch):
    """
    A bar that spikes high and reverses to close near its low must NOT grant a
    next-bar stop exit above the next bar's open price.
    """
    monkeypatch.setattr(settings.risk, "enable_immediate_positive_lock", True)
    monkeypatch.setattr(settings.risk, "positive_lock_trigger_points", 40.0)
    monkeypatch.setattr(settings.risk, "positive_lock_points", 15.0)
    monkeypatch.setattr(settings.risk, "enable_trailing_stop", True)
    monkeypatch.setattr(settings.risk, "trailing_trigger_points", 150.0)
    monkeypatch.setattr(settings.risk, "trailing_distance_points", 80.0)

    engine = BacktestEngine(
        initial_balance=10000.0,
        spread_points=25.0,
        slippage_points=2.0,
        execution_latency_ms=0.0,
    )
    engine.risk_engine.set_emergency_stop(False, "test")

    t0 = datetime(2026, 11, 2, 0, 0, tzinfo=timezone.utc)
    candles = []
    # 65 quiet warmup bars around 4100
    for i in range(65):
        candles.append(
            Candle(
                symbol="XAUUSD",
                timeframe=TimeFrame.M15,
                timestamp=t0 + timedelta(minutes=15 * i),
                open=4100.0,
                high=4101.0,
                low=4099.0,
                close=4100.0,
                volume=100.0,
            )
        )

    # Inject a BUY position right before bar 65, then feed a spike-and-reverse bar
    # (high=4106.0, close=4099.0) followed by a gap-down bar (open=4098.0, low=4094.0)
    candles.append(
        Candle(
            symbol="XAUUSD",
            timeframe=TimeFrame.M15,
            timestamp=t0 + timedelta(minutes=15 * 65),
            open=4100.0,
            high=4106.0,
            low=4099.0,
            close=4099.0,
            volume=200.0,
        )
    )
    candles.append(
        Candle(
            symbol="XAUUSD",
            timeframe=TimeFrame.M15,
            timestamp=t0 + timedelta(minutes=15 * 66),
            open=4098.0,
            high=4098.5,
            low=4094.0,
            close=4094.5,
            volume=200.0,
        )
    )

    # Pre-seed a BUY position with entry=4100, sl=4095, tp=4110
    engine.active_positions = [
        {
            "ticket": 900001,
            "signal_id": "SIG_TEST",
            "strategy_id": "XAU_TREND_PULLBACK",
            "side": OrderSide.BUY,
            "lots": 0.01,
            "entry_price": 4100.0,
            "stop_loss": 4095.0,
            "take_profit": 4110.0,
            "initial_risk_pts": 500.0,
            "entry_time": candles[64].timestamp,
            "market_regime": MarketRegimeType.TREND_UP,
            "session": SessionName.LONDON,
        }
    ]
    # Disable strategy generation so only the seeded position is tested
    engine.strategies = []
    res = engine.run(candles)
    assert len(res["trades"]) == 1
    trade = res["trades"][0]
    # Because bar 65 closed at 4099 (below entry), trailing stop must NOT have ratcheted to 4105.20!
    assert trade.exit_price <= 4095.0
    assert trade.pnl < 0.0


def test_async_ai_callback_enforces_simultaneous_buy_sell_conflict_veto():
    coord = TradingCoordinator()
    now = datetime(2026, 12, 8, 10, 0, tzinfo=timezone.utc)
    ms = MarketState(
        timestamp=now,
        symbol="XAUUSD",
        current_price=4100.0,
        bid=4099.9,
        ask=4100.1,
        spread_points=20.0,
        atr_14=5.0,
        rsi_14=50.0,
        ema_9=4100.0,
        ema_21=4099.0,
        ema_50=4095.0,
        ema_200=4080.0,
        session=SessionName.LONDON,
        regime=MarketRegimeType.TREND_UP,
        trend_description="Test",
        open_positions_count=0,
    )
    coord.latest_market_state = ms

    buy_setup = CandidateSetup(
        strategy_id="XAU_LIQUIDITY_SWEEP",
        symbol="XAUUSD",
        side=OrderSide.BUY,
        entry=4100.0,
        stop_loss=4096.0,
        take_profit=4108.0,
        risk_reward=2.0,
        reason="Buy sweep",
        timestamp=now,
        expiry=now + timedelta(hours=1),
    )
    sell_setup = CandidateSetup(
        strategy_id="XAU_SESSION_BREAKOUT",
        symbol="XAUUSD",
        side=OrderSide.SELL,
        entry=4100.0,
        stop_loss=4104.0,
        take_profit=4092.0,
        risk_reward=2.0,
        reason="Sell breakout",
        timestamp=now,
        expiry=now + timedelta(hours=1),
    )
    ai_dec = AISignalDecision(
        decision=OrderSide.BUY,
        confidence=0.85,
        setup_valid=True,
        entry=4100.0,
        stop_loss=4096.0,
        take_profit=4108.0,
        risk_reward=2.0,
        market_regime=MarketRegimeType.TREND_UP,
        strategy_id="XAU_LIQUIDITY_SWEEP",
        reasons=["Approved"],
    )

    coord.on_ai_decision_returned(
        ai_dec,
        {
            "request_id": "REQ_CONFLICT",
            "submitted_at": time.time() - 0.1,
            "setup_entry": 4100.0,
            "candidate_setup": buy_setup,
            "candidate_setups": [buy_setup, sell_setup],
        },
    )
    assert coord.latest_fused_signal is not None
    assert coord.latest_fused_signal.is_valid is False
    assert coord.latest_fused_signal.side == OrderSide.NO_TRADE
    assert coord.latest_fused_signal.strategy_id == "CONFLICT"


def test_mt5_submit_order_precheck_blocks_invalid_stops_before_order_send(monkeypatch):
    send_calls = {"count": 0}
    stub_mt5 = types.SimpleNamespace(
        ORDER_TYPE_BUY=0,
        ORDER_TYPE_SELL=1,
        TRADE_ACTION_DEAL=1,
        ORDER_TIME_GTC=0,
        ORDER_FILLING_FOK=0,
        ORDER_FILLING_IOC=1,
        TRADE_RETCODE_DONE=10009,
        symbol_info_tick=lambda sym: types.SimpleNamespace(bid=4100.00, ask=4100.30, time=1700000000),
        symbol_info=lambda sym: types.SimpleNamespace(
            point=0.01,
            digits=2,
            trade_stops_level=50,  # 50 pts = $0.50 minimum stop distance from live bid/ask
            filling_mode=3,
        ),
        order_send=lambda req: (send_calls.__setitem__("count", send_calls["count"] + 1) or None),
        last_error=lambda: (0, ""),
    )
    monkeypatch.setattr(mt5_mod, "mt5", stub_mt5)
    monkeypatch.setattr(mt5_mod, "MT5_AVAILABLE", True)
    monkeypatch.setattr(mt5_mod, "_is_mock_mt5", lambda: False)
    monkeypatch.setattr(settings, "execution_enabled", True)
    monkeypatch.setattr(settings, "expected_account_mode", "DEMO")
    monkeypatch.setattr(settings, "trading_mode", TradingMode.PAPER)

    adapter = mt5_mod.MT5ExecutionAdapter()
    monkeypatch.setattr(adapter, "is_connected", lambda: True)
    monkeypatch.setattr(adapter, "is_trade_allowed", lambda: True)
    monkeypatch.setattr(adapter, "matches_configured_account", lambda: True)
    monkeypatch.setattr(adapter, "get_verified_account_mode", lambda: "DEMO")

    # BUY SL at 4099.80 is only $0.20 below live bid 4100.00 (< $0.50 trade_stops_level) -> must reject pre-send
    bad_order = Order(
        order_id="ORD_BAD_STOP",
        signal_id="SIG_BAD_STOP",
        strategy_id="XAU_LIQUIDITY_SWEEP",
        magic_number=108824,
        symbol="XAUUSD.m",
        side=OrderSide.BUY,
        lot_size=0.01,
        requested_price=4100.15,
        stop_loss=4099.80,
        take_profit=4105.00,
        created_at=datetime.now(timezone.utc),
    )
    res = adapter.submit_order(bad_order)
    assert res.status == OrderStatus.REJECTED
    assert "INVALID_STOPS_PRECHECK" in (res.error_message or "")
    assert send_calls["count"] == 0


def test_h1_macro_breakout_releases_daily_lock_on_stale_ai_discard(monkeypatch):
    monkeypatch.setattr(settings, "engine_profile", "H1_MACRO_BREAKOUT")
    coord = TradingCoordinator()
    h1_strat = coord.strategies[0]
    assert isinstance(h1_strat, H1MacroBreakoutStrategy)

    t0 = datetime(2026, 12, 8, 10, 0, tzinfo=timezone.utc)
    ms = MarketState(
        timestamp=t0,
        symbol="XAUUSD",
        current_price=4120.0,
        bid=4119.9,
        ask=4120.1,
        spread_points=20.0,
        atr_14=8.0,
        rsi_14=58.0,
        ema_9=4119.0,
        ema_21=4117.0,
        ema_50=4112.0,
        ema_200=4100.0,
        session=SessionName.LONDON,
        regime=MarketRegimeType.TREND_UP,
        trend_description="Bullish macro",
        h1_ema_20=4105.0,
        h1_ema_50=4090.0,
        h1_atr_14=20.0,
        h1_high_20=4119.0,
        h1_low_20=4080.0,
        h4_ema_10=4100.0,
        h4_ema_25=4085.0,
        prev_m15_close=4118.0,
        last_candle_close=4120.0,
        open_positions_count=0,
    )
    setup = h1_strat.evaluate(ms)
    assert setup is not None
    # Normally locked for the day
    assert h1_strat.evaluate(ms.model_copy(update={"timestamp": t0 + timedelta(minutes=15)})) is None

    # Simulate stale AI discard -> lock must be released so the breakout isn't lost for the entire UTC day
    coord.latest_market_state = ms.model_copy(update={"current_price": 4120.50})
    ai_dec = AISignalDecision(
        decision=OrderSide.BUY,
        confidence=0.85,
        setup_valid=True,
        entry=4120.0,
        stop_loss=setup.stop_loss,
        take_profit=setup.take_profit,
        risk_reward=2.5,
        market_regime=MarketRegimeType.TREND_UP,
        strategy_id="XAU_H1_MACRO_BREAKOUT",
        reasons=["Approved"],
    )
    coord.on_ai_decision_returned(
        ai_dec,
        {
            "request_id": "REQ_H1_STALE",
            "submitted_at": time.time() - 4.0,
            "setup_entry": 4120.0,
            "candidate_setup": setup,
            "candidate_setups": [setup],
        },
    )
    # Lock rolled back -> strategy can evaluate again on the same UTC day
    retry_setup = h1_strat.evaluate(ms.model_copy(update={"timestamp": t0 + timedelta(minutes=15)}))
    assert retry_setup is not None
