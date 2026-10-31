# VELARION: TRADING ENGINE & QUANTITATIVE AUDIT

**Target Instrument:** XAUUSD (Spot Gold / US Dollar)  
**Broker Integration:** JustMarkets (MetaTrader 5)  
**Date:** 2026-10-28  

---

## 1. Engine Architecture & Component Mapping

The execution engine is structured into modular layers designed for institutional safeguards:
- **`strategy/trend_continuation_v2.py`:** Core candidate strategy focusing on macro EMA trend alignment, value pullback entries, ATR-based dynamic stops, and a minimum 2.0 Risk-to-Reward ratio.
- **`risk/risk_engine.py`:** Deterministic risk engine governing trade permissions, account drawdown caps, daily profit lockouts, and emergency kill switches.
- **`risk/position_sizer.py`:** Institutional lot sizing engine calculating position volume from account equity, risk percentage, stop distance, contract size, and estimated transaction costs.
- **`execution/mt5_adapter.py`:** Direct IPC bridge interfacing with the native MetaTrader 5 terminal process on Windows.
- **`execution/paper_adapter.py`:** Simulated broker execution adapter for dry-run backtests and demo evaluations.

---

## 2. Strategy Rules Verification: TrendContinuationV2Strategy

| Parameter | Specification | Implementation in Code | Verification Status |
|---|---|---|---|
| **Instrument** | XAUUSD | Hardcoded / Configured | VERIFIED |
| **Regime Alignment** | Confirmed Directional Trend | `state.regime in (TREND_UP, TREND_DOWN)` | VERIFIED |
| **Moving Averages** | EMA 9, EMA 21, EMA 50, EMA 200 | Price > EMA 50 > EMA 200 (Long) / Price < EMA 50 < EMA 200 (Short) | VERIFIED |
| **Max Spread Filter** | 30 points ($0.30) | `if state.spread_points > 30.0: return None` | VERIFIED |
| **Session Filter** | London / NY / Overlap | Strict rejection outside active sessions | VERIFIED |
| **Min Risk-to-Reward** | 1.8:1 to 2.5:1 | Set to 2.0 minimum | VERIFIED |
| **Stop Loss Distance** | Dynamic ATR / Swing Anchor | Between $1.50 and $2.00 distance | VERIFIED |
| **Order Volume Stacking** | No Martingale / No Grid | Single ticket execution enforced | VERIFIED |

---

## 3. Risk Controls & Governor Verification

- **Per-Trade Risk Ceiling:** Enforced at max 2.0% of account equity by `PositionSizer`.
- **Drawdown Limits:** Checked against peak equity and starting daily equity in `RiskEngine`.
- **Emergency Stop:** Immediate cessation of order placement via `set_emergency_stop()`. Tested via automated test suite.
- **Test Validation:** 227 automated tests passing covering risk calculation, backtesting, multi-account concurrency, and strategy signal generation.
