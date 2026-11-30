"""
Unified Trading Coordinator and Lifecycle Orchestrator for XAUUSD.
Connects Market Data -> Market State -> Strategy Engine -> AI Analyst ->
Signal Fusion -> Deterministic Risk Engine -> Execution -> Journaling.
"""

from datetime import datetime, timezone
import json
import logging
import math
from pathlib import Path
import time
from typing import Dict, List, Optional, Any, Set
import uuid

from config.settings import settings, TradingMode, DataMode
from data.models import Tick, Candle, MarketState, CandidateSetup, FusedSignal, Order, OrderSide, OrderStatus, TradeRecord, AISignalDecision
from data.feed import MarketDataEngine, feed
from state.market_state import MarketStateEngine
from strategy.base import BaseStrategy
from strategy.ict_smc_confluence import IctSmcConfluenceStrategy
from strategy.trend_continuation_v2 import TrendContinuationV2Strategy
from strategy.trend_pullback import TrendPullbackStrategy
from strategy.session_breakout import SessionBreakoutStrategy
from strategy.mean_reversion import MeanReversionStrategy
from strategy.liquidity_sweep import LiquiditySweepStrategy
from strategy.orderflow_confluence import OrderFlowConfluenceStrategy
from orderflow.engine import orderflow_engine
from orderflow.feeds import orderflow_feed_manager
from orderflow.models import FeedGranularity
from ai.analyst import AIAnalyst
from fusion.signal_fusion import SignalFusionEngine
import legacy_oct19
from risk.risk_engine import RiskEngine, risk_engine
from risk.multi_account_governor import multi_account_governor
from execution.base import BaseExecutionAdapter
from execution.paper_adapter import PaperExecutionAdapter
from execution.mt5_adapter import MT5ExecutionAdapter
from execution.watchdog import watchdog, ProductionWatchdog
from performance.metrics import PerformanceEngine
from news.news_engine import news_engine
from data.storage import db

logger = logging.getLogger(__name__)


class TradingCoordinator:
    def __init__(self):
        self.feed: MarketDataEngine = feed
        self.state_engine = MarketStateEngine(self.feed)
        
        # Engine profile: OCT19_PROVEN restores the decision pipeline that was
        # filling real broker orders through 2026-10-19 (see legacy_oct19/).
        self.engine_profile: str = str(getattr(settings, "engine_profile", "OCT19_PROVEN")).upper()
        self.use_oct19_core: bool = self.engine_profile == "OCT19_PROVEN"

        self.orderflow_engine = orderflow_engine
        self.orderflow_feed_manager = orderflow_feed_manager

        if self.use_oct19_core:
            self.strategies: List[BaseStrategy] = legacy_oct19.build_strategies()
        else:
            self.strategies: List[BaseStrategy] = [
                OrderFlowConfluenceStrategy(self.orderflow_engine),
                IctSmcConfluenceStrategy(),
                TrendContinuationV2Strategy(),
                LiquiditySweepStrategy(),
                TrendPullbackStrategy(),
                SessionBreakoutStrategy(),
                MeanReversionStrategy()
            ]
        
        self.ai_analyst = AIAnalyst()
        if self.use_oct19_core:
            self.fusion_engine = legacy_oct19.build_fusion_engine()
        else:
            self.fusion_engine = SignalFusionEngine()
        logger.info(f"Trading engine profile: {self.engine_profile} ({len(self.strategies)} strategies)")
        self.risk_engine: RiskEngine = risk_engine

        # Select execution adapter according to configured trading mode
        self.paper_adapter = PaperExecutionAdapter()
        self.mt5_adapter = MT5ExecutionAdapter()
        self.watchdog: ProductionWatchdog = watchdog

        # Connect adapter
        if settings.trading_mode == TradingMode.LIVE:
            self.execution_adapter: BaseExecutionAdapter = self.mt5_adapter
            # Defer real MT5 IPC attachment to LiveTraderLoop / explicit connect()
            # so module import and Uvicorn HTTP bind complete in <1s.
            from execution.mt5_adapter import _is_mock_mt5
            if _is_mock_mt5():
                self.mt5_adapter.connect()
        else:
            self.execution_adapter: BaseExecutionAdapter = self.paper_adapter
            self.paper_adapter.connect()

        self.latest_market_state: Optional[MarketState] = None
        self.latest_candidate_setups: List[CandidateSetup] = []
        self.latest_fused_signal: Optional[FusedSignal] = None
        self.is_running: bool = False
        self._listeners: List[Any] = []
        self._processed_closed_tickets: Set[int] = set()
        self._deals_bootstrapped: bool = False
        self._bootstrapped_day: Optional[Any] = None
        self._last_deal_sync_ts: float = 0.0
        self._last_state_record_ts: float = 0.0
        self._last_step_ts: float = 0.0
        self._last_setup_record_map: Dict[str, float] = {}
        self._perf_cache: Optional[Dict[str, Any]] = None
        self._perf_cache_ts: float = 0.0
        self._governor_state_path: Path = Path("data/daily_governor_state.json")
        self.yesterday_closing_balance: Optional[float] = None
        self.actual_today_pnl: float = 0.0
        self._green_day_locked_date: Optional[Any] = None
        self._green_day_lock_reason: Optional[str] = None
        self._mitigated_live_zones: List[tuple[datetime, OrderSide, float]] = []
        self._ai_analysis_in_flight: bool = False
        self._last_ai_submitted_ts: float = 0.0
        self._last_ai_setup_key: Optional[str] = None
        self.latest_ai_decision: Optional[AISignalDecision] = None
        self.latest_order_result: Optional[Order] = None
        self._initial_risk_dist_by_ticket: Dict[int, float] = {}

        # Prime market state and risk metrics without blocking import on live MT5 IPC
        if settings.trading_mode != TradingMode.LIVE or self.mt5_adapter._connected:
            self.prime_initial_state()
        else:
            self.latest_market_state = self.state_engine.build_current_state(
                open_positions_count=0,
                is_news_active=False
            )

    def _load_governor_state(self) -> Dict[str, Any]:
        try:
            if self._governor_state_path.exists():
                return json.loads(self._governor_state_path.read_text(encoding="utf-8"))
        except Exception as e:
            logger.debug(f"Could not read governor state file: {e}")
        return {}

    def _save_governor_state(self, state_map: Dict[str, Any]) -> None:
        try:
            self._governor_state_path.parent.mkdir(parents=True, exist_ok=True)
            self._governor_state_path.write_text(json.dumps(state_map, indent=2), encoding="utf-8")
        except Exception as e:
            logger.debug(f"Could not persist governor state file: {e}")

    def sync_broker_closed_deals(self, bootstrap: bool = False) -> List[Dict[str, Any]]:
        """
        Reconciles real closed MT5 broker deals with RiskEngine and MultiAccountGovernor
        so daily P&L, 5-win daily profit lock, consecutive-loss circuit breakers, and
        post-stopout cooldowns stay strictly synchronized with live broker executions.
        """
        if not self.mt5_adapter or not self.mt5_adapter.is_connected():
            return []

        now_ts = time.time()
        now_utc = datetime.now(timezone.utc)
        today_utc = now_utc.date()

        if self._deals_bootstrapped and self._bootstrapped_day is not None and self._bootstrapped_day != today_utc:
            bootstrap = True

        if not bootstrap and self._deals_bootstrapped and (now_ts - self._last_deal_sync_ts) < 3.0:
            return []
        self._last_deal_sync_ts = now_ts

        try:
            deals = self.mt5_adapter.get_closed_deals(days=2)
            acc_info = self.mt5_adapter.get_account_info()
            primary_acc_id = str(acc_info.get("login") or settings.mt5.login or "ACTIVE").strip()
            cur_equity = float(acc_info.get("equity") or 100.0)
            cur_balance = float(acc_info.get("balance") or cur_equity)

            parsed_today: List[tuple[datetime, Dict[str, Any]]] = []
            for d in deals:
                ticket_raw = d.get("ticket")
                if ticket_raw is None:
                    continue
                ticket_id = int(ticket_raw)
                exit_str = str(d.get("exit_time") or "")
                try:
                    exit_dt = datetime.fromisoformat(exit_str.replace("Z", "+00:00"))
                    if exit_dt.tzinfo is None:
                        exit_dt = exit_dt.replace(tzinfo=timezone.utc)
                except Exception:
                    exit_dt = now_utc

                if exit_dt.date() == today_utc:
                    parsed_today.append((exit_dt, d))
                elif not self._deals_bootstrapped or bootstrap:
                    self._processed_closed_tickets.add(ticket_id)

            parsed_today.sort(key=lambda item: item[0])
            raw_today_all_pnl = round(sum(float(item[1].get("pnl", 0.0)) for item in parsed_today), 2)
            self.actual_today_pnl = raw_today_all_pnl
            self.yesterday_closing_balance = round(max(1.0, cur_balance - raw_today_all_pnl), 2)
            if self._green_day_locked_date is not None and self._green_day_locked_date != today_utc:
                self._green_day_locked_date = None
                self._green_day_lock_reason = None
            newly_synced: List[Dict[str, Any]] = []

            if not self._deals_bootstrapped or bootstrap:
                state_map = self._load_governor_state()
                acc_entry = state_map.get(primary_acc_id)
                day_start_utc = datetime(today_utc.year, today_utc.month, today_utc.day, 0, 0, 0, tzinfo=timezone.utc)

                if isinstance(acc_entry, dict) and acc_entry.get("date") == str(today_utc):
                    try:
                        session_start_dt = datetime.fromisoformat(str(acc_entry["session_start_ts"]))
                        if session_start_dt.tzinfo is None:
                            session_start_dt = session_start_dt.replace(tzinfo=timezone.utc)
                    except Exception:
                        session_start_dt = day_start_utc
                    inferred_start_bal = round(max(1.0, float(acc_entry.get("starting_balance") or cur_balance)), 2)
                elif isinstance(acc_entry, dict) and acc_entry.get("date") != str(today_utc):
                    # Clean UTC day rollover for an already-governed account
                    session_start_dt = day_start_utc
                    active_pnl = round(sum(float(item[1].get("pnl", 0.0)) for item in parsed_today), 2)
                    inferred_start_bal = round(max(1.0, cur_balance - active_pnl), 2)
                    state_map[primary_acc_id] = {
                        "date": str(today_utc),
                        "session_start_ts": session_start_dt.isoformat(),
                        "starting_balance": inferred_start_bal,
                    }
                    self._save_governor_state(state_map)
                else:
                    # First-time onboarding of upgraded governor on this account
                    raw_today_pnl = round(sum(float(item[1].get("pnl", 0.0)) for item in parsed_today), 2)
                    if raw_today_pnl < 0:
                        # Anchor clean capital baseline from current live balance and skip pre-upgrade legacy losses
                        session_start_dt = now_utc
                        inferred_start_bal = round(max(1.0, cur_balance), 2)
                    else:
                        session_start_dt = day_start_utc
                        inferred_start_bal = round(max(1.0, cur_balance - raw_today_pnl), 2)
                    state_map[primary_acc_id] = {
                        "date": str(today_utc),
                        "session_start_ts": session_start_dt.isoformat(),
                        "starting_balance": inferred_start_bal,
                    }
                    self._save_governor_state(state_map)

                self.risk_engine.current_day = today_utc
                self.risk_engine.daily_starting_equity = inferred_start_bal
                self.risk_engine.daily_pnl = 0.0
                self.risk_engine.daily_profitable_trades = 0
                self.risk_engine.is_daily_profit_locked = False
                self.risk_engine.consecutive_losses = 0
                self.risk_engine.cooldown_until = None

                session = multi_account_governor.get_or_register_account(
                    primary_acc_id,
                    current_balance=inferred_start_bal,
                    current_date=today_utc
                )
                session.current_date = today_utc
                session.starting_balance = inferred_start_bal
                session.current_balance = inferred_start_bal
                session.closing_balance = None
                session.daily_profitable_trades = 0
                session.daily_losing_trades = 0
                session.daily_total_trades = 0
                session.daily_realized_pnl = 0.0
                session.is_daily_locked = False
                session.lock_reason = None
                session.last_trade_exit_time = None
                session.last_loss_exit_time = None

                for exit_dt, d in parsed_today:
                    t_id = int(d["ticket"])
                    self._processed_closed_tickets.add(t_id)
                    if exit_dt < session_start_dt:
                        continue
                    pnl = float(d.get("pnl", 0.0))
                    self.risk_engine.update_account_metrics(cur_equity, trade_pnl=pnl, current_time=exit_dt)
                    multi_account_governor.record_account_trade(
                        primary_acc_id,
                        pnl=pnl,
                        current_date=today_utc,
                        exit_time=exit_dt
                    )
                    newly_synced.append(d)

                session.current_balance = round(cur_balance, 2)
                self._deals_bootstrapped = True
                self._bootstrapped_day = today_utc
                return newly_synced

            for exit_dt, d in parsed_today:
                t_id = int(d["ticket"])
                if t_id in self._processed_closed_tickets:
                    continue
                self._processed_closed_tickets.add(t_id)
                pnl = float(d.get("pnl", 0.0))
                self.risk_engine.update_account_metrics(cur_equity, trade_pnl=pnl, current_time=exit_dt)
                multi_account_governor.record_account_trade(
                    primary_acc_id,
                    pnl=pnl,
                    new_balance=cur_balance,
                    current_date=exit_dt.date(),
                    exit_time=exit_dt
                )
                newly_synced.append(d)
                self.broadcast({
                    "type": "BROKER_DEAL_SYNCED",
                    "deal": d,
                    "daily_pnl": round(self.risk_engine.daily_pnl, 2),
                    "timestamp": now_utc.isoformat()
                })

            return newly_synced
        except Exception as e:
            logger.debug(f"Broker closed-deal sync note: {e}")
            return []

    def prime_initial_state(self) -> None:
        """Prime latest_market_state with live broker quote and sync risk engine metrics."""
        try:
            adapter = self.get_active_adapter()
            if adapter and adapter.is_connected():
                acc_info = adapter.get_account_info()
                if acc_info and "equity" in acc_info and acc_info["equity"] > 0:
                    self.risk_engine.reset_drawdown_baseline(acc_info["equity"])

                quote = adapter.get_quote()
                bid = quote.get("bid", 0.0) if quote else 0.0
                ask = quote.get("ask", 0.0) if quote else 0.0
                if bid > 0 and ask > 0:
                    spread_pts = quote.get("spread_points", 25.0)
                    quote_time = quote.get("time")
                    tick_time = datetime.fromtimestamp(int(quote_time), tz=timezone.utc) if quote_time else datetime.now(timezone.utc)
                    tick = Tick(
                        symbol=settings.contract.symbol,
                        time=tick_time,
                        bid=bid,
                        ask=ask,
                        spread=spread_pts,
                        volume=1.0
                    )
                    self.feed.process_tick(tick)
                    self.latest_market_state = self.state_engine.build_current_state(
                        open_positions_count=len(adapter.get_open_positions()),
                        is_news_active=False
                    )
            if self.latest_market_state is None:
                self.latest_market_state = self.state_engine.build_current_state(
                    open_positions_count=0,
                    is_news_active=False
                )
        except Exception as e:
            logger.debug(f"State priming encountered exception: {e}")

    def refresh_market_quote(self) -> Optional[MarketState]:
        """Fetch real-time spot quote from active broker adapter and update latest_market_state."""
        try:
            adapter = self.get_active_adapter()
            if adapter and adapter.is_connected():
                quote = adapter.get_quote()
                bid = quote.get("bid", 0.0) if quote else 0.0
                ask = quote.get("ask", 0.0) if quote else 0.0
                if bid > 0 and ask > 0:
                    spread_pts = quote.get("spread_points", 25.0)
                    # When LiveTraderLoop is actively stepping (<3s ago), avoid rebuilding 300-bar EMAs/ATR on HTTP reads
                    if self.latest_market_state is not None and (time.time() - self._last_step_ts) < 3.0:
                        self.latest_market_state.bid = bid
                        self.latest_market_state.ask = ask
                        self.latest_market_state.current_price = round((bid + ask) / 2.0, 2)
                        self.latest_market_state.spread_points = spread_pts
                        return self.latest_market_state
                    quote_time = quote.get("time")
                    tick_time = datetime.fromtimestamp(int(quote_time), tz=timezone.utc) if quote_time else datetime.now(timezone.utc)
                    tick = Tick(
                        symbol=settings.contract.symbol,
                        time=tick_time,
                        bid=bid,
                        ask=ask,
                        spread=spread_pts,
                        volume=1.0
                    )
                    self.feed.process_tick(tick)
                    self.latest_market_state = self.state_engine.build_current_state(
                        open_positions_count=len(adapter.get_open_positions()),
                        is_news_active=False
                    )
                    return self.latest_market_state
        except Exception as e:
            logger.debug(f"Refresh quote error: {e}")
        return self.latest_market_state

    def reset_risk_baseline(self, new_equity: Optional[float] = None) -> Dict[str, Any]:
        """Reset drawdown and risk metrics baseline to current active broker equity."""
        if new_equity is None or new_equity <= 0:
            adapter = self.get_active_adapter()
            if adapter and adapter.is_connected():
                acc = adapter.get_account_info()
                new_equity = acc.get("equity", 50.0)
            else:
                new_equity = 50.0
        self.risk_engine.reset_drawdown_baseline(new_equity)
        self._green_day_locked_date = None
        self._green_day_lock_reason = None

        # Synchronize multi_account_governor session so active sessions clear their daily loss locks immediately
        adapter = self.get_active_adapter()
        if adapter and adapter.is_connected():
            try:
                acc_info = adapter.get_account_info()
                primary_acc_id = str(acc_info.get("login") or settings.mt5.login or "ACTIVE").strip()
                session = multi_account_governor.get_or_register_account(
                    primary_acc_id,
                    current_balance=new_equity,
                    current_date=datetime.now(timezone.utc).date()
                )
                session.starting_balance = round(new_equity, 2)
                session.current_balance = round(new_equity, 2)
                session.daily_realized_pnl = 0.0
                session.daily_profitable_trades = 0
                session.daily_losing_trades = 0
                session.is_daily_locked = False
                session.lock_reason = None
                session.last_loss_exit_time = None
                session.last_trade_exit_time = None
            except Exception as e:
                logger.debug(f"Governor reset note: {e}")

        return {
            "success": True,
            "message": f"Risk engine baseline reset to ${new_equity:.2f}",
            "equity": new_equity,
            "peak_equity": self.risk_engine.peak_equity,
            "daily_starting_equity": self.risk_engine.daily_starting_equity,
            "consecutive_losses": self.risk_engine.consecutive_losses,
            "emergency_stop": self.risk_engine._emergency_stop
        }

    def register_broadcast_listener(self, listener: Any) -> None:
        if listener not in self._listeners:
            self._listeners.append(listener)

    def unregister_broadcast_listener(self, listener: Any) -> None:
        if listener in self._listeners:
            self._listeners.remove(listener)

    def broadcast(self, data: Dict[str, Any]) -> None:
        for listener in list(self._listeners):
            try:
                listener(data)
            except Exception as e:
                logger.debug(f"Broadcast listener exception: {e}")

    def close_position(self, ticket: int, reason: str = "MANUAL_UI") -> Optional[TradeRecord]:
        adapter = self.get_active_adapter()
        record = adapter.close_position(ticket, reason=reason)
        if record:
            self.broadcast({
                "type": "POSITION_CLOSED",
                "trade": record.model_dump(),
                "timestamp": datetime.now(timezone.utc).isoformat()
            })
        return record

    def get_active_adapter(self) -> BaseExecutionAdapter:
        if settings.trading_mode == TradingMode.LIVE:
            return self.mt5_adapter
        return self.paper_adapter

    def manage_open_positions(self, current_bid: float, current_ask: float) -> List[Dict[str, Any]]:
        """
        Active Profit Protection & Maximization Mechanism:
        - Break-Even Lock: Moves Stop Loss to Entry + Lock Points when profit reaches trigger.
        - Trailing Stop Ratchet: Dynamically trails Stop Loss behind market to ride extensions.
        """
        if current_bid <= 0 or current_ask <= 0:
            return []

        adapter = self.get_active_adapter()
        positions = adapter.get_open_positions()
        pos_count = len(positions)
        prev_pos_count = getattr(self, "_last_open_pos_count", 0)
        self._last_open_pos_count = pos_count
        if prev_pos_count > 0 and pos_count == 0:
            self._last_trade_closed_monotonic = time.time()
            logger.info("Open position closed. Mandatory 180s anti-churn cooldown initiated.")

        if not positions:
            self._initial_risk_dist_by_ticket.clear()
            return []

        open_tickets = {p.ticket for p in positions}
        for stale_ticket in [t for t in self._initial_risk_dist_by_ticket if t not in open_tickets]:
            del self._initial_risk_dist_by_ticket[stale_ticket]

        modifications = []
        point_size = settings.contract.point_size  # 0.01

        # Baseline profit collection settings
        be_trigger = settings.risk.break_even_trigger_points
        be_lock = settings.risk.break_even_lock_points
        trailing_trigger = settings.risk.trailing_trigger_points
        trailing_dist = settings.risk.trailing_distance_points
        # The Oct 19 core had no immediate positive lock; only BE + trailing.
        pos_lock_enabled = getattr(settings.risk, "enable_immediate_positive_lock", True) and not self.use_oct19_core
        pos_lock_trigger = getattr(settings.risk, "positive_lock_trigger_points", 35.0)
        pos_lock_points = getattr(settings.risk, "positive_lock_points", 15.0)
        is_live_oct19 = self.use_oct19_core and settings.trading_mode == TradingMode.LIVE
        step2_ratchet_enabled = is_live_oct19
        step2_trigger = 190.0
        step2_lock = 105.0
        tier_label = "STANDARD"
        launch_trailing_at_be = getattr(settings.risk, "launch_trailing_at_break_even", False)

        if is_live_oct19:
            # Prevent premature break-even scratches on live XAUUSD M15 setups
            be_trigger = max(be_trigger, 160.0)
            be_lock = max(be_lock, 35.0)
            trailing_trigger = be_trigger if launch_trailing_at_be else max(trailing_trigger, 240.0)
            trailing_dist = max(trailing_dist, 110.0)
            tier_label = "OCT19_INSTITUTIONAL"
        elif getattr(settings.risk, "enable_adaptive_tiers", False):
            active_equity = 1000.0
            try:
                acc_info = adapter.get_account_info()
                active_equity = float(acc_info.get("equity", 1000.0))
            except Exception:
                pass
            tier_params = settings.risk.get_tier_parameters(active_equity)
            be_trigger = tier_params.get("be_trigger_points", be_trigger)
            be_lock = tier_params.get("be_lock_points", be_lock)
            trailing_trigger = be_trigger if launch_trailing_at_be else tier_params.get("trailing_trigger_points", trailing_trigger)
            trailing_dist = tier_params.get("trailing_distance_points", trailing_dist)
            tier_label = tier_params.get("tier", "STANDARD")
        else:
            if launch_trailing_at_be:
                trailing_trigger = be_trigger

        for pos in positions:
            # Record initial structural risk distance (1.0R) from the protective stop
            # before break-even/trailing ratchets advance SL past entry.
            if pos.stop_loss > 0:
                if pos.side == OrderSide.BUY and pos.entry_price > pos.stop_loss:
                    self._initial_risk_dist_by_ticket.setdefault(pos.ticket, round(pos.entry_price - pos.stop_loss, 2))
                elif pos.side == OrderSide.SELL and pos.stop_loss > pos.entry_price:
                    self._initial_risk_dist_by_ticket.setdefault(pos.ticket, round(pos.stop_loss - pos.entry_price, 2))

            cached_r = self._initial_risk_dist_by_ticket.get(pos.ticket)
            if cached_r and cached_r > 0:
                risk_dist = cached_r
            elif pos.take_profit > pos.entry_price and pos.side == OrderSide.BUY:
                risk_dist = round((pos.take_profit - pos.entry_price) / 2.0, 2)
            elif pos.take_profit > 0 and pos.take_profit < pos.entry_price and pos.side == OrderSide.SELL:
                risk_dist = round((pos.entry_price - pos.take_profit) / 2.0, 2)
            else:
                risk_dist = 8.00

            risk_points = round(risk_dist / point_size, 1)

            if pos.side == OrderSide.BUY:
                profit_points = (current_bid - pos.entry_price) / point_size
                new_sl = pos.stop_loss

                # 0. Immediate Positive Profit Lock: the moment market goes positive (>= 35 pts = $0.35)
                if pos_lock_enabled and profit_points >= pos_lock_trigger:
                    target_pos_lock = round(pos.entry_price + (pos_lock_points * point_size), 2)
                    if new_sl < target_pos_lock:
                        new_sl = target_pos_lock

                # 1. Structural R-Multiple Profit Ratchet (+1.0R extension locks in +0.40R profit)
                if profit_points >= risk_points:
                    target_r_lock = round(pos.entry_price + (0.40 * risk_dist), 2)
                    if new_sl < target_r_lock:
                        new_sl = target_r_lock

                # 1b. Break-Even check
                if settings.risk.enable_break_even and profit_points >= be_trigger:
                    target_be = round(pos.entry_price + (be_lock * point_size), 2)
                    if new_sl < target_be:
                        new_sl = target_be

                # 1c. Mid-Target Profit Ratchet (+190 pts -> +105 pts locked)
                if step2_ratchet_enabled and profit_points >= step2_trigger:
                    target_s2 = round(pos.entry_price + (step2_lock * point_size), 2)
                    if new_sl < target_s2:
                        new_sl = target_s2

                # 2. Dynamic Trailing Stop check (launches at break-even when configured)
                effective_trail_trigger = be_trigger if launch_trailing_at_be else (max(trailing_trigger, 2.0 * risk_points) if is_live_oct19 else trailing_trigger)
                if settings.risk.enable_trailing_stop and profit_points >= effective_trail_trigger:
                    target_trail = round(current_bid - (trailing_dist * point_size), 2)
                    # When launched at break-even, ensure SL never falls below the locked break-even floor
                    if settings.risk.enable_break_even and profit_points >= be_trigger:
                        target_be = round(pos.entry_price + (be_lock * point_size), 2)
                        if target_trail < target_be:
                            target_trail = target_be
                    if target_trail > new_sl:
                        new_sl = target_trail

                # Modify if SL has improved
                if new_sl > pos.stop_loss:
                    success = adapter.modify_position(pos.ticket, stop_loss=new_sl, take_profit=pos.take_profit)
                    if success:
                        pos.stop_loss = new_sl
                        trigger_type = "TRAILING_STOP" if new_sl > (pos.entry_price + (be_lock * point_size)) else "BREAK_EVEN"
                        mod_info = {
                            "ticket": pos.ticket,
                            "side": "BUY",
                            "new_sl": new_sl,
                            "profit_points": round(profit_points, 1),
                            "trigger": trigger_type,
                            "tier": tier_label
                        }
                        modifications.append(mod_info)
                        logger.info(f"BUY Position #{pos.ticket} SL adjusted to {new_sl} ({trigger_type} - {tier_label})")
                        self.broadcast({
                            "type": "POSITION_MODIFIED",
                            "data": mod_info,
                            "timestamp": datetime.now(timezone.utc).isoformat()
                        })

            elif pos.side == OrderSide.SELL:
                profit_points = (pos.entry_price - current_ask) / point_size
                new_sl = pos.stop_loss

                # 0. Immediate Positive Profit Lock: the moment market goes positive (>= 35 pts = $0.35)
                if pos_lock_enabled and profit_points >= pos_lock_trigger:
                    target_pos_lock = round(pos.entry_price - (pos_lock_points * point_size), 2)
                    if pos.stop_loss == 0.0 or target_pos_lock < new_sl:
                        new_sl = target_pos_lock

                # 1. Structural R-Multiple Profit Ratchet (+1.0R extension locks in +0.40R profit)
                if profit_points >= risk_points:
                    target_r_lock = round(pos.entry_price - (0.40 * risk_dist), 2)
                    if pos.stop_loss == 0.0 or target_r_lock < new_sl:
                        new_sl = target_r_lock

                # 1b. Break-Even check
                if settings.risk.enable_break_even and profit_points >= be_trigger:
                    target_be = round(pos.entry_price - (be_lock * point_size), 2)
                    if pos.stop_loss == 0.0 or target_be < new_sl:
                        new_sl = target_be

                # 1c. Mid-Target Profit Ratchet (+190 pts -> +105 pts locked)
                if step2_ratchet_enabled and profit_points >= step2_trigger:
                    target_s2 = round(pos.entry_price - (step2_lock * point_size), 2)
                    if pos.stop_loss == 0.0 or target_s2 < new_sl:
                        new_sl = target_s2

                # 2. Dynamic Trailing Stop check (launches at break-even when configured)
                effective_trail_trigger = be_trigger if launch_trailing_at_be else (max(trailing_trigger, 2.0 * risk_points) if is_live_oct19 else trailing_trigger)
                if settings.risk.enable_trailing_stop and profit_points >= effective_trail_trigger:
                    target_trail = round(current_ask + (trailing_dist * point_size), 2)
                    # When launched at break-even, ensure SL never falls below the locked break-even ceiling
                    if settings.risk.enable_break_even and profit_points >= be_trigger:
                        target_be = round(pos.entry_price - (be_lock * point_size), 2)
                        if target_trail > target_be:
                            target_trail = target_be
                    if pos.stop_loss == 0.0 or target_trail < new_sl:
                        new_sl = target_trail

                # Modify if SL has improved (for SELL, lower SL is better)
                if (pos.stop_loss == 0.0 and new_sl > 0) or (new_sl < pos.stop_loss):
                    success = adapter.modify_position(pos.ticket, stop_loss=new_sl, take_profit=pos.take_profit)
                    if success:
                        pos.stop_loss = new_sl
                        trigger_type = "TRAILING_STOP" if new_sl < (pos.entry_price - (be_lock * point_size)) else "BREAK_EVEN"
                        mod_info = {
                            "ticket": pos.ticket,
                            "side": "SELL",
                            "new_sl": new_sl,
                            "profit_points": round(profit_points, 1),
                            "trigger": trigger_type,
                            "tier": tier_label
                        }
                        modifications.append(mod_info)
                        logger.info(f"SELL Position #{pos.ticket} SL adjusted to {new_sl} ({trigger_type})")
                        self.broadcast({
                            "type": "POSITION_MODIFIED",
                            "data": mod_info,
                            "timestamp": datetime.now(timezone.utc).isoformat()
                        })

        return modifications

    def step(self, tick: Optional[Tick] = None, synchronous_ai: bool = False) -> Dict[str, Any]:
        """
        Single processing step triggered by incoming tick, candle, or timer cycle.
        Decoupled from AI Analyst via non-blocking background queue to guarantee
        tick processing loop executes in under 5 milliseconds.
        """
        adapter = self.get_active_adapter()

        # Ingest tick if provided
        if tick:
            self.feed.process_tick(tick)
            if isinstance(adapter, PaperExecutionAdapter):
                adapter.update_market_quote(tick.bid, tick.ask)
            if tick.bid > 0 and tick.ask > 0:
                self.manage_open_positions(tick.bid, tick.ask)

        # Reconcile closed MT5 deals before evaluating risk or new setups (throttled to avoid blocking)
        if settings.trading_mode == TradingMode.LIVE and adapter is self.mt5_adapter:
            now_ts = time.time()
            if not self._deals_bootstrapped or (now_ts - self._last_deal_sync_ts) >= 3.0:
                self.sync_broker_closed_deals(bootstrap=False)

        # 1. Update Market State
        open_positions = adapter.get_open_positions()
        news_status, _, _ = news_engine.check_news_status(datetime.now(timezone.utc))
        is_news_active = (news_status.value == "NEWS_LOCKOUT")
        
        self.latest_market_state = self.state_engine.build_current_state(
            open_positions_count=len(open_positions),
            is_news_active=is_news_active
        )
        if self.latest_market_state and self.latest_market_state.current_price > 0:
            self.orderflow_engine.update_spot_price(
                self.latest_market_state.current_price,
                ts=self.latest_market_state.timestamp,
            )
        
        # Persist market state snapshot throttled via the non-blocking in-memory queue
        now_ts = time.time()
        self._last_step_ts = now_ts
        if (now_ts - getattr(self, "_last_state_record_ts", 0.0)) >= 15.0 or (self.latest_fused_signal and self.latest_fused_signal.is_valid):
            state_id = f"ST_{uuid.uuid4().hex[:10]}"
            db.record_market_state(state_id, self.latest_market_state)
            self._last_state_record_ts = now_ts

        # 2. Strategy Engine Evaluation (+ optional live CME GC Order Flow wall filter)
        self.latest_candidate_setups = []
        for strat in self.strategies:
            setup = strat.evaluate(self.latest_market_state)
            if setup and self._passes_orderflow_filter(setup, self.latest_market_state):
                self.latest_candidate_setups.append(setup)
                setup_key = f"{setup.strategy_id}:{setup.side}:{round(setup.entry, 1)}"
                if (now_ts - self._last_setup_record_map.get(setup_key, 0.0)) >= 30.0:
                    setup_id = f"SET_{uuid.uuid4().hex[:10]}"
                    db.record_candidate_setup(setup_id, setup)
                    self._last_setup_record_map[setup_key] = now_ts

        # 3. AI Analysis (Non-blocking background queue)
        order_result = None
        if self.latest_candidate_setups:
            # Pick primary candidate setup matching highest strategy weight in fusion engine
            primary_candidate = max(
                self.latest_candidate_setups,
                key=lambda s: self.fusion_engine.strategy_weights.get(s.strategy_id, 1.0)
            )
            cand_key = f"{primary_candidate.strategy_id}:{primary_candidate.side.value}:{round(primary_candidate.entry, 2)}"

            if synchronous_ai:
                ai_decision = self.ai_analyst.analyze_setup(
                    market_state=self.latest_market_state,
                    candidate_setup=primary_candidate,
                    news_status=news_status.value
                )
                self.latest_ai_decision = ai_decision
                self.latest_fused_signal = self.fusion_engine.fuse(
                    market_state=self.latest_market_state,
                    candidate_setups=self.latest_candidate_setups,
                    ai_decision=ai_decision
                )
                order_result = self._evaluate_and_execute_signal(self.latest_fused_signal)
            else:
                # Submit to non-blocking background analysis queue
                if not self._ai_analysis_in_flight or (now_ts - self._last_ai_submitted_ts) >= 3.0:
                    self._ai_analysis_in_flight = True
                    self._last_ai_submitted_ts = now_ts
                    self._last_ai_setup_key = cand_key
                    self.ai_analyst.submit_analysis(
                        market_state=self.latest_market_state,
                        candidate_setup=primary_candidate,
                        news_status=news_status.value,
                        callback=self.on_ai_decision_returned
                    )

        result = {
            "type": "TICK_STEP",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "market_state": self.latest_market_state.model_dump() if self.latest_market_state else None,
            "candidate_setups": [s.model_dump() for s in self.latest_candidate_setups],
            "fused_signal": self.latest_fused_signal.model_dump() if self.latest_fused_signal else None,
            "open_positions": [p.model_dump() for p in adapter.get_open_positions()],
            "order_result": order_result.model_dump() if order_result else (self.latest_order_result.model_dump() if self.latest_order_result else None)
        }
        self.broadcast(result)
        return result

    def on_ai_decision_returned(self, ai_decision: AISignalDecision, metadata: Dict[str, Any]) -> None:
        """
        Background worker callback invoked when AI Analyst completes candidate setup analysis.
        Strictly enforces:
        1. Price drift <= 15 points (0.15 USD) from setup entry price.
        2. Latency <= 3.0 seconds elapsed.
        If thresholds exceeded, discards signal with 'STALE_AI_LATENCY_EXPIRY'.
        """
        self._ai_analysis_in_flight = False
        submitted_at = float(metadata.get("submitted_at") or time.time())
        setup_entry = float(metadata.get("setup_entry") or (ai_decision.entry if ai_decision else 0.0))
        candidate_setup: Optional[CandidateSetup] = metadata.get("candidate_setup")

        current_price = setup_entry
        if self.latest_market_state and self.latest_market_state.current_price > 0:
            current_price = self.latest_market_state.current_price
        else:
            adapter = self.get_active_adapter()
            if adapter and adapter.is_connected():
                quote = adapter.get_quote()
                if quote and quote.get("bid", 0) > 0:
                    current_price = round((quote["bid"] + quote["ask"]) / 2.0, 2)

        is_valid, price_drift, elapsed_time, discard_reason = self.ai_analyst.validate_decision_freshness(
            setup_entry=setup_entry,
            current_price=current_price,
            submitted_at=submitted_at,
            max_drift_usd=0.15,
            max_latency_seconds=3.0
        )

        if not is_valid:
            discard_reason = discard_reason or "STALE_AI_LATENCY_EXPIRY"
            logger.warning(
                f"Discarding AI signal with reason '{discard_reason}': "
                f"price drift={price_drift:.3f} USD (max 0.15 USD), "
                f"elapsed={elapsed_time:.3f}s (max 3.0s), "
                f"setup_entry={setup_entry:.2f}, current_price={current_price:.2f}"
            )
            ai_decision.setup_valid = False
            ai_decision.decision = OrderSide.NO_TRADE
            if discard_reason not in ai_decision.reasons:
                ai_decision.reasons.append(discard_reason)

            db.record_system_event(
                severity="WARNING",
                component="AI_ANALYST",
                event_type="SIGNAL_DISCARDED",
                message=f"{discard_reason}: drift={price_drift:.3f} USD, elapsed={elapsed_time:.3f}s",
                correlation_id=metadata.get("request_id"),
                metadata={
                    "reason": discard_reason,
                    "drift_usd": price_drift,
                    "elapsed_seconds": elapsed_time,
                    "setup_entry": setup_entry,
                    "current_price": current_price
                }
            )

            self.broadcast({
                "type": "SIGNAL_DISCARDED",
                "reason": discard_reason,
                "drift_usd": price_drift,
                "elapsed_seconds": elapsed_time,
                "setup_entry": setup_entry,
                "current_price": current_price,
                "timestamp": datetime.now(timezone.utc).isoformat()
            })
            return

        # Fresh decision! Update latest AI decision, fuse signal, and evaluate execution
        self.latest_ai_decision = ai_decision
        setups_to_fuse = [candidate_setup] if candidate_setup else self.latest_candidate_setups
        if not setups_to_fuse and candidate_setup:
            setups_to_fuse = [candidate_setup]

        self.latest_fused_signal = self.fusion_engine.fuse(
            market_state=self.latest_market_state,
            candidate_setups=setups_to_fuse,
            ai_decision=ai_decision
        )

        order_res = self._evaluate_and_execute_signal(self.latest_fused_signal)
        if order_res:
            self.latest_order_result = order_res

    @staticmethod
    def _step_down_lot_for_stop(
        lot_size: float,
        max_loss_usd: float,
        stop_points: float,
        contract_sz: float,
        point_sz: float,
        min_lot: float,
        lot_step: float,
        spread_pts: float = 0.0,
        slippage_pts: float = 0.0,
        commission_per_lot: float = 0.0,
    ) -> float:
        """
        Step lot size down (preserving structural SL) so worst-case loss stays within max_loss_usd.
        """
        if lot_size <= min_lot or max_loss_usd <= 0 or stop_points <= 0:
            return lot_size
        loss_per_lot = ((stop_points + spread_pts + slippage_pts) * point_sz * contract_sz) + commission_per_lot
        if loss_per_lot <= 0:
            return lot_size
        step = lot_step if lot_step > 0 else 0.01
        affordable = math.floor((max_loss_usd / loss_per_lot) / step) * step
        affordable = round(min(lot_size, max(min_lot, affordable)), 2)
        return affordable

    @staticmethod
    def _resolve_bracket_levels(
        side: OrderSide,
        entry: float,
        raw_sl: float,
        raw_tp: float,
        max_pts: float,
        point_sz: float,
        min_rr: float = 2.0,
    ) -> tuple[bool, float, float, str]:
        """
        Validate and resolve SL/TP bracket without cutting SL inside the structural invalidation extreme.
        Rejects if the structural SL exceeds the active max_pts risk cap.
        """
        min_broker_pts = 20.0
        if raw_sl > 0:
            if side == OrderSide.BUY and raw_sl >= entry:
                return False, 0.0, 0.0, f"Invalid BUY SL ({raw_sl:.2f}) >= entry ({entry:.2f})"
            if side == OrderSide.SELL and raw_sl <= entry:
                return False, 0.0, 0.0, f"Invalid SELL SL ({raw_sl:.2f}) <= entry ({entry:.2f})"
            raw_sl_pts = round(abs(entry - raw_sl) / point_sz, 1)
            if raw_sl_pts > max_pts:
                return (
                    False,
                    0.0,
                    0.0,
                    f"Structural SL ({raw_sl_pts:.1f} pts) exceeds risk-shield cap ({max_pts:.1f} pts); refusing to cut stop inside invalidation extreme.",
                )
            if raw_sl_pts < min_broker_pts:
                if min_broker_pts > max_pts:
                    return False, 0.0, 0.0, f"Minimum stop ({min_broker_pts:.1f} pts) exceeds risk-shield cap ({max_pts:.1f} pts)"
                offset = min_broker_pts * point_sz
                effective_sl = round(entry - offset, 2) if side == OrderSide.BUY else round(entry + offset, 2)
            else:
                effective_sl = round(raw_sl, 2)
        else:
            offset = max_pts * point_sz
            effective_sl = round(entry - offset, 2) if side == OrderSide.BUY else round(entry + offset, 2)

        sl_dist = abs(entry - effective_sl)
        if side == OrderSide.BUY:
            min_tp = round(entry + (sl_dist * min_rr), 2)
            effective_tp = max(raw_tp, min_tp) if raw_tp > entry else min_tp
        else:
            min_tp = round(entry - (sl_dist * min_rr), 2)
            effective_tp = min(raw_tp, min_tp) if (0 < raw_tp < entry) else min_tp

        return True, effective_sl, effective_tp, "OK"

    def _evaluate_and_execute_signal(self, signal: Optional[FusedSignal] = None) -> Optional[Order]:
        """
        Deterministic Risk Evaluation & Single Configured Account Execution
        for fused signals. Extracted from tick loop to enable decoupled execution.
        """
        adapter = self.get_active_adapter()
        target_signal = signal or self.latest_fused_signal
        if not target_signal or not target_signal.is_valid or target_signal.side not in (OrderSide.BUY, OrderSide.SELL):
            return None

        open_positions = adapter.get_open_positions()
        order_result = None

        if self.use_oct19_core:
            acc_info = adapter.get_account_info()
            primary_acc_id = str(acc_info.get("login") or settings.mt5.login or "ACTIVE").strip()
            equity = float(acc_info.get("equity") or 50.0)
            cur_balance = float(acc_info.get("balance") or equity)
            req_entry = target_signal.entry
            raw_sl = target_signal.stop_loss
            raw_tp = target_signal.take_profit
            point_sz = settings.contract.point_size
            eval_now = self.latest_market_state.timestamp if (self.latest_market_state and self.latest_market_state.timestamp) else datetime.now(timezone.utc)
            if eval_now.tzinfo is None:
                eval_now = eval_now.replace(tzinfo=timezone.utc)

            enforce_live_shield = (settings.trading_mode == TradingMode.LIVE) or (self.yesterday_closing_balance is not None)
            can_proceed = True
            max_pts = 230.0
            gate_reason = "ELIGIBLE"

            if enforce_live_shield:
                primary_session = multi_account_governor.get_or_register_account(
                    primary_acc_id,
                    current_balance=cur_balance,
                    current_date=eval_now.date()
                )
                # 1. Post-stopout stabilization cooldown (5m) & post-exit breather (3m)
                if primary_session.last_loss_exit_time is not None:
                    loss_ts = primary_session.last_loss_exit_time
                    if loss_ts.tzinfo is None:
                        loss_ts = loss_ts.replace(tzinfo=timezone.utc)
                    since_loss = (eval_now - loss_ts).total_seconds()
                    if 0.0 <= since_loss < 300.0:
                        can_proceed = False
                        gate_reason = f"Post-stopout stabilization cooldown active ({int(300.0 - since_loss)}s remaining)."

                if can_proceed and primary_session.last_trade_exit_time is not None:
                    exit_ts = primary_session.last_trade_exit_time
                    if exit_ts.tzinfo is None:
                        exit_ts = exit_ts.replace(tzinfo=timezone.utc)
                    since_exit = (eval_now - exit_ts).total_seconds()
                    if 0.0 <= since_exit < 180.0:
                        can_proceed = False
                        gate_reason = f"Post-trade anti-whipsaw breather active ({int(180.0 - since_exit)}s remaining)."

                # Immediate in-memory position close detector (blocks instant re-entries on MT5 deal latency)
                if can_proceed:
                    since_closed_mono = time.time() - getattr(self, "_last_trade_closed_monotonic", 0.0)
                    if 0.0 <= since_closed_mono < 180.0:
                        can_proceed = False
                        gate_reason = f"Mandatory in-memory anti-churn cooldown active ({int(180.0 - since_closed_mono)}s remaining)."

                # 2. Post-boot daily loss circuit breaker
                if can_proceed and primary_session.starting_balance > 0:
                    if primary_session.starting_balance < 50.0:
                        eff_loss_pct = max(settings.risk.max_daily_loss_pct, 20.0)
                    elif primary_session.starting_balance < 250.0:
                        eff_loss_pct = max(settings.risk.max_daily_loss_pct, 8.0)
                    else:
                        eff_loss_pct = settings.risk.max_daily_loss_pct
                    cur_loss_pct = max(0.0, -primary_session.daily_realized_pnl) / primary_session.starting_balance * 100.0
                    if cur_loss_pct >= eff_loss_pct:
                        can_proceed = False
                        gate_reason = f"Daily loss circuit breaker active ({cur_loss_pct:.2f}% >= {eff_loss_pct}%)."

                # 3. Yesterday-Balance Capital Floor Shield (today_closing_balance > yesterday_closing_balance)
                if can_proceed:
                    spread_pts_now = self.latest_market_state.spread_points if self.latest_market_state else 25.0
                    can_proceed, max_pts, gate_reason = self.evaluate_yesterday_balance_guard(
                        current_balance=cur_balance,
                        current_equity=equity,
                        open_positions_count=len(open_positions),
                        spread_points=spread_pts_now,
                        now=eval_now,
                        daily_profitable_trades=primary_session.daily_profitable_trades,
                    )

                # 4. Mitigated Zone Lockout ($0.50 radius for 3 minutes)
                if can_proceed and self._is_zone_mitigated(target_signal.side, req_entry, eval_now):
                    can_proceed = False
                    gate_reason = f"Mitigated zone lockout: {target_signal.side.value} near {req_entry:.2f} already traded within 3m."

            if can_proceed:
                saved_daily_pnl = self.risk_engine.daily_pnl
                prev_recent_sig = self.risk_engine._recent_signals.get(target_signal.strategy_id)
                prev_mitigated_zones = list(getattr(self.risk_engine, "_mitigated_zones", []))
                symbol_specs = adapter.get_symbol_specs() if hasattr(adapter, "get_symbol_specs") else None
                effective_contract_sz = getattr(symbol_specs, "contract_size", settings.contract.contract_size) if symbol_specs else settings.contract.contract_size
                try:
                    # Never let LegacyRiskEngine lock daily profit while current balance has not cleared yesterday's close
                    if self.yesterday_closing_balance is not None and cur_balance < (self.yesterday_closing_balance + 1.00) and saved_daily_pnl > 0:
                        self.risk_engine.daily_pnl = min(saved_daily_pnl, max(0.0, round(cur_balance - self.yesterday_closing_balance, 2)))
                    risk_decision = legacy_oct19.legacy_evaluate(
                        self.risk_engine,
                        signal=target_signal,
                        market_state=self.latest_market_state,
                        account_equity=equity,
                        open_positions_count=len(open_positions),
                        is_broker_connected=adapter.is_connected(),
                        symbol_specs=symbol_specs
                    )
                finally:
                    self.risk_engine.daily_pnl = saved_daily_pnl

                if risk_decision.approved and risk_decision.lot_size > 0:
                    exec_lot = risk_decision.lot_size
                    bracket_ok = True
                    bracket_reason = "OK"
                    if enforce_live_shield:
                        # If compounding above yesterday on >min_lot, step lot_size down to fit structural SL inside shield
                        if self.yesterday_closing_balance is not None and (cur_balance - self.yesterday_closing_balance) >= 1.00 and exec_lot > settings.contract.min_lot:
                            surplus_now = round(cur_balance - self.yesterday_closing_balance, 2)
                            prot_floor = max(0.50, round(surplus_now * 0.40, 2))
                            avail_risk = round(surplus_now - prot_floor, 2)
                            spread_pts_now = self.latest_market_state.spread_points if self.latest_market_state else 25.0
                            raw_sl_pts = round(abs(req_entry - raw_sl) / point_sz, 1) if raw_sl > 0 else 125.0
                            exec_lot = self._step_down_lot_for_stop(
                                lot_size=exec_lot,
                                max_loss_usd=avail_risk,
                                stop_points=raw_sl_pts,
                                contract_sz=effective_contract_sz,
                                point_sz=point_sz,
                                min_lot=settings.contract.min_lot,
                                lot_step=settings.contract.lot_step,
                                spread_pts=max(spread_pts_now, 20.0),
                                slippage_pts=2.0,
                                commission_per_lot=6.0,
                            )
                            if exec_lot > settings.contract.min_lot:
                                per_pt_lot = exec_lot * effective_contract_sz * point_sz
                                fric_lot = round(((max(spread_pts_now, 20.0) + 2.0) * per_pt_lot) + (exec_lot * 6.0), 2)
                                pts_at_lot = round((avail_risk - fric_lot) / max(per_pt_lot, 0.0001), 1)
                                max_pts = min(max_pts, pts_at_lot)

                        bracket_ok, effective_sl, effective_tp, bracket_reason = self._resolve_bracket_levels(
                            side=target_signal.side,
                            entry=req_entry,
                            raw_sl=raw_sl,
                            raw_tp=raw_tp,
                            max_pts=max_pts,
                            point_sz=point_sz,
                            min_rr=2.0,
                        )
                    else:
                        effective_sl = raw_sl
                        effective_tp = raw_tp

                    if not bracket_ok:
                        if prev_recent_sig is None:
                            self.risk_engine._recent_signals.pop(target_signal.strategy_id, None)
                        else:
                            self.risk_engine._recent_signals[target_signal.strategy_id] = prev_recent_sig
                        if hasattr(self.risk_engine, "_mitigated_zones"):
                            self.risk_engine._mitigated_zones = prev_mitigated_zones
                        logger.warning("Signal %s skipped: %s", target_signal.signal_id, bracket_reason)
                        db.record_system_event(
                            severity="WARNING",
                            component="TradingCoordinator",
                            event_type="REJECT_STRUCTURAL_SL_EXCEEDS_RISK_SHIELD",
                            message=bracket_reason,
                            correlation_id=target_signal.signal_id,
                        )
                        return None

                    order = Order(
                        order_id=f"ORD_{uuid.uuid4().hex[:12]}",
                        signal_id=target_signal.signal_id,
                        strategy_id=target_signal.strategy_id,
                        magic_number=settings.mt5.magic_number,
                        symbol=self.latest_market_state.symbol if self.latest_market_state else target_signal.symbol,
                        side=target_signal.side,
                        lot_size=exec_lot,
                        requested_price=req_entry,
                        stop_loss=effective_sl,
                        take_profit=effective_tp,
                        created_at=datetime.now(timezone.utc)
                    )
                    order_result = adapter.submit_order(order)
                    if order_result and order_result.status == OrderStatus.FILLED:
                        filled_px = float(order_result.filled_price or req_entry)
                        self._mitigated_live_zones.append((eval_now, target_signal.side, filled_px))
                        if order_result.ticket:
                            self._initial_risk_dist_by_ticket[order_result.ticket] = round(abs(filled_px - effective_sl), 2)
            else:
                logger.info(f"Primary account #{primary_acc_id} live shield hold: {gate_reason}")

        elif target_signal.is_valid and target_signal.side in (OrderSide.BUY, OrderSide.SELL):
            acc_info = adapter.get_account_info()
            primary_acc_id = str(acc_info.get("login") or settings.mt5.login or "ACTIVE").strip()
            equity = acc_info.get("equity") or 50.0
            req_entry = target_signal.entry
            raw_sl = target_signal.stop_loss
            raw_tp = target_signal.take_profit
            point_sz = settings.contract.point_size

            # 5a. Primary connection execution
            eval_now = self.latest_market_state.timestamp if self.latest_market_state else datetime.now(timezone.utc)
            can_trade_primary, primary_reason = multi_account_governor.can_account_trade(
                primary_acc_id,
                equity,
                now=eval_now
            )
            if can_trade_primary:
                prev_recent_sig = self.risk_engine._recent_signals.get(target_signal.strategy_id)
                prev_mitigated_zones = list(getattr(self.risk_engine, "_mitigated_zones", []))
                symbol_specs = adapter.get_symbol_specs() if hasattr(adapter, "get_symbol_specs") else None
                effective_contract_sz = getattr(symbol_specs, "contract_size", settings.contract.contract_size) if symbol_specs else settings.contract.contract_size
                risk_decision = self.risk_engine.evaluate(
                    signal=target_signal,
                    market_state=self.latest_market_state,
                    account_equity=equity,
                    open_positions_count=len(open_positions),
                    is_broker_connected=adapter.is_connected(),
                    symbol_specs=symbol_specs,
                    account_id=primary_acc_id
                )

                if risk_decision.approved and risk_decision.lot_size > 0:
                    # Enforce physical maximum stop-loss distance ($2.00 structural cap), Green-Day Profit Floor, and >= 2.0:1 R:R
                    max_pts = 200.0
                    exec_lot = risk_decision.lot_size
                    min_v = getattr(symbol_specs, "min_volume", settings.contract.min_lot) if symbol_specs else settings.contract.min_lot
                    v_step = getattr(symbol_specs, "volume_step", settings.contract.lot_step) if symbol_specs else settings.contract.lot_step

                    primary_session = multi_account_governor.get_or_register_account(primary_acc_id, current_balance=equity)
                    safe_risk_cap_usd = primary_session.get_max_safe_risk_usd()
                    if safe_risk_cap_usd is not None and exec_lot > 0:
                        raw_sl_pts = round(abs(req_entry - raw_sl) / point_sz, 1) if raw_sl > 0 else max_pts
                        exec_lot = self._step_down_lot_for_stop(
                            lot_size=exec_lot,
                            max_loss_usd=safe_risk_cap_usd,
                            stop_points=raw_sl_pts,
                            contract_sz=effective_contract_sz,
                            point_sz=point_sz,
                            min_lot=min_v,
                            lot_step=v_step,
                        )
                        per_pt_usd = exec_lot * effective_contract_sz * point_sz
                        if per_pt_usd > 0:
                            shield_max_pts = max(80.0, round(safe_risk_cap_usd / per_pt_usd, 1))
                            max_pts = min(max_pts, shield_max_pts)

                    bracket_ok, effective_sl, effective_tp, bracket_reason = self._resolve_bracket_levels(
                        side=target_signal.side,
                        entry=req_entry,
                        raw_sl=raw_sl,
                        raw_tp=raw_tp,
                        max_pts=max_pts,
                        point_sz=point_sz,
                        min_rr=2.0,
                    )
                    if not bracket_ok:
                        if prev_recent_sig is None:
                            self.risk_engine._recent_signals.pop(target_signal.strategy_id, None)
                        else:
                            self.risk_engine._recent_signals[target_signal.strategy_id] = prev_recent_sig
                        if hasattr(self.risk_engine, "_mitigated_zones"):
                            self.risk_engine._mitigated_zones = prev_mitigated_zones
                        logger.warning("Signal %s skipped: %s", target_signal.signal_id, bracket_reason)
                        db.record_system_event(
                            severity="WARNING",
                            component="TradingCoordinator",
                            event_type="REJECT_STRUCTURAL_SL_EXCEEDS_RISK_SHIELD",
                            message=bracket_reason,
                            correlation_id=target_signal.signal_id,
                        )
                        return None

                    order = Order(
                        order_id=f"ORD_{uuid.uuid4().hex[:12]}",
                        signal_id=target_signal.signal_id,
                        strategy_id=target_signal.strategy_id,
                        magic_number=settings.mt5.magic_number,
                        symbol=self.latest_market_state.symbol if self.latest_market_state else target_signal.symbol,
                        side=target_signal.side,
                        lot_size=exec_lot,
                        requested_price=req_entry,
                        stop_loss=effective_sl,
                        take_profit=effective_tp,
                        created_at=datetime.now(timezone.utc)
                    )
                    order_result = adapter.submit_order(order)
                    if order_result and order_result.status == OrderStatus.FILLED and order_result.ticket:
                        filled_px = float(order_result.filled_price or req_entry)
                        self._initial_risk_dist_by_ticket[order_result.ticket] = round(abs(filled_px - effective_sl), 2)
            else:
                logger.info(f"Primary account #{primary_acc_id} trading paused: {primary_reason}")

            # Member execution must use isolated per-account workers. The old
            # shared-terminal login rotation could execute one member's order
            # on another account, so the fleet dispatch path is disabled.

        return order_result

    def _is_zone_mitigated(self, side: OrderSide, entry_price: float, now_utc: datetime) -> bool:
        """Prevent repeated immediate double-fills at the exact same price zone ($1.50 radius for 5m)."""
        cutoff_sec = 300.0
        kept: List[tuple[datetime, OrderSide, float]] = []
        hit = False
        for z_time, z_side, z_price in self._mitigated_live_zones:
            age = (now_utc - z_time).total_seconds()
            if 0.0 <= age <= cutoff_sec:
                kept.append((z_time, z_side, z_price))
                if z_side == side and abs(z_price - entry_price) <= 1.50:
                    hit = True
        self._mitigated_live_zones = kept
        if hit:
            return True

        # Check recent MT5 closed deals cache across bridge restarts (avoid re-entering identical stopped price within 5m)
        deals_cache = getattr(self.mt5_adapter, "_deals_cache", None)
        if isinstance(deals_cache, list):
            for d in deals_cache:
                if str(d.get("side") or "").upper() != side.value:
                    continue
                d_entry = float(d.get("entry_price") or 0.0)
                if d_entry <= 0 or abs(d_entry - entry_price) > 1.50:
                    continue
                exit_str = str(d.get("exit_time") or "")
                try:
                    exit_dt = datetime.fromisoformat(exit_str.replace("Z", "+00:00"))
                    if exit_dt.tzinfo is None:
                        exit_dt = exit_dt.replace(tzinfo=timezone.utc)
                    if 0.0 <= (now_utc - exit_dt).total_seconds() <= cutoff_sec:
                        return True
                except Exception:
                    continue
        return False

    def evaluate_yesterday_balance_guard(
        self,
        current_balance: float,
        current_equity: float,
        open_positions_count: int,
        spread_points: float = 25.0,
        now: Optional[datetime] = None,
        daily_profitable_trades: int = 0,
    ) -> tuple[bool, float, str]:
        """
        Enforces the Daily Capital Growth Invariant (today_closing_balance > yesterday_closing_balance).
        Returns (allowed, max_stop_points, reason).
        """
        eval_now = now or datetime.now(timezone.utc)
        today_date = eval_now.date()
        if self._green_day_locked_date == today_date:
            return False, 0.0, self._green_day_lock_reason or "Green-day capital floor locked above yesterday's balance."

        yest_bal = self.yesterday_closing_balance
        if yest_bal is None or yest_bal <= 0:
            return True, 1200.0, "ELIGIBLE"

        surplus = round(current_balance - yest_bal, 2)

        # Dynamic concurrency based on account health:
        # Micro accounts (< $100) enforce strict single-position discipline.
        # Healthy accounts ($100+) allow 2 to 5 concurrent trades to maximize risk/reward.
        tier_params = settings.risk.get_tier_parameters(current_balance)
        max_concurrent = min(
            settings.risk.max_open_positions,
            tier_params.get("max_concurrent_positions", 1 if current_balance < 100.0 else 3)
        )

        # Phase 1: Recovery or flat start of day (surplus < $1.00 above yesterday's closing balance)
        if surplus < 1.00:
            if current_balance < yest_bal:
                recovery_limit = 1 if current_balance < 100.0 else min(2, max_concurrent)
                if open_positions_count >= recovery_limit:
                    reason_msg = (
                        f"Recovery single-position discipline active (balance ${current_balance:.2f} < $100 recovering toward yesterday's ${yest_bal:.2f})."
                        if current_balance < 100.0 else
                        f"Recovery discipline active (balance ${current_balance:.2f} recovering toward yesterday's ${yest_bal:.2f}; {open_positions_count}/{recovery_limit} positions)."
                    )
                    return False, 0.0, reason_msg
            elif open_positions_count >= max_concurrent:
                return (
                    False,
                    0.0,
                    f"Max concurrent trades reached ({open_positions_count}/{max_concurrent}) for balance ${current_balance:.2f}.",
                )
            return True, 1200.0, "ELIGIBLE_RECOVERY_OR_INITIAL"

        # Phase 2: Account is strictly profitable above yesterday's closing balance (surplus >= $1.00)
        target_pct = getattr(settings.risk, "daily_profit_target_pct", 10.0) / 100.0
        daily_goal_usd = max(10.0, round(yest_bal * target_pct, 2))
        max_daily_wins = getattr(settings.risk, "max_daily_profitable_trades", 5)
        if surplus >= daily_goal_usd or (daily_profitable_trades >= max_daily_wins and surplus >= 5.00):
            self._green_day_locked_date = today_date
            self._green_day_lock_reason = (
                f"Green-day profit target secured: balance ${current_balance:.2f} > yesterday ${yest_bal:.2f} "
                f"(+${surplus:.2f} banked over {daily_profitable_trades} wins). Trading locked to guarantee higher daily close."
            )
            return False, 0.0, self._green_day_lock_reason

        # Multi-trade concurrency based on account health tier
        if current_balance < 100.0 and open_positions_count >= 1:
            return (
                False,
                0.0,
                f"Protecting green surplus (+${surplus:.2f} above yesterday ${yest_bal:.2f}) with single-position discipline.",
            )

        if open_positions_count >= max_concurrent:
            return (
                False,
                0.0,
                f"Max concurrent trades reached ({open_positions_count}/{max_concurrent}) for balance ${current_balance:.2f}.",
            )

        # Allow continuous multi-trade compounding up to max_daily_profitable_trades (default 5 trades)
        # Sizing stop loss to standard micro-scalp distance (250-350 pts / $2.50-$3.50) without prematurely freezing trading
        scalp_risk_pts = 350.0
        return True, scalp_risk_pts, "ELIGIBLE_MULTI_TRADE_SCALPING"

    def _passes_orderflow_filter(self, setup: CandidateSetup, market_state: MarketState) -> bool:
        """
        Optional CME GC L2 orderflow confluence gate:
        - When REQUIRE_ORDERFLOW is set, blocks setups if L2 feed is offline/stale.
        - When L2 feed is live, prevents entries directly into persistent opposing DOM walls.
        """
        cfg = settings.orderflow
        gate_mode = (cfg.strategy_gate_mode or "CONFIRM_WHEN_LIVE").upper()
        if not cfg.enabled or gate_mode == "ADVISORY_ONLY":
            return True

        snap = self.orderflow_engine.get_snapshot(now=market_state.timestamp)
        if not snap.connected or snap.granularity != FeedGranularity.L2_DEPTH_AND_TRADES or not snap.tradeable:
            # Offline, stale, historical replay, or non-CME proxy data: never used to approve or veto entries
            return gate_mode != "REQUIRE_ORDERFLOW"

        if setup.strategy_id == "XAU_ORDERFLOW_ABSORPTION":
            return True
        if not snap.basis.is_valid or snap.basis.basis_offset is None or snap.dom is None:
            return gate_mode != "REQUIRE_ORDERFLOW"

        gc_entry = round(setup.entry + snap.basis.basis_offset, 2)
        proximity = max(cfg.tick_size * 3.0, 0.30)
        if setup.side == OrderSide.BUY:
            opposing_ask_wall = any(
                a.is_persistent_wall and 0.0 <= (a.price - gc_entry) <= proximity
                for a in snap.dom.asks
            )
            return not opposing_ask_wall
        if setup.side == OrderSide.SELL:
            opposing_bid_wall = any(
                b.is_persistent_wall and 0.0 <= (gc_entry - b.price) <= proximity
                for b in snap.dom.bids
            )
            return not opposing_bid_wall
        return True

    def get_risk_policy(self, account_equity: Optional[float] = None) -> Dict[str, Any]:
        """Return effective deterministic risk & profit-lock policy synchronized with runtime settings."""
        equity = account_equity
        if equity is None:
            try:
                adapter = self.get_active_adapter()
                acc = adapter.get_account_info()
                equity = float(acc.get("equity") or 0.0)
            except Exception:
                equity = 0.0

        tier_params = settings.risk.get_tier_parameters(equity if equity and equity > 0 else 100.0)
        max_positions = min(
            settings.risk.max_open_positions,
            tier_params.get("max_concurrent_positions", settings.risk.max_open_positions),
        )
        is_live_oct19 = self.use_oct19_core and settings.trading_mode == TradingMode.LIVE
        launch_trailing_at_be = getattr(settings.risk, "launch_trailing_at_break_even", False)
        be_trigger = max(settings.risk.break_even_trigger_points, 160.0) if is_live_oct19 else settings.risk.break_even_trigger_points
        be_lock = max(settings.risk.break_even_lock_points, 35.0) if is_live_oct19 else settings.risk.break_even_lock_points
        if launch_trailing_at_be:
            trailing_trigger = be_trigger
        elif is_live_oct19:
            trailing_trigger = max(settings.risk.trailing_trigger_points, 240.0)
        else:
            trailing_trigger = settings.risk.trailing_trigger_points
        trailing_dist = max(settings.risk.trailing_distance_points, 110.0) if is_live_oct19 else settings.risk.trailing_distance_points

        if equity and equity > 0 and equity < 50.0:
            eff_daily_loss_pct = max(settings.risk.max_daily_loss_pct, 20.0)
        elif equity and equity > 0 and self.use_oct19_core and equity < 250.0:
            eff_daily_loss_pct = max(settings.risk.max_daily_loss_pct, 8.0)
        else:
            eff_daily_loss_pct = settings.risk.max_daily_loss_pct

        of_snap = self.orderflow_engine.get_snapshot()
        return {
            "engine_profile": self.engine_profile,
            "feed_granularity": of_snap.granularity.value,
            "orderflow_provider": of_snap.provider,
            "orderflow_connected": of_snap.connected,
            "orderflow_source_class": of_snap.data_source_class.value,
            "orderflow_tradeable": of_snap.tradeable,
            "tier": tier_params.get("tier", "STANDARD"),
            "max_risk_per_trade_pct": settings.risk.max_risk_per_trade_pct,
            "max_daily_loss_pct": settings.risk.max_daily_loss_pct,
            "effective_daily_loss_pct": eff_daily_loss_pct,
            "max_open_positions": settings.risk.max_open_positions,
            "effective_max_positions": max_positions,
            "min_risk_reward_ratio": settings.risk.min_risk_reward_ratio,
            "enable_break_even": settings.risk.enable_break_even,
            "break_even_trigger_points": be_trigger,
            "break_even_lock_points": be_lock,
            "enable_trailing_stop": settings.risk.enable_trailing_stop,
            "trailing_trigger_points": trailing_trigger,
            "trailing_distance_points": trailing_dist,
            "contract_size": settings.contract.contract_size,
            "point_size": settings.contract.point_size,
        }

    def get_system_status(self) -> Dict[str, Any]:
        adapter = self.get_active_adapter()
        acc = adapter.get_account_info()
        now_ts = time.time()
        is_bg_live = bool(getattr(self.mt5_adapter, "_background_managed", False))
        if is_bg_live and self._perf_cache is not None and (now_ts - self._perf_cache_ts) < 10.0:
            perf = self._perf_cache
        else:
            trades = db.get_all_trades(limit=100)
            from data.models import TradeRecord
            typed_trades = [TradeRecord.model_validate(t) for t in trades]
            perf = PerformanceEngine.compute_metrics(typed_trades, initial_capital=100000.0)
            self._perf_cache = perf
            self._perf_cache_ts = now_ts
        emergency_active, emergency_reason = self.risk_engine.is_emergency_stop_active()

        mt5_trade_allowed = False
        if hasattr(self.mt5_adapter, "is_trade_allowed"):
            mt5_trade_allowed = self.mt5_adapter.is_trade_allowed()

        today_utc = datetime.now(timezone.utc).date()
        green_locked = bool(self._green_day_locked_date == today_utc)

        return {
            "app_name": settings.app_name,
            "version": settings.app_version,
            "trading_mode": settings.trading_mode.value,
            "data_mode": settings.data_mode.value,
            "emergency_stop": emergency_active,
            "emergency_stop_reason": emergency_reason,
            "broker_connected": adapter.is_connected(),
            "mt5_algo_trading_allowed": mt5_trade_allowed,
            "account": acc,
            "yesterday_closing_balance": self.yesterday_closing_balance,
            "actual_today_pnl": self.actual_today_pnl,
            "green_day_locked": green_locked,
            "green_day_lock_reason": self._green_day_lock_reason if green_locked else None,
            "verified_account_mode": getattr(self.mt5_adapter, "get_verified_account_mode", lambda: "UNKNOWN")() if self.mt5_adapter else "UNKNOWN",
            "expected_account_mode": getattr(settings, "expected_account_mode", "DEMO").upper(),
            "open_positions": [p.model_dump(mode="json") for p in adapter.get_open_positions()],
            "performance": perf,
            "risk_policy": self.get_risk_policy(account_equity=float(acc.get("equity") or 0.0)),
            "ai_provider": type(self.ai_analyst.provider).__name__,
            "last_heartbeat": datetime.now(timezone.utc).isoformat()
        }


# Global trading coordinator instance
coordinator = TradingCoordinator()
