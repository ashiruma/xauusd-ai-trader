"""
Deterministic Risk Engine for XAUUSD.
The unbypassable institutional gatekeeper between Strategy/AI proposals and Broker Execution.
If ANY mandatory rule fails: REJECT TRADE.
"""

from datetime import datetime, timezone, timedelta
import json
import logging
import os
from pathlib import Path
import uuid
from typing import Optional, Dict, Any, List
from config.settings import settings, SessionName
from data.models import FusedSignal, RiskDecision, MarketState, OrderSide
from risk.position_sizer import PositionSizer
from news.news_engine import news_engine, NewsImpactStatus
from data.storage import db

logger = logging.getLogger(__name__)


class RiskEngine:
    def __init__(self, initial_equity: Optional[float] = None, state_path: Optional[str] = None):
        self._emergency_stop = settings.emergency_stop
        self._emergency_reason = settings.emergency_stop_reason
        self._recent_signals: Dict[str, datetime] = {}
        self._mitigated_zones: list[tuple[datetime, OrderSide, float]] = []
        self._state_path: Optional[Path] = Path(state_path) if state_path else None
        self._active_account_id: Optional[str] = None
        
        # State tracking for account drawdown & daily loss - dynamically initialized
        self.initial_equity: Optional[float] = initial_equity
        self.peak_equity: Optional[float] = initial_equity
        self.daily_starting_equity: Optional[float] = initial_equity
        self.daily_pnl: float = 0.0
        self.daily_profitable_trades: int = 0
        self.daily_total_trades: int = 0
        self.session_trade_counts: Dict[str, int] = {}
        self.is_daily_profit_locked: bool = False
        self.round_winning_trades: int = 0
        self.win_round_paused_session: Optional[str] = None
        self.win_round_pause_until: Optional[datetime] = None
        self.consecutive_losses: int = 0
        self.cooldown_until: Optional[datetime] = None
        self.directional_consecutive_losses: Dict[str, int] = {"BUY": 0, "SELL": 0}
        self.directional_cooldown_until: Dict[str, Optional[datetime]] = {"BUY": None, "SELL": None}
        self.current_day = datetime.now(timezone.utc).date()
        self.processed_deal_ids: set[int] = set()
        self.daily_entry_lockout_date: Optional[str] = None
        self.daily_entry_lockout_reason: Optional[str] = None
        self.state_persistence_ok: bool = True
        self.state_load_error: Optional[str] = None

    def _resolve_state_path(self) -> Path:
        if self._state_path is not None:
            return self._state_path
        cfg_path = getattr(settings.risk, "risk_state_path", "data/risk_state.json")
        return Path(cfg_path)

    def _load_all_persisted(self) -> Dict[str, Any]:
        path = self._resolve_state_path()
        self.state_load_error = None
        try:
            if not path.exists():
                return {}
            raw = path.read_text(encoding="utf-8").strip()
            data = json.loads(raw) if raw else None
            if not isinstance(data, dict):
                raise ValueError("risk state file is not a JSON object")
            return data
        except Exception as exc:
            self.state_load_error = f"Risk state could not be read: {exc}"
            self.state_persistence_ok = False
            logger.error("%s (%s)", self.state_load_error, path)
            return {}

    @property
    def risk_state_ready(self) -> bool:
        return bool(self.state_persistence_ok and self.state_load_error is None)

    @property
    def daily_entry_locked(self) -> bool:
        return self.daily_entry_lockout_date == str(self.current_day)

    def trip_daily_entry_lockout(
        self,
        reason: str,
        current_time: Optional[datetime] = None,
        account_id: Optional[str] = None,
    ) -> None:
        now = current_time or datetime.now(timezone.utc)
        if now.tzinfo is None:
            now = now.replace(tzinfo=timezone.utc)
        self.current_day = now.date()
        self.daily_entry_lockout_date = str(now.date())
        self.daily_entry_lockout_reason = str(reason)
        action = str(getattr(settings.risk, "daily_loss_existing_positions_action", "HOLD_WITH_BROKER_STOPS")).upper()
        if getattr(settings.risk, "daily_loss_activate_emergency_stop", False):
            self.set_emergency_stop(True, f"Daily loss emergency protection: {reason}")
        logger.error(
            "DAILY ENTRY LOCKOUT account=%s date=%s reason=%s existing_positions_action=%s; no positions are auto-closed",
            account_id or self._active_account_id, self.daily_entry_lockout_date, reason, action,
        )
        self._save_persisted_state(account_id)

    def _save_persisted_state(self, account_id: Optional[str] = None) -> bool:
        acc_key = str(account_id or self._active_account_id or "").strip()
        if not acc_key or "MagicMock" in acc_key:
            return True
        self._active_account_id = acc_key
        path = self._resolve_state_path()
        tmp_path = path.with_name(path.name + f".{uuid.uuid4().hex}.tmp")
        try:
            all_data = self._load_all_persisted()
            if self.state_load_error:
                raise RuntimeError(self.state_load_error)
            dir_cd_serialized = {
                side_k: dt_v.isoformat() if isinstance(dt_v, datetime) else None
                for side_k, dt_v in self.directional_cooldown_until.items()
            }
            all_data[acc_key] = {
                "updated_at": datetime.now(timezone.utc).isoformat(),
                "current_day": str(self.current_day),
                "initial_equity": self.initial_equity,
                "peak_equity": self.peak_equity,
                "daily_starting_equity": self.daily_starting_equity,
                "daily_pnl": round(self.daily_pnl, 2),
                "daily_profitable_trades": self.daily_profitable_trades,
                "daily_total_trades": self.daily_total_trades,
                "session_trade_counts": dict(self.session_trade_counts),
                "is_daily_profit_locked": self.is_daily_profit_locked,
                "round_winning_trades": self.round_winning_trades,
                "win_round_paused_session": self.win_round_paused_session,
                "win_round_pause_until": self.win_round_pause_until.isoformat() if isinstance(self.win_round_pause_until, datetime) else None,
                "consecutive_losses": self.consecutive_losses,
                "cooldown_until": self.cooldown_until.isoformat() if isinstance(self.cooldown_until, datetime) else None,
                "directional_consecutive_losses": dict(self.directional_consecutive_losses),
                "directional_cooldown_until": dir_cd_serialized,
                "processed_deal_ids": sorted(int(value) for value in self.processed_deal_ids)[-10000:],
                "daily_entry_lockout_date": self.daily_entry_lockout_date,
                "daily_entry_lockout_reason": self.daily_entry_lockout_reason,
                "daily_loss_emergency_stop": bool(
                    getattr(settings.risk, "daily_loss_activate_emergency_stop", False)
                    and self.daily_entry_lockout_date == str(self.current_day)
                ),
            }
            path.parent.mkdir(parents=True, exist_ok=True)
            with tmp_path.open("w", encoding="utf-8", newline="") as handle:
                json.dump(all_data, handle, indent=2)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_path, path)
            self.state_persistence_ok = True
            return True
        except Exception as exc:
            self.state_persistence_ok = False
            logger.error("Could not persist risk state file %s: %s", path, exc)
            try:
                tmp_path.unlink(missing_ok=True)
            except Exception:
                pass
            return False

    def load_or_initialize_baseline(self, account_id: str, current_equity: float, now: Optional[datetime] = None) -> bool:
        """
        Restore peak_equity, drawdown anchor, and active loss-streak cooldowns from disk on
        startup or MT5 reconnect. Never wipes peak_equity downward or clears an active cooldown.
        Returns True if an existing persisted record was loaded.
        """
        acc_key = str(account_id or "").strip()
        eval_now = now or datetime.now(timezone.utc)
        if eval_now.tzinfo is None:
            eval_now = eval_now.replace(tzinfo=timezone.utc)
        today = eval_now.date()

        if not acc_key or "MagicMock" in acc_key:
            if current_equity > 0:
                if self.initial_equity is None or self.initial_equity <= 0:
                    self.initial_equity = current_equity
                if self.peak_equity is None or self.peak_equity <= 0 or current_equity > self.peak_equity:
                    self.peak_equity = current_equity
                if self.daily_starting_equity is None or self.daily_starting_equity <= 0:
                    self.daily_starting_equity = current_equity
            return False

        self._active_account_id = acc_key
        all_data = self._load_all_persisted()
        saved = all_data.get(acc_key)
        if not isinstance(saved, dict):
            if current_equity > 0:
                self.initial_equity = current_equity
                self.peak_equity = max(current_equity, self.peak_equity or 0.0)
                self.daily_starting_equity = current_equity
            self.current_day = today
            self._save_persisted_state(acc_key)
            return False

        saved_init = float(saved.get("initial_equity") or current_equity or 0.0)
        saved_peak = float(saved.get("peak_equity") or current_equity or 0.0)
        self.initial_equity = saved_init if saved_init > 0 else (current_equity if current_equity > 0 else self.initial_equity)
        self.peak_equity = max(saved_peak, current_equity if current_equity > 0 else 0.0, self.peak_equity or 0.0)

        def _parse_dt(val: Any) -> Optional[datetime]:
            if not val:
                return None
            try:
                dt = datetime.fromisoformat(str(val).replace("Z", "+00:00"))
                return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
            except Exception:
                return None

        cd_dt = _parse_dt(saved.get("cooldown_until"))
        self.cooldown_until = cd_dt if (cd_dt and cd_dt > eval_now) else None

        win_cd_dt = _parse_dt(saved.get("win_round_pause_until"))
        self.win_round_pause_until = win_cd_dt if (win_cd_dt and win_cd_dt > eval_now) else None

        saved_dir_cd = saved.get("directional_cooldown_until") or {}
        for side_k in ("BUY", "SELL"):
            d_dt = _parse_dt(saved_dir_cd.get(side_k))
            self.directional_cooldown_until[side_k] = d_dt if (d_dt and d_dt > eval_now) else None

        if saved.get("current_day") == str(today):
            self.current_day = today
            raw_deal_ids = saved.get("processed_deal_ids") or []
            self.processed_deal_ids = {int(value) for value in raw_deal_ids if str(value).isdigit()}
            lockout_date = saved.get("daily_entry_lockout_date")
            self.daily_entry_lockout_date = str(lockout_date) if lockout_date else None
            self.daily_entry_lockout_reason = str(saved.get("daily_entry_lockout_reason") or "") or None
            if saved.get("daily_loss_emergency_stop") and getattr(settings.risk, "daily_loss_activate_emergency_stop", False):
                self._emergency_stop = True
                self._emergency_reason = f"Daily loss emergency protection: {self.daily_entry_lockout_reason or 'Daily lockout'}"
            saved_dstart = float(saved.get("daily_starting_equity") or current_equity or 0.0)
            if saved_dstart > 0:
                self.daily_starting_equity = saved_dstart
            self.daily_pnl = float(saved.get("daily_pnl") or 0.0)
            self.daily_profitable_trades = int(saved.get("daily_profitable_trades") or 0)
            self.daily_total_trades = int(saved.get("daily_total_trades") or 0)
            raw_sess_counts = saved.get("session_trade_counts")
            self.session_trade_counts = dict(raw_sess_counts) if isinstance(raw_sess_counts, dict) else {}
            self.is_daily_profit_locked = bool(saved.get("is_daily_profit_locked", False))
            self.round_winning_trades = int(saved.get("round_winning_trades") or 0)
            raw_win_sess = saved.get("win_round_paused_session")
            self.win_round_paused_session = str(raw_win_sess) if raw_win_sess else None
            self.consecutive_losses = int(saved.get("consecutive_losses") or 0)
            raw_dir_losses = saved.get("directional_consecutive_losses") or {}
            for side_k in ("BUY", "SELL"):
                self.directional_consecutive_losses[side_k] = int(raw_dir_losses.get(side_k) or 0)
        else:
            self.current_day = today
            self.processed_deal_ids = set()
            self.daily_entry_lockout_date = None
            self.daily_entry_lockout_reason = None
            if str(self._emergency_reason or "").startswith("Daily loss emergency protection:"):
                self._emergency_stop = bool(settings.emergency_stop)
                self._emergency_reason = settings.emergency_stop_reason
            if current_equity > 0:
                self.daily_starting_equity = current_equity
            self.daily_pnl = 0.0
            self.daily_profitable_trades = 0
            self.daily_total_trades = 0
            self.session_trade_counts = {}
            self.is_daily_profit_locked = False
            self.win_round_paused_session = None
            if self.win_round_pause_until is None:
                self.round_winning_trades = 0
            # Preserve active cross-midnight cooldown if still unexpired; otherwise clear daily counters
            if self.cooldown_until is None:
                self.consecutive_losses = 0
            for side_k in ("BUY", "SELL"):
                if self.directional_cooldown_until.get(side_k) is None:
                    self.directional_consecutive_losses[side_k] = 0

        self._save_persisted_state(acc_key)
        return True

    def set_emergency_stop(self, enabled: bool, reason: str = "Manual emergency stop triggered") -> None:
        self._emergency_stop = enabled
        self._emergency_reason = reason if enabled else None
        db.record_system_event(
            severity="CRITICAL" if enabled else "INFO",
            component="RiskEngine",
            event_type="EMERGENCY_STOP_TOGGLED",
            message=f"Emergency stop set to {enabled}. Reason: {reason}"
        )

    def is_emergency_stop_active(self) -> tuple[bool, Optional[str]]:
        return self._emergency_stop, self._emergency_reason

    @staticmethod
    def _resolve_round_key(now_time: datetime, session_name: Optional[Any] = None) -> str:
        """Build a canonical UTC date + trading session round key (e.g. '2026-12-09:LONDON')."""
        eval_dt = now_time if now_time.tzinfo is not None else now_time.replace(tzinfo=timezone.utc)
        if session_name is not None:
            sess_key = str(getattr(session_name, "value", session_name)).strip().upper()
        else:
            from state.structure import MarketStructureAnalyzer
            sess_key = MarketStructureAnalyzer.determine_session(eval_dt).value.upper()
        return f"{eval_dt.date()}:{sess_key}"

    def is_win_round_paused(
        self,
        now: Optional[datetime] = None,
        session_name: Optional[Any] = None,
    ) -> tuple[bool, Optional[str]]:
        """
        Check whether the engine is paused after completing wins_per_round (default 2)
        winning trades until the next round begins. Automatically clears the pause and
        resets round_winning_trades once the next round (next session or expired cooldown) starts.
        """
        if not getattr(settings.risk, "enable_win_round_pause", True):
            return False, None

        now_utc = now or datetime.now(timezone.utc)
        if now_utc.tzinfo is None:
            now_utc = now_utc.replace(tzinfo=timezone.utc)

        wins_target = int(getattr(settings.risk, "wins_per_round", 2) or 2)

        # 1. Timed cooldown pause (COOLDOWN mode)
        win_cd = self.win_round_pause_until
        if win_cd is not None:
            win_cd_utc = win_cd if win_cd.tzinfo is not None else win_cd.replace(tzinfo=timezone.utc)
            if now_utc < win_cd_utc:
                mins_left = max(1.0, (win_cd_utc - now_utc).total_seconds() / 60.0)
                return (
                    True,
                    f"Win-round pause active ({self.round_winning_trades}/{wins_target} wins secured; "
                    f"paused for {mins_left:.0f}m until next round).",
                )
            # Cooldown expired -> start fresh round
            self.win_round_pause_until = None
            self.win_round_paused_session = None
            self.round_winning_trades = 0

        # 2. Session-based round pause (NEXT_SESSION mode)
        if self.win_round_paused_session:
            current_round_key = self._resolve_round_key(now_utc, session_name)
            if current_round_key == self.win_round_paused_session:
                sess_label = current_round_key.split(":", 1)[-1]
                return (
                    True,
                    f"Win-round pause active ({self.round_winning_trades}/{wins_target} winning trades secured in "
                    f"{sess_label} round). Paused until next trading round.",
                )
            # Market moved into the next trading session / next UTC day -> start fresh round
            self.win_round_paused_session = None
            self.round_winning_trades = 0

        return False, None

    def update_account_metrics(
        self,
        current_equity: float,
        trade_pnl: Optional[float] = None,
        current_time: Optional[datetime] = None,
        trade_side: Optional[Any] = None,
        trade_session: Optional[str] = None,
        account_id: Optional[str] = None,
        persist: bool = True,
        count_trade: bool = True,
        trade_outcome_pnl: Optional[float] = None,
    ) -> None:
        """Update peak equity, daily P&L, directional streaks, session counts, and consecutive loss tracking."""
        now_time = current_time or datetime.now(timezone.utc)
        if now_time.tzinfo is None:
            now_time = now_time.replace(tzinfo=timezone.utc)
        today = now_time.date()
        state_mutated = False

        if today != self.current_day:
            self.current_day = today
            self.processed_deal_ids = set()
            self.daily_entry_lockout_date = None
            self.daily_entry_lockout_reason = None
            if str(self._emergency_reason or "").startswith("Daily loss emergency protection:"):
                self._emergency_stop = bool(settings.emergency_stop)
                self._emergency_reason = settings.emergency_stop_reason
            self.daily_starting_equity = current_equity
            self.daily_pnl = 0.0
            self.daily_profitable_trades = 0
            self.daily_total_trades = 0
            self.session_trade_counts = {}
            self.is_daily_profit_locked = False
            self.win_round_paused_session = None
            win_cd_check = (
                self.win_round_pause_until.replace(tzinfo=timezone.utc)
                if (self.win_round_pause_until and self.win_round_pause_until.tzinfo is None)
                else self.win_round_pause_until
            )
            if not (win_cd_check and now_time < win_cd_check):
                self.round_winning_trades = 0
                self.win_round_pause_until = None
            cd_check = (self.cooldown_until.replace(tzinfo=timezone.utc) if (self.cooldown_until and self.cooldown_until.tzinfo is None) else self.cooldown_until)
            if not (cd_check and now_time < cd_check):
                self.consecutive_losses = 0
                self.cooldown_until = None
            for sk in ("BUY", "SELL"):
                dcd = self.directional_cooldown_until.get(sk)
                dcd_utc = dcd.replace(tzinfo=timezone.utc) if (dcd and dcd.tzinfo is None) else dcd
                if not (dcd_utc and now_time < dcd_utc):
                    self.directional_consecutive_losses[sk] = 0
                    self.directional_cooldown_until[sk] = None
            state_mutated = True

        if current_equity > 0:
            if self.initial_equity is None or self.initial_equity <= 0:
                self.initial_equity = current_equity
                state_mutated = True
            if self.peak_equity is None or self.peak_equity <= 0 or current_equity > self.peak_equity:
                self.peak_equity = current_equity
                state_mutated = True
            if self.daily_starting_equity is None or self.daily_starting_equity <= 0:
                self.daily_starting_equity = current_equity
                state_mutated = True

        side_str: Optional[str] = None
        if trade_side is not None:
            raw_side = getattr(trade_side, "value", trade_side)
            s_up = str(raw_side or "").strip().upper()
            if s_up in ("BUY", "SELL"):
                side_str = s_up

        if trade_pnl is not None:
            state_mutated = True
            self.daily_pnl += trade_pnl
            outcome_pnl = trade_pnl if trade_outcome_pnl is None else float(trade_outcome_pnl)
            if count_trade:
                self.daily_total_trades += 1
                if trade_session:
                    sess_key = str(getattr(trade_session, "value", trade_session)).upper()
                    self.session_trade_counts[sess_key] = self.session_trade_counts.get(sess_key, 0) + 1

            if count_trade and outcome_pnl > 0:
                self.daily_profitable_trades += 1
                max_winning = getattr(settings.risk, "max_daily_profitable_trades", 5)
                enforce_positive = getattr(settings.risk, "enforce_positive_daily_closing_balance", True)
                if self.daily_profitable_trades >= max_winning and (self.daily_pnl > 0 or not enforce_positive):
                    self.is_daily_profit_locked = True
                # Reset round counter first if a prior round pause has already elapsed
                round_key = self._resolve_round_key(now_time, trade_session)
                if self.win_round_paused_session and self.win_round_paused_session != round_key:
                    self.win_round_paused_session = None
                    self.round_winning_trades = 0
                if self.win_round_pause_until is not None:
                    wcd_utc = (
                        self.win_round_pause_until.replace(tzinfo=timezone.utc)
                        if self.win_round_pause_until.tzinfo is None
                        else self.win_round_pause_until
                    )
                    if now_time >= wcd_utc:
                        self.win_round_pause_until = None
                        self.round_winning_trades = 0
                self.round_winning_trades += 1
                if getattr(settings.risk, "enable_win_round_pause", True):
                    wins_per_round = int(getattr(settings.risk, "wins_per_round", 2) or 2)
                    if self.round_winning_trades >= wins_per_round:
                        pause_mode = str(getattr(settings.risk, "win_round_pause_mode", "NEXT_SESSION") or "NEXT_SESSION").upper()
                        if pause_mode == "COOLDOWN":
                            win_cd_mins = int(getattr(settings.risk, "win_round_cooldown_minutes", 90) or 90)
                            self.win_round_pause_until = now_time + timedelta(minutes=win_cd_mins)
                            self.win_round_paused_session = None
                        else:
                            self.win_round_paused_session = round_key
                            self.win_round_pause_until = None
                self.consecutive_losses = 0
                self.cooldown_until = None
                if side_str:
                    self.directional_consecutive_losses[side_str] = 0
                    self.directional_cooldown_until[side_str] = None
            elif count_trade and outcome_pnl < 0:
                cd_until = (self.cooldown_until.replace(tzinfo=timezone.utc) if (self.cooldown_until and self.cooldown_until.tzinfo is None) else self.cooldown_until)
                if cd_until and now_time < cd_until:
                    pass
                else:
                    self.consecutive_losses += 1
                    # Trigger cooldown IMMEDIATELY when consecutive losses reach max_consecutive_losses
                    if self.consecutive_losses >= settings.risk.max_consecutive_losses:
                        cd_mins = int(getattr(settings.risk, "consecutive_loss_cooldown_minutes", 240) or 240)
                        self.cooldown_until = now_time + timedelta(minutes=cd_mins)

                if side_str:
                    dcd = self.directional_cooldown_until.get(side_str)
                    dcd_utc = dcd.replace(tzinfo=timezone.utc) if (dcd and dcd.tzinfo is None) else dcd
                    if not (dcd_utc and now_time < dcd_utc):
                        self.directional_consecutive_losses[side_str] = self.directional_consecutive_losses.get(side_str, 0) + 1
                        max_dir_losses = int(getattr(settings.risk, "max_directional_consecutive_losses", 2) or 2)
                        if self.directional_consecutive_losses[side_str] >= max_dir_losses:
                            dir_cd_mins = int(getattr(settings.risk, "directional_loss_cooldown_minutes", 60) or 60)
                            self.directional_cooldown_until[side_str] = now_time + timedelta(minutes=dir_cd_mins)
            elif count_trade:
                self.consecutive_losses = 0
                self.cooldown_until = None
                if side_str:
                    self.directional_consecutive_losses[side_str] = 0
                    self.directional_cooldown_until[side_str] = None

        if persist and state_mutated:
            self._save_persisted_state(account_id)

    def reset_drawdown_baseline(self, current_equity: Optional[float] = None, account_id: Optional[str] = None) -> None:
        """Explicit operator action: reset peak and starting equity baselines, e.g. after re-depositing or calibrating."""
        if current_equity is not None and current_equity > 0:
            self.initial_equity = current_equity
            self.peak_equity = current_equity
            self.daily_starting_equity = current_equity
        elif self.initial_equity is not None and self.initial_equity > 0:
            self.peak_equity = self.initial_equity
            self.daily_starting_equity = self.initial_equity
        self.daily_pnl = 0.0
        self.daily_profitable_trades = 0
        self.daily_total_trades = 0
        self.session_trade_counts = {}
        self.is_daily_profit_locked = False
        self.round_winning_trades = 0
        self.win_round_paused_session = None
        self.win_round_pause_until = None
        self.consecutive_losses = 0
        self.cooldown_until = None
        self.directional_consecutive_losses = {"BUY": 0, "SELL": 0}
        self.directional_cooldown_until = {"BUY": None, "SELL": None}
        self._save_persisted_state(account_id)
        db.record_system_event(
            severity="INFO",
            component="RiskEngine",
            event_type="DRAWDOWN_BASELINE_RESET",
            message=f"Drawdown baseline reset. Peak equity set to {self.peak_equity}"
        )

    def evaluate(
        self,
        signal: FusedSignal,
        market_state: MarketState,
        account_equity: float,
        open_positions_count: int,
        is_broker_connected: bool = True,
        symbol_specs: Optional[Any] = None,
        account_id: Optional[str] = None
    ) -> RiskDecision:
        """
        Deterministic pre-trade risk evaluation.
        Every proposed order must pass all 13 checks.
        """
        decision_id = f"RISK_{uuid.uuid4().hex[:12]}"
        now = market_state.timestamp if (market_state and market_state.timestamp) else datetime.now(timezone.utc)
        self.update_account_metrics(account_equity, current_time=now)

        # Helper to construct rejection
        def reject(code: str, reason: str) -> RiskDecision:
            decision = RiskDecision(
                signal_id=signal.signal_id,
                timestamp=now,
                approved=False,
                rejection_code=code,
                reason=reason,
                lot_size=0.0,
                risk_amount_usd=0.0,
                stop_distance_points=0.0,
                account_equity=account_equity
            )
            db.record_risk_decision(decision_id, decision)
            db.record_system_event(
                severity="WARNING",
                component="RiskEngine",
                event_type="TRADE_REJECTED",
                message=f"Signal {signal.signal_id} rejected: [{code}] {reason}",
                correlation_id=signal.signal_id
            )
            return decision

        # 1. Global Emergency Stop
        if self._emergency_stop:
            return reject("REJECT_EMERGENCY_STOP", f"Emergency stop active: {self._emergency_reason}")

        # 2. Broker Connection Status
        if not is_broker_connected:
            return reject("REJECT_BROKER_OFFLINE", "Execution gateway disconnected or unhealthy")

        # 3. Signal Validity
        if not signal.is_valid or signal.side == OrderSide.NO_TRADE:
            return reject("REJECT_SIGNAL_INVALID", "Incoming signal is marked invalid or NO_TRADE")

        # 4. Signal Expiry
        if now > signal.expiry:
            return reject("REJECT_SIGNAL_EXPIRED", f"Signal expired at {signal.expiry.isoformat()}")

        # 5. Duplicate Signal & Mitigated Liquidity Zone Protection
        now_eval_utc = now if now.tzinfo is not None else now.replace(tzinfo=timezone.utc)
        last_sig_time = self._recent_signals.get(signal.strategy_id)
        if last_sig_time:
            last_sig_utc = last_sig_time if last_sig_time.tzinfo is not None else last_sig_time.replace(tzinfo=timezone.utc)
            time_since = (now_eval_utc - last_sig_utc).total_seconds()
            if time_since < settings.risk.duplicate_signal_window_seconds:
                return reject("REJECT_DUPLICATE_SIGNAL", f"Duplicate signal within lockout window ({time_since:.0f}s < {settings.risk.duplicate_signal_window_seconds}s)")

        if market_state and market_state.last_candle_open is not None:
            self._mitigated_zones = [
                (z_ts, z_side, z_px)
                for (z_ts, z_side, z_px) in self._mitigated_zones
                if 0.0 <= (now_eval_utc - z_ts).total_seconds() < 180.0
            ]
            for z_ts, z_side, z_px in self._mitigated_zones:
                if z_side == signal.side and abs(signal.entry - z_px) <= 0.50:
                    elapsed_m = int((now_eval_utc - z_ts).total_seconds() // 60)
                    return reject(
                        "REJECT_MITIGATED_ZONE",
                        f"Price zone ${z_px:.2f} (+/- $0.50) already traded {elapsed_m}m ago"
                    )

        # 6. Max Open Positions
        tier_params = settings.risk.get_tier_parameters(account_equity)
        max_positions = min(settings.risk.max_open_positions, tier_params.get("max_concurrent_positions", settings.risk.max_open_positions))
        if open_positions_count >= max_positions:
            return reject("REJECT_MAX_POSITIONS", f"Open positions ({open_positions_count}) reached maximum allowed ({max_positions})")

        # Daily controls are separate: realized loss and equity drawdown each lock new entries.
        # Existing positions remain open under their broker SL/TP; this engine never liquidates them.
        if getattr(settings.risk, "daily_entry_lockout_enabled", True):
            if self.daily_entry_locked:
                return reject(
                    "REJECT_DAILY_ENTRY_LOCKOUT",
                    self.daily_entry_lockout_reason or "Daily entry lockout is active",
                )
            realized_limit = getattr(settings.risk, "max_daily_realized_loss_pct", None)
            if realized_limit is None:
                realized_limit = settings.risk.max_daily_loss_pct
            equity_limit = getattr(settings.risk, "max_daily_equity_drawdown_pct", None)
            if equity_limit is None and getattr(settings.risk, "enforce_strict_daily_loss_cap", True):
                equity_limit = settings.risk.max_daily_loss_pct

            realized_loss_pct = 0.0
            equity_drawdown_pct = 0.0
            if self.daily_starting_equity and self.daily_starting_equity > 0:
                realized_loss_pct = max(0.0, -self.daily_pnl) / self.daily_starting_equity * 100.0
                equity_drawdown_pct = max(0.0, self.daily_starting_equity - account_equity) / self.daily_starting_equity * 100.0

            breach_reason = None
            if realized_limit is not None and realized_loss_pct >= float(realized_limit):
                breach_reason = f"Realized daily loss {realized_loss_pct:.2f}% >= {float(realized_limit):.2f}%"
            elif equity_limit is not None and equity_drawdown_pct >= float(equity_limit):
                breach_reason = f"Daily equity drawdown {equity_drawdown_pct:.2f}% >= {float(equity_limit):.2f}%"
            if breach_reason:
                self.trip_daily_entry_lockout(breach_reason, current_time=now, account_id=account_id)
                return reject("REJECT_MAX_DAILY_LOSS", breach_reason)

        # Account peak-to-equity drawdown remains a separate, longer-horizon control.
        drawdown_pct = 0.0
        if self.peak_equity and self.peak_equity > 0:
            drawdown_pct = (self.peak_equity - account_equity) / self.peak_equity * 100.0
        if drawdown_pct >= settings.risk.max_drawdown_pct:
            return reject("REJECT_MAX_DRAWDOWN", f"Account drawdown limit exceeded ({drawdown_pct:.2f}% >= {settings.risk.max_drawdown_pct}%)")

        # Daily profit target lockout: scale dynamically by percentage for accounts < $400
        # (avoiding an inappropriate $20 implied target on a $10 micro account)
        daily_target_pct = getattr(settings.risk, "daily_profit_target_pct", 5.0)
        if self.daily_starting_equity and self.daily_starting_equity < 400.0:
            target_usd = round(self.daily_starting_equity * (daily_target_pct / 100.0), 2)
        else:
            target_usd = getattr(settings.risk, "daily_profit_target_usd", 20.0)

        if target_usd is not None and self.daily_pnl >= target_usd:
            return reject("REJECT_DAILY_PROFIT_GOAL_REACHED", f"Daily profit target reached (${self.daily_pnl:.2f} >= ${target_usd:.2f})")

        # 7b. Maximum Profitable Trades per Account per Day (5 Wins Limit)
        max_winning_trades = getattr(settings.risk, "max_daily_profitable_trades", 5)
        enforce_pos = getattr(settings.risk, "enforce_positive_daily_closing_balance", True)
        if self.is_daily_profit_locked or (self.daily_profitable_trades >= max_winning_trades and (self.daily_pnl > 0 or not enforce_pos)):
            return reject(
                "REJECT_DAILY_MAX_WINNING_TRADES_REACHED",
                f"Maximum 5 profitable trades reached for today ({self.daily_profitable_trades} >= {max_winning_trades}). Daily profit locked to ensure closing balance exceeds starting balance."
            )

        # 7c. Daily & Per-Session Trade Count Caps (anti-overtrading)
        max_daily_trades = int(getattr(settings.risk, "max_daily_trades", 10) or 0)
        if max_daily_trades > 0 and self.daily_total_trades >= max_daily_trades:
            return reject(
                "REJECT_MAX_DAILY_TRADES",
                f"Maximum daily trades reached ({self.daily_total_trades} >= {max_daily_trades})"
            )
        max_sess_trades = int(getattr(settings.risk, "max_session_trades", 5) or 0)
        if max_sess_trades > 0 and market_state and market_state.session:
            sess_key = market_state.session.value.upper()
            sess_cnt = int(self.session_trade_counts.get(sess_key, 0))
            if sess_cnt >= max_sess_trades:
                return reject(
                    "REJECT_MAX_SESSION_TRADES",
                    f"Maximum trades for {sess_key} session reached ({sess_cnt} >= {max_sess_trades})"
                )

        # 7d. Win-Round Pause (pause after every 2 winning trades until the next round)
        win_paused, win_pause_reason = self.is_win_round_paused(
            now,
            session_name=market_state.session if market_state else None,
        )
        if win_paused:
            return reject(
                "REJECT_WIN_ROUND_PAUSE",
                win_pause_reason or "Win-round pause active until the next trading round",
            )

        # 9. Consecutive Losses Cooldown (Global & Per-Direction)
        now_utc = now if now.tzinfo is not None else now.replace(tzinfo=timezone.utc)
        cd_until = (self.cooldown_until.replace(tzinfo=timezone.utc) if (self.cooldown_until and self.cooldown_until.tzinfo is None) else self.cooldown_until)
        if cd_until and now_utc < cd_until:
            mins_left = (cd_until - now_utc).total_seconds() / 60.0
            return reject("REJECT_CONSECUTIVE_LOSSES", f"Consecutive loss cooldown active ({mins_left:.0f}m remaining)")
        elif cd_until and now_utc >= cd_until:
            self.cooldown_until = None
            self.consecutive_losses = 0

        if self.consecutive_losses >= settings.risk.max_consecutive_losses:
            return reject("REJECT_CONSECUTIVE_LOSSES", f"Consecutive loss cooldown active ({self.consecutive_losses} >= {settings.risk.max_consecutive_losses})")

        sig_side_key = signal.side.value.upper() if signal.side in (OrderSide.BUY, OrderSide.SELL) else None
        if sig_side_key:
            dir_cd = self.directional_cooldown_until.get(sig_side_key)
            dir_cd_utc = dir_cd.replace(tzinfo=timezone.utc) if (dir_cd and dir_cd.tzinfo is None) else dir_cd
            if dir_cd_utc and now_utc < dir_cd_utc:
                mins_left = (dir_cd_utc - now_utc).total_seconds() / 60.0
                return reject(
                    "REJECT_DIRECTIONAL_LOSS_STREAK",
                    f"{sig_side_key} direction locked after consecutive {sig_side_key} losses ({mins_left:.0f}m remaining)"
                )
            elif dir_cd_utc and now_utc >= dir_cd_utc:
                self.directional_cooldown_until[sig_side_key] = None
                self.directional_consecutive_losses[sig_side_key] = 0

            max_dir_losses = int(getattr(settings.risk, "max_directional_consecutive_losses", 2) or 2)
            cur_dir_losses = int(self.directional_consecutive_losses.get(sig_side_key, 0))
            if cur_dir_losses >= max_dir_losses:
                return reject(
                    "REJECT_DIRECTIONAL_LOSS_STREAK",
                    f"{sig_side_key} direction locked after {cur_dir_losses} consecutive {sig_side_key} losses"
                )

        # 10. Spread Limit
        if market_state.spread_points > settings.risk.max_spread_points:
            return reject("REJECT_SPREAD_TOO_HIGH", f"Current spread ({market_state.spread_points:.1f} pts) exceeds maximum ({settings.risk.max_spread_points} pts)")

        # 11. Minimum Risk / Reward Ratio (Adaptive by Account Equity Tier)
        tier_params = settings.risk.get_tier_parameters(account_equity)
        min_required_rr = settings.risk.min_risk_reward_ratio
        if signal.risk_reward < min_required_rr:
            return reject("REJECT_MIN_RR_VIOLATED", f"Setup risk/reward {signal.risk_reward:.2f} is below required minimum {min_required_rr:.2f}")

        # 12. Stop Distance Limits
        stop_dist_pts = round(abs(signal.entry - signal.stop_loss) / settings.contract.point_size, 1)
        min_stop_allowed = settings.risk.min_stop_distance_points
        if symbol_specs and hasattr(symbol_specs, "stops_level_points") and symbol_specs.stops_level_points > 0:
            min_stop_allowed = max(min_stop_allowed, symbol_specs.stops_level_points)
        if stop_dist_pts < min_stop_allowed:
            return reject("REJECT_STOP_TOO_TIGHT", f"Stop distance {stop_dist_pts:.1f} pts is below minimum {min_stop_allowed:.1f} pts")
        
        effective_max_stop = settings.risk.max_stop_distance_points
        if signal.strategy_id == "XAU_H1_MACRO_BREAKOUT":
            effective_max_stop = max(effective_max_stop, getattr(settings.risk, "h1_macro_max_stop_distance_points", 6000.0))
        elif account_equity <= 250.0:
            effective_max_stop = min(effective_max_stop, 1400.0)

        if stop_dist_pts > effective_max_stop:
            return reject("REJECT_STOP_TOO_WIDE", f"Stop distance {stop_dist_pts:.1f} pts exceeds maximum allowed {effective_max_stop:.1f} pts")

        # 13. Session Restrictions
        if settings.risk.session_restrictions_enabled:
            if market_state.session in (SessionName.ROLLOVER_CAUTION, SessionName.OFF_HOURS):
                return reject("REJECT_SESSION_RESTRICTION", f"Trading barred during illiquid session: {market_state.session.value}")
            if not getattr(settings.risk, "allow_asian_session", False) and market_state.session == SessionName.ASIAN:
                return reject("REJECT_SESSION_RESTRICTION", "Trading barred during low-liquidity Asian session (focus on London & NY expansions)")

        # 14. High-Impact News Lockout
        news_status, event, news_reason = news_engine.check_news_status(now)
        if news_status == NewsImpactStatus.NEWS_LOCKOUT:
            return reject("REJECT_NEWS_LOCKOUT", news_reason)

        # 15. Dynamic Risk Tiering & Profit Cushion Compounding (Model 2)
        from risk.multi_account_governor import multi_account_governor

        target_acc_id = str(account_id or getattr(signal, "account_id", None) or getattr(settings.mt5, "login", None) or "1200084818")
        regime_val = market_state.regime.value if (market_state and market_state.regime) else None
        dyn_risk_pct, cushion_dollar_cap, acc_state, cushion_reason = multi_account_governor.get_account_risk_tier(
            target_acc_id,
            account_equity,
            market_regime=regime_val,
            current_date=now.date() if hasattr(now, "date") else None,
        )

        nominal_risk_pct = float(getattr(settings.risk, "max_risk_per_trade_pct", 2.0))
        effective_risk_pct = min(float(dyn_risk_pct), nominal_risk_pct)
        if account_equity >= 1000.0 and effective_risk_pct > 2.0:
            effective_risk_pct = 1.0

        contract_sz = getattr(symbol_specs, "contract_size", settings.contract.contract_size) if symbol_specs else settings.contract.contract_size
        pt_sz = getattr(symbol_specs, "point_size", settings.contract.point_size) if symbol_specs else settings.contract.point_size
        min_v = getattr(symbol_specs, "min_volume", settings.contract.min_lot) if symbol_specs else settings.contract.min_lot
        max_v = getattr(symbol_specs, "max_volume", settings.contract.max_lot) if symbol_specs else settings.contract.max_lot
        v_step = getattr(symbol_specs, "volume_step", settings.contract.lot_step) if symbol_specs else settings.contract.lot_step
        spread_pts = getattr(symbol_specs, "estimated_spread_points", 0.0) if symbol_specs else 0.0
        comm_lot = getattr(
            symbol_specs, "commission_per_lot_usd",
            getattr(settings.risk, "estimated_commission_per_lot_usd", 6.0),
        ) if symbol_specs else getattr(settings.risk, "estimated_commission_per_lot_usd", 6.0)
        slip_pts = getattr(symbol_specs, "slippage_allowance_points", 0.0) if symbol_specs else 0.0
        hard_cap = min(
            float(tier_params.get("hard_risk_cap_pct", nominal_risk_pct)),
            nominal_risk_pct,
            float(getattr(settings.risk, "max_micro_risk_pct", nominal_risk_pct)),
        )
        lot_size, risk_usd, stop_pts = PositionSizer.calculate_lot_size(
            account_equity=account_equity,
            entry_price=signal.entry,
            stop_loss=signal.stop_loss,
            risk_pct=effective_risk_pct,
            risk_ceiling_pct=hard_cap,
            max_risk_usd=cushion_dollar_cap,
            contract_size=contract_sz,
            point_size=pt_sz,
            min_lot=min_v,
            max_lot=max_v,
            lot_step=v_step,
            spread_points=spread_pts,
            commission_per_lot=comm_lot,
            slippage_points=slip_pts,
            # account_equity and XAUUSD contract risk are both USD-normalized;
            # the USC / 100 conversion is applied only to raw account balances.
            account_currency_to_usd=1.0,
            allow_min_lot_override=settings.risk.allow_min_lot_override
        )

        if lot_size < min_v:
            return reject("REJECT_LOT_SIZE_ZERO", f"Calculated position size ({lot_size} lots) below broker minimum ({min_v}) or exceeds risk ceiling")

        # 16. Free Margin Check
        if symbol_specs:
            lev = getattr(symbol_specs, "leverage", 500.0)
            req_margin = round((lot_size * contract_sz * signal.entry) / max(lev, 1.0), 2)
            if req_margin > account_equity:
                return reject("REJECT_INSUFFICIENT_MARGIN", f"Required margin (${req_margin:.2f}) exceeds account equity (${account_equity:.2f})")

        # Trade Approved
        self._recent_signals[signal.strategy_id] = now
        if market_state and market_state.last_candle_open is not None:
            self._mitigated_zones.append((now_eval_utc, signal.side, signal.entry))
        tier_label = f" [{acc_state}]" if acc_state == "ACCELERATED" else ""
        approval = RiskDecision(
            signal_id=signal.signal_id,
            timestamp=now,
            approved=True,
            rejection_code=None,
            reason=f"Approved {signal.side.value} {lot_size:.2f} lots at ${signal.entry:.2f} (Risk: ${risk_usd:.2f}, R:R: {signal.risk_reward:.2f}){tier_label}",
            lot_size=lot_size,
            risk_amount_usd=risk_usd,
            stop_distance_points=stop_pts,
            account_equity=account_equity
        )
        db.record_risk_decision(decision_id, approval)
        db.record_system_event(
            severity="INFO",
            component="RiskEngine",
            event_type="TRADE_APPROVED",
            message=f"Signal {signal.signal_id} approved for {lot_size:.2f} lots",
            correlation_id=signal.signal_id
        )
        return approval


# Global default risk engine
risk_engine = RiskEngine()
