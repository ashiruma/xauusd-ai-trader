"""Single source of truth for strategy, fusion, risk, sizing and execution profile identity."""

from dataclasses import dataclass
from typing import Any, List, Tuple

from strategy.base import BaseStrategy


@dataclass(frozen=True)
class EngineProfileDefinition:
    name: str
    strategy_ids: Tuple[str, ...]
    fusion_engine: str
    risk_evaluator: str
    position_sizer: str
    stop_management_config: str
    runtime_execution: str
    backtest_execution: str
    backtest_data_limitations: str


PROFILE_DEFINITIONS = {
    "OCT19_PROVEN": EngineProfileDefinition(
        name="OCT19_PROVEN",
        strategy_ids=("XAU_TREND_PULLBACK", "XAU_LIQUIDITY_SWEEP", "XAU_SESSION_BREAKOUT", "XAU_MEAN_REVERSION"),
        fusion_engine="legacy_oct19.signal_fusion.SignalFusionEngine",
        risk_evaluator="risk.risk_engine.RiskEngine.evaluate",
        position_sizer="risk.position_sizer.PositionSizer",
        stop_management_config="config.settings.RiskConfig",
        runtime_execution="PaperExecutionAdapter or MT5ExecutionAdapter selected by settings.trading_mode",
        backtest_execution="BacktestEngine simulated fills",
        backtest_data_limitations="M15 OHLCV; spread, slippage and commission are configured estimates",
    ),
    "CURRENT": EngineProfileDefinition(
        name="CURRENT",
        strategy_ids=("XAU_ORDERFLOW_ABSORPTION", "XAU_ICT_SMC_CONFLUENCE", "XAU_TREND_CONTINUATION_V2",
                      "XAU_LIQUIDITY_SWEEP", "XAU_TREND_PULLBACK", "XAU_SESSION_BREAKOUT", "XAU_MEAN_REVERSION"),
        fusion_engine="fusion.signal_fusion.SignalFusionEngine",
        risk_evaluator="risk.risk_engine.RiskEngine.evaluate",
        position_sizer="risk.position_sizer.PositionSizer",
        stop_management_config="config.settings.RiskConfig",
        runtime_execution="PaperExecutionAdapter or MT5ExecutionAdapter selected by settings.trading_mode",
        backtest_execution="BacktestEngine simulated fills",
        backtest_data_limitations="Order-flow strategy is present but inert without tradeable historical CME L2/tick data",
    ),
    "H1_MACRO_BREAKOUT": EngineProfileDefinition(
        name="H1_MACRO_BREAKOUT",
        strategy_ids=("XAU_H1_MACRO_BREAKOUT",),
        fusion_engine="fusion.signal_fusion.SignalFusionEngine",
        risk_evaluator="risk.risk_engine.RiskEngine.evaluate",
        position_sizer="risk.position_sizer.PositionSizer",
        stop_management_config="config.settings.RiskConfig",
        runtime_execution="PaperExecutionAdapter or MT5ExecutionAdapter selected by settings.trading_mode",
        backtest_execution="BacktestEngine simulated fills",
        backtest_data_limitations="H1/H4 context is reconstructed from historical candles",
    ),
}


def normalize_profile(name: str) -> str:
    profile = str(name or "OCT19_PROVEN").strip().upper()
    return profile if profile in PROFILE_DEFINITIONS else "CURRENT"


def get_profile_definition(name: str) -> EngineProfileDefinition:
    return PROFILE_DEFINITIONS[normalize_profile(name)]


def build_profile_components(name: str, orderflow_engine: Any = None) -> tuple[List[BaseStrategy], Any]:
    profile = normalize_profile(name)
    if profile == "OCT19_PROVEN":
        import legacy_oct19
        return legacy_oct19.build_strategies(), legacy_oct19.build_fusion_engine()
    if profile == "H1_MACRO_BREAKOUT":
        from strategy.h1_macro_breakout import H1MacroBreakoutStrategy
        from fusion.signal_fusion import SignalFusionEngine
        return [H1MacroBreakoutStrategy()], SignalFusionEngine()

    from strategy.orderflow_confluence import OrderFlowConfluenceStrategy
    from strategy.ict_smc_confluence import IctSmcConfluenceStrategy
    from strategy.trend_continuation_v2 import TrendContinuationV2Strategy
    from strategy.liquidity_sweep import LiquiditySweepStrategy
    from strategy.trend_pullback import TrendPullbackStrategy
    from strategy.session_breakout import SessionBreakoutStrategy
    from strategy.mean_reversion import MeanReversionStrategy
    from fusion.signal_fusion import SignalFusionEngine
    from orderflow.engine import OrderFlowEngine

    isolated_orderflow = orderflow_engine if orderflow_engine is not None else OrderFlowEngine()
    strategies = [
        OrderFlowConfluenceStrategy(isolated_orderflow),
        IctSmcConfluenceStrategy(),
        TrendContinuationV2Strategy(),
        LiquiditySweepStrategy(),
        TrendPullbackStrategy(),
        SessionBreakoutStrategy(),
        MeanReversionStrategy(),
    ]
    return strategies, SignalFusionEngine()


def evaluate_profile_risk(name: str, engine: Any, **kwargs: Any) -> Any:
    """All profiles use the same risk evaluator and strict position sizer."""
    from risk.risk_engine import RiskEngine
    get_profile_definition(name)
    return RiskEngine.evaluate(engine, **kwargs)


def render_profile_comparison() -> str:
    from config.settings import settings

    active = normalize_profile(getattr(settings, "engine_profile", "OCT19_PROVEN"))
    rows = []
    for name, definition in PROFILE_DEFINITIONS.items():
        selected = "YES" if name == active else "no"
        rows.append(
            f"| {name} | {selected} | {', '.join(definition.strategy_ids)} | {definition.fusion_engine} | "
            f"{definition.risk_evaluator} | {definition.position_sizer} | {definition.stop_management_config} | "
            f"{definition.runtime_execution} | {definition.backtest_execution} | {definition.backtest_data_limitations} |"
        )
    risk = settings.risk
    stop_keys = (
        "enable_immediate_positive_lock", "positive_lock_trigger_points", "positive_lock_points",
        "enable_break_even", "break_even_trigger_points", "break_even_lock_points",
        "enable_trailing_stop", "trailing_trigger_points", "trailing_distance_points",
        "enable_r_multiple_ratchet", "trailing_min_r_multiple",
    )
    stop_values = ", ".join(f"{key}={getattr(risk, key, None)}" for key in stop_keys)
    return "\n".join([
        "# Phase 1 Engine Configuration Comparison",
        "",
        f"Active configured profile: {active}. This report does not change the active profile or strategy parameters.",
        "",
        "| Profile | Active | Strategy selection | Signal fusion | Risk evaluation | Position sizing | Stop configuration | Runtime execution | Backtest execution | Backtest limitations |",
        "|---|---|---|---|---|---|---|---|---|---|",
        *rows,
        "",
        "## Shared risk and stop settings",
        "",
        "Runtime and backtest call the same RiskEngine.evaluate implementation and risk.position_sizer.PositionSizer.",
        f"Stop management reads shared RiskConfig values: {stop_values}.",
        "Runtime manages stops from broker ticks and position snapshots; the backtest observes candle OHLC. Intrabar ordering and slippage cannot be identical with OHLC-only data.",
        "The CURRENT order-flow strategy uses an isolated, disconnected order-flow engine in backtests. It cannot generate historical trades without replayable tradeable CME L2 and aggressor data.",
        "Runtime execution remains selected by settings.trading_mode; backtests always use simulated fills. No production profile was changed.",
        "",
    ])

