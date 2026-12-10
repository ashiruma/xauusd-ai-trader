"""
XAU_TREND_PULLBACK Strategy.
Specialized for XAUUSD trend continuation after healthy pullbacks to key dynamic moving average zones.
"""

from datetime import timedelta
from typing import Optional
from config.settings import MarketRegimeType, OrderSide, SessionName, settings
from data.models import MarketState, CandidateSetup
from strategy.base import BaseStrategy


class TrendPullbackStrategy(BaseStrategy):
    def __init__(self):
        super().__init__(strategy_id="XAU_TREND_PULLBACK", name="XAUUSD Trend Pullback")

    def evaluate(self, state: MarketState) -> Optional[CandidateSetup]:
        # Only trade in confirmed directional regimes with healthy spread
        if state.regime not in (MarketRegimeType.TREND_UP, MarketRegimeType.TREND_DOWN):
            return None
        if state.spread_points > 35.0:
            return None

        # Exclude illiquid rollover and off-hours; trade active sessions
        if state.session in (SessionName.ROLLOVER_CAUTION, SessionName.OFF_HOURS):
            return None

        has_candle_ctx = state.last_candle_open is not None
        price = state.current_price
        atr = max(state.atr_14, 1.5)
        atr_mult = float(getattr(settings.risk, "atr_stop_multiplier", 1.10) or 1.10)
        min_sl_usd = float(getattr(settings.risk, "min_structural_stop_dollars", 1.80) or 1.80)
        max_sl_usd = float(getattr(settings.risk, "max_structural_stop_dollars", 6.50) or 6.50)
        target_rr = float(getattr(settings.risk, "target_rr_multiple", 2.00) or 2.00)

        # 1. Bullish Setup (TREND_UP)
        if state.regime == MarketRegimeType.TREND_UP:
            if has_candle_ctx:
                # Prevent buying during downward impulse dumps
                if state.m1_impulse_dollars <= -0.60:
                    return None
                # If prior bar was a heavy bear expansion, require price to reclaim above EMA9
                if (
                    state.last_candle_open is not None
                    and state.last_candle_close is not None
                    and (state.last_candle_open - state.last_candle_close) >= 1.50
                    and price <= state.ema_9
                ):
                    return None

            pullback_zone_top = max(state.ema_21, state.ema_9) + (0.65 * atr)
            pullback_zone_bottom = state.ema_50 - (0.65 * atr)

            is_value_pullback = (pullback_zone_bottom <= price <= pullback_zone_top) and (30.0 <= state.rsi_14 <= 76.0)
            is_ema9_flag = (
                has_candle_ctx
                and state.ema_9 > state.ema_21
                and state.last_candle_low is not None
                and state.last_candle_low <= (state.ema_9 + 0.50 * atr)
                and state.ema_21 <= price <= (state.ema_9 + 0.65 * atr)
                and 35.0 <= state.rsi_14 <= 78.0
            )

            if is_value_pullback or is_ema9_flag:
                sl_dist = round(min(max(atr_mult * atr, min_sl_usd), max_sl_usd), 2)
                if state.recent_swing_low and min_sl_usd <= (price - state.recent_swing_low) <= max_sl_usd:
                    sl = state.recent_swing_low - 0.25
                elif has_candle_ctx and state.last_candle_low is not None and min_sl_usd <= (price - state.last_candle_low) <= max_sl_usd:
                    sl = state.last_candle_low - 0.30
                else:
                    sl = price - sl_dist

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
                    reason=f"Bullish trend pullback to EMA9/21 ({state.ema_9:.1f}/{state.ema_21:.1f}) in TREND_UP. RSI={state.rsi_14:.1f}",
                    timestamp=state.timestamp,
                    expiry=state.timestamp + timedelta(hours=2)
                )

        # 2. Bearish Setup (TREND_DOWN)
        elif state.regime == MarketRegimeType.TREND_DOWN:
            if has_candle_ctx:
                # Prevent shorting upward momentum expansions
                if state.m1_impulse_dollars >= 0.60:
                    return None
                # If prior bar was a strong bull expansion, require price to reject below EMA9
                if (
                    state.last_candle_open is not None
                    and state.last_candle_close is not None
                    and (state.last_candle_close - state.last_candle_open) >= 1.50
                    and price >= state.ema_9
                ):
                    return None

            pullback_zone_bottom = min(state.ema_21, state.ema_9) - (0.65 * atr)
            pullback_zone_top = state.ema_50 + (0.65 * atr)

            is_value_pullback = (pullback_zone_bottom <= price <= pullback_zone_top) and (24.0 <= state.rsi_14 <= 70.0)
            is_ema9_flag = (
                has_candle_ctx
                and state.ema_9 < state.ema_21
                and state.last_candle_high is not None
                and state.last_candle_high >= (state.ema_9 - 0.50 * atr)
                and (state.ema_9 - 0.65 * atr) <= price <= state.ema_21
                and 22.0 <= state.rsi_14 <= 65.0
            )

            if is_value_pullback or is_ema9_flag:
                sl_dist = round(min(max(atr_mult * atr, min_sl_usd), max_sl_usd), 2)
                if state.recent_swing_high and min_sl_usd <= (state.recent_swing_high - price) <= max_sl_usd:
                    sl = state.recent_swing_high + 0.25
                elif has_candle_ctx and state.last_candle_high is not None and min_sl_usd <= (state.last_candle_high - price) <= max_sl_usd:
                    sl = state.last_candle_high + 0.30
                else:
                    sl = price + sl_dist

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
                    reason=f"Bearish trend pullback to EMA9/21 ({state.ema_9:.1f}/{state.ema_21:.1f}) in TREND_DOWN. RSI={state.rsi_14:.1f}",
                    timestamp=state.timestamp,
                    expiry=state.timestamp + timedelta(hours=2)
                )

        return None
