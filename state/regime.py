"""
Deterministic Market Regime Classifier for XAUUSD.
Classifies market state into explainable regimes:
TREND_UP, TREND_DOWN, RANGE, HIGH_VOLATILITY, LOW_VOLATILITY, NEWS_EVENT, UNCERTAIN.
"""

from typing import Tuple, List
from config.settings import MarketRegimeType
from data.models import Candle


class MarketRegimeEngine:
    @staticmethod
    def classify_regime(
        current_price: float,
        ema_9: float,
        ema_21: float,
        ema_50: float,
        ema_200: float,
        atr_14: float,
        historical_atr_mean: float,
        rsi_14: float,
        is_news_active: bool = False
    ) -> Tuple[MarketRegimeType, str]:
        """
        Deterministic, rule-based regime classifier.
        Returns (MarketRegimeType, explanation_string).
        """
        # 1. News Event Priority
        if is_news_active:
            return (
                MarketRegimeType.NEWS_EVENT,
                "High-impact economic event window active; spreads and directional whipsaws elevated"
            )

        stacked_bull = (
            ema_9 > ema_21 > ema_50
            and (ema_50 >= ema_200 or current_price >= ema_200)
            and current_price >= (ema_21 - 0.35 * atr_14)
        )
        stacked_bear = (
            ema_9 < ema_21 < ema_50
            and (ema_50 <= ema_200 or current_price <= ema_200)
            and current_price <= (ema_21 + 0.35 * atr_14)
        )

        # 2. Extreme Volatility check (ATR expansion): preserve stacked directional trends up to 2.6x ATR
        if historical_atr_mean > 0:
            atr_ratio = atr_14 / historical_atr_mean
            max_trend_atr_ratio = 2.6 if (stacked_bull or stacked_bear) else 1.9
            if atr_ratio >= max_trend_atr_ratio:
                return (
                    MarketRegimeType.HIGH_VOLATILITY,
                    f"Volatility expansion detected (ATR ratio {atr_ratio:.2f} >= {max_trend_atr_ratio:.2f}x baseline)"
                )
            if atr_ratio <= 0.55:
                return (
                    MarketRegimeType.LOW_VOLATILITY,
                    f"Volatility compression detected (ATR ratio {atr_ratio:.2f} <= 0.55x baseline)"
                )

        # 3. Sideways Consolidation / Range Check (compressed EMA21/EMA50 separation, non-extreme RSI)
        ema_sep = abs(ema_21 - ema_50)
        safe_atr = max(atr_14, 0.01)
        if (
            not stacked_bull
            and not stacked_bear
            and ema_sep <= (0.35 * safe_atr)
            and abs(current_price - ema_50) <= (0.85 * safe_atr)
            and 30.0 <= rsi_14 <= 70.0
        ):
            return (
                MarketRegimeType.RANGE,
                f"Range-bound consolidation (EMA21-EMA50 sep ${ema_sep:.2f} <= 0.35 ATR, RSI={rsi_14:.1f})"
            )

        # 4. Deterministic Trend Checks
        # Bullish trend: Structure supported (EMA21 > EMA50) and Price in/above EMA50 pullback zone
        if ema_21 > ema_50:
            if current_price < (ema_50 - 0.85 * atr_14) or rsi_14 < 30.0:
                return (
                    MarketRegimeType.UNCERTAIN,
                    f"Bullish momentum broken: Price ({current_price:.1f}) below EMA50 ({ema_50:.1f}) or RSI ({rsi_14:.1f}) < 30.0"
                )
            bull_rsi_cap = 88.0 if stacked_bull else 82.0
            if rsi_14 > bull_rsi_cap:
                return (
                    MarketRegimeType.UNCERTAIN,
                    f"Bullish blow-off exhaustion: RSI ({rsi_14:.1f}) > {bull_rsi_cap:.1f}"
                )
            if current_price >= (ema_50 - (0.85 * atr_14)) and 30.0 <= rsi_14 <= bull_rsi_cap:
                return (
                    MarketRegimeType.TREND_UP,
                    f"Bullish trend confirmed: EMA21 ({ema_21:.1f}) > EMA50 ({ema_50:.1f}), RSI={rsi_14:.1f}"
                )

        # Bearish trend: Structure inverted (EMA21 < EMA50) and Price in/below EMA50 pullback zone
        if ema_21 < ema_50:
            if current_price > (ema_50 + 0.85 * atr_14) or rsi_14 > 70.0:
                return (
                    MarketRegimeType.UNCERTAIN,
                    f"Bearish momentum broken: Price ({current_price:.1f}) above EMA50 ({ema_50:.1f}) or RSI ({rsi_14:.1f}) > 70.0"
                )
            bear_rsi_floor = 12.0 if stacked_bear else 18.0
            if rsi_14 < bear_rsi_floor:
                return (
                    MarketRegimeType.UNCERTAIN,
                    f"Bearish blow-off exhaustion: RSI ({rsi_14:.1f}) < {bear_rsi_floor:.1f}"
                )
            if current_price <= (ema_50 + (0.85 * atr_14)) and bear_rsi_floor <= rsi_14 <= 70.0:
                return (
                    MarketRegimeType.TREND_DOWN,
                    f"Bearish trend confirmed: EMA21 ({ema_21:.1f}) < EMA50 ({ema_50:.1f}), RSI={rsi_14:.1f}"
                )

        # 5. Fallback Consolidation (only when EMA21 == EMA50 and RSI is non-extreme)
        if 30.0 <= rsi_14 <= 70.0:
            return (
                MarketRegimeType.RANGE,
                f"Consolidation or range-bound structure (RSI={rsi_14:.1f}, EMA sep={abs(ema_9 - ema_21) / max(current_price, 1.0) * 10000.0:.1f} bps)"
            )
        return (
            MarketRegimeType.UNCERTAIN,
            f"Unclassified extreme momentum state (RSI={rsi_14:.1f})"
        )
