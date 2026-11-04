"""
Unified Trading Coordinator and Lifecycle Orchestrator for XAUUSD.
Connects Market Data -> Market State -> Strategy Engine -> AI Analyst ->
Signal Fusion -> Deterministic Risk Engine -> Execution -> Journaling.
"""

from datetime import datetime, timezone
import json
import logging
from pathlib import Path
import time
from typing import Dict, List, Optional, Any, Set
import uuid

from config.settings import settings, TradingMode, DataMode
from data.models import Tick, Candle, MarketState, CandidateSetup, FusedSignal, Order, OrderSide, OrderStatus, TradeRecord
from data.feed import MarketDataEngine, feed
from state.market_state import MarketStateEngine
from strategy.base import BaseStrategy
from strategy.ict_smc_confluence import IctSmcConfluenceStrategy
from strategy.trend_continuation_v2 import TrendContinuationV2Strategy
from strategy.trend_pullback import TrendPullbackStrategy
from strategy.session_breakout import SessionBreakoutStrategy
from strategy.mean_reversion import MeanReversionStrategy
from strategy.liquidity_sweep import LiquiditySweepStrategy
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

        if self.use_oct19_core:
            self.strategies: List[BaseStrategy] = legacy_oct19.build_strategies()
        else:
            self.strategies: List[BaseStrategy] = [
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
        if not positions:
            return []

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
        tier_label = "STANDARD"

        if getattr(settings.risk, "enable_adaptive_tiers", False):
            active_equity = 1000.0
            try:
                acc_info = adapter.get_account_info()
                active_equity = float(acc_info.get("equity", 1000.0))
            except Exception:
                pass
            tier_params = settings.risk.get_tier_parameters(active_equity)
            be_trigger = tier_params.get("be_trigger_points", be_trigger)
            be_lock = tier_params.get("be_lock_points", be_lock)
            trailing_trigger = tier_params.get("trailing_trigger_points", trailing_trigger)
            trailing_dist = tier_params.get("trailing_distance_points", trailing_dist)
            tier_label = tier_params.get("tier", "STANDARD")

        for pos in positions:
            if pos.side == OrderSide.BUY:
                profit_points = (current_bid - pos.entry_price) / point_size
                new_sl = pos.stop_loss

                # 0. Immediate Positive Profit Lock: the moment market goes positive (>= 35 pts = $0.35)
                if pos_lock_enabled and profit_points >= pos_lock_trigger:
                    target_pos_lock = round(pos.entry_price + (pos_lock_points * point_size), 2)
                    if new_sl < target_pos_lock:
                        new_sl = target_pos_lock

                # 1. Break-Even check
                if settings.risk.enable_break_even and profit_points >= be_trigger:
                    target_be = round(pos.entry_price + (be_lock * point_size), 2)
                    if pos.stop_loss < target_be:
                        new_sl = target_be

                # 2. Trailing Stop check
                if settings.risk.enable_trailing_stop and profit_points >= trailing_trigger:
                    target_trail = round(current_bid - (trailing_dist * point_size), 2)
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

                # 1. Break-Even check
                if settings.risk.enable_break_even and profit_points >= be_trigger:
                    target_be = round(pos.entry_price - (be_lock * point_size), 2)
                    if pos.stop_loss == 0.0 or target_be < new_sl:
                        new_sl = target_be

                # 2. Trailing Stop check
                if settings.risk.enable_trailing_stop and profit_points >= trailing_trigger:
                    target_trail = round(current_ask + (trailing_dist * point_size), 2)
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

    def step(self, tick: Optional[Tick] = None) -> Dict[str, Any]:
        """
        Single processing step triggered by incoming tick, candle, or timer cycle.
        """
        adapter = self.get_active_adapter()

        # Ingest tick if provided
        if tick:
            self.feed.process_tick(tick)
            if isinstance(adapter, PaperExecutionAdapter):
                adapter.update_market_quote(tick.bid, tick.ask)
            if tick.bid > 0 and tick.ask > 0:
                self.manage_open_positions(tick.bid, tick.ask)

        # Reconcile closed MT5 deals before evaluating risk or new setups
        if settings.trading_mode == TradingMode.LIVE and adapter is self.mt5_adapter:
            self.sync_broker_closed_deals(bootstrap=False)

        # 1. Update Market State
        open_positions = adapter.get_open_positions()
        news_status, _, _ = news_engine.check_news_status(datetime.now(timezone.utc))
        is_news_active = (news_status.value == "NEWS_LOCKOUT")
        
        self.latest_market_state = self.state_engine.build_current_state(
            open_positions_count=len(open_positions),
            is_news_active=is_news_active
        )
        
        # Persist market state snapshot throttled (every 15s or on valid signal/order) to prevent SQLite disk I/O lock
        now_ts = time.time()
        self._last_step_ts = now_ts
        if (now_ts - getattr(self, "_last_state_record_ts", 0.0)) >= 15.0 or (self.latest_fused_signal and self.latest_fused_signal.is_valid):
            state_id = f"ST_{uuid.uuid4().hex[:10]}"
            db.record_market_state(state_id, self.latest_market_state)
            self._last_state_record_ts = now_ts

        # 2. Strategy Engine Evaluation
        self.latest_candidate_setups = []
        for strat in self.strategies:
            setup = strat.evaluate(self.latest_market_state)
            if setup:
                self.latest_candidate_setups.append(setup)
                setup_key = f"{setup.strategy_id}:{setup.side}:{round(setup.entry, 1)}"
                if (now_ts - self._last_setup_record_map.get(setup_key, 0.0)) >= 30.0:
                    setup_id = f"SET_{uuid.uuid4().hex[:10]}"
                    db.record_candidate_setup(setup_id, setup)
                    self._last_setup_record_map[setup_key] = now_ts

        # 3. AI Analysis (if candidate setup found)
        ai_decision = None
        if self.latest_candidate_setups:
            # Pick primary candidate setup matching highest strategy weight in fusion engine
            primary_candidate = max(
                self.latest_candidate_setups,
                key=lambda s: self.fusion_engine.strategy_weights.get(s.strategy_id, 1.0)
            )
            ai_decision = self.ai_analyst.analyze_setup(
                market_state=self.latest_market_state,
                candidate_setup=primary_candidate,
                news_status=news_status.value
            )

        # 4. Signal Fusion
        self.latest_fused_signal = self.fusion_engine.fuse(
            market_state=self.latest_market_state,
            candidate_setups=self.latest_candidate_setups,
            ai_decision=ai_decision
        )

        # 5. Deterministic Risk Evaluation & Single Configured Account Execution
        order_result = None

        if self.use_oct19_core and self.latest_fused_signal.is_valid and self.latest_fused_signal.side in (OrderSide.BUY, OrderSide.SELL):
            # Oct 19 proven path: risk engine gate -> submit the fused signal's own SL/TP.
            # No multi-account governor gate and no $2.00 stop clamp (both added after Oct 19).
            acc_info = adapter.get_account_info()
            equity = acc_info.get("equity") or 50.0
            risk_decision = legacy_oct19.legacy_evaluate(
                self.risk_engine,
                signal=self.latest_fused_signal,
                market_state=self.latest_market_state,
                account_equity=equity,
                open_positions_count=len(open_positions),
                is_broker_connected=adapter.is_connected()
            )
            if risk_decision.approved and risk_decision.lot_size > 0:
                order = Order(
                    order_id=f"ORD_{uuid.uuid4().hex[:12]}",
                    signal_id=self.latest_fused_signal.signal_id,
                    strategy_id=self.latest_fused_signal.strategy_id,
                    magic_number=settings.mt5.magic_number,
                    symbol=self.latest_market_state.symbol,
                    side=self.latest_fused_signal.side,
                    lot_size=risk_decision.lot_size,
                    requested_price=self.latest_fused_signal.entry,
                    stop_loss=self.latest_fused_signal.stop_loss,
                    take_profit=self.latest_fused_signal.take_profit,
                    created_at=datetime.now(timezone.utc)
                )
                order_result = adapter.submit_order(order)

        elif self.latest_fused_signal.is_valid and self.latest_fused_signal.side in (OrderSide.BUY, OrderSide.SELL):
            acc_info = adapter.get_account_info()
            primary_acc_id = str(acc_info.get("login") or settings.mt5.login or "ACTIVE").strip()
            equity = acc_info.get("equity") or 50.0
            req_entry = self.latest_fused_signal.entry
            raw_sl = self.latest_fused_signal.stop_loss
            raw_tp = self.latest_fused_signal.take_profit
            point_sz = settings.contract.point_size

            # 5a. Primary connection execution
            eval_now = self.latest_market_state.timestamp if self.latest_market_state else datetime.now(timezone.utc)
            can_trade_primary, primary_reason = multi_account_governor.can_account_trade(
                primary_acc_id,
                equity,
                now=eval_now
            )
            if can_trade_primary:
                risk_decision = self.risk_engine.evaluate(
                    signal=self.latest_fused_signal,
                    market_state=self.latest_market_state,
                    account_equity=equity,
                    open_positions_count=len(open_positions),
                    is_broker_connected=adapter.is_connected(),
                    account_id=primary_acc_id
                )

                if risk_decision.approved and risk_decision.lot_size > 0:
                    # Enforce physical maximum stop-loss distance ($2.00 structural cap), Green-Day Profit Floor, and >= 2.0:1 R:R
                    max_pts = 200.0

                    primary_session = multi_account_governor.get_or_register_account(primary_acc_id, current_balance=equity)
                    safe_risk_cap_usd = primary_session.get_max_safe_risk_usd()
                    if safe_risk_cap_usd is not None and risk_decision.lot_size > 0:
                        per_pt_usd = risk_decision.lot_size * settings.contract.contract_size * point_sz
                        if per_pt_usd > 0:
                            shield_max_pts = max(80.0, round(safe_risk_cap_usd / per_pt_usd, 1))
                            max_pts = min(max_pts, shield_max_pts)

                    if self.latest_fused_signal.side == OrderSide.BUY:
                        min_sl = round(req_entry - (max_pts * point_sz), 2)
                        max_valid_sl = round(req_entry - (20.0 * point_sz), 2)
                        effective_sl = min(max(raw_sl, min_sl), max_valid_sl) if raw_sl > 0 else min_sl
                        sl_dist = abs(req_entry - effective_sl)
                        effective_tp = max(raw_tp, round(req_entry + (sl_dist * 2.0), 2))
                    else:
                        max_sl = round(req_entry + (max_pts * point_sz), 2)
                        min_valid_sl = round(req_entry + (20.0 * point_sz), 2)
                        effective_sl = max(min(raw_sl, max_sl), min_valid_sl) if raw_sl > 0 else max_sl
                        sl_dist = abs(req_entry - effective_sl)
                        effective_tp = min(raw_tp, round(req_entry - (sl_dist * 2.0), 2))

                    order = Order(
                        order_id=f"ORD_{uuid.uuid4().hex[:12]}",
                        signal_id=self.latest_fused_signal.signal_id,
                        strategy_id=self.latest_fused_signal.strategy_id,
                        magic_number=settings.mt5.magic_number,
                        symbol=self.latest_market_state.symbol,
                        side=self.latest_fused_signal.side,
                        lot_size=risk_decision.lot_size,
                        requested_price=req_entry,
                        stop_loss=effective_sl,
                        take_profit=effective_tp,
                        created_at=datetime.now(timezone.utc)
                    )
                    order_result = adapter.submit_order(order)
            else:
                logger.info(f"Primary account #{primary_acc_id} trading paused: {primary_reason}")

            # Member execution must use isolated per-account workers. The old
            # shared-terminal login rotation could execute one member's order
            # on another account, so the fleet dispatch path is disabled.

        result = {
            "type": "TICK_STEP",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "market_state": self.latest_market_state.model_dump() if self.latest_market_state else None,
            "candidate_setups": [s.model_dump() for s in self.latest_candidate_setups],
            "fused_signal": self.latest_fused_signal.model_dump() if self.latest_fused_signal else None,
            "open_positions": [p.model_dump() for p in adapter.get_open_positions()],
            "order_result": order_result.model_dump() if order_result else None
        }
        self.broadcast(result)
        return result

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
            "verified_account_mode": getattr(self.mt5_adapter, "get_verified_account_mode", lambda: "UNKNOWN")() if self.mt5_adapter else "UNKNOWN",
            "expected_account_mode": getattr(settings, "expected_account_mode", "DEMO").upper(),
            "open_positions": [p.model_dump(mode="json") for p in adapter.get_open_positions()],
            "performance": perf,
            "ai_provider": type(self.ai_analyst.provider).__name__,
            "last_heartbeat": datetime.now(timezone.utc).isoformat()
        }


# Global trading coordinator instance
coordinator = TradingCoordinator()
