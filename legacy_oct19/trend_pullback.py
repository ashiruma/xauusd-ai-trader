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
        # Only trade in confirmed directional regimes with healthy spread
        if state.regime not in (MarketRegimeType.TREND_UP, MarketRegimeType.TREND_DOWN):
            return None
        if state.spread_points > 32.0:
            return None

        has_candle_ctx = state.last_candle_open is not None
        if has_candle_ctx:
            # Active intraday scalping across London, London/NY Overlap, and New York
            if state.session not in (SessionName.LONDON, SessionName.LONDON_NY_OVERLAP, SessionName.NEW_YORK):
                return None

        price = state.current_price
        atr = max(state.atr_14, 1.5)

        # 1. Bullish Setup (TREND_UP)
        if state.regime == MarketRegimeType.TREND_UP:
            if price < state.ema_200 or state.ema_50 < state.ema_200:
                return None

            if has_candle_ctx:
                # Require directional bullish confirmation (never buy a red falling-knife candle)
                if price <= state.last_candle_open or price < (state.ema_9 - 0.15 * atr) or state.m1_impulse_dollars <= -1.80:
                    return None

            pullback_zone_top = max(state.ema_21, state.ema_9) + (0.55 * atr)
            pullback_zone_bottom = state.ema_50 - (0.50 * atr)

            is_value_pullback = (pullback_zone_bottom <= price <= pullback_zone_top) and (35.0 <= state.rsi_14 <= 68.0)
            is_ema9_flag = (
                has_candle_ctx
                and state.ema_9 > state.ema_21 > state.ema_50
                and state.last_candle_low is not None
                and state.last_candle_low <= (state.ema_9 + 0.45 * atr)
                and state.ema_21 <= price <= (state.ema_9 + 0.55 * atr)
                and 38.0 <= state.rsi_14 <= 76.0
            )

            if is_value_pullback or is_ema9_flag:
                sl_dist = round(min(max(0.85 * atr, 1.50), 3.00), 2)
                if state.recent_swing_low and 1.20 <= (price - state.recent_swing_low) <= 3.20:
                    sl = state.recent_swing_low - 0.20
                elif has_candle_ctx and state.last_candle_low is not None and 1.20 <= (price - state.last_candle_low) <= 3.20:
                    sl = state.last_candle_low - 0.25
                else:
                    sl = price - sl_dist

                sl = round(min(sl, price - 1.40), 2)
                sl = round(max(sl, price - 3.50), 2)
                risk_dist = round(price - sl, 2)
                if risk_dist < 1.20 or risk_dist > 3.50:
                    return None

                tp = round(price + (1.85 * risk_dist), 2)
                rr = round((tp - price) / risk_dist, 2)
                if rr < 1.7:
                    return None

                return CandidateSetup(
                    strategy_id=self.strategy_id,
                    symbol=state.symbol,
                    side=OrderSide.BUY,
                    entry=price,
                    stop_loss=sl,
                    take_profit=tp,
                    risk_reward=rr,
                    reason=f"Bullish trend pullback to EMA9/21 ({state.ema_9:.1f}/{state.ema_21:.1f}) in TREND_UP. RSI={state.rsi_14:.1f}",
                    timestamp=state.timestamp,
                    expiry=state.timestamp + timedelta(hours=2)
                )

        # 2. Bearish Setup (TREND_DOWN)
        elif state.regime == MarketRegimeType.TREND_DOWN:
            if price > state.ema_200 or state.ema_50 > state.ema_200:
                return None

            if has_candle_ctx:
                if price >= state.last_candle_open or price > (state.ema_9 + 0.15 * atr) or state.m1_impulse_dollars >= 1.80:
                    return None

            pullback_zone_bottom = min(state.ema_21, state.ema_9) - (0.55 * atr)
            pullback_zone_top = state.ema_50 + (0.35 * atr)

            is_value_pullback = (pullback_zone_bottom <= price <= pullback_zone_top) and (32.0 <= state.rsi_14 <= 65.0)
            is_ema9_flag = (
                has_candle_ctx
                and state.ema_9 < state.ema_21 < state.ema_50
                and state.last_candle_high is not None
                and state.last_candle_high >= (state.ema_9 - 0.45 * atr)
                and (state.ema_9 - 0.55 * atr) <= price <= state.ema_21
                and 24.0 <= state.rsi_14 <= 62.0
            )

            if is_value_pullback or is_ema9_flag:
                sl_dist = round(min(max(0.85 * atr, 1.50), 3.00), 2)
                if state.recent_swing_high and 1.20 <= (state.recent_swing_high - price) <= 3.20:
                    sl = state.recent_swing_high + 0.20
                elif has_candle_ctx and state.last_candle_high is not None and 1.20 <= (state.last_candle_high - price) <= 3.20:
                    sl = state.last_candle_high + 0.25
                else:
                    sl = price + sl_dist

                sl = round(max(sl, price + 1.40), 2)
                sl = round(min(sl, price + 3.50), 2)
                risk_dist = round(sl - price, 2)
                if risk_dist < 1.20 or risk_dist > 3.50:
                    return None

                tp = round(price - (1.85 * risk_dist), 2)
                rr = round((price - tp) / risk_dist, 2)
                if rr < 1.7:
                    return None

                return CandidateSetup(
                    strategy_id=self.strategy_id,
                    symbol=state.symbol,
                    side=OrderSide.SELL,
                    entry=price,
                    stop_loss=sl,
                    take_profit=tp,
                    risk_reward=rr,
                    reason=f"Bearish trend pullback to EMA9/21 ({state.ema_9:.1f}/{state.ema_21:.1f}) in TREND_DOWN. RSI={state.rsi_14:.1f}",
                    timestamp=state.timestamp,
                    expiry=state.timestamp + timedelta(hours=2)
                )

        return None
