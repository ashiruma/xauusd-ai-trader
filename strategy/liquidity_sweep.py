"""
XAU_LIQUIDITY_SWEEP Strategy.
Institutional smart-money liquidity sweep strategy specialized for XAUUSD.
Detects stop-runs and false breakouts past key swing points, PDH/PDL, and Asian extremes,
capitalizing on rapid mean-reversion rejections with asymmetric R:R.
"""

from datetime import timedelta
from typing import Optional
from config.settings import OrderSide, MarketRegimeType, SessionName
from data.models import MarketState, CandidateSetup
from strategy.base import BaseStrategy


class LiquiditySweepStrategy(BaseStrategy):
    def __init__(self):
        super().__init__(strategy_id="XAU_LIQUIDITY_SWEEP", name="XAUUSD Liquidity Sweep Rejection")

    def evaluate(self, state: MarketState) -> Optional[CandidateSetup]:
        # Do not trade during high-impact news windows, illiquid hours, or wide spreads
        if state.regime == MarketRegimeType.NEWS_EVENT:
            return None
        if state.session in (SessionName.ROLLOVER_CAUTION, SessionName.OFF_HOURS, SessionName.ASIAN):
            return None
        if state.spread_points > 30.0:
            return None

        # Filter time windows: in London allow Asian extreme sweeps; in Overlap/NY allow golden window expansions
        if state.last_candle_open is not None and state.timestamp is not None:
            minute_of_day = state.timestamp.hour * 60 + state.timestamp.minute
            is_london_morning = (420 <= minute_of_day <= 690)  # 07:00 - 11:30 UTC
            is_overlap_expansion = (750 <= minute_of_day <= 885)  # 12:30 - 14:45 UTC
            is_ny_continuation = (960 <= minute_of_day <= 1110)  # 16:00 - 18:30 UTC
            if not (is_london_morning or is_overlap_expansion or is_ny_continuation):
                return None

        price = state.current_price
        atr = max(state.atr_14, 1.2)

        # -------------------------------------------------------------
        # 1. Bullish Liquidity Sweep (Swept Lows with Rapid Rejection)
        # -------------------------------------------------------------
        support_candidates = [
            ("SwingLow", state.recent_swing_low),
            ("PDL", state.previous_day_low),
            ("AsianLow", state.asian_range_low),
        ]

        if state.m1_impulse_dollars > -2.00:
            for label, support_level in support_candidates:
                if not support_level or state.regime == MarketRegimeType.TREND_DOWN:
                    continue
                if state.last_candle_open is not None and label == "SwingLow":
                    continue

                # Price swept low and reclaimed above support (0.0 <= dist <= 0.8 ATR)
                dist_from_support = price - support_level
                if 0.0 <= dist_from_support <= 0.8 * atr:
                    if state.last_candle_open is not None and state.last_candle_low is not None:
                        if state.session not in (SessionName.LONDON, SessionName.NEW_YORK, SessionName.LONDON_NY_OVERLAP):
                            continue
                        if state.last_candle_low > support_level:
                            continue
                        if price <= state.last_candle_open or (price - state.last_candle_low) < 0.35:
                            continue

                    # RSI confirming reversal or oversold recovery (RSI <= 46)
                    if state.rsi_14 <= 46.0:
                        sl_dist = round(min(max(1.60 * atr, 5.50), 12.00), 2)
                        sl = round(max(min(price, support_level) - 0.50, price - sl_dist), 2)
                        sl = round(min(sl, price - 5.00), 2)
                        sl = round(max(sl, price - 12.00), 2)
                        risk_dist = round(price - sl, 2)
                        if risk_dist < 5.00 or risk_dist > 12.00:
                            continue

                        tp = round(price + (2.0 * risk_dist), 2)
                        rr = round((tp - price) / risk_dist, 2)
                        if rr < 1.8:
                            continue

                        return CandidateSetup(
                            strategy_id=self.strategy_id,
                            symbol=state.symbol,
                            side=OrderSide.BUY,
                            entry=price,
                            stop_loss=sl,
                            take_profit=tp,
                            risk_reward=rr,
                            reason=f"Bullish liquidity sweep of {label} ({support_level:.2f}) with rejection bounce. RSI={state.rsi_14:.1f}",
                            timestamp=state.timestamp,
                            expiry=state.timestamp + timedelta(hours=2)
                        )

        # -------------------------------------------------------------
        # 2. Bearish Liquidity Sweep (Swept Highs with Rapid Rejection)
        # -------------------------------------------------------------
        resistance_candidates = [
            ("SwingHigh", state.recent_swing_high),
            ("PDH", state.previous_day_high),
            ("AsianHigh", state.asian_range_high),
        ]

        if state.m1_impulse_dollars < 2.00:
            for label, resistance_level in resistance_candidates:
                if not resistance_level or state.regime == MarketRegimeType.TREND_UP:
                    continue
                if state.last_candle_open is not None and label == "SwingHigh":
                    continue

                dist_from_resistance = resistance_level - price
                # Price swept high and reclaimed below resistance (0.0 <= dist <= 0.8 ATR)
                if 0.0 <= dist_from_resistance <= 0.8 * atr:
                    if state.last_candle_open is not None and state.last_candle_high is not None:
                        if state.session not in (SessionName.LONDON, SessionName.NEW_YORK, SessionName.LONDON_NY_OVERLAP):
                            continue
                        if state.last_candle_high < resistance_level:
                            continue
                        if price >= state.last_candle_open or (state.last_candle_high - price) < 0.35:
                            continue

                    # RSI confirming exhaustion (RSI >= 54)
                    if state.rsi_14 >= 54.0:
                        sl_dist = round(min(max(1.60 * atr, 5.50), 12.00), 2)
                        sl = round(min(max(price, resistance_level) + 0.50, price + sl_dist), 2)
                        sl = round(max(sl, price + 5.00), 2)
                        sl = round(min(sl, price + 12.00), 2)
                        risk_dist = round(sl - price, 2)
                        if risk_dist < 5.00 or risk_dist > 12.00:
                            continue

                        tp = round(price - (2.0 * risk_dist), 2)
                        rr = round((price - tp) / risk_dist, 2)
                        if rr < 1.8:
                            continue

                        return CandidateSetup(
                            strategy_id=self.strategy_id,
                            symbol=state.symbol,
                            side=OrderSide.SELL,
                            entry=price,
                            stop_loss=sl,
                            take_profit=tp,
                            risk_reward=rr,
                            reason=f"Bearish liquidity sweep of {label} ({resistance_level:.2f}) with rejection reversal. RSI={state.rsi_14:.1f}",
                            timestamp=state.timestamp,
                            expiry=state.timestamp + timedelta(hours=2)
                        )

        return None
