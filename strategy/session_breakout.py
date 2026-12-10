"""
XAU_SESSION_BREAKOUT Strategy.
Focuses on Asian Range expansion during London / New York high liquidity sessions.
"""

from datetime import timedelta
from typing import Optional
from config.settings import SessionName, OrderSide, MarketRegimeType, settings
from data.models import MarketState, CandidateSetup
from strategy.base import BaseStrategy


class SessionBreakoutStrategy(BaseStrategy):
    def __init__(self):
        super().__init__(strategy_id="XAU_SESSION_BREAKOUT", name="XAUUSD Session Range Breakout")

    def evaluate(self, state: MarketState) -> Optional[CandidateSetup]:
        # Active during London, London/NY Overlap, and New York with healthy spread
        if state.session in (SessionName.ROLLOVER_CAUTION, SessionName.OFF_HOURS):
            return None
        if state.spread_points > 35.0:
            return None

        # Requires valid Asian session extremes
        if not state.asian_range_high or not state.asian_range_low:
            return None

        price = state.current_price
        asian_range = state.asian_range_high - state.asian_range_low
        # Asian range must be reasonable (between $2.50 and $65.00 on $4,000+ Gold)
        if not (2.5 <= asian_range <= 65.0):
            return None

        atr = max(state.atr_14, 1.5)
        atr_mult = float(getattr(settings.risk, "atr_stop_multiplier", 1.10) or 1.10)
        min_sl_usd = float(getattr(settings.risk, "min_structural_stop_dollars", 1.80) or 1.80)
        max_sl_usd = float(getattr(settings.risk, "max_structural_stop_dollars", 6.50) or 6.50)
        target_rr = float(getattr(settings.risk, "target_rr_multiple", 2.00) or 2.00)
        has_candle_ctx = state.last_candle_open is not None

        # Bullish Breakout above Asian High
        max_breakout_distance = min(1.2 * atr, max(4.00, 0.75 * max_sl_usd))
        if price > state.asian_range_high and price <= (state.asian_range_high + max_breakout_distance) and state.regime != MarketRegimeType.TREND_DOWN:
            if has_candle_ctx and (price <= (state.last_candle_open - 0.20 * atr) or state.rsi_14 > 80.0):
                return None
            sl_dist = round(min(max(atr_mult * atr, min_sl_usd), max_sl_usd), 2)
            sl = round(max(state.asian_range_high - 0.50, price - sl_dist), 2)
            sl = round(min(sl, price - min_sl_usd), 2)
            sl = round(max(sl, price - max_sl_usd), 2)
            risk_dist = round(price - sl, 2)
            if risk_dist < min_sl_usd or risk_dist > max_sl_usd:
                return None
            tp = round(price + (target_rr * risk_dist), 2)
            rr = round((tp - price) / risk_dist, 2)
            if rr < 1.3:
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

        # Bearish Breakout below Asian Low
        if price < state.asian_range_low and price >= (state.asian_range_low - max_breakout_distance) and state.regime != MarketRegimeType.TREND_UP:
            if has_candle_ctx and (price >= (state.last_candle_open + 0.20 * atr) or state.rsi_14 < 20.0):
                return None
            sl_dist = round(min(max(atr_mult * atr, min_sl_usd), max_sl_usd), 2)
            sl = round(min(state.asian_range_low + 0.50, price + sl_dist), 2)
            sl = round(max(sl, price + min_sl_usd), 2)
            sl = round(min(sl, price + max_sl_usd), 2)
            risk_dist = round(sl - price, 2)
            if risk_dist < min_sl_usd or risk_dist > max_sl_usd:
                return None
            tp = round(price - (target_rr * risk_dist), 2)
            rr = round((price - tp) / risk_dist, 2)
            if rr < 1.3:
                return None

            return CandidateSetup(
                strategy_id=self.strategy_id,
                symbol=state.symbol,
                side=OrderSide.SELL,
                entry=price,
                stop_loss=sl,
                take_profit=tp,
                risk_reward=rr,
                reason=f"Bearish London/NY breakdown below Asian Low ({state.asian_range_low:.2f}). Session={state.session.value}",
                timestamp=state.timestamp,
                expiry=state.timestamp + timedelta(hours=1, minutes=30)
            )

        return None
