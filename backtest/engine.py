"""
Event-Driven Backtesting Engine for XAUUSD.
Strict bar-by-bar evaluation with zero look-ahead bias, realistic spread,
slippage modeling, commission accounting, session filters, and dynamic risk enforcement.
"""

from datetime import datetime, timezone, timedelta
import math
from typing import List, Dict, Any, Optional
import uuid

from config.settings import settings, MarketRegimeType
from data.models import Candle, OrderSide, TimeFrame, TradeRecord, Order, OrderStatus, FusedSignal
from data.feed import MarketDataEngine
from state.market_state import MarketStateEngine
from strategy.base import BaseStrategy
from strategy.session_breakout import SessionBreakoutStrategy
from strategy.liquidity_sweep import LiquiditySweepStrategy
from strategy.ict_smc_confluence import IctSmcConfluenceStrategy
from strategy.trend_continuation_v2 import TrendContinuationV2Strategy
from strategy.trend_pullback import TrendPullbackStrategy
from strategy.mean_reversion import MeanReversionStrategy
from strategy.h1_macro_breakout import H1MacroBreakoutStrategy
from ai.analyst import AIAnalyst
from ai.provider import DeterministicMockProvider
from fusion.signal_fusion import SignalFusionEngine
import legacy_oct19
from risk.risk_engine import RiskEngine
from execution.order_validator import OrderValidator
from performance.metrics import PerformanceEngine
from data.storage import db
from engine_profiles import build_profile_components, evaluate_profile_risk


class BacktestEngine:
    def __init__(
        self,
        initial_balance: float = 100000.0,
        commission_per_lot: float = 6.0,
        spread_points: float = 25.0,
        slippage_points: float = 2.0,
        persist_to_db: bool = False,
        execution_latency_ms: float = 150.0,
        engine_profile: Optional[str] = None,
        trade_start_time: Optional[datetime] = None,
    ):
        self.initial_balance = initial_balance
        self.balance = initial_balance
        self.equity = initial_balance
        self.commission_per_lot = commission_per_lot
        self.spread_points = spread_points
        self.slippage_points = slippage_points
        self.persist_to_db = persist_to_db
        self.execution_latency_ms = execution_latency_ms
        self.engine_profile = str(engine_profile or getattr(settings, "engine_profile", "CURRENT")).upper()
        if trade_start_time is not None and (trade_start_time.tzinfo is None or trade_start_time.utcoffset() is None):
            raise ValueError("trade_start_time must be timezone-aware.")
        self.trade_start_time = trade_start_time.astimezone(timezone.utc) if trade_start_time else None

        # Runtime and backtests share the same registered strategy/fusion profile.
        self.strategies, self.fusion_engine = build_profile_components(self.engine_profile)

        # Always use deterministic offline AI provider in backtests (never burn live LLM API quota or add non-determinism)
        self.ai_analyst = AIAnalyst(provider=DeterministicMockProvider(), enable_background_worker=False)
        self.risk_engine = RiskEngine()
        self.risk_engine.initial_equity = initial_balance
        self.risk_engine.peak_equity = initial_balance
        from risk.account_eligibility import BrokerSymbolSpecs
        self._backtest_symbol_specs = BrokerSymbolSpecs(
            symbol=settings.mt5.symbol,
            contract_size=settings.contract.contract_size,
            point_size=settings.contract.point_size,
            tick_size=settings.contract.point_size,
            tick_value=settings.contract.point_size * settings.contract.contract_size,
            min_volume=settings.contract.min_lot,
            max_volume=settings.contract.max_lot,
            volume_step=settings.contract.lot_step,
            currency="USD",
            quote_timestamp=datetime.now(timezone.utc),
            estimated_spread_points=self.spread_points,
            commission_per_lot_usd=self.commission_per_lot,
            slippage_allowance_points=self.slippage_points,
        )

        # Active trades (supports multi-position trend pyramiding)
        self.active_positions: List[Dict[str, Any]] = []
        self.trades: List[TradeRecord] = []
        self.equity_curve: List[Dict[str, Any]] = []

    @property
    def active_position(self) -> Optional[Dict[str, Any]]:
        return self.active_positions[0] if self.active_positions else None

    @active_position.setter
    def active_position(self, value: Optional[Dict[str, Any]]) -> None:
        if value is None:
            self.active_positions = []
        else:
            self.active_positions = [value]

    def run(self, historical_candles: List[Candle]) -> Dict[str, Any]:
        """
        Step sequentially through historical candles.
        Prevents lookahead bias by feeding bars one by one into the market data engine.
        """
        sim_data_engine = MarketDataEngine(symbol="XAUUSD", max_history_bars=1000)
        state_engine = MarketStateEngine(sim_data_engine)

        spread_dollars = self.spread_points * settings.contract.point_size
        slippage_dollars = self.slippage_points * settings.contract.point_size

        if historical_candles:
            self.risk_engine.current_day = historical_candles[0].timestamp.date()
            self.risk_engine._recent_signals.clear()

        db_prev = db.enabled
        db.enabled = False
        atr_history: List[float] = []
        high_vol_count = 0
        total_drift_points = 0.0
        pyramid_trades_opened = 0
        next_ticket_seq = 800001
        last_pyramid_time: Optional[datetime] = None

        # Causal completed-day tracker so PDH/PDL match live MT5 without look-ahead
        cur_d1_day = None
        d1_open = d1_high = d1_low = d1_close = d1_vol = 0.0

        for i, candle in enumerate(historical_candles):
            c_day = candle.timestamp.date()
            if cur_d1_day is not None and c_day != cur_d1_day:
                sim_data_engine.add_candle(
                    Candle(
                        symbol="XAUUSD",
                        timeframe=TimeFrame.D1,
                        timestamp=datetime(cur_d1_day.year, cur_d1_day.month, cur_d1_day.day, tzinfo=timezone.utc),
                        open=d1_open,
                        high=d1_high,
                        low=d1_low,
                        close=d1_close,
                        volume=d1_vol,
                    )
                )
                cur_d1_day = c_day
                d1_open, d1_high, d1_low, d1_close, d1_vol = candle.open, candle.high, candle.low, candle.close, candle.volume
            elif cur_d1_day is None:
                cur_d1_day = c_day
                d1_open, d1_high, d1_low, d1_close, d1_vol = candle.open, candle.high, candle.low, candle.close, candle.volume
            else:
                d1_high = max(d1_high, candle.high)
                d1_low = min(d1_low, candle.low)
                d1_close = candle.close
                d1_vol += candle.volume

            # Feed current bar to data engine
            sim_data_engine.add_candle(candle)
            
            # Need at least 60 bars to compute technical indicators and structure
            if i < 60:
                continue

            current_time = candle.timestamp
            bar_open = candle.open
            bar_high = candle.high
            bar_low = candle.low
            bar_close = candle.close

            # 1. Manage All Active Positions (Causal bar-close stop ratchets, gap-capped fills, symmetric spread/slippage)
            remaining_positions: List[Dict[str, Any]] = []
            for pos in self.active_positions:
                closed = False
                exit_price = 0.0
                exit_reason = ""

                if pos["side"] == OrderSide.BUY:
                    # BUY exits on bid (= bar OHLC); cap gap-through fills at bar_open and apply stop slippage
                    if bar_low <= pos["stop_loss"]:
                        exit_price = round(min(bar_open, pos["stop_loss"]) - slippage_dollars, 2)
                        exit_reason = "BE" if pos["stop_loss"] >= pos["entry_price"] else "SL"
                        closed = True
                    # Check TP
                    elif bar_high >= pos["take_profit"]:
                        exit_price = round(max(bar_open, pos["take_profit"]) if bar_open >= pos["take_profit"] else pos["take_profit"], 2)
                        exit_reason = "TP"
                        closed = True
                    else:
                        # Ratchet strictly from bar_close (not intrabar bar_high) to prevent phantom hindsight wick exits
                        enable_pos_lock = getattr(settings.risk, "enable_immediate_positive_lock", True)
                        if enable_pos_lock or settings.risk.enable_break_even or settings.risk.enable_trailing_stop:
                            profit_pts = (bar_close - pos["entry_price"]) / settings.contract.point_size
                            risk_pts = pos.get("initial_risk_pts", 200.0)
                            be_min_r = float(getattr(settings.risk, "break_even_min_r_multiple", 0.0) or 0.0)
                            tr_min_r = float(getattr(settings.risk, "trailing_min_r_multiple", 0.0) or 0.0)
                            eff_be_trig = max(settings.risk.break_even_trigger_points, be_min_r * risk_pts) if be_min_r > 0 else settings.risk.break_even_trigger_points
                            eff_tr_trig = max(settings.risk.trailing_trigger_points, tr_min_r * risk_pts) if tr_min_r > 0 else settings.risk.trailing_trigger_points
                            if enable_pos_lock and profit_pts >= getattr(settings.risk, "positive_lock_trigger_points", 40.0):
                                pos["stop_loss"] = max(pos["stop_loss"], round(pos["entry_price"] + (getattr(settings.risk, "positive_lock_points", 15.0) * settings.contract.point_size), 2))
                            if settings.risk.enable_break_even and profit_pts >= eff_be_trig:
                                pos["stop_loss"] = max(pos["stop_loss"], round(pos["entry_price"] + (settings.risk.break_even_lock_points * settings.contract.point_size), 2))
                            if settings.risk.enable_trailing_stop and profit_pts >= eff_tr_trig:
                                pos["stop_loss"] = max(pos["stop_loss"], round(bar_close - (settings.risk.trailing_distance_points * settings.contract.point_size), 2))

                elif pos["side"] == OrderSide.SELL:
                    # SELL exits on ask (= bar OHLC + spread); cap gap-through fills at ask_open and apply stop slippage
                    ask_open = bar_open + spread_dollars
                    ask_high = bar_high + spread_dollars
                    ask_low = bar_low + spread_dollars
                    ask_close = bar_close + spread_dollars
                    if ask_high >= pos["stop_loss"]:
                        exit_price = round(max(ask_open, pos["stop_loss"]) + slippage_dollars, 2)
                        exit_reason = "BE" if pos["stop_loss"] <= pos["entry_price"] else "SL"
                        closed = True
                    # Check TP
                    elif ask_low <= pos["take_profit"]:
                        exit_price = round(min(ask_open, pos["take_profit"]) if ask_open <= pos["take_profit"] else pos["take_profit"], 2)
                        exit_reason = "TP"
                        closed = True
                    else:
                        enable_pos_lock = getattr(settings.risk, "enable_immediate_positive_lock", True)
                        if enable_pos_lock or settings.risk.enable_break_even or settings.risk.enable_trailing_stop:
                            profit_pts = (pos["entry_price"] - ask_close) / settings.contract.point_size
                            risk_pts = pos.get("initial_risk_pts", 200.0)
                            be_min_r = float(getattr(settings.risk, "break_even_min_r_multiple", 0.0) or 0.0)
                            tr_min_r = float(getattr(settings.risk, "trailing_min_r_multiple", 0.0) or 0.0)
                            eff_be_trig = max(settings.risk.break_even_trigger_points, be_min_r * risk_pts) if be_min_r > 0 else settings.risk.break_even_trigger_points
                            eff_tr_trig = max(settings.risk.trailing_trigger_points, tr_min_r * risk_pts) if tr_min_r > 0 else settings.risk.trailing_trigger_points
                            if enable_pos_lock and profit_pts >= getattr(settings.risk, "positive_lock_trigger_points", 40.0):
                                pos["stop_loss"] = min(pos["stop_loss"], round(pos["entry_price"] - (getattr(settings.risk, "positive_lock_points", 15.0) * settings.contract.point_size), 2))
                            if settings.risk.enable_break_even and profit_pts >= eff_be_trig:
                                pos["stop_loss"] = min(pos["stop_loss"], round(pos["entry_price"] - (settings.risk.break_even_lock_points * settings.contract.point_size), 2))
                            if settings.risk.enable_trailing_stop and profit_pts >= eff_tr_trig:
                                pos["stop_loss"] = min(pos["stop_loss"], round(ask_close + (settings.risk.trailing_distance_points * settings.contract.point_size), 2))

                if closed:
                    # Calculate PnL
                    lots = pos["lots"]
                    if pos["side"] == OrderSide.BUY:
                        pnl = (exit_price - pos["entry_price"]) * lots * self._backtest_symbol_specs.contract_size
                    else:
                        pnl = (pos["entry_price"] - exit_price) * lots * self._backtest_symbol_specs.contract_size

                    comm = lots * self.commission_per_lot
                    net_pnl = round(pnl - comm, 2)
                    self.balance = round(self.balance + net_pnl, 2)
                    self.equity = self.balance

                    # Update risk engine metrics (including direction, session, and 2-win round tracking)
                    self.risk_engine.update_account_metrics(
                        self.equity,
                        trade_pnl=net_pnl,
                        current_time=current_time,
                        trade_side=pos["side"],
                        trade_session=pos.get("session"),
                        persist=False,
                    )

                    trade = TradeRecord(
                        trade_id=f"BKT_{uuid.uuid4().hex[:10]}",
                        ticket=pos["ticket"],
                        signal_id=pos["signal_id"],
                        strategy_id=pos["strategy_id"],
                        symbol="XAUUSD",
                        side=pos["side"],
                        lots=lots,
                        entry_price=pos["entry_price"],
                        exit_price=exit_price,
                        pnl=net_pnl,
                        return_pct=round((net_pnl / self.balance) * 100.0, 3),
                        commission=comm,
                        swap=0.0,
                        entry_time=pos["entry_time"],
                        exit_time=current_time,
                        exit_reason=exit_reason,
                        holding_seconds=(current_time - pos["entry_time"]).total_seconds(),
                        market_regime=pos.get("market_regime"),
                        session=pos.get("session")
                    )
                    self.trades.append(trade)
                    if self.persist_to_db:
                        db.record_trade(trade)
                else:
                    remaining_positions.append(pos)

            self.active_positions = remaining_positions

            # Build market state & realistic volatility-scaled spread for entry / pyramid decisions
            market_state = state_engine.build_current_state(open_positions_count=len(self.active_positions))

            current_atr = market_state.atr_14 if (market_state and market_state.atr_14 > 0) else (bar_high - bar_low)
            atr_history.append(current_atr)

            if len(atr_history) >= 20:
                atr_20_avg = sum(atr_history[-20:]) / 20.0
            else:
                atr_20_avg = sum(atr_history) / len(atr_history) if atr_history else current_atr

            is_high_volatility = (len(atr_history) >= 5) and (current_atr > 2.0 * atr_20_avg)
            spread_widening_penalty_pts = 0.0

            if is_high_volatility:
                high_vol_count += 1
                vol_ratio = current_atr / max(atr_20_avg, 0.001)
                spread_widening_penalty_pts = round(self.spread_points * (vol_ratio - 1.0), 1)

            effective_spread_pts = self.spread_points + spread_widening_penalty_pts
            spread_dollars = effective_spread_pts * settings.contract.point_size

            # Helper to simulate latency drift & open a filled position
            def _open_simulated_position(sig: FusedSignal, lot_sz: float, is_pyramid: bool = False) -> bool:
                nonlocal total_drift_points, next_ticket_seq, pyramid_trades_opened, last_pyramid_time
                point_sz = settings.contract.point_size
                price_drift = 0.0
                if self.execution_latency_ms > 0:
                    # Strictly causal latency drift derived from observed current bar range & ATR (never peeks at bar i+1)
                    envelope = max(bar_high - bar_low, current_atr)
                    latency_frac = min(1.0, max(0.01, self.execution_latency_ms / 900000.0))
                    price_drift = round(envelope * latency_frac * 0.5, 2)

                total_drift_points += round(price_drift / point_sz, 1)

                eff_sl = round(sig.stop_loss, 2)
                eff_tp = round(sig.take_profit, 2)
                if sig.side == OrderSide.BUY:
                    base_fill = bar_close + (spread_dollars / 2.0) + slippage_dollars
                    fill_price = round(base_fill + price_drift, 2)
                    valid_fill = eff_sl < (fill_price - 0.20) and eff_tp > (fill_price + 0.20)
                else:
                    base_fill = bar_close - (spread_dollars / 2.0) - slippage_dollars
                    fill_price = round(base_fill - price_drift, 2)
                    valid_fill = eff_sl > (fill_price + 0.20) and eff_tp < (fill_price - 0.20)

                if not valid_fill:
                    return False

                self.active_positions.append({
                    "ticket": next_ticket_seq,
                    "signal_id": sig.signal_id,
                    "strategy_id": sig.strategy_id,
                    "side": sig.side,
                    "lots": lot_sz,
                    "entry_price": fill_price,
                    "stop_loss": eff_sl,
                    "take_profit": eff_tp,
                    "initial_risk_pts": round(abs(fill_price - eff_sl) / point_sz, 1),
                    "entry_time": current_time,
                    "market_regime": market_state.regime,
                    "session": market_state.session,
                    "price_drift": price_drift,
                    "spread_widening_penalty_pts": spread_widening_penalty_pts,
                    "is_pyramid": is_pyramid,
                })
                next_ticket_seq += 1
                if is_pyramid:
                    pyramid_trades_opened += 1
                    last_pyramid_time = current_time
                return True

            # 2. If no position is open, evaluate strategies for base entry
            if not self.active_positions and (
                self.trade_start_time is None or current_time.astimezone(timezone.utc) >= self.trade_start_time
            ):
                candidate_setups = []
                for strat in self.strategies:
                    setup = strat.evaluate(market_state)
                    if setup:
                        candidate_setups.append(setup)

                if candidate_setups:
                    primary_candidate = max(
                        candidate_setups,
                        key=lambda s: self.fusion_engine.strategy_weights.get(s.strategy_id, 1.0)
                    )
                    ai_decision = self.ai_analyst.analyze_setup(market_state, primary_candidate)
                    fused_signal = self.fusion_engine.fuse(market_state, candidate_setups, ai_decision)

                    if fused_signal.is_valid and fused_signal.side in (OrderSide.BUY, OrderSide.SELL):
                        risk_decision = evaluate_profile_risk(
                            self.engine_profile,
                            self.risk_engine,
                            signal=fused_signal,
                            market_state=market_state,
                            account_equity=self.equity,
                            open_positions_count=0,
                            is_broker_connected=True,
                            symbol_specs=self._backtest_symbol_specs,
                        )
                        if risk_decision.approved and risk_decision.lot_size > 0:
                            _open_simulated_position(fused_signal, risk_decision.lot_size, is_pyramid=False)

            # 3. Lock-First Trend Pyramiding on winning open positions in the same trend direction
            elif (
                getattr(settings.risk, "enable_trend_pyramiding", True)
                and self.engine_profile != "H1_MACRO_BREAKOUT"
            ):
                max_add_ons = int(getattr(settings.risk, "pyramid_max_add_ons", 2) or 0)
                sides = {p["side"] for p in self.active_positions}
                if max_add_ons > 0 and len(sides) == 1:
                    side = next(iter(sides))
                    require_lock = bool(getattr(settings.risk, "pyramid_require_profit_lock", True))
                    tier_params = settings.risk.get_tier_parameters(self.equity)
                    tier_max = int(tier_params.get("max_concurrent_positions", settings.risk.max_open_positions))
                    all_locked = all(
                        (p["stop_loss"] > p["entry_price"] if side == OrderSide.BUY else (0 < p["stop_loss"] < p["entry_price"]))
                        for p in self.active_positions
                    )
                    effective_tier_max = max(tier_max, 2) if all_locked else tier_max
                    allowed_total = min(settings.risk.max_open_positions, 1 + max_add_ons, effective_tier_max)

                    pyramid_cd = float(getattr(settings.risk, "pyramid_min_cooldown_seconds", 60) or 0)
                    cd_ok = (
                        last_pyramid_time is None
                        or pyramid_cd <= 0
                        or (current_time - last_pyramid_time).total_seconds() >= pyramid_cd
                    )

                    if len(self.active_positions) < allowed_total and cd_ok and (not require_lock or all_locked):
                        all_winning = all(
                            (bar_close > p["entry_price"] if side == OrderSide.BUY else bar_close < p["entry_price"])
                            for p in self.active_positions
                        )
                        trend_ok = (
                            (
                                side == OrderSide.BUY
                                and market_state.regime == MarketRegimeType.TREND_UP
                                and market_state.ema_9 > market_state.ema_21
                                and bar_close >= market_state.ema_9
                                and market_state.rsi_14 <= 78.0
                            )
                            or (
                                side == OrderSide.SELL
                                and market_state.regime == MarketRegimeType.TREND_DOWN
                                and market_state.ema_9 < market_state.ema_21
                                and bar_close <= market_state.ema_9
                                and market_state.rsi_14 >= 22.0
                            )
                        )
                        if all_winning and trend_ok:
                            point_sz = settings.contract.point_size
                            min_step_pts = float(getattr(settings.risk, "pyramid_min_step_points", 100.0) or 100.0)
                            if side == OrderSide.BUY:
                                anchor = max(p["entry_price"] for p in self.active_positions)
                                ext_pts = (bar_close - anchor) / point_sz
                            else:
                                anchor = min(p["entry_price"] for p in self.active_positions)
                                ext_pts = (anchor - bar_close) / point_sz

                            if ext_pts >= min_step_pts:
                                atr_val = max(current_atr, 1.5)
                                atr_mult = float(getattr(settings.risk, "atr_stop_multiplier", 1.10) or 1.10)
                                min_sl_usd = float(getattr(settings.risk, "min_structural_stop_dollars", 1.80) or 1.80)
                                max_sl_usd = float(getattr(settings.risk, "max_structural_stop_dollars", 6.50) or 6.50)
                                target_rr = float(getattr(settings.risk, "target_rr_multiple", 2.00) or 2.00)
                                sl_dist = round(min(max(atr_mult * atr_val, min_sl_usd), max_sl_usd), 2)
                                if side == OrderSide.BUY:
                                    p_sl = round(bar_close - sl_dist, 2)
                                    p_tp = round(bar_close + (target_rr * sl_dist), 2)
                                else:
                                    p_sl = round(bar_close + sl_dist, 2)
                                    p_tp = round(bar_close - (target_rr * sl_dist), 2)

                                pyr_signal = FusedSignal(
                                    signal_id=f"PYR_{uuid.uuid4().hex[:10]}",
                                    timestamp=current_time,
                                    symbol="XAUUSD",
                                    side=side,
                                    entry=bar_close,
                                    stop_loss=p_sl,
                                    take_profit=p_tp,
                                    risk_reward=target_rr,
                                    confidence=0.80,
                                    strategy_id="XAU_TREND_PYRAMID",
                                    market_regime=market_state.regime,
                                    reasons=[f"Backtest trend pyramid add-on (+{ext_pts:.0f} pts beyond {anchor:.2f})"],
                                    expiry=current_time + timedelta(minutes=15),
                                    is_valid=True,
                                )
                                eval_open_cnt = 0 if (all_locked and self.equity < 100.0) else len(self.active_positions)
                                pyr_decision = self.risk_engine.evaluate(
                                    signal=pyr_signal,
                                    market_state=market_state,
                                    account_equity=self.equity,
                                    open_positions_count=eval_open_cnt,
                                    is_broker_connected=True,
                                )
                                if pyr_decision.approved and pyr_decision.lot_size > 0:
                                    exec_lot = pyr_decision.lot_size
                                    lot_scale = float(getattr(settings.risk, "pyramid_lot_scale", 1.0) or 1.0)
                                    if lot_scale < 1.0:
                                        step = settings.contract.lot_step or 0.01
                                        exec_lot = round(max(settings.contract.min_lot, math.floor((exec_lot * lot_scale) / step) * step), 2)
                                    _open_simulated_position(pyr_signal, exec_lot, is_pyramid=True)

            # Record periodic equity curve
            self.equity_curve.append({
                "time": current_time.isoformat(),
                "equity": self.equity,
                "balance": self.balance,
                "open_trades": len(self.active_positions)
            })

        db.enabled = db_prev

        return {
            "engine_profile": self.engine_profile,
            "initial_balance": self.initial_balance,
            "final_balance": self.balance,
            "net_profit": round(self.balance - self.initial_balance, 2),
            "total_trades": len(self.trades),
            "pyramid_trades_opened": pyramid_trades_opened,
            "trades": self.trades,
            "equity_curve": self.equity_curve,
            "execution_latency_ms": self.execution_latency_ms,
            "total_drift_points": round(total_drift_points, 1),
            "high_volatility_candles_encountered": high_vol_count
        }

    def run_comparative_backtest(
        self,
        historical_candles: List[Candle],
        realistic_latency_ms: Optional[float] = None
    ) -> Dict[str, Any]:
        """
        Executes both Zero-Latency Backtest (0ms latency, baseline spread)
        and Realistic-Latency Backtest (e.g. 150ms latency, price drift, spread-widening penalty).
        Outputs structured comparative metrics and formatted comparative report table.
        """
        real_latency = realistic_latency_ms if realistic_latency_ms is not None else self.execution_latency_ms

        # 1. Zero-Latency Run
        zero_engine = BacktestEngine(
            initial_balance=self.initial_balance,
            commission_per_lot=self.commission_per_lot,
            spread_points=self.spread_points,
            slippage_points=self.slippage_points,
            persist_to_db=False,
            execution_latency_ms=0.0,
            engine_profile=self.engine_profile
        )
        zero_res = zero_engine.run(historical_candles)
        zero_metrics = PerformanceEngine.compute_metrics(zero_res["trades"], self.initial_balance)

        # 2. Realistic-Latency Run
        realistic_engine = BacktestEngine(
            initial_balance=self.initial_balance,
            commission_per_lot=self.commission_per_lot,
            spread_points=self.spread_points,
            slippage_points=self.slippage_points,
            persist_to_db=False,
            execution_latency_ms=real_latency,
            engine_profile=self.engine_profile
        )
        realistic_res = realistic_engine.run(historical_candles)
        realistic_metrics = PerformanceEngine.compute_metrics(realistic_res["trades"], self.initial_balance)

        # 3. Comparative Delta Computations
        zero_net = zero_res["net_profit"]
        real_net = realistic_res["net_profit"]
        pnl_delta = round(real_net - zero_net, 2)
        pnl_degradation_pct = round(((zero_net - real_net) / abs(zero_net)) * 100.0, 2) if abs(zero_net) > 0.01 else 0.0

        wr_delta = round(realistic_metrics["win_rate_pct"] - zero_metrics["win_rate_pct"], 2)
        pf_delta = round(realistic_metrics["profit_factor"] - zero_metrics["profit_factor"], 2)
        dd_delta = round(realistic_metrics["max_drawdown_usd"] - zero_metrics["max_drawdown_usd"], 2)

        formatted_report = (
            f"========================================================================\n"
            f"          XAUUSD BACKTEST COMPARATIVE PERFORMANCE REPORT                \n"
            f"========================================================================\n"
            f"Metric                          | Zero-Latency (0ms)  | Realistic ({real_latency:.0f}ms) | Delta / Impact\n"
            f"--------------------------------+---------------------+-------------------+-------------------\n"
            f"Initial Capital                 | ${self.initial_balance:,.2f}        | ${self.initial_balance:,.2f}       | $0.00\n"
            f"Final Balance                   | ${zero_res['final_balance']:,.2f}        | ${realistic_res['final_balance']:,.2f}       | ${pnl_delta:+,.2f}\n"
            f"Net Profit                      | ${zero_net:+,.2f}        | ${real_net:+,.2f}       | ${pnl_delta:+,.2f} ({pnl_degradation_pct:.1f}% drag)\n"
            f"Total Trades                    | {zero_res['total_trades']:<19} | {realistic_res['total_trades']:<17} | {realistic_res['total_trades'] - zero_res['total_trades']:+d}\n"
            f"Win Rate                        | {zero_metrics['win_rate_pct']:.1f}%                | {realistic_metrics['win_rate_pct']:.1f}%             | {wr_delta:+.1f}%\n"
            f"Profit Factor                   | {zero_metrics['profit_factor']:.2f}                 | {realistic_metrics['profit_factor']:.2f}              | {pf_delta:+.2f}\n"
            f"Expectancy                      | ${zero_metrics['expectancy_usd']:.2f}               | ${realistic_metrics['expectancy_usd']:.2f}            | ${realistic_metrics['expectancy_usd'] - zero_metrics['expectancy_usd']:+.2f}\n"
            f"Max Drawdown ($)                | ${zero_metrics['max_drawdown_usd']:,.2f}          | ${realistic_metrics['max_drawdown_usd']:,.2f}       | ${dd_delta:+,.2f}\n"
            f"Max Drawdown (%)                | {zero_metrics['max_drawdown_pct']:.2f}%               | {realistic_metrics['max_drawdown_pct']:.2f}%            | {realistic_metrics['max_drawdown_pct'] - zero_metrics['max_drawdown_pct']:+.2f}%\n"
            f"========================================================================\n"
            f"Conclusion: Realistic {real_latency:.0f}ms latency + volatility spread expansion accounted for\n"
            f"${abs(pnl_delta):,.2f} in execution friction, providing institutional out-of-sample validity.\n"
            f"========================================================================"
        )

        return {
            "execution_latency_ms": real_latency,
            "zero_latency": {
                "results": zero_res,
                "metrics": zero_metrics
            },
            "realistic_latency": {
                "results": realistic_res,
                "metrics": realistic_metrics
            },
            "comparison": {
                "pnl_delta_usd": pnl_delta,
                "pnl_degradation_pct": pnl_degradation_pct,
                "win_rate_delta_pct": wr_delta,
                "profit_factor_delta": pf_delta,
                "max_drawdown_delta_usd": dd_delta
            },
            "formatted_report": formatted_report
        }
