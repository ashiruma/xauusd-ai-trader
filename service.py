"""
Unified Trading Coordinator and Lifecycle Orchestrator for XAUUSD.
Connects Market Data -> Market State -> Strategy Engine -> AI Analyst ->
Signal Fusion -> Deterministic Risk Engine -> Execution -> Journaling.
"""

from datetime import datetime, timezone, timedelta
import json
import logging
import math
import os
from pathlib import Path
import time
from typing import Dict, List, Optional, Any, Set
import uuid

from config.settings import settings, TradingMode, DataMode, MarketRegimeType
from data.models import Tick, Candle, MarketState, CandidateSetup, FusedSignal, Order, OrderSide, OrderStatus, Position, TradeRecord, AISignalDecision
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
from strategy.h1_macro_breakout import H1MacroBreakoutStrategy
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
from engine_profiles import build_profile_components, evaluate_profile_risk

logger = logging.getLogger(__name__)


class TradingCoordinator:
    def __init__(self):
        self.feed: MarketDataEngine = feed
        self.state_engine = MarketStateEngine(self.feed)
        
        # Engine profiles:
        #   OCT19_PROVEN       - restored Oct 19 decision pipeline (legacy_oct19/)
        #   H1_MACRO_BREAKOUT  - validated H1/H4 macro Donchian breakout (uncapped H1 ATR SL, 2.5R TP)
        #   CURRENT            - multi-strategy post-Oct-19 stack
        self.engine_profile: str = str(getattr(settings, "engine_profile", "OCT19_PROVEN")).upper()
        self.use_oct19_core: bool = self.engine_profile == "OCT19_PROVEN"
        self.use_h1_macro_profile: bool = self.engine_profile == "H1_MACRO_BREAKOUT"

        self.orderflow_engine = orderflow_engine
        self.orderflow_feed_manager = orderflow_feed_manager

        self.strategies, self.fusion_engine = build_profile_components(
            self.engine_profile,
            orderflow_engine=self.orderflow_engine,
        )
        self.ai_analyst = AIAnalyst()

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
        self._history_sync_verified: bool = False
        self._history_sync_error: Optional[str] = None
        self._governor_state_ok: bool = True
        self._governor_state_load_error: Optional[str] = None
        self._bootstrapped_day: Optional[Any] = None
        self._last_deal_sync_ts: float = 0.0
        self._last_state_record_ts: float = 0.0
        self._last_step_ts: float = 0.0
        self._last_setup_record_map: Dict[str, float] = {}
        self._perf_cache: Optional[Dict[str, Any]] = None
        self._perf_cache_ts: float = 0.0
        self._governor_state_path: Optional[Path] = None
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
        self._last_pyramid_time: Optional[datetime] = None

        # Prime market state and risk metrics without blocking import on live MT5 IPC
        if settings.trading_mode != TradingMode.LIVE or self.mt5_adapter._connected:
            self.prime_initial_state()
        else:
            self.latest_market_state = self.state_engine.build_current_state(
                open_positions_count=0,
                is_news_active=False
            )

    def _resolve_governor_state_path(self) -> Path:
        if self._governor_state_path is not None:
            return self._governor_state_path
        return Path(getattr(settings.risk, "governor_state_path", "data/daily_governor_state.json"))

    def _load_governor_state(self) -> Dict[str, Any]:
        path = self._resolve_governor_state_path()
        try:
            if not path.exists():
                return {}
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                self._governor_state_ok = True
                self._governor_state_load_error = None
                return {k: v for k, v in data.items() if "MagicMock" not in str(k)}
            raise ValueError("governor state file is not a JSON object")
        except Exception as exc:
            self._governor_state_ok = False
            self._governor_state_load_error = f"Daily governor state could not be read: {exc}"
            logger.error("%s (%s)", self._governor_state_load_error, path)
            return {}

    def _save_governor_state(self, state_map: Dict[str, Any]) -> bool:
        path = self._resolve_governor_state_path()
        tmp_path = path.with_name(path.name + f".{uuid.uuid4().hex}.tmp")
        try:
            if self._governor_state_load_error:
                raise RuntimeError(self._governor_state_load_error)
            clean_map = {k: v for k, v in state_map.items() if "MagicMock" not in str(k)}
            path.parent.mkdir(parents=True, exist_ok=True)
            with tmp_path.open("w", encoding="utf-8", newline="") as handle:
                json.dump(clean_map, handle, indent=2)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_path, path)
            self._governor_state_ok = True
            return True
        except Exception as exc:
            self._governor_state_ok = False
            logger.error("Could not persist daily governor state to %s: %s", path, exc)
            try:
                tmp_path.unlink(missing_ok=True)
            except Exception:
                pass
            return False

    def sync_broker_closed_deals(self, bootstrap: bool = False) -> Optional[List[Dict[str, Any]]]:
        """
        Reconciles real closed MT5 broker deals with RiskEngine and MultiAccountGovernor
        so daily P&L, 5-win daily profit lock, consecutive-loss circuit breakers, and
        post-stopout cooldowns stay strictly synchronized with live broker executions.
        """
        if not self.mt5_adapter or not self.mt5_adapter.is_connected():
            self._history_sync_verified = False
            self._history_sync_error = "MT5 terminal disconnected"
            return None

        now_ts = time.time()
        now_utc = datetime.now(timezone.utc)
        today_utc = now_utc.date()

        if self._deals_bootstrapped and self._bootstrapped_day is not None and self._bootstrapped_day != today_utc:
            bootstrap = True

        if not bootstrap and self._deals_bootstrapped and (now_ts - self._last_deal_sync_ts) < 3.0:
            return []
        self._last_deal_sync_ts = now_ts

        try:
            deals = self.mt5_adapter.get_closed_deals(days=180)
            if deals is None:
                history_status = self.mt5_adapter.get_history_state_status()
                self._history_sync_verified = False
                self._history_sync_error = str(history_status.get("last_error") or "Broker history unavailable")
                logger.error("Daily risk reconciliation paused: %s", self._history_sync_error)
                db.record_system_event(
                    severity="CRITICAL",
                    component="TradingCoordinator",
                    event_type="BROKER_HISTORY_UNVERIFIED",
                    message=f"{self._history_sync_error}; daily counters were preserved and new entries are blocked",
                )
                return None
            acc_info = self.mt5_adapter.get_account_info()
            primary_acc_id = str(acc_info.get("login") or settings.mt5.login or "ACTIVE").strip()
            raw_equity = acc_info.get("equity")
            if raw_equity is None or float(raw_equity) <= 0:
                self._history_sync_verified = False
                self._history_sync_error = f"Invalid broker equity during reconciliation: {raw_equity}"
                logger.error(self._history_sync_error)
                return None
            cur_equity = float(raw_equity)
            cur_balance = float(acc_info.get("balance") if acc_info.get("balance") is not None else cur_equity)
            if not self.risk_engine.risk_state_ready and not self.risk_engine._save_persisted_state(primary_acc_id):
                self._history_sync_verified = False
                self._history_sync_error = "Risk state remains unavailable"
                return None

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
            if any(int(item[1].get("deal_id") or item[1].get("ticket") or 0) <= 0 for item in parsed_today):
                self._history_sync_verified = False
                self._history_sync_error = "Broker history contains a closed deal without a stable deal identifier"
                logger.error(self._history_sync_error)
                return None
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
                    # Reconcile every deal from the current UTC day, including losses before this service boot.
                    raw_today_pnl = round(sum(float(item[1].get("pnl", 0.0)) for item in parsed_today), 2)
                    session_start_dt = day_start_utc
                    inferred_start_bal = round(max(1.0, cur_balance - raw_today_pnl), 2)
                    state_map[primary_acc_id] = {
                        "date": str(today_utc),
                        "session_start_ts": session_start_dt.isoformat(),
                        "starting_balance": inferred_start_bal,
                    }
                    self._save_governor_state(state_map)

                # Load persisted peak equity and active cross-restart cooldowns BEFORE replaying today's deals
                self.risk_engine.load_or_initialize_baseline(primary_acc_id, cur_equity, now=now_utc)
                # A successful-but-empty or truncated broker history response cannot erase
                # same-day state that was already persisted from identified broker deals.
                persisted_ids = set(getattr(self.risk_engine, "processed_deal_ids", set()))
                broker_deal_ids = {int(item.get("deal_id") or item.get("ticket") or 0) for item in deals}
                missing_persisted_ids = persisted_ids - broker_deal_ids
                if missing_persisted_ids or (not deals and (
                    abs(float(getattr(self.risk_engine, "daily_pnl", 0.0) or 0.0)) > 0.0
                    or int(getattr(self.risk_engine, "daily_total_trades", 0) or 0) > 0
                )):
                    self._history_sync_verified = False
                    self._history_sync_error = (
                        "Broker history omitted persisted same-day deal IDs"
                        if missing_persisted_ids else "Broker history is empty while persisted same-day trade state exists"
                    )
                    logger.critical("Entry reconciliation blocked: %s", self._history_sync_error)
                    return None
                persisted_cooldown = self.risk_engine.cooldown_until
                persisted_dir_cd = dict(self.risk_engine.directional_cooldown_until)
                persisted_win_round_sess = getattr(self.risk_engine, "win_round_paused_session", None)
                persisted_win_round_until = getattr(self.risk_engine, "win_round_pause_until", None)

                self.risk_engine.current_day = today_utc
                self.risk_engine.daily_starting_equity = round(max(1.0, inferred_start_bal), 2)
                self.risk_engine.daily_pnl = 0.0
                self.risk_engine.processed_deal_ids = set()
                # Preserve a same-day persisted entry lockout (for example, an equity
                # drawdown trigger that has no corresponding realized deal).
                if self.risk_engine.daily_entry_lockout_date != str(today_utc):
                    self.risk_engine.daily_entry_lockout_date = None
                    self.risk_engine.daily_entry_lockout_reason = None
                self.risk_engine.daily_profitable_trades = 0
                self.risk_engine.daily_total_trades = 0
                self.risk_engine.session_trade_counts = {}
                self.risk_engine.is_daily_profit_locked = False
                self.risk_engine.round_winning_trades = 0
                self.risk_engine.win_round_paused_session = None
                self.risk_engine.win_round_pause_until = None
                self.risk_engine.consecutive_losses = 0
                self.risk_engine.cooldown_until = None
                self.risk_engine.directional_consecutive_losses = {"BUY": 0, "SELL": 0}
                self.risk_engine.directional_cooldown_until = {"BUY": None, "SELL": None}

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
                session.round_winning_trades = 0
                session.win_round_paused_session = None
                session.win_round_pause_until = None
                session.is_daily_locked = False
                session.lock_reason = None
                session.last_trade_exit_time = None
                session.last_loss_exit_time = None

                from state.structure import MarketStructureAnalyzer
                for exit_dt, d in parsed_today:
                    t_id = int(d["ticket"])
                    self._processed_closed_tickets.add(t_id)
                    self.risk_engine.processed_deal_ids.add(t_id)
                    pnl = float(d.get("pnl", 0.0))
                    d_side = d.get("side")
                    d_sess = MarketStructureAnalyzer.determine_session(exit_dt).value
                    self.risk_engine.update_account_metrics(
                        cur_equity,
                        trade_pnl=pnl,
                        current_time=exit_dt,
                        trade_side=d_side,
                        trade_session=d_sess,
                        account_id=primary_acc_id,
                        persist=False,
                        count_trade=bool(d.get("position_closed", True)),
                        trade_outcome_pnl=(float(d.get("position_realized_pnl", pnl)) if d.get("position_closed", True) else None),
                    )
                    multi_account_governor.record_account_trade(
                        primary_acc_id,
                        pnl=float(d.get("position_realized_pnl", pnl)) if d.get("position_closed", True) else pnl,
                        current_date=today_utc,
                        exit_time=exit_dt,
                        trade_session=d_sess,
                        count_trade=bool(d.get("position_closed", True)),
                        realized_pnl_delta=pnl,
                    )
                    newly_synced.append(d)

                # Keep whichever cooldown extends further (persisted vs replayed)
                if persisted_cooldown and persisted_cooldown > now_utc:
                    if self.risk_engine.cooldown_until is None or persisted_cooldown > self.risk_engine.cooldown_until:
                        self.risk_engine.cooldown_until = persisted_cooldown
                if persisted_win_round_until and persisted_win_round_until > now_utc:
                    if self.risk_engine.win_round_pause_until is None or persisted_win_round_until > self.risk_engine.win_round_pause_until:
                        self.risk_engine.win_round_pause_until = persisted_win_round_until
                if persisted_win_round_sess and not self.risk_engine.win_round_paused_session:
                    cur_round_key = self.risk_engine._resolve_round_key(now_utc)
                    if persisted_win_round_sess == cur_round_key:
                        self.risk_engine.win_round_paused_session = persisted_win_round_sess
                        self.risk_engine.round_winning_trades = max(
                            self.risk_engine.round_winning_trades,
                            int(getattr(settings.risk, "wins_per_round", 2) or 2),
                        )
                for sk in ("BUY", "SELL"):
                    pcd = persisted_dir_cd.get(sk)
                    if pcd and pcd > now_utc:
                        cur_dcd = self.risk_engine.directional_cooldown_until.get(sk)
                        if cur_dcd is None or pcd > cur_dcd:
                            self.risk_engine.directional_cooldown_until[sk] = pcd
                if not self.risk_engine._save_persisted_state(primary_acc_id) or not self._governor_state_ok:
                    self._history_sync_verified = False
                    self._history_sync_error = "Risk or governor state persistence failed after broker history replay"
                    return None

                session.current_balance = round(cur_balance, 2)
                self._deals_bootstrapped = True
                self._bootstrapped_day = today_utc
                self._history_sync_verified = True
                self._history_sync_error = None
                return newly_synced

            from state.structure import MarketStructureAnalyzer
            for exit_dt, d in parsed_today:
                t_id = int(d.get("deal_id") or d["ticket"])
                if t_id in self._processed_closed_tickets or t_id in self.risk_engine.processed_deal_ids:
                    continue
                self._processed_closed_tickets.add(t_id)
                self.risk_engine.processed_deal_ids.add(t_id)
                pnl = float(d.get("pnl", 0.0))
                d_side = d.get("side")
                d_sess = MarketStructureAnalyzer.determine_session(exit_dt).value
                self.risk_engine.update_account_metrics(
                    cur_equity,
                    trade_pnl=pnl,
                    current_time=exit_dt,
                    trade_side=d_side,
                    trade_session=d_sess,
                    account_id=primary_acc_id,
                    persist=False,
                    count_trade=bool(d.get("position_closed", True)),
                    trade_outcome_pnl=(float(d.get("position_realized_pnl", pnl)) if d.get("position_closed", True) else None),
                )
                if not self.risk_engine._save_persisted_state(primary_acc_id):
                    self._history_sync_verified = False
                    self._history_sync_error = "Risk state persistence failed while applying broker deal"
                    return None
                multi_account_governor.record_account_trade(
                    primary_acc_id,
                    pnl=float(d.get("position_realized_pnl", pnl)) if d.get("position_closed", True) else pnl,
                    new_balance=cur_balance,
                    current_date=exit_dt.date(),
                    exit_time=exit_dt,
                    trade_session=d_sess,
                    count_trade=bool(d.get("position_closed", True)),
                    realized_pnl_delta=pnl,
                )
                newly_synced.append(d)
                self.broadcast({
                    "type": "BROKER_DEAL_SYNCED",
                    "deal": d,
                    "daily_pnl": round(self.risk_engine.daily_pnl, 2),
                    "timestamp": now_utc.isoformat()
                })

            if not self.risk_engine._save_persisted_state(primary_acc_id):
                self._history_sync_verified = False
                self._history_sync_error = "Risk state persistence failed after incremental history reconciliation"
                return None
            if not self._governor_state_ok:
                self._history_sync_verified = False
                self._history_sync_error = "Daily governor state persistence failed"
                return None
            self._history_sync_verified = True
            self._history_sync_error = None
            return newly_synced
        except Exception as e:
            self._history_sync_verified = False
            self._history_sync_error = str(e)
            logger.error("Broker closed-deal reconciliation failed: %s", e)
            db.record_system_event(
                severity="CRITICAL",
                component="TradingCoordinator",
                event_type="BROKER_HISTORY_RECONCILIATION_FAILED",
                message=f"{e}; new entries are blocked",
            )
            return None

    def prime_initial_state(self) -> None:
        """Prime latest_market_state with live broker quote and restore persisted risk state without wiping streaks."""
        try:
            adapter = self.get_active_adapter()
            if adapter and adapter.is_connected():
                acc_info = adapter.get_account_info()
                if acc_info and "equity" in acc_info and acc_info["equity"] > 0:
                    acc_id = str(acc_info.get("login") or settings.mt5.login or "ACTIVE").strip()
                    self.risk_engine.load_or_initialize_baseline(acc_id, float(acc_info["equity"]))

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
        adapter = self.get_active_adapter()
        primary_acc_id: Optional[str] = None
        if adapter and adapter.is_connected():
            try:
                acc = adapter.get_account_info()
                primary_acc_id = str(acc.get("login") or settings.mt5.login or "ACTIVE").strip()
                if new_equity is None or new_equity <= 0:
                    new_equity = float(acc.get("equity") or 0.0)
            except Exception:
                pass
        if new_equity is None or new_equity <= 0:
            new_equity = 50.0
        self.risk_engine.reset_drawdown_baseline(new_equity, account_id=primary_acc_id)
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
                session.round_winning_trades = 0
                session.win_round_paused_session = None
                session.win_round_pause_until = None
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
        raw_positions = adapter.get_open_positions()
        if isinstance(adapter, MT5ExecutionAdapter) and getattr(settings.risk, "filter_positions_by_magic", True):
            positions = [p for p in raw_positions if self._is_engine_managed_position(p)]
        else:
            positions = raw_positions
        pos_count = len(positions)
        prev_pos_count = getattr(self, "_last_open_pos_count", 0)
        self._last_open_pos_count = pos_count
        if prev_pos_count > 0 and pos_count == 0:
            self._last_trade_closed_monotonic = time.time()
            breather_sec = int(getattr(settings.risk, "post_trade_breather_seconds", 180) or 180)
            logger.info("Open position closed. Mandatory %ss anti-churn cooldown initiated.", breather_sec)

        if self.use_h1_macro_profile:
            # Validated H1/H4 macro breakout uses fixed structural 1.5x H1 ATR SL & 2.5R TP without early BE/trailing choke
            return []

        if not positions:
            self._initial_risk_dist_by_ticket.clear()
            return []

        open_tickets = {p.ticket for p in positions}
        for stale_ticket in [t for t in self._initial_risk_dist_by_ticket if t not in open_tickets]:
            del self._initial_risk_dist_by_ticket[stale_ticket]

        modifications = []
        point_size = settings.contract.point_size  # 0.01

        # Baseline profit collection settings (all driven by RiskConfig; no hidden hardcoded choke ratchets)
        be_trigger = settings.risk.break_even_trigger_points
        be_lock = settings.risk.break_even_lock_points
        be_min_r = float(getattr(settings.risk, "break_even_min_r_multiple", 0.0) or 0.0)
        trailing_trigger = settings.risk.trailing_trigger_points
        trailing_dist = settings.risk.trailing_distance_points
        trailing_min_r = float(getattr(settings.risk, "trailing_min_r_multiple", 0.0) or 0.0)
        pos_lock_enabled = bool(getattr(settings.risk, "enable_immediate_positive_lock", True))
        pos_lock_trigger = getattr(settings.risk, "positive_lock_trigger_points", 40.0)
        pos_lock_points = getattr(settings.risk, "positive_lock_points", 15.0)
        r_ratchet_enabled = bool(getattr(settings.risk, "enable_r_multiple_ratchet", False))
        r_ratchet_trigger = float(getattr(settings.risk, "r_multiple_ratchet_trigger", 1.35) or 1.35)
        r_ratchet_lock = float(getattr(settings.risk, "r_multiple_ratchet_lock", 0.35) or 0.35)
        step2_ratchet_enabled = bool(getattr(settings.risk, "enable_step2_ratchet", False))
        step2_trigger = float(getattr(settings.risk, "step2_ratchet_trigger_points", 260.0) or 260.0)
        step2_lock = float(getattr(settings.risk, "step2_ratchet_lock_points", 110.0) or 110.0)
        is_live_oct19 = self.use_oct19_core and settings.trading_mode == TradingMode.LIVE
        tier_label = "OCT19_INSTITUTIONAL" if is_live_oct19 else "STANDARD"
        launch_trailing_at_be = getattr(settings.risk, "launch_trailing_at_break_even", False)

        if not is_live_oct19 and getattr(settings.risk, "enable_adaptive_tiers", False):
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
            eff_be_trigger = max(be_trigger, round(be_min_r * risk_points, 1)) if (is_live_oct19 and be_min_r > 0) else be_trigger
            if launch_trailing_at_be:
                eff_trail_trigger = eff_be_trigger
            elif is_live_oct19 and trailing_min_r > 0:
                eff_trail_trigger = max(trailing_trigger, round(trailing_min_r * risk_points, 1))
            else:
                eff_trail_trigger = trailing_trigger

            if pos.side == OrderSide.BUY:
                profit_points = (current_bid - pos.entry_price) / point_size
                new_sl = pos.stop_loss

                # 0. Immediate Positive Profit Lock (opt-in only)
                if pos_lock_enabled and profit_points >= pos_lock_trigger:
                    target_pos_lock = round(pos.entry_price + (pos_lock_points * point_size), 2)
                    if new_sl < target_pos_lock:
                        new_sl = target_pos_lock

                # 1. Structural R-Multiple Profit Ratchet (opt-in only)
                if r_ratchet_enabled and profit_points >= (r_ratchet_trigger * risk_points):
                    target_r_lock = round(pos.entry_price + (r_ratchet_lock * risk_dist), 2)
                    if new_sl < target_r_lock:
                        new_sl = target_r_lock

                # 1b. Break-Even check
                if settings.risk.enable_break_even and profit_points >= eff_be_trigger:
                    target_be = round(pos.entry_price + (be_lock * point_size), 2)
                    if new_sl < target_be:
                        new_sl = target_be

                # 1c. Mid-Target Profit Ratchet (opt-in only)
                if step2_ratchet_enabled and profit_points >= step2_trigger:
                    target_s2 = round(pos.entry_price + (step2_lock * point_size), 2)
                    if new_sl < target_s2:
                        new_sl = target_s2

                # 2. Dynamic Trailing Stop check (launches at break-even when configured)
                if settings.risk.enable_trailing_stop and profit_points >= eff_trail_trigger:
                    target_trail = round(current_bid - (trailing_dist * point_size), 2)
                    # When launched at break-even, ensure SL never falls below the locked break-even floor
                    if settings.risk.enable_break_even and profit_points >= eff_be_trigger:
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
                        if new_sl > (pos.entry_price + (be_lock * point_size)):
                            trigger_type = "TRAILING_STOP"
                        elif settings.risk.enable_break_even and profit_points >= eff_be_trigger:
                            trigger_type = "BREAK_EVEN"
                        else:
                            trigger_type = "POSITIVE_LOCK"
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

                # 0. Immediate Positive Profit Lock (opt-in only)
                if pos_lock_enabled and profit_points >= pos_lock_trigger:
                    target_pos_lock = round(pos.entry_price - (pos_lock_points * point_size), 2)
                    if pos.stop_loss == 0.0 or target_pos_lock < new_sl:
                        new_sl = target_pos_lock

                # 1. Structural R-Multiple Profit Ratchet (opt-in only)
                if r_ratchet_enabled and profit_points >= (r_ratchet_trigger * risk_points):
                    target_r_lock = round(pos.entry_price - (r_ratchet_lock * risk_dist), 2)
                    if pos.stop_loss == 0.0 or target_r_lock < new_sl:
                        new_sl = target_r_lock

                # 1b. Break-Even check
                if settings.risk.enable_break_even and profit_points >= eff_be_trigger:
                    target_be = round(pos.entry_price - (be_lock * point_size), 2)
                    if pos.stop_loss == 0.0 or target_be < new_sl:
                        new_sl = target_be

                # 1c. Mid-Target Profit Ratchet (opt-in only)
                if step2_ratchet_enabled and profit_points >= step2_trigger:
                    target_s2 = round(pos.entry_price - (step2_lock * point_size), 2)
                    if pos.stop_loss == 0.0 or target_s2 < new_sl:
                        new_sl = target_s2

                # 2. Dynamic Trailing Stop check (launches at break-even when configured)
                if settings.risk.enable_trailing_stop and profit_points >= eff_trail_trigger:
                    target_trail = round(current_ask + (trailing_dist * point_size), 2)
                    # When launched at break-even, ensure SL never falls below the locked break-even ceiling
                    if settings.risk.enable_break_even and profit_points >= eff_be_trigger:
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
                        if new_sl < (pos.entry_price - (be_lock * point_size)):
                            trigger_type = "TRAILING_STOP"
                        elif settings.risk.enable_break_even and profit_points >= eff_be_trigger:
                            trigger_type = "BREAK_EVEN"
                        else:
                            trigger_type = "POSITIVE_LOCK"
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
                for closed_trade in adapter.pop_closed_trades():
                    net_trade_pnl = round(closed_trade.pnl - closed_trade.commission, 2)
                    from state.structure import MarketStructureAnalyzer
                    closed_ts = closed_trade.exit_time or tick.time or datetime.now(timezone.utc)
                    closed_sess = MarketStructureAnalyzer.determine_session(closed_ts).value
                    self.risk_engine.update_account_metrics(
                        adapter.equity,
                        trade_pnl=net_trade_pnl,
                        current_time=closed_ts,
                        trade_side=closed_trade.side,
                        trade_session=closed_sess,
                        persist=False,
                    )
                    self.broadcast({
                        "type": "POSITION_CLOSED",
                        "trade": closed_trade.model_dump(mode="json"),
                        "timestamp": datetime.now(timezone.utc).isoformat()
                    })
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

        # 2. Trend-Maximizing Pyramiding on Locked-In Winning Positions
        order_result = None
        if open_positions and self.latest_market_state is not None:
            pyramid_order = self.evaluate_trend_pyramiding(self.latest_market_state, open_positions)
            if pyramid_order is not None:
                order_result = pyramid_order
                self.latest_order_result = pyramid_order

        # 3. Strategy Engine Evaluation (+ optional live CME GC Order Flow wall filter)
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

        # 4. AI Analysis (Non-blocking background queue)
        if order_result is None and self.latest_candidate_setups:
            # Enforce simultaneous BUY/SELL conflict veto BEFORE async AI dispatch so single-candidate callbacks cannot bypass it
            has_buy_setup = any(s.side == OrderSide.BUY for s in self.latest_candidate_setups)
            has_sell_setup = any(s.side == OrderSide.SELL for s in self.latest_candidate_setups)
            if has_buy_setup and has_sell_setup:
                self.latest_fused_signal = self.fusion_engine.fuse(
                    market_state=self.latest_market_state,
                    candidate_setups=list(self.latest_candidate_setups),
                    ai_decision=None,
                )
            else:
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
                    if not (order_result and order_result.status in (OrderStatus.FILLED, OrderStatus.PARTIALLY_FILLED)):
                        self._release_h1_daily_lock(primary_candidate.strategy_id, primary_candidate.timestamp)
                else:
                    # Submit to non-blocking background analysis queue with full candidate set
                    if not self._ai_analysis_in_flight or (now_ts - self._last_ai_submitted_ts) >= 3.0:
                        self._ai_analysis_in_flight = True
                        self._last_ai_submitted_ts = now_ts
                        self._last_ai_setup_key = cand_key
                        self.ai_analyst.submit_analysis(
                            market_state=self.latest_market_state,
                            candidate_setup=primary_candidate,
                            news_status=news_status.value,
                            callback=self.on_ai_decision_returned,
                            candidate_setups=list(self.latest_candidate_setups),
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

    def _release_h1_daily_lock(self, strategy_id: Optional[str], signal_ts: Optional[datetime]) -> None:
        """Release H1MacroBreakoutStrategy's daily lock if a candidate signal did not fill."""
        if strategy_id != "XAU_H1_MACRO_BREAKOUT":
            return
        sig_day = signal_ts.date() if signal_ts is not None else None
        for strat in self.strategies:
            if getattr(strat, "strategy_id", None) == "XAU_H1_MACRO_BREAKOUT" and hasattr(strat, "release_daily_lock"):
                strat.release_daily_lock(sig_day)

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
            if candidate_setup is not None:
                self._release_h1_daily_lock(candidate_setup.strategy_id, candidate_setup.timestamp)
            return

        # Fresh decision! Update latest AI decision, fuse signal, and evaluate execution
        self.latest_ai_decision = ai_decision
        submitted_setups = metadata.get("candidate_setups")
        if submitted_setups:
            setups_to_fuse = list(submitted_setups)
        elif candidate_setup:
            setups_to_fuse = [candidate_setup]
        else:
            setups_to_fuse = list(self.latest_candidate_setups)

        self.latest_fused_signal = self.fusion_engine.fuse(
            market_state=self.latest_market_state,
            candidate_setups=setups_to_fuse,
            ai_decision=ai_decision
        )

        order_res = self._evaluate_and_execute_signal(self.latest_fused_signal)
        if order_res:
            self.latest_order_result = order_res
        if candidate_setup is not None and not (
            order_res and order_res.status in (OrderStatus.FILLED, OrderStatus.PARTIALLY_FILLED)
        ):
            self._release_h1_daily_lock(candidate_setup.strategy_id, candidate_setup.timestamp)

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

    def _apply_final_stop_risk_cap(self, order: Order, equity: float, symbol_specs: Any, risk_budget_usd: float) -> tuple[bool, str, float, float]:
        from risk.position_sizer import PositionSizer

        if isinstance(self.get_active_adapter(), MT5ExecutionAdapter) and (
            symbol_specs is None or getattr(symbol_specs, "quote_timestamp", None) is None
        ):
            return False, "Fresh broker symbol specifications are unavailable", 0.0, 0.0
        currency = str(getattr(symbol_specs, "currency", "USD")).upper() if symbol_specs is not None else "USD"
        if currency not in {"USD", "USC", "CENT"}:
            return False, f"Unsupported account currency for risk sizing: {currency or 'UNKNOWN'}", 0.0, 0.0
        point_size = float(getattr(symbol_specs, "point_size", settings.contract.point_size) if symbol_specs is not None else settings.contract.point_size)
        contract_size = float(getattr(symbol_specs, "contract_size", settings.contract.contract_size) if symbol_specs is not None else settings.contract.contract_size)
        min_volume = float(getattr(symbol_specs, "min_volume", settings.contract.min_lot) if symbol_specs is not None else settings.contract.min_lot)
        max_volume = float(getattr(symbol_specs, "max_volume", settings.contract.max_lot) if symbol_specs is not None else settings.contract.max_lot)
        volume_step = float(getattr(symbol_specs, "volume_step", settings.contract.lot_step) if symbol_specs is not None else settings.contract.lot_step)
        # Broker equity is normalized to USD; XAUUSD stop exposure from the actual
        # contract size is already USD, so do not apply the USC balance factor twice.
        currency_to_usd = 1.0
        budget = float(risk_budget_usd or 0.0)
        if min(point_size, contract_size, min_volume, max_volume, volume_step, budget, float(equity or 0.0)) <= 0:
            return False, "Final-stop risk calculation has invalid broker/account inputs", 0.0, 0.0
        observed_spread = self.latest_market_state.spread_points if self.latest_market_state else 0.0
        spread_points = max(float(getattr(symbol_specs, "estimated_spread_points", 0.0) or 0.0), float(observed_spread or 0.0))
        commission = float(getattr(symbol_specs, "commission_per_lot_usd", settings.risk.estimated_commission_per_lot_usd) if symbol_specs is not None else settings.risk.estimated_commission_per_lot_usd)
        slippage = float(getattr(symbol_specs, "slippage_allowance_points", settings.risk.max_slippage_points) if symbol_specs is not None else settings.risk.max_slippage_points)
        permitted_lot, _, stop_points = PositionSizer.calculate_lot_size(
            account_equity=equity,
            entry_price=float(order.requested_price),
            stop_loss=float(order.stop_loss),
            risk_pct=100.0,
            risk_ceiling_pct=100.0,
            max_risk_usd=budget,
            contract_size=contract_size,
            point_size=point_size,
            min_lot=min_volume,
            max_lot=max_volume,
            lot_step=volume_step,
            spread_points=spread_points,
            commission_per_lot=commission,
            slippage_points=slippage,
            account_currency_to_usd=currency_to_usd,
        )
        safe_lot = min(float(order.lot_size), float(permitted_lot))
        if safe_lot < min_volume:
            return False, f"Final stop minimum-volume risk exceeds the nominal USD budget {budget:.2f}", 0.0, 0.0
        loss_per_lot = (
            abs(float(order.requested_price) - float(order.stop_loss)) * contract_size * currency_to_usd
            + (spread_points + slippage) * point_size * contract_size * currency_to_usd
            + commission
        )
        actual_risk = safe_lot * loss_per_lot
        if actual_risk > budget + 1e-8:
            return False, f"Final order risk {actual_risk:.2f} exceeds nominal USD budget {budget:.2f}", 0.0, actual_risk
        return True, f"Final stop risk verified at {stop_points:.1f} points", round(safe_lot, 4), round(actual_risk, 2)

    @staticmethod
    def _estimated_cost_per_lot_usd(
        symbol_specs: Any,
        contract_size: float,
        point_size: float,
        account_currency_to_usd: float = 1.0,
        observed_spread_points: float = 0.0,
    ) -> float:
        commission = float(
            getattr(symbol_specs, "commission_per_lot_usd", settings.risk.estimated_commission_per_lot_usd)
            if symbol_specs is not None else settings.risk.estimated_commission_per_lot_usd
        )
        spread_points = max(
            float(getattr(symbol_specs, "estimated_spread_points", 0.0) or 0.0) if symbol_specs is not None else 0.0,
            float(observed_spread_points or 0.0),
        )
        slippage_points = float(
            getattr(symbol_specs, "slippage_allowance_points", settings.risk.max_slippage_points)
            if symbol_specs is not None else settings.risk.max_slippage_points
        )
        return commission + (spread_points + slippage_points) * point_size * contract_size * account_currency_to_usd

    @staticmethod
    def _estimate_open_positions_risk_usd(
        open_positions: List[Position],
        contract_size: float,
        account_currency_to_usd: float = 1.0,
        trading_cost_per_lot_usd: float = 0.0,
    ) -> float:
        """
        Compute aggregate worst-case dollar risk across currently open positions.
        Positions whose stop-loss is already locked at or past entry contribute only estimated costs.
        Positions without a stop-loss block new entries because their risk cannot be bounded.
        """
        total_risk = 0.0
        for p in open_positions or []:
            lots = float(getattr(p, "lots", 0.0) or 0.0)
            entry = float(getattr(p, "entry_price", 0.0) or 0.0)
            sl = float(getattr(p, "stop_loss", 0.0) or 0.0)
            side = getattr(p, "side", None)
            if lots <= 0 or entry <= 0:
                continue
            if sl <= 0:
                # An unprotected position has unbounded loss relative to the configured stop model.
                return float("inf")
            elif side == OrderSide.BUY:
                dist = max(0.0, entry - sl)
            elif side == OrderSide.SELL:
                dist = max(0.0, sl - entry)
            else:
                dist = abs(entry - sl)
            total_risk += (dist * contract_size * account_currency_to_usd + trading_cost_per_lot_usd) * lots
        return round(total_risk, 2)

    @staticmethod
    def _is_engine_managed_position(pos: Position) -> bool:
        """Return True if this position belongs to this trading engine's magic number (or magic filtering is off)."""
        if not getattr(settings.risk, "filter_positions_by_magic", True):
            return True
        pos_magic = getattr(pos, "magic_number", None)
        if pos_magic is None:
            return True
        return int(pos_magic) == int(settings.mt5.magic_number)

    @staticmethod
    def _is_position_profit_locked(pos: Position) -> bool:
        """Return True if the position's Stop Loss is strictly locked in profit past entry."""
        if pos.stop_loss <= 0 or pos.entry_price <= 0:
            return False
        if pos.side == OrderSide.BUY:
            return pos.stop_loss > pos.entry_price
        if pos.side == OrderSide.SELL:
            return pos.stop_loss < pos.entry_price
        return False

    def evaluate_trend_pyramiding(
        self,
        market_state: MarketState,
        raw_open_positions: Optional[List[Position]] = None,
    ) -> Optional[Order]:
        """
        Lock-First Trend Pyramiding:
        When existing position(s) are winning and have locked profit (SL past entry),
        and the trend remains confirmed with sufficient favorable extension, open an
        additional trade in the same trend direction to maximize winning runs.
        """
        if not getattr(settings.risk, "enable_trend_pyramiding", True):
            return None
        if self.use_h1_macro_profile or market_state is None:
            return None

        adapter = self.get_active_adapter()
        if not adapter or not adapter.is_connected():
            return None

        positions_source = raw_open_positions if raw_open_positions is not None else adapter.get_open_positions()
        if isinstance(adapter, MT5ExecutionAdapter) and getattr(settings.risk, "filter_positions_by_magic", True):
            open_positions = [p for p in positions_source if self._is_engine_managed_position(p)]
        else:
            open_positions = list(positions_source or [])

        if not open_positions:
            return None

        max_add_ons = int(getattr(settings.risk, "pyramid_max_add_ons", 2) or 0)
        if max_add_ons <= 0:
            return None

        # All open positions must share a single trend direction (never pyramid hedged books)
        sides = {p.side for p in open_positions if p.side in (OrderSide.BUY, OrderSide.SELL)}
        if len(sides) != 1:
            return None
        side = next(iter(sides))

        eval_now = market_state.timestamp if market_state.timestamp else datetime.now(timezone.utc)
        if eval_now.tzinfo is None:
            eval_now = eval_now.replace(tzinfo=timezone.utc)

        # Enforce minimum spacing between pyramid entries
        pyramid_cd = float(getattr(settings.risk, "pyramid_min_cooldown_seconds", 60) or 0)
        if self._last_pyramid_time is not None and pyramid_cd > 0:
            last_p = self._last_pyramid_time if self._last_pyramid_time.tzinfo is not None else self._last_pyramid_time.replace(tzinfo=timezone.utc)
            if 0.0 <= (eval_now - last_p).total_seconds() < pyramid_cd:
                return None

        bid = float(market_state.bid or market_state.current_price or 0.0)
        ask = float(market_state.ask or market_state.current_price or 0.0)
        if bid <= 0 or ask <= 0:
            return None

        # Lock-First Gate: existing trade(s) must be winning and profit-locked before scaling in
        require_lock = bool(getattr(settings.risk, "pyramid_require_profit_lock", True))
        for pos in open_positions:
            if side == OrderSide.BUY:
                if bid <= pos.entry_price:
                    return None
                if require_lock and not self._is_position_profit_locked(pos):
                    return None
            else:
                if ask >= pos.entry_price:
                    return None
                if require_lock and not self._is_position_profit_locked(pos):
                    return None

        # Trend Direction Confirmation
        price = float(market_state.current_price or bid)
        if side == OrderSide.BUY:
            if market_state.regime != MarketRegimeType.TREND_UP:
                return None
            if not (market_state.ema_9 > market_state.ema_21 and price >= market_state.ema_9):
                return None
            if market_state.m1_impulse_dollars <= -0.40 or market_state.rsi_14 > 78.0:
                return None
        else:
            if market_state.regime != MarketRegimeType.TREND_DOWN:
                return None
            if not (market_state.ema_9 < market_state.ema_21 and price <= market_state.ema_9):
                return None
            if market_state.m1_impulse_dollars >= 0.40 or market_state.rsi_14 < 22.0:
                return None

        # Favorable extension beyond the furthest open entry in trend direction
        point_sz = settings.contract.point_size
        min_step_pts = float(getattr(settings.risk, "pyramid_min_step_points", 100.0) or 100.0)
        if side == OrderSide.BUY:
            anchor_entry = max(p.entry_price for p in open_positions)
            extension_pts = (bid - anchor_entry) / point_sz
        else:
            anchor_entry = min(p.entry_price for p in open_positions)
            extension_pts = (anchor_entry - ask) / point_sz

        if extension_pts < min_step_pts:
            return None

        # Concurrency check against tier & pyramid_max_add_ons
        acc_info = adapter.get_account_info()
        equity = float(acc_info.get("equity") or 0.0)
        cur_balance = float(acc_info.get("balance") or equity)
        if equity <= 0:
            return None

        tier_params = settings.risk.get_tier_parameters(equity)
        tier_max = int(tier_params.get("max_concurrent_positions", settings.risk.max_open_positions))
        all_locked = all(self._is_position_profit_locked(p) for p in open_positions)
        in_recovery = (self.yesterday_closing_balance is not None and cur_balance < self.yesterday_closing_balance)
        effective_tier_max = max(tier_max, 2) if (all_locked and not in_recovery) else tier_max
        allowed_total = min(settings.risk.max_open_positions, 1 + max_add_ons, effective_tier_max)
        if len(open_positions) >= allowed_total:
            return None

        # Construct ATR-scaled add-on signal in the confirmed trend direction
        atr = max(float(market_state.atr_14 or 0.0), 1.5)
        atr_mult = float(getattr(settings.risk, "atr_stop_multiplier", 1.10) or 1.10)
        min_sl_usd = float(getattr(settings.risk, "min_structural_stop_dollars", 1.80) or 1.80)
        max_sl_usd = float(getattr(settings.risk, "max_structural_stop_dollars", 6.50) or 6.50)
        target_rr = float(getattr(settings.risk, "target_rr_multiple", 2.00) or 2.00)
        sl_dist = round(min(max(atr_mult * atr, min_sl_usd), max_sl_usd), 2)

        if side == OrderSide.BUY:
            entry_px = round(ask, 2)
            sl_px = round(entry_px - sl_dist, 2)
            tp_px = round(entry_px + (target_rr * sl_dist), 2)
        else:
            entry_px = round(bid, 2)
            sl_px = round(entry_px + sl_dist, 2)
            tp_px = round(entry_px - (target_rr * sl_dist), 2)

        pyramid_signal = FusedSignal(
            signal_id=f"PYR_{uuid.uuid4().hex[:10]}",
            timestamp=eval_now,
            symbol=market_state.symbol,
            side=side,
            entry=entry_px,
            stop_loss=sl_px,
            take_profit=tp_px,
            risk_reward=target_rr,
            confidence=0.80,
            strategy_id="XAU_TREND_PYRAMID",
            market_regime=market_state.regime,
            reasons=[
                f"Trend pyramid add-on #{len(open_positions)} in {side.value} trend "
                f"(+{extension_pts:.0f} pts beyond ${anchor_entry:.2f}, existing positions profit-locked)"
            ],
            expiry=eval_now + timedelta(minutes=15),
            is_valid=True,
        )

        order_res = self._evaluate_and_execute_signal(pyramid_signal, is_pyramid_addon=True)
        if order_res and order_res.status in (OrderStatus.FILLED, OrderStatus.PARTIALLY_FILLED):
            self._last_pyramid_time = eval_now
            logger.info(
                "[TREND PYRAMID] Opened %s add-on #%s (%s lots @ $%.2f, SL=$%.2f, TP=$%.2f) on winning trend.",
                side.value,
                order_res.ticket,
                order_res.lot_size,
                float(order_res.filled_price or entry_px),
                order_res.stop_loss,
                order_res.take_profit,
            )
            self.broadcast({
                "type": "TREND_PYRAMID_EXECUTED",
                "ticket": order_res.ticket,
                "side": side.value,
                "lot_size": order_res.lot_size,
                "entry_price": float(order_res.filled_price or entry_px),
                "open_positions_count": len(open_positions) + 1,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            })
        return order_res

    def _evaluate_and_execute_signal(
        self,
        signal: Optional[FusedSignal] = None,
        is_pyramid_addon: bool = False,
    ) -> Optional[Order]:
        """
        Deterministic Risk Evaluation & Single Configured Account Execution
        for fused signals. Extracted from tick loop to enable decoupled execution.
        """
        adapter = self.get_active_adapter()
        target_signal = signal or self.latest_fused_signal
        if not target_signal or not target_signal.is_valid or target_signal.side not in (OrderSide.BUY, OrderSide.SELL):
            return None

        raw_open_positions = adapter.get_open_positions()
        verified_symbol_specs = None
        if isinstance(adapter, MT5ExecutionAdapter):
            position_status = adapter.get_position_state_status()
            if not position_status.get("verified"):
                reason = str(position_status.get("last_error") or "Broker positions are stale or unverified")
                logger.error("Entry blocked: %s", reason)
                db.record_system_event(
                    severity="CRITICAL",
                    component="TradingCoordinator",
                    event_type="ENTRY_BLOCKED_BROKER_POSITIONS_UNVERIFIED",
                    message=reason,
                    correlation_id=target_signal.signal_id,
                )
                return None
            if not self._deals_bootstrapped or not self._history_sync_verified:
                self.sync_broker_closed_deals(bootstrap=not self._deals_bootstrapped)
                if not self._deals_bootstrapped or not self._history_sync_verified:
                    logger.error("Entry blocked: broker history/risk reconciliation is not verified")
                    return None
            if not getattr(self.risk_engine, "risk_state_ready", True) or not self._governor_state_ok:
                logger.error("Entry blocked: risk/governor state is not durably available")
                return None
            verified_symbol_specs = adapter.get_symbol_specs()
            if verified_symbol_specs is None:
                logger.error("Entry blocked: fresh broker symbol specifications are unavailable")
                db.record_system_event(
                    severity="CRITICAL",
                    component="TradingCoordinator",
                    event_type="ENTRY_BLOCKED_SYMBOL_SPECS_UNVERIFIED",
                    message="Broker contract, volume, currency, or spread specifications could not be verified",
                    correlation_id=target_signal.signal_id,
                )
                return None
        if isinstance(adapter, MT5ExecutionAdapter) and getattr(settings.risk, "filter_positions_by_magic", True):
            open_positions = [p for p in raw_open_positions if self._is_engine_managed_position(p)]
        else:
            open_positions = raw_open_positions
        order_result = None

        all_existing_profit_locked = bool(open_positions) and all(
            self._is_position_profit_locked(p) for p in open_positions
        )

        if self.use_oct19_core:
            acc_info = adapter.get_account_info()
            primary_acc_id = str(acc_info.get("login") or settings.mt5.login or "ACTIVE").strip()
            raw_eq = acc_info.get("equity")
            if raw_eq is None or float(raw_eq) <= 0:
                logger.warning("Aborting order evaluation for account #%s: missing or non-positive broker equity (%s)", primary_acc_id, raw_eq)
                return None
            equity = float(raw_eq)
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
            max_pts = round(float(getattr(settings.risk, "max_structural_stop_dollars", 6.50)) / point_sz, 1)
            gate_reason = "ELIGIBLE"

            if enforce_live_shield:
                primary_session = multi_account_governor.get_or_register_account(
                    primary_acc_id,
                    current_balance=cur_balance,
                    current_date=eval_now.date()
                )
                # 1. Post-stopout stabilization cooldown (default 15m) & post-exit breather (default 3m)
                post_loss_cd = float(getattr(settings.risk, "post_loss_cooldown_seconds", 900) or 900)
                breather_cd = float(getattr(settings.risk, "post_trade_breather_seconds", 180) or 180)
                if primary_session.last_loss_exit_time is not None and post_loss_cd > 0:
                    loss_ts = primary_session.last_loss_exit_time
                    if loss_ts.tzinfo is None:
                        loss_ts = loss_ts.replace(tzinfo=timezone.utc)
                    since_loss = (eval_now - loss_ts).total_seconds()
                    if 0.0 <= since_loss < post_loss_cd:
                        can_proceed = False
                        gate_reason = f"Post-stopout stabilization cooldown active ({int(post_loss_cd - since_loss)}s remaining)."

                if can_proceed and primary_session.last_trade_exit_time is not None and breather_cd > 0:
                    exit_ts = primary_session.last_trade_exit_time
                    if exit_ts.tzinfo is None:
                        exit_ts = exit_ts.replace(tzinfo=timezone.utc)
                    since_exit = (eval_now - exit_ts).total_seconds()
                    if 0.0 <= since_exit < breather_cd:
                        can_proceed = False
                        gate_reason = f"Post-trade anti-whipsaw breather active ({int(breather_cd - since_exit)}s remaining)."

                # Immediate in-memory position close detector (blocks instant re-entries on MT5 deal latency)
                if can_proceed and breather_cd > 0:
                    since_closed_mono = time.time() - getattr(self, "_last_trade_closed_monotonic", 0.0)
                    if 0.0 <= since_closed_mono < breather_cd:
                        can_proceed = False
                        gate_reason = f"Mandatory in-memory anti-churn cooldown active ({int(breather_cd - since_closed_mono)}s remaining)."

                # 2. Separate realized-loss and daily-equity drawdown entry lockouts.
                if can_proceed and primary_session.starting_balance > 0 and getattr(settings.risk, "daily_entry_lockout_enabled", True):
                    if self.risk_engine.daily_entry_locked:
                        can_proceed = False
                        gate_reason = self.risk_engine.daily_entry_lockout_reason or "Daily entry lockout is active"
                    else:
                        realized_limit = getattr(settings.risk, "max_daily_realized_loss_pct", None)
                        if realized_limit is None:
                            realized_limit = settings.risk.max_daily_loss_pct
                        equity_limit = getattr(settings.risk, "max_daily_equity_drawdown_pct", None)
                        if equity_limit is None and getattr(settings.risk, "enforce_strict_daily_loss_cap", True):
                            equity_limit = settings.risk.max_daily_loss_pct
                        realized_pct = max(0.0, -primary_session.daily_realized_pnl) / primary_session.starting_balance * 100.0
                        equity_pct = max(0.0, primary_session.starting_balance - equity) / primary_session.starting_balance * 100.0
                        breach = None
                        if realized_limit is not None and realized_pct >= float(realized_limit):
                            breach = f"Realized daily loss {realized_pct:.2f}% >= {float(realized_limit):.2f}%"
                        elif equity_limit is not None and equity_pct >= float(equity_limit):
                            breach = f"Daily equity drawdown {equity_pct:.2f}% >= {float(equity_limit):.2f}%"
                        if breach:
                            self.risk_engine.trip_daily_entry_lockout(breach, current_time=eval_now, account_id=primary_acc_id)
                            can_proceed = False
                            gate_reason = breach

                # 3. Yesterday-Balance Capital Floor Shield (today_closing_balance > yesterday_closing_balance)
                if can_proceed:
                    spread_pts_now = self.latest_market_state.spread_points if self.latest_market_state else 25.0
                    guard_open_count = (
                        0
                        if (is_pyramid_addon and all_existing_profit_locked and cur_balance >= (self.yesterday_closing_balance or 0.0))
                        else len(open_positions)
                    )
                    can_proceed, max_pts, gate_reason = self.evaluate_yesterday_balance_guard(
                        current_balance=cur_balance,
                        current_equity=equity,
                        open_positions_count=guard_open_count,
                        spread_points=spread_pts_now,
                        now=eval_now,
                        daily_profitable_trades=primary_session.daily_profitable_trades,
                    )

                # 4. Mitigated Zone Lockout ($1.50 radius for 5 minutes)
                if can_proceed and not is_pyramid_addon and self._is_zone_mitigated(target_signal.side, req_entry, eval_now):
                    can_proceed = False
                    gate_reason = f"Mitigated zone lockout: {target_signal.side.value} near {req_entry:.2f} already traded within 5m."

            if can_proceed:
                saved_daily_pnl = self.risk_engine.daily_pnl
                prev_recent_sig = self.risk_engine._recent_signals.get(target_signal.strategy_id)
                prev_mitigated_zones = list(getattr(self.risk_engine, "_mitigated_zones", []))
                symbol_specs = verified_symbol_specs if isinstance(adapter, MT5ExecutionAdapter) else (
                    adapter.get_symbol_specs() if hasattr(adapter, "get_symbol_specs") else None
                )
                effective_contract_sz = getattr(symbol_specs, "contract_size", settings.contract.contract_size) if symbol_specs else settings.contract.contract_size
                effective_open_count = (
                    0
                    if (is_pyramid_addon and all_existing_profit_locked and equity < 100.0)
                    else len(open_positions)
                )
                try:
                    # Never let LegacyRiskEngine lock daily profit while current balance has not cleared yesterday's close
                    if self.yesterday_closing_balance is not None and cur_balance < (self.yesterday_closing_balance + 1.00) and saved_daily_pnl > 0:
                        self.risk_engine.daily_pnl = min(saved_daily_pnl, max(0.0, round(cur_balance - self.yesterday_closing_balance, 2)))
                    risk_decision = legacy_oct19.legacy_evaluate(
                        self.risk_engine,
                        signal=target_signal,
                        market_state=self.latest_market_state,
                        account_equity=equity,
                        open_positions_count=effective_open_count,
                        is_broker_connected=adapter.is_connected(),
                        symbol_specs=symbol_specs
                    )
                finally:
                    self.risk_engine.daily_pnl = saved_daily_pnl

                if risk_decision.approved and risk_decision.lot_size > 0:
                    exec_lot = risk_decision.lot_size
                    if is_pyramid_addon:
                        lot_scale = float(getattr(settings.risk, "pyramid_lot_scale", 1.0) or 1.0)
                        if lot_scale < 1.0:
                            min_v = getattr(symbol_specs, "min_volume", settings.contract.min_lot) if symbol_specs else settings.contract.min_lot
                            v_step = getattr(symbol_specs, "volume_step", settings.contract.lot_step) if symbol_specs else settings.contract.lot_step
                            step = v_step if v_step > 0 else 0.01
                            scaled = math.floor((exec_lot * lot_scale) / step) * step
                            exec_lot = round(max(min_v, scaled), 2)
                    # Enforce aggregate open-risk ceiling across all concurrent open positions
                    max_open_risk_pct = float(getattr(settings.risk, "max_total_open_risk_pct", 4.0) or 0.0)
                    if max_open_risk_pct > 0 and equity > 0:
                        account_currency_to_usd = 1.0
                        aggregate_cost_per_lot = self._estimated_cost_per_lot_usd(
                            symbol_specs, effective_contract_sz,
                            float(getattr(symbol_specs, "point_size", settings.contract.point_size) if symbol_specs else settings.contract.point_size),
                            account_currency_to_usd,
                            self.latest_market_state.spread_points if self.latest_market_state else 0.0,
                        )
                        existing_open_risk_usd = self._estimate_open_positions_risk_usd(
                            open_positions, effective_contract_sz, account_currency_to_usd, aggregate_cost_per_lot
                        )
                        lot_ratio = (exec_lot / risk_decision.lot_size) if risk_decision.lot_size > 0 else 1.0
                        proposed_risk_usd = float(risk_decision.risk_amount_usd or 0.0) * lot_ratio
                        total_open_risk_pct = (existing_open_risk_usd + proposed_risk_usd) / equity * 100.0
                        if total_open_risk_pct > max_open_risk_pct:
                            if prev_recent_sig is None:
                                self.risk_engine._recent_signals.pop(target_signal.strategy_id, None)
                            else:
                                self.risk_engine._recent_signals[target_signal.strategy_id] = prev_recent_sig
                            logger.warning(
                                "Signal %s rejected: aggregate open risk %.2f%% (existing $%.2f + new $%.2f) exceeds cap %.2f%%",
                                target_signal.signal_id, total_open_risk_pct, existing_open_risk_usd, proposed_risk_usd, max_open_risk_pct,
                            )
                            db.record_system_event(
                                severity="WARNING",
                                component="TradingCoordinator",
                                event_type="REJECT_MAX_AGGREGATE_OPEN_RISK",
                                message=f"Aggregate open risk {total_open_risk_pct:.2f}% exceeds limit {max_open_risk_pct:.2f}%",
                                correlation_id=target_signal.signal_id,
                            )
                            return None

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

                        # Ensure volatility-scaled stops up to max_structural_stop_dollars are permitted
                        # when account balance is healthy and not constrained by a tight surplus floor
                        struct_cap_pts = round(float(getattr(settings.risk, "max_structural_stop_dollars", 6.50)) / point_sz, 1)
                        if self.yesterday_closing_balance is None or (cur_balance - self.yesterday_closing_balance) < 1.00 or cur_balance >= 250.0:
                            max_pts = max(max_pts, struct_cap_pts)

                        bracket_ok, effective_sl, effective_tp, bracket_reason = self._resolve_bracket_levels(
                            side=target_signal.side,
                            entry=req_entry,
                            raw_sl=raw_sl,
                            raw_tp=raw_tp,
                            max_pts=max_pts,
                            point_sz=point_sz,
                            min_rr=float(getattr(settings.risk, "target_rr_multiple", 2.0)),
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
                    size_ok, size_reason, safe_lot, final_risk = self._apply_final_stop_risk_cap(
                        order, equity, symbol_specs, float(risk_decision.risk_amount_usd or 0.0)
                    )
                    if not size_ok:
                        db.record_system_event(
                            severity="WARNING",
                            component="TradingCoordinator",
                            event_type="REJECT_FINAL_STOP_RISK_BUDGET",
                            message=size_reason,
                            correlation_id=target_signal.signal_id,
                        )
                        return None
                    order.lot_size = safe_lot
                    order_result = adapter.submit_order(order)
                    if order_result and order_result.status in (OrderStatus.FILLED, OrderStatus.PARTIALLY_FILLED):
                        filled_px = float(order_result.filled_price or req_entry)
                        self._mitigated_live_zones.append((eval_now, target_signal.side, filled_px))
                        if order_result.ticket:
                            self._initial_risk_dist_by_ticket[order_result.ticket] = round(abs(filled_px - effective_sl), 2)
            else:
                logger.info(f"Primary account #{primary_acc_id} live shield hold: {gate_reason}")

        elif target_signal.is_valid and target_signal.side in (OrderSide.BUY, OrderSide.SELL):
            acc_info = adapter.get_account_info()
            primary_acc_id = str(acc_info.get("login") or settings.mt5.login or "ACTIVE").strip()
            raw_eq = acc_info.get("equity")
            if raw_eq is None or float(raw_eq) <= 0:
                logger.warning("Aborting order evaluation for account #%s: missing or non-positive broker equity (%s)", primary_acc_id, raw_eq)
                return None
            equity = float(raw_eq)
            req_entry = target_signal.entry
            raw_sl = target_signal.stop_loss
            raw_tp = target_signal.take_profit
            point_sz = settings.contract.point_size

            # 5a. Primary connection execution
            eval_now = self.latest_market_state.timestamp if self.latest_market_state else datetime.now(timezone.utc)
            can_trade_primary, primary_reason = multi_account_governor.can_account_trade(
                primary_acc_id,
                equity,
                current_date=eval_now.date() if hasattr(eval_now, "date") else None,
                now=eval_now
            )
            if can_trade_primary:
                prev_recent_sig = self.risk_engine._recent_signals.get(target_signal.strategy_id)
                prev_mitigated_zones = list(getattr(self.risk_engine, "_mitigated_zones", []))
                symbol_specs = verified_symbol_specs if isinstance(adapter, MT5ExecutionAdapter) else (
                    adapter.get_symbol_specs() if hasattr(adapter, "get_symbol_specs") else None
                )
                effective_contract_sz = getattr(symbol_specs, "contract_size", settings.contract.contract_size) if symbol_specs else settings.contract.contract_size
                effective_open_count = (
                    0
                    if (is_pyramid_addon and all_existing_profit_locked and equity < 100.0)
                    else len(open_positions)
                )
                risk_decision = self.risk_engine.evaluate(
                    signal=target_signal,
                    market_state=self.latest_market_state,
                    account_equity=equity,
                    open_positions_count=effective_open_count,
                    is_broker_connected=adapter.is_connected(),
                    symbol_specs=symbol_specs,
                    account_id=primary_acc_id
                )

                if risk_decision.approved and risk_decision.lot_size > 0:
                    exec_lot = risk_decision.lot_size
                    min_v = getattr(symbol_specs, "min_volume", settings.contract.min_lot) if symbol_specs else settings.contract.min_lot
                    v_step = getattr(symbol_specs, "volume_step", settings.contract.lot_step) if symbol_specs else settings.contract.lot_step
                    if is_pyramid_addon:
                        lot_scale = float(getattr(settings.risk, "pyramid_lot_scale", 1.0) or 1.0)
                        if lot_scale < 1.0:
                            step = v_step if v_step > 0 else 0.01
                            scaled = math.floor((exec_lot * lot_scale) / step) * step
                            exec_lot = round(max(min_v, scaled), 2)
                    # Enforce aggregate open-risk ceiling across all concurrent open positions
                    max_open_risk_pct = float(getattr(settings.risk, "max_total_open_risk_pct", 4.0) or 0.0)
                    if max_open_risk_pct > 0 and equity > 0:
                        account_currency_to_usd = 1.0
                        aggregate_cost_per_lot = self._estimated_cost_per_lot_usd(
                            symbol_specs, effective_contract_sz,
                            float(getattr(symbol_specs, "point_size", settings.contract.point_size) if symbol_specs else settings.contract.point_size),
                            account_currency_to_usd,
                            self.latest_market_state.spread_points if self.latest_market_state else 0.0,
                        )
                        existing_open_risk_usd = self._estimate_open_positions_risk_usd(
                            open_positions, effective_contract_sz, account_currency_to_usd, aggregate_cost_per_lot
                        )
                        lot_ratio = (exec_lot / risk_decision.lot_size) if risk_decision.lot_size > 0 else 1.0
                        proposed_risk_usd = float(risk_decision.risk_amount_usd or 0.0) * lot_ratio
                        total_open_risk_pct = (existing_open_risk_usd + proposed_risk_usd) / equity * 100.0
                        if total_open_risk_pct > max_open_risk_pct:
                            if prev_recent_sig is None:
                                self.risk_engine._recent_signals.pop(target_signal.strategy_id, None)
                            else:
                                self.risk_engine._recent_signals[target_signal.strategy_id] = prev_recent_sig
                            if hasattr(self.risk_engine, "_mitigated_zones"):
                                self.risk_engine._mitigated_zones = prev_mitigated_zones
                            logger.warning(
                                "Signal %s rejected: aggregate open risk %.2f%% (existing $%.2f + new $%.2f) exceeds cap %.2f%%",
                                target_signal.signal_id, total_open_risk_pct, existing_open_risk_usd, proposed_risk_usd, max_open_risk_pct,
                            )
                            db.record_system_event(
                                severity="WARNING",
                                component="TradingCoordinator",
                                event_type="REJECT_MAX_AGGREGATE_OPEN_RISK",
                                message=f"Aggregate open risk {total_open_risk_pct:.2f}% exceeds limit {max_open_risk_pct:.2f}%",
                                correlation_id=target_signal.signal_id,
                            )
                            return None

                    # Enforce configurable structural stop-loss cap, Green-Day Profit Floor, and >= target R:R
                    if self.use_h1_macro_profile:
                        max_pts = max(settings.risk.max_stop_distance_points, getattr(settings.risk, "h1_macro_max_stop_distance_points", 6000.0))
                    else:
                        max_pts = round(float(getattr(settings.risk, "max_structural_stop_dollars", 6.50)) / point_sz, 1)

                    primary_session = multi_account_governor.get_or_register_account(
                        primary_acc_id,
                        current_balance=equity,
                        current_date=eval_now.date() if hasattr(eval_now, "date") else None,
                    )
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
                    size_ok, size_reason, safe_lot, final_risk = self._apply_final_stop_risk_cap(
                            order, equity, symbol_specs, float(risk_decision.risk_amount_usd or 0.0)
                        )
                    if not size_ok:
                        db.record_system_event(
                            severity="WARNING",
                            component="TradingCoordinator",
                            event_type="REJECT_FINAL_STOP_RISK_BUDGET",
                            message=size_reason,
                            correlation_id=target_signal.signal_id,
                        )
                        return None
                    order.lot_size = safe_lot
                    order_result = adapter.submit_order(order)
                    if order_result and order_result.status in (OrderStatus.FILLED, OrderStatus.PARTIALLY_FILLED) and order_result.ticket:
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
        # Sizing stop loss to standard micro-scalp distance (250-350 pts / $2.50-$3.50) unless wider volatility cap applies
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
        launch_trailing_at_be = getattr(settings.risk, "launch_trailing_at_break_even", False)
        be_trigger = settings.risk.break_even_trigger_points
        be_lock = settings.risk.break_even_lock_points
        trailing_trigger = be_trigger if launch_trailing_at_be else settings.risk.trailing_trigger_points
        trailing_dist = settings.risk.trailing_distance_points

        strict_daily = getattr(settings.risk, "enforce_strict_daily_loss_cap", True)
        if strict_daily:
            eff_daily_loss_pct = settings.risk.max_daily_loss_pct
        elif equity and equity > 0 and equity < 50.0:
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
            "max_drawdown_pct": settings.risk.max_drawdown_pct,
            "max_consecutive_losses": settings.risk.max_consecutive_losses,
            "max_directional_consecutive_losses": getattr(settings.risk, "max_directional_consecutive_losses", 2),
            "directional_loss_cooldown_minutes": getattr(settings.risk, "directional_loss_cooldown_minutes", 60),
            "max_daily_trades": getattr(settings.risk, "max_daily_trades", 10),
            "max_session_trades": getattr(settings.risk, "max_session_trades", 5),
            "max_total_open_risk_pct": getattr(settings.risk, "max_total_open_risk_pct", 4.0),
            "max_open_positions": settings.risk.max_open_positions,
            "effective_max_positions": max_positions,
            "min_risk_reward_ratio": settings.risk.min_risk_reward_ratio,
            "enable_immediate_positive_lock": getattr(settings.risk, "enable_immediate_positive_lock", True),
            "positive_lock_trigger_points": getattr(settings.risk, "positive_lock_trigger_points", 40.0),
            "positive_lock_points": getattr(settings.risk, "positive_lock_points", 15.0),
            "enable_win_round_pause": getattr(settings.risk, "enable_win_round_pause", True),
            "wins_per_round": getattr(settings.risk, "wins_per_round", 2),
            "win_round_pause_mode": getattr(settings.risk, "win_round_pause_mode", "NEXT_SESSION"),
            "win_round_cooldown_minutes": getattr(settings.risk, "win_round_cooldown_minutes", 90),
            "enable_trend_pyramiding": getattr(settings.risk, "enable_trend_pyramiding", True),
            "pyramid_require_profit_lock": getattr(settings.risk, "pyramid_require_profit_lock", True),
            "pyramid_min_step_points": getattr(settings.risk, "pyramid_min_step_points", 100.0),
            "pyramid_max_add_ons": getattr(settings.risk, "pyramid_max_add_ons", 2),
            "enable_r_multiple_ratchet": getattr(settings.risk, "enable_r_multiple_ratchet", False),
            "enable_step2_ratchet": getattr(settings.risk, "enable_step2_ratchet", False),
            "enable_break_even": settings.risk.enable_break_even,
            "break_even_min_r_multiple": getattr(settings.risk, "break_even_min_r_multiple", 0.0),
            "break_even_trigger_points": be_trigger,
            "break_even_lock_points": be_lock,
            "enable_trailing_stop": settings.risk.enable_trailing_stop,
            "trailing_min_r_multiple": getattr(settings.risk, "trailing_min_r_multiple", 0.0),
            "trailing_trigger_points": trailing_trigger,
            "trailing_distance_points": trailing_dist,
            "atr_stop_multiplier": getattr(settings.risk, "atr_stop_multiplier", 1.10),
            "min_structural_stop_dollars": getattr(settings.risk, "min_structural_stop_dollars", 1.80),
            "max_structural_stop_dollars": getattr(settings.risk, "max_structural_stop_dollars", 6.50),
            "contract_size": settings.contract.contract_size,
            "point_size": settings.contract.point_size,
        }

    def get_system_status(self, include_sensitive: bool = True) -> Dict[str, Any]:
        adapter = self.get_active_adapter()
        is_connected = bool(adapter and adapter.is_connected())
        emergency_active, emergency_reason = self.risk_engine.is_emergency_stop_active()

        mt5_trade_allowed = False
        if hasattr(self.mt5_adapter, "is_trade_allowed"):
            mt5_trade_allowed = self.mt5_adapter.is_trade_allowed()

        today_utc = datetime.now(timezone.utc).date()
        green_locked = bool(self._green_day_locked_date == today_utc)
        win_round_paused, win_round_pause_reason = self.risk_engine.is_win_round_paused(
            datetime.now(timezone.utc),
            session_name=self.latest_market_state.session if self.latest_market_state else None,
        )
        verified_mode = (
            getattr(self.mt5_adapter, "get_verified_account_mode", lambda: "UNKNOWN")()
            if self.mt5_adapter
            else "UNKNOWN"
        )
        expected_mode = getattr(settings, "expected_account_mode", "DEMO").upper()

        if not include_sensitive:
            from execution.live_trader import live_trader
            quote_summary = None
            if self.latest_market_state is not None:
                quote_summary = {
                    "symbol": self.latest_market_state.symbol,
                    "bid": self.latest_market_state.bid,
                    "ask": self.latest_market_state.ask,
                    "current_price": self.latest_market_state.current_price,
                }
            return {
                "app_name": settings.app_name,
                "version": settings.app_version,
                "status": "ok",
                "trading_mode": settings.trading_mode.value,
                "data_mode": settings.data_mode.value,
                "connected": is_connected,
                "broker_connected": is_connected,
                "bot_running": bool(live_trader.is_running),
                "emergency_stop": emergency_active,
                "emergency_stop_reason": emergency_reason,
                "mt5_algo_trading_allowed": mt5_trade_allowed,
                "account": {"connected": is_connected},
                "quote": quote_summary,
                "yesterday_closing_balance": None,
                "actual_today_pnl": None,
                "green_day_locked": green_locked,
                "green_day_lock_reason": None,
                "round_winning_trades": getattr(self.risk_engine, "round_winning_trades", 0),
                "wins_per_round": getattr(settings.risk, "wins_per_round", 2),
                "win_round_paused": win_round_paused,
                "win_round_pause_reason": None,
                "verified_account_mode": verified_mode,
                "expected_account_mode": expected_mode,
                "open_positions": [],
                "ai_provider": type(self.ai_analyst.provider).__name__,
                "last_heartbeat": datetime.now(timezone.utc).isoformat(),
            }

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

        return {
            "app_name": settings.app_name,
            "version": settings.app_version,
            "trading_mode": settings.trading_mode.value,
            "data_mode": settings.data_mode.value,
            "emergency_stop": emergency_active,
            "emergency_stop_reason": emergency_reason,
            "broker_connected": is_connected,
            "mt5_algo_trading_allowed": mt5_trade_allowed,
            "account": acc,
            "yesterday_closing_balance": self.yesterday_closing_balance,
            "actual_today_pnl": self.actual_today_pnl,
            "green_day_locked": green_locked,
            "green_day_lock_reason": self._green_day_lock_reason if green_locked else None,
            "round_winning_trades": getattr(self.risk_engine, "round_winning_trades", 0),
            "wins_per_round": getattr(settings.risk, "wins_per_round", 2),
            "win_round_paused": win_round_paused,
            "win_round_pause_reason": win_round_pause_reason,
            "verified_account_mode": verified_mode,
            "expected_account_mode": expected_mode,
            "open_positions": [p.model_dump(mode="json") for p in adapter.get_open_positions()],
            "performance": perf,
            "risk_policy": self.get_risk_policy(account_equity=float(acc.get("equity") or 0.0)),
            "ai_provider": type(self.ai_analyst.provider).__name__,
            "last_heartbeat": datetime.now(timezone.utc).isoformat()
        }


# Global trading coordinator instance
coordinator = TradingCoordinator()
