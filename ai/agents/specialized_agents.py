"""
Specialized Sub-Analyst Agents for XAUUSD.
Implements focused, purpose-driven multi-agent architecture without needless bloat:
1. TrendStructureAnalyst
2. VolatilityMomentumAnalyst
3. TradeReviewer
"""

from typing import Dict, Any, List
from config.settings import settings
from data.models import MarketState, CandidateSetup, OrderSide, MarketRegimeType


class TrendStructureAnalyst:
    """Evaluates multi-timeframe trend stack, swings, and session structure."""
    def analyze(self, state: MarketState, setup: CandidateSetup) -> Dict[str, Any]:
        score = 0.5
        reasons = []

        # Check alignment with regime
        if setup.side == OrderSide.BUY:
            if state.regime == MarketRegimeType.TREND_UP:
                score += 0.35
                reasons.append("Aligned with confirmed bullish trend regime")
            elif state.regime == MarketRegimeType.RANGE:
                score += 0.15
                reasons.append("Trading long within range boundary")
            elif state.regime == MarketRegimeType.TREND_DOWN:
                score -= 0.35
                reasons.append("Counter-trend long against strong bearish regime")
        elif setup.side == OrderSide.SELL:
            if state.regime == MarketRegimeType.TREND_DOWN:
                score += 0.35
                reasons.append("Aligned with confirmed bearish trend regime")
            elif state.regime == MarketRegimeType.RANGE:
                score += 0.15
                reasons.append("Trading short within range boundary")
            elif state.regime == MarketRegimeType.TREND_UP:
                score -= 0.35
                reasons.append("Counter-trend short against strong bullish regime")

        # Check EMA structure
        if setup.side == OrderSide.BUY and state.current_price > state.ema_50:
            score += 0.1
            reasons.append("Price holds above EMA50")
        elif setup.side == OrderSide.SELL and state.current_price < state.ema_50:
            score += 0.1
            reasons.append("Price holds below EMA50")

        return {
            "agent": "TrendStructureAnalyst",
            "score": round(max(0.0, min(1.0, score)), 2),
            "reasons": reasons
        }


class VolatilityMomentumAnalyst:
    """Evaluates ATR expansion, RSI extremes, and momentum exhaustion."""
    def analyze(self, state: MarketState, setup: CandidateSetup) -> Dict[str, Any]:
        score = 0.5
        reasons = []

        # RSI conditions
        is_trend_cont = setup.strategy_id in ("XAU_TREND_PULLBACK", "XAU_TREND_CONTINUATION_V2")
        if setup.side == OrderSide.BUY:
            if 30.0 <= state.rsi_14 <= (78.0 if (is_trend_cont and state.regime == MarketRegimeType.TREND_UP) else 68.0):
                score += 0.25
                reasons.append(f"RSI in healthy bullish momentum zone ({state.rsi_14:.1f})")
            elif state.rsi_14 > 80.0:
                score -= 0.3
                reasons.append(f"RSI severely overbought ({state.rsi_14:.1f}), high risk of exhaustion")
            elif state.rsi_14 < 30.0:
                score += 0.15
                reasons.append(f"Oversold bounce potential (RSI {state.rsi_14:.1f})")
        elif setup.side == OrderSide.SELL:
            if (22.0 if (is_trend_cont and state.regime == MarketRegimeType.TREND_DOWN) else 32.0) <= state.rsi_14 <= 70.0:
                score += 0.25
                reasons.append(f"RSI in healthy bearish momentum zone ({state.rsi_14:.1f})")
            elif state.rsi_14 < 20.0:
                score -= 0.3
                reasons.append(f"RSI severely oversold ({state.rsi_14:.1f}), high risk of exhaustion")
            elif state.rsi_14 > 70.0:
                score += 0.15
                reasons.append(f"Overbought rejection potential (RSI {state.rsi_14:.1f})")

        # ATR condition
        if state.atr_14 < 1.0:
            score -= 0.15
            reasons.append(f"Gold ATR ({state.atr_14:.2f}) compressed below normal range")

        return {
            "agent": "VolatilityMomentumAnalyst",
            "score": round(max(0.0, min(1.0, score)), 2),
            "reasons": reasons
        }


class TradeReviewer:
    """Verifies setup geometry: entry, SL, TP, and Risk/Reward validity."""
    def review(self, setup: CandidateSetup) -> Dict[str, Any]:
        reasons = []
        is_viable = True

        min_rr = getattr(settings.risk, "min_risk_reward_ratio", 1.3)
        if setup.risk_reward < min_rr:
            is_viable = False
            reasons.append(f"Risk/reward {setup.risk_reward:.2f} is under institutional minimum {min_rr:.2f}")
        else:
            reasons.append(f"Risk/reward ratio {setup.risk_reward:.2f} satisfies criteria")

        # Stop distance check (higher-timeframe macro breakout uses H1 ATR stops up to h1_macro_max_stop_distance_points)
        stop_dist = abs(setup.entry - setup.stop_loss)
        if setup.strategy_id == "XAU_H1_MACRO_BREAKOUT":
            max_stop_usd = getattr(settings.risk, "h1_macro_max_stop_distance_points", 6000.0) * settings.contract.point_size
        else:
            max_stop_usd = 10.00
        if stop_dist < 0.15:
            is_viable = False
            reasons.append(f"Stop loss distance ${stop_dist:.2f} is dangerously tight for XAUUSD volatility")
        elif stop_dist > max_stop_usd:
            is_viable = False
            reasons.append(f"Stop loss distance ${stop_dist:.2f} is excessively wide for execution (max ${max_stop_usd:.2f})")
        else:
            reasons.append(f"Stop loss distance ${stop_dist:.2f} within normal gold volatility band")

        return {
            "agent": "TradeReviewer",
            "viable": is_viable,
            "score": 0.9 if is_viable else 0.2,
            "reasons": reasons
        }
