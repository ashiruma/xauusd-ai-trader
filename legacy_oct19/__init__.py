"""
Oct 19 2026 proven trading core ("OCT19_PROVEN" engine profile).

This package is a verbatim restore (from commit 9ad3845) of the decision
pipeline that was running while the engine filled real JustMarkets orders
between 2026-10-02 and 2026-10-19 (broker tickets 833382302 .. 942221370,
recorded in data/xauusd_trader.db -> orders).

Only the signal/decision layer is restored:
    strategies -> signal fusion -> risk evaluation + position sizing.
All newer infrastructure (MT5 adapter locking, reconnect watchdog, bridge,
API, deal sync, workers) is kept from the current release.

Select it with ENGINE_PROFILE=OCT19_PROVEN (the default). Set
ENGINE_PROFILE=CURRENT to use the post-Oct-19 strategy stack instead.
"""

from typing import List

from strategy.base import BaseStrategy


def build_strategies() -> List[BaseStrategy]:
    """Strategy set and evaluation order used on Oct 19."""
    from legacy_oct19.trend_pullback import TrendPullbackStrategy
    from legacy_oct19.liquidity_sweep import LiquiditySweepStrategy
    from legacy_oct19.session_breakout import SessionBreakoutStrategy
    from legacy_oct19.mean_reversion import MeanReversionStrategy

    return [
        TrendPullbackStrategy(),
        LiquiditySweepStrategy(),
        SessionBreakoutStrategy(),
        MeanReversionStrategy(),
    ]


def build_fusion_engine():
    from legacy_oct19.signal_fusion import SignalFusionEngine

    return SignalFusionEngine()


def legacy_evaluate(engine, **kwargs):
    """
    Run the Oct 19 risk checks against the shared, live RiskEngine instance so
    emergency stop, daily P&L, drawdown and cooldown state stay in one place.
    """
    from legacy_oct19.risk_engine import LegacyRiskEngine

    return LegacyRiskEngine.evaluate(engine, **kwargs)
