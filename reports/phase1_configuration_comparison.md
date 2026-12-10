# Phase 1 Engine Configuration Comparison

Active configured profile: OCT19_PROVEN. This report does not change the active profile or strategy parameters.

| Profile | Active | Strategy selection | Signal fusion | Risk evaluation | Position sizing | Stop configuration | Runtime execution | Backtest execution | Backtest limitations |
|---|---|---|---|---|---|---|---|---|---|
| OCT19_PROVEN | YES | XAU_TREND_PULLBACK, XAU_LIQUIDITY_SWEEP, XAU_SESSION_BREAKOUT, XAU_MEAN_REVERSION | legacy_oct19.signal_fusion.SignalFusionEngine | risk.risk_engine.RiskEngine.evaluate | risk.position_sizer.PositionSizer | config.settings.RiskConfig | PaperExecutionAdapter or MT5ExecutionAdapter selected by settings.trading_mode | BacktestEngine simulated fills | M15 OHLCV; spread, slippage and commission are configured estimates |
| CURRENT | no | XAU_ORDERFLOW_ABSORPTION, XAU_ICT_SMC_CONFLUENCE, XAU_TREND_CONTINUATION_V2, XAU_LIQUIDITY_SWEEP, XAU_TREND_PULLBACK, XAU_SESSION_BREAKOUT, XAU_MEAN_REVERSION | fusion.signal_fusion.SignalFusionEngine | risk.risk_engine.RiskEngine.evaluate | risk.position_sizer.PositionSizer | config.settings.RiskConfig | PaperExecutionAdapter or MT5ExecutionAdapter selected by settings.trading_mode | BacktestEngine simulated fills | Order-flow strategy is present but inert without tradeable historical CME L2/tick data |
| H1_MACRO_BREAKOUT | no | XAU_H1_MACRO_BREAKOUT | fusion.signal_fusion.SignalFusionEngine | risk.risk_engine.RiskEngine.evaluate | risk.position_sizer.PositionSizer | config.settings.RiskConfig | PaperExecutionAdapter or MT5ExecutionAdapter selected by settings.trading_mode | BacktestEngine simulated fills | H1/H4 context is reconstructed from historical candles |

## Shared risk and stop settings

Runtime and backtest call the same RiskEngine.evaluate implementation and risk.position_sizer.PositionSizer.
Stop management reads shared RiskConfig values: enable_immediate_positive_lock=True, positive_lock_trigger_points=40.0, positive_lock_points=15.0, enable_break_even=True, break_even_trigger_points=80.0, break_even_lock_points=25.0, enable_trailing_stop=True, trailing_trigger_points=150.0, trailing_distance_points=80.0, enable_r_multiple_ratchet=False, trailing_min_r_multiple=0.0.
Runtime manages stops from broker ticks and position snapshots; the backtest observes candle OHLC. Intrabar ordering and slippage cannot be identical with OHLC-only data.
The CURRENT order-flow strategy uses an isolated, disconnected order-flow engine in backtests. It cannot generate historical trades without replayable tradeable CME L2 and aggressor data.
Runtime execution remains selected by settings.trading_mode; backtests always use simulated fills. Daily realized loss, daily equity drawdown, daily entry lockout, and aggregate open risk are separate checks. Existing positions remain open under broker SL/TP when a daily threshold trips; optional daily emergency-stop escalation is disabled by default. No production profile was changed.
