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
        if state.spread_points > 32.0:
            return None

        # Velocity check: never buy into an active downward impulse
        if state.m1_impulse_dollars <= -0.75:
            return None

        price = state.current_price
        atr = max(state.atr_14, 1.2)
        macro_bull_stack = (state.ema_21 > state.ema_50 >= state.ema_200) and (price > state.ema_21)
        macro_bear_stack = (state.ema_21 < state.ema_50 <= state.ema_200) and (price < state.ema_21)

        # Bullish Mean Reversion: Price reclaims support with RSI <= 36
        support_level = state.recent_swing_low or state.previous_day_low
        if not macro_bear_stack and support_level and 0.0 <= (price - support_level) <= (0.65 * atr) and state.rsi_14 <= 36.0:
            if state.last_candle_open is not None and price <= state.last_candle_open:
                return None
            sl_dist = min(max(0.9 * atr, 1.40), 2.20)
            sl = round(max(min(price, support_level) - 0.50, price - sl_dist), 2)
            sl = round(min(sl, price - 1.30), 2)
            sl = round(max(sl, price - 2.20), 2)
            risk_dist = round(price - sl, 2)
            if risk_dist <= 0 or risk_dist > 2.20:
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
                reason=f"Oversold range bounce at support ({support_level:.2f}) with RSI={state.rsi_14:.1f}",
                timestamp=state.timestamp,
                expiry=state.timestamp + timedelta(hours=1)
            )

        # Bearish Mean Reversion: Price rejects below resistance with RSI >= 64
        resistance_level = state.recent_swing_high or state.previous_day_high
        if not macro_bull_stack and resistance_level and 0.0 <= (resistance_level - price) <= (0.65 * atr) and state.rsi_14 >= 64.0:
            if state.last_candle_open is not None and price >= state.last_candle_open:
                return None
            sl_dist = min(max(0.9 * atr, 1.40), 2.20)
            sl = round(min(max(price, resistance_level) + 0.50, price + sl_dist), 2)
            sl = round(max(sl, price + 1.30), 2)
            sl = round(min(sl, price + 2.20), 2)
            risk_dist = round(sl - price, 2)
            if risk_dist <= 0 or risk_dist > 2.20:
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
                reason=f"Overbought range rejection at resistance ({resistance_level:.2f}) with RSI={state.rsi_14:.1f}",
                timestamp=state.timestamp,
                expiry=state.timestamp + timedelta(hours=1)
            )

        return None
