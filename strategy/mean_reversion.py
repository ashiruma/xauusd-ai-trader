"""
XAU_MEAN_REVERSION Strategy.
Exploits liquidity sweeps and range-bound overextension on XAUUSD.
"""

from datetime import timedelta
from typing import Optional
from config.settings import MarketRegimeType, OrderSide, SessionName
from data.models import MarketState, CandidateSetup
from strategy.base import BaseStrategy


class MeanReversionStrategy(BaseStrategy):
    def __init__(self):
        super().__init__(strategy_id="XAU_MEAN_REVERSION", name="XAUUSD Range Liquidity Reversion")

    def evaluate(self, state: MarketState) -> Optional[CandidateSetup]:
        # Strictly range-bound mean reversion: never fade active trends, high-vol spikes, news, or London/NY overlap
        if state.regime != MarketRegimeType.RANGE:
            return None
        if state.session in (SessionName.ROLLOVER_CAUTION, SessionName.OFF_HOURS, SessionName.LONDON_NY_OVERLAP):
            return None
        if state.spread_points > 30.0:
            return None

        # Velocity check: never buy into an active downward impulse (falling knife)
        if state.m1_impulse_dollars <= -0.75:
            return None

        price = state.current_price
        atr = max(state.atr_14, 1.2)

        # Bullish Mean Reversion: Price holds at/above support with RSI <= 38 and no active waterfall
        support_level = state.recent_swing_low or state.previous_day_low
        if (
            support_level
            and 0.0 <= (price - support_level) <= (0.8 * atr)
            and state.rsi_14 <= 38.0
            and state.m1_impulse_dollars > -0.75
        ):
            if state.last_candle_open is not None and state.last_candle_low is not None:
                if state.atr_14 > max(5.50, 0.0025 * price):
                    return None
                if state.ema_50 < state.ema_200 and price < state.ema_200:
                    return None
                if price <= state.last_candle_open or (price - state.last_candle_low) < 0.35:
                    return None
            sl_dist = min(max(1.0 * atr, 1.20), 2.00)
            sl = round(max(min(price, support_level) - sl_dist, price - 2.00), 2)
            risk_dist = round(price - sl, 2)
            if risk_dist <= 0 or risk_dist > 2.00:
                return None
            tp = round(price + (2.0 * risk_dist), 2)
            rr = round((tp - price) / risk_dist, 2)

            return CandidateSetup(
                strategy_id=self.strategy_id,
                symbol=state.symbol,
                side=OrderSide.BUY,
                entry=price,
                stop_loss=sl,
                take_profit=tp,
                risk_reward=rr,
                reason=f"Oversold bounce at support level ({support_level:.2f}) with RSI={state.rsi_14:.1f}",
                timestamp=state.timestamp,
                expiry=state.timestamp + timedelta(hours=1)
            )

        # Bearish Mean Reversion: Price holds at/below resistance with RSI >= 62 and no active vertical spike
        resistance_level = state.recent_swing_high or state.previous_day_high
        if (
            resistance_level
            and 0.0 <= (resistance_level - price) <= (0.8 * atr)
            and state.rsi_14 >= 62.0
            and state.m1_impulse_dollars < 2.00
        ):
            if state.last_candle_open is not None and state.last_candle_high is not None:
                if state.atr_14 > max(5.50, 0.0025 * price):
                    return None
                if state.ema_50 > state.ema_200 and price > state.ema_200:
                    return None
                if price >= state.last_candle_open or (state.last_candle_high - price) < 0.35:
                    return None
            sl_dist = min(max(1.0 * atr, 1.20), 2.00)
            sl = round(min(max(price, resistance_level) + sl_dist, price + 2.00), 2)
            risk_dist = round(sl - price, 2)
            if risk_dist <= 0 or risk_dist > 2.00:
                return None
            tp = round(price - (2.0 * risk_dist), 2)
            rr = round((price - tp) / risk_dist, 2)

            return CandidateSetup(
                strategy_id=self.strategy_id,
                symbol=state.symbol,
                side=OrderSide.SELL,
                entry=price,
                stop_loss=sl,
                take_profit=tp,
                risk_reward=rr,
                reason=f"Overbought rejection at resistance level ({resistance_level:.2f}) with RSI={state.rsi_14:.1f}",
                timestamp=state.timestamp,
                expiry=state.timestamp + timedelta(hours=1)
            )

        return None
