"""
XAU_SESSION_BREAKOUT Strategy.
Focuses on Asian Range expansion during London / New York high liquidity sessions.
"""

from datetime import timedelta
from typing import Optional
from config.settings import SessionName, OrderSide, MarketRegimeType
from data.models import MarketState, CandidateSetup
from strategy.base import BaseStrategy


class SessionBreakoutStrategy(BaseStrategy):
    def __init__(self):
        super().__init__(strategy_id="XAU_SESSION_BREAKOUT", name="XAUUSD Session Range Breakout")

    def evaluate(self, state: MarketState) -> Optional[CandidateSetup]:
        # Only active during London/NY Overlap with healthy spread
        if state.session != SessionName.LONDON_NY_OVERLAP and state.last_candle_open is not None:
            return None
        if state.spread_points > 32.0:
            return None

        # Requires valid Asian session extremes
        if not state.asian_range_high or not state.asian_range_low:
            return None

        price = state.current_price
        asian_range = state.asian_range_high - state.asian_range_low
        # Asian range must be reasonable (between $3.00 and $65.00 on $4,000+ Gold)
        if not (3.0 <= asian_range <= 65.0):
            return None

        atr = max(state.atr_14, 1.5)
        has_candle_ctx = state.last_candle_open is not None

        # Bullish Breakout above Asian High (only enter near breakout level, do not chase runaway moves)
        max_breakout_distance = min(1.0 * atr, 3.00)
        if price > state.asian_range_high and price <= (state.asian_range_high + max_breakout_distance) and state.regime != MarketRegimeType.TREND_DOWN:
            if has_candle_ctx and (price <= state.last_candle_open or state.rsi_14 > 78.0):
                return None
            sl_dist = round(min(max(1.60 * atr, 6.00), 12.00), 2)
            sl = round(max(state.asian_range_high - 0.80, price - sl_dist), 2)
            sl = round(min(sl, price - 5.50), 2)
            sl = round(max(sl, price - 12.00), 2)
            risk_dist = round(price - sl, 2)
            if risk_dist < 5.00 or risk_dist > 12.00:
                return None
            tp = round(price + (2.0 * risk_dist), 2)
            rr = round((tp - price) / risk_dist, 2)
            if rr < 1.8:
                return None

            return CandidateSetup(
                strategy_id=self.strategy_id,
                symbol=state.symbol,
                side=OrderSide.BUY,
                entry=price,
                stop_loss=sl,
                take_profit=tp,
                risk_reward=rr,
                reason=f"Bullish London/NY breakout above Asian High ({state.asian_range_high:.2f}). Session={state.session.value}",
                timestamp=state.timestamp,
                expiry=state.timestamp + timedelta(hours=1, minutes=30)
            )

        # Bearish Breakout below Asian Low (only enter near breakdown level, do not chase runaway moves)
        if price < state.asian_range_low and price >= (state.asian_range_low - max_breakout_distance) and state.regime != MarketRegimeType.TREND_UP:
            if has_candle_ctx and (price >= state.last_candle_open or state.rsi_14 < 22.0):
                return None
            sl_dist = round(min(max(1.60 * atr, 6.00), 12.00), 2)
            sl = round(min(state.asian_range_low + 0.80, price + sl_dist), 2)
            sl = round(max(sl, price + 5.50), 2)
            sl = round(min(sl, price + 12.00), 2)
            risk_dist = round(sl - price, 2)
            if risk_dist < 5.00 or risk_dist > 12.00:
                return None
            tp = round(price - (2.0 * risk_dist), 2)
            rr = round((price - tp) / risk_dist, 2)
            if rr < 1.8:
                return None

            return CandidateSetup(
                strategy_id=self.strategy_id,
                symbol=state.symbol,
                side=OrderSide.SELL,
                entry=price,
                stop_loss=sl,
                take_profit=tp,
                risk_reward=rr,
                reason=f"Bearish London/NY breakout below Asian Low ({state.asian_range_low:.2f}). Session={state.session.value}",
                timestamp=state.timestamp,
                expiry=state.timestamp + timedelta(hours=1, minutes=30)
            )

        return None
