"""
XAU_TREND_PULLBACK Strategy.
Specialized for XAUUSD trend continuation after healthy pullbacks to key dynamic moving average zones.
"""

from datetime import timedelta
from typing import Optional
from config.settings import MarketRegimeType, OrderSide, SessionName
from data.models import MarketState, CandidateSetup
from strategy.base import BaseStrategy


class TrendPullbackStrategy(BaseStrategy):
    def __init__(self):
        super().__init__(strategy_id="XAU_TREND_PULLBACK", name="XAUUSD Trend Pullback")

    def evaluate(self, state: MarketState) -> Optional[CandidateSetup]:
        # Only trade in confirmed directional regimes
        if state.regime not in (MarketRegimeType.TREND_UP, MarketRegimeType.TREND_DOWN):
            return None
        if state.spread_points > 30.0:
            return None

        if state.last_candle_open is not None:
            if state.session not in (SessionName.LONDON_NY_OVERLAP, SessionName.NEW_YORK):
                return None
            if state.timestamp is not None:
                minute_of_day = state.timestamp.hour * 60 + state.timestamp.minute
                is_overlap_expansion = (750 <= minute_of_day <= 885)
                is_ny_continuation = (960 <= minute_of_day <= 1110)
                if not (is_overlap_expansion or is_ny_continuation):
                    return None

        price = state.current_price
        atr = max(state.atr_14, 1.5)

        # 1. Bullish Setup (TREND_UP)
        if state.regime == MarketRegimeType.TREND_UP:
            if state.last_candle_open is not None and state.last_candle_low is not None:
                if price <= state.last_candle_open or price < state.ema_9 or state.m1_impulse_dollars <= -1.50:
                    return None
                if state.last_candle_low > (state.ema_21 + 0.15 * atr) or price > (state.ema_21 + 0.35 * atr):
                    return None
            # Macro trend alignment: price and EMA50 must remain above EMA200
            if price < state.ema_200 or state.ema_50 < state.ema_200:
                return None

            # Price pulls back close to EMA21 or between EMA21 and EMA50
            pullback_zone_top = max(state.ema_21, state.ema_9) + (0.6 * atr)
            pullback_zone_bottom = state.ema_50 - (0.6 * atr)

            if pullback_zone_bottom <= price <= pullback_zone_top:
                # RSI not overbought, showing room to run (between 35 and 65)
                if 35.0 <= state.rsi_14 <= 65.0:
                    sl_dist = round(min(max(1.75 * atr, 6.00), 12.00), 2)
                    if state.recent_swing_low and 5.50 <= (price - state.recent_swing_low) <= 12.00:
                        sl = state.recent_swing_low - 0.35
                    else:
                        sl = price - sl_dist

                    sl = round(min(sl, price - 5.50), 2)
                    sl = round(max(sl, price - 12.00), 2)
                    risk_dist = round(price - sl, 2)
                    if risk_dist < 5.00 or risk_dist > 12.00:
                        return None

                    # Take Profit at 2.0x Risk (1:2.0 R:R minimum)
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
                        reason=f"Bullish pullback to EMA21 ({state.ema_21:.1f}) in TREND_UP. RSI={state.rsi_14:.1f}",
                        timestamp=state.timestamp,
                        expiry=state.timestamp + timedelta(hours=2)
                    )

        # 2. Bearish Setup (TREND_DOWN)
        elif state.regime == MarketRegimeType.TREND_DOWN:
            if state.last_candle_open is not None and state.last_candle_high is not None:
                if price >= state.last_candle_open or price > state.ema_9 or state.m1_impulse_dollars >= 1.50:
                    return None
                if state.last_candle_high < (state.ema_21 - 0.15 * atr) or price < (state.ema_21 - 0.35 * atr):
                    return None
            # Macro trend alignment: price and EMA50 must remain below EMA200
            if price > state.ema_200 or state.ema_50 > state.ema_200:
                return None

            # Price pulls back up to EMA21 or between EMA21 and EMA50
            pullback_zone_bottom = min(state.ema_21, state.ema_9) - (0.6 * atr)
            pullback_zone_top = state.ema_50 + (0.3 * atr)

            if pullback_zone_bottom <= price <= pullback_zone_top:
                # RSI not oversold (between 35 and 65)
                if 35.0 <= state.rsi_14 <= 65.0:
                    sl_dist = round(min(max(1.75 * atr, 6.00), 12.00), 2)
                    if state.recent_swing_high and 5.50 <= (state.recent_swing_high - price) <= 12.00:
                        sl = state.recent_swing_high + 0.35
                    else:
                        sl = price + sl_dist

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
                        reason=f"Bearish pullback to EMA21 ({state.ema_21:.1f}) in TREND_DOWN. RSI={state.rsi_14:.1f}",
                        timestamp=state.timestamp,
                        expiry=state.timestamp + timedelta(hours=2)
                    )

        return None
