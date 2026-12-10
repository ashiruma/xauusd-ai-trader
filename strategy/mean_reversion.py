"""
XAU_MEAN_REVERSION Strategy.
Exploits liquidity sweeps and range-bound overextension on XAUUSD.
"""

from datetime import timedelta
from typing import Optional
from config.settings import MarketRegimeType, OrderSide, SessionName, settings
from data.models import MarketState, CandidateSetup
from strategy.base import BaseStrategy


class MeanReversionStrategy(BaseStrategy):
    def __init__(self):
        super().__init__(strategy_id="XAU_MEAN_REVERSION", name="XAUUSD Range Liquidity Reversion")

    def evaluate(self, state: MarketState) -> Optional[CandidateSetup]:
        # Strictly range-bound mean reversion: never fade active trends, high-vol spikes, or news
        if state.regime != MarketRegimeType.RANGE:
            return None
        if state.session in (SessionName.ROLLOVER_CAUTION, SessionName.OFF_HOURS):
            return None
        if state.spread_points > 35.0:
            return None

        price = state.current_price
        atr = max(state.atr_14, 1.2)
        atr_mult = float(getattr(settings.risk, "atr_stop_multiplier", 1.10) or 1.10)
        min_sl_usd = float(getattr(settings.risk, "min_structural_stop_dollars", 1.80) or 1.80)
        max_sl_usd = float(getattr(settings.risk, "max_structural_stop_dollars", 6.50) or 6.50)
        target_rr = max(1.60, float(getattr(settings.risk, "target_rr_multiple", 2.00) or 2.00))
        macro_bull_stack = (state.ema_21 > state.ema_50 >= state.ema_200) and (price > state.ema_21)
        macro_bear_stack = (state.ema_21 < state.ema_50 <= state.ema_200) and (price < state.ema_21)

        # Bullish Mean Reversion: Price reclaims support with RSI <= 44
        support_level = state.recent_swing_low or state.previous_day_low or state.asian_range_low
        if not macro_bear_stack and support_level and 0.0 <= (price - support_level) <= (0.95 * atr) and state.rsi_14 <= 44.0:
            if state.last_candle_open is not None and price <= (state.last_candle_open - 0.20 * atr):
                return None
            sl_dist = round(min(max(atr_mult * atr, min_sl_usd), max_sl_usd), 2)
            sl = round(max(min(price, support_level) - 0.40, price - sl_dist), 2)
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
                reason=f"Oversold range bounce at support ({support_level:.2f}) with RSI={state.rsi_14:.1f}",
                timestamp=state.timestamp,
                expiry=state.timestamp + timedelta(hours=1)
            )

        # Bearish Mean Reversion: Price rejects below resistance with RSI >= 56
        resistance_level = state.recent_swing_high or state.previous_day_high or state.asian_range_high
        if not macro_bull_stack and resistance_level and 0.0 <= (resistance_level - price) <= (0.95 * atr) and state.rsi_14 >= 56.0:
            if state.last_candle_open is not None and price >= (state.last_candle_open + 0.20 * atr):
                return None
            sl_dist = round(min(max(atr_mult * atr, min_sl_usd), max_sl_usd), 2)
            sl = round(min(max(price, resistance_level) + 0.40, price + sl_dist), 2)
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
                reason=f"Overbought range rejection at resistance ({resistance_level:.2f}) with RSI={state.rsi_14:.1f}",
                timestamp=state.timestamp,
                expiry=state.timestamp + timedelta(hours=1)
            )

        return None
