"""
Tests for H1MacroBreakoutStrategy, H1/H4 MarketState resampling, and H1_MACRO_BREAKOUT engine profile.
"""

from datetime import datetime, timedelta, timezone
import pytest

from config.settings import MarketRegimeType, OrderSide, SessionName, settings
from data.feed import MarketDataEngine
from data.models import Candle, MarketState, TimeFrame
from state.market_state import MarketStateEngine
from strategy.h1_macro_breakout import H1MacroBreakoutStrategy
from service import TradingCoordinator


def _macro_state(
    ts: datetime,
    price: float = 4120.0,
    prev_close: float = 4118.0,
    h1_high: float = 4119.0,
    h1_low: float = 4080.0,
    h1_ema20: float = 4105.0,
    h1_ema50: float = 4090.0,
    h4_ema10: float = 4100.0,
    h4_ema25: float = 4085.0,
    h1_atr: float = 20.0,
    session: SessionName = SessionName.LONDON,
) -> MarketState:
    return MarketState(
        timestamp=ts,
        symbol="XAUUSD",
        current_price=price,
        bid=price - 0.13,
        ask=price + 0.13,
        spread_points=26.0,
        atr_14=8.0,
        rsi_14=58.0,
        ema_9=price - 1.0,
        ema_21=price - 3.0,
        ema_50=price - 8.0,
        ema_200=price - 20.0,
        session=session,
        regime=MarketRegimeType.TREND_UP,
        trend_description="Bullish macro",
        h1_ema_20=h1_ema20,
        h1_ema_50=h1_ema50,
        h1_atr_14=h1_atr,
        h1_high_20=h1_high,
        h1_low_20=h1_low,
        h4_ema_10=h4_ema10,
        h4_ema_25=h4_ema25,
        prev_m15_close=prev_close,
        open_positions_count=0,
    )


def test_h1_macro_breakout_emits_aligned_buy_and_respects_once_per_day():
    strat = H1MacroBreakoutStrategy()
    t0 = datetime(2026, 12, 8, 10, 0, tzinfo=timezone.utc)
    ms = _macro_state(t0)

    setup = strat.evaluate(ms)
    assert setup is not None
    assert setup.strategy_id == "XAU_H1_MACRO_BREAKOUT"
    assert setup.side == OrderSide.BUY
    assert setup.stop_loss == pytest.approx(4120.0 - 1.5 * 20.0)  # 4090.0
    assert setup.take_profit == pytest.approx(4120.0 + 2.5 * 30.0)  # 4195.0
    assert setup.risk_reward == pytest.approx(2.5)

    # Second call on the same UTC day must be suppressed (max 1 breakout/day)
    assert strat.evaluate(ms.model_copy(update={"timestamp": t0 + timedelta(hours=1)})) is None

    # Next UTC day resets
    t1 = t0 + timedelta(days=1)
    assert strat.evaluate(ms.model_copy(update={"timestamp": t1})) is not None


def test_h1_macro_breakout_rejects_counter_h4_trend_and_non_crossing():
    strat = H1MacroBreakoutStrategy()
    t0 = datetime(2026, 12, 8, 10, 0, tzinfo=timezone.utc)

    # H4 disagrees (h4_ema10 < h4_ema25) -> reject
    ms_counter = _macro_state(t0, h4_ema10=4080.0, h4_ema25=4095.0)
    assert strat.evaluate(ms_counter) is None

    # Already above h1_high_20 on previous bar (stale breakout, not fresh crossing) -> reject
    ms_stale = _macro_state(t0, price=4125.0, prev_close=4121.0, h1_high=4119.0)
    assert strat.evaluate(ms_stale) is None

    # Outside London/NY window (Asian 03:00 UTC) -> reject
    ms_asian = _macro_state(datetime(2026, 12, 8, 3, 0, tzinfo=timezone.utc), session=SessionName.ASIAN)
    assert strat.evaluate(ms_asian) is None


def test_h1_macro_breakout_emits_aligned_sell():
    strat = H1MacroBreakoutStrategy()
    t0 = datetime(2026, 12, 8, 14, 0, tzinfo=timezone.utc)
    ms = _macro_state(
        t0,
        price=4078.0,
        prev_close=4081.0,
        h1_high=4120.0,
        h1_low=4080.0,
        h1_ema20=4090.0,
        h1_ema50=4105.0,
        h4_ema10=4095.0,
        h4_ema25=4110.0,
        h1_atr=18.0,
        session=SessionName.LONDON_NY_OVERLAP,
    )
    setup = strat.evaluate(ms)
    assert setup is not None
    assert setup.side == OrderSide.SELL
    assert setup.stop_loss == pytest.approx(4078.0 + 27.0)
    assert setup.take_profit == pytest.approx(4078.0 - 67.5)
    assert setup.risk_reward == pytest.approx(2.5)


def test_market_state_resamples_strictly_closed_h1_and_h4_bars():
    feed = MarketDataEngine(symbol="XAUUSD", max_history_bars=600)
    se = MarketStateEngine(feed)
    t_start = datetime(2026, 11, 20, 0, 0, tzinfo=timezone.utc)
    # 500 M15 bars = 125 hours = 31+ H4 bars (enough to warm H1 EMA50 and H4 EMA25)
    for i in range(500):
        px = 4000.0 + i * 0.5
        feed.add_candle(
            Candle(
                symbol="XAUUSD",
                timeframe=TimeFrame.M15,
                timestamp=t_start + timedelta(minutes=15 * i),
                open=px - 0.5,
                high=px + 1.5,
                low=px - 1.5,
                close=px,
                volume=100.0,
            )
        )
    ms = se.build_current_state()
    assert ms.h1_ema_20 is not None
    assert ms.h1_ema_50 is not None
    assert ms.h1_ema_20 > ms.h1_ema_50
    assert ms.h1_atr_14 is not None and ms.h1_atr_14 > 0
    assert ms.h1_high_20 is not None and ms.h1_low_20 is not None
    assert ms.h4_ema_10 is not None and ms.h4_ema_25 is not None
    assert ms.h4_ema_10 > ms.h4_ema_25
    assert ms.prev_m15_close is not None


def test_h1_macro_breakout_engine_profile_loads_cleanly(monkeypatch):
    monkeypatch.setattr(settings, "engine_profile", "H1_MACRO_BREAKOUT")
    coord = TradingCoordinator()
    assert coord.use_h1_macro_profile is True
    assert coord.use_oct19_core is False
    assert [s.strategy_id for s in coord.strategies] == ["XAU_H1_MACRO_BREAKOUT"]
