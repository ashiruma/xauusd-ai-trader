"""
XAU_LIQUIDITY_SWEEP Strategy.
Detects institutional liquidity sweeps outside key swing levels, PDH/PDL, and Asian range boundaries,
capitalizing on rapid mean-reversion rejections with asymmetric R:R.
"""

from datetime import timedelta
from typing import Optional
from config.settings import OrderSide, MarketRegimeType, SessionName, settings
from data.models import MarketState, CandidateSetup
from strategy.base import BaseStrategy


class LiquiditySweepStrategy(BaseStrategy):
    def __init__(self):
        super().__init__(strategy_id="XAU_LIQUIDITY_SWEEP", name="XAUUSD Liquidity Sweep Rejection")

    def evaluate(self, state: MarketState) -> Optional[CandidateSetup]:
        # Do not trade during high-impact news, disordered high-vol spikes, off-hours, or wide spreads
        if state.regime in (MarketRegimeType.NEWS_EVENT, MarketRegimeType.HIGH_VOLATILITY):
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
        target_rr = float(getattr(settings.risk, "target_rr_multiple", 2.00) or 2.00)
        macro_bull_stack = (state.ema_21 > state.ema_50 >= state.ema_200) and (price > state.ema_21)
        macro_bear_stack = (state.ema_21 < state.ema_50 <= state.ema_200) and (price < state.ema_21)

        # -------------------------------------------------------------
        # 1. Bullish Liquidity Sweep (Swept Lows with Confirmed Reclaim)
        # -------------------------------------------------------------
        support_candidates = [
            ("PDL", state.previous_day_low),
            ("AsianLow", state.asian_range_low),
            ("SwingLow", state.recent_swing_low),
        ]

        if not macro_bear_stack and state.regime != MarketRegimeType.TREND_DOWN and state.m1_impulse_dollars > -2.50:
            for label, support_level in support_candidates:
                if not support_level:
                    continue

                # Require actual reclaim above support (0.0 <= dist <= 0.95 ATR)
                dist_from_support = price - support_level
                if 0.0 <= dist_from_support <= 0.95 * atr:
                    if state.last_candle_open is not None and state.last_candle_low is not None:
                        # Candle must have actually touched or swept at/below the support level
                        if state.last_candle_low > support_level:
                            continue
                        if price <= (state.last_candle_open - 0.15 * atr):
                            continue

                    if state.rsi_14 <= 54.0:
                        sl_dist = round(min(max(atr_mult * atr, min_sl_usd), max_sl_usd), 2)
                        sl = round(max(min(price, support_level) - 0.35, price - sl_dist), 2)
                        sl = round(min(sl, price - min_sl_usd), 2)
                        sl = round(max(sl, price - max_sl_usd), 2)
                        risk_dist = round(price - sl, 2)
                        if risk_dist <= 0 or risk_dist > max_sl_usd:
                            continue

                        tp = round(price + (target_rr * risk_dist), 2)
                        rr = round((tp - price) / risk_dist, 2)
                        if rr < 1.3:
                            continue

                        return CandidateSetup(
                            strategy_id=self.strategy_id,
                            symbol=state.symbol,
                            side=OrderSide.BUY,
                            entry=price,
                            stop_loss=sl,
                            take_profit=tp,
                            risk_reward=rr,
                            reason=f"Bullish liquidity sweep of {label} ({support_level:.2f}) with confirmed reclaim. RSI={state.rsi_14:.1f}",
                            timestamp=state.timestamp,
                            expiry=state.timestamp + timedelta(hours=2)
                        )

        # -------------------------------------------------------------
        # 2. Bearish Liquidity Sweep (Swept Highs with Confirmed Reclaim)
        # -------------------------------------------------------------
        resistance_candidates = [
            ("PDH", state.previous_day_high),
            ("AsianHigh", state.asian_range_high),
            ("SwingHigh", state.recent_swing_high),
        ]

        if not macro_bull_stack and state.regime != MarketRegimeType.TREND_UP and state.m1_impulse_dollars < 2.50:
            for label, resistance_level in resistance_candidates:
                if not resistance_level:
                    continue

                # Require actual reclaim below resistance (0.0 <= dist <= 0.95 ATR)
                dist_from_resistance = resistance_level - price
                if 0.0 <= dist_from_resistance <= 0.95 * atr:
                    if state.last_candle_open is not None and state.last_candle_high is not None:
                        # Candle must have actually touched or swept at/above the resistance level
                        if state.last_candle_high < resistance_level:
                            continue
                        if price >= (state.last_candle_open + 0.15 * atr):
                            continue

                    if state.rsi_14 >= 46.0:
                        sl_dist = round(min(max(atr_mult * atr, min_sl_usd), max_sl_usd), 2)
                        sl = round(min(max(price, resistance_level) + 0.35, price + sl_dist), 2)
                        sl = round(max(sl, price + min_sl_usd), 2)
                        sl = round(min(sl, price + max_sl_usd), 2)
                        risk_dist = round(sl - price, 2)
                        if risk_dist <= 0 or risk_dist > max_sl_usd:
                            continue

                        tp = round(price - (target_rr * risk_dist), 2)
                        rr = round((price - tp) / risk_dist, 2)
                        if rr < 1.3:
                            continue

                        return CandidateSetup(
                            strategy_id=self.strategy_id,
                            symbol=state.symbol,
                            side=OrderSide.SELL,
                            entry=price,
                            stop_loss=sl,
                            take_profit=tp,
                            risk_reward=rr,
                            reason=f"Bearish liquidity sweep of {label} ({resistance_level:.2f}) with confirmed reclaim. RSI={state.rsi_14:.1f}",
                            timestamp=state.timestamp,
                            expiry=state.timestamp + timedelta(hours=2)
                        )

        return None
