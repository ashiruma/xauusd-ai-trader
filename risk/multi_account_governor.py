"""
Multi-Account Risk Governor & Capital Preservation Orchestrator.
Enforces:
1. Trade execution across all active verified trader accounts.
2. Strict cap of maximum 5 profitable trades per account per calendar day.
3. Daily Capital Growth Invariant: Starting balance must be strictly lower than closing balance.
4. Profit Cushion Compounding Protocol (Model 2):
   - Hysteresis Deadband (+30% trigger, +15% parachute floor, new high required to re-arm).
   - Conservative Lot Floor & 10% Profit Cushion Dollar Cap.
   - Market Regime Gating (only trend/killzones; throttled during compression/chop/news).
"""

from datetime import datetime, timezone, date
import logging
from typing import Dict, Any, List, Optional, Tuple
from config.settings import settings

logger = logging.getLogger(__name__)


class AccountDailySession:
    """Tracks daily lifecycle metrics and capital preservation for an individual trader account."""

    def __init__(
        self,
        account_id: str,
        initial_balance: float,
        current_date: Optional[date] = None,
        baseline_capital: Optional[float] = None
    ):
        self.account_id = str(account_id).strip()
        self.current_date: date = current_date or datetime.now(timezone.utc).date()
        self.starting_balance: float = round(float(initial_balance), 2)
        self.current_balance: float = round(float(initial_balance), 2)
        self.closing_balance: Optional[float] = None
        
        # Long-term baseline capital anchor (deposit baseline)
        self.baseline_capital: float = round(float(baseline_capital if baseline_capital is not None else initial_balance), 2)
        self.peak_equity: float = round(float(initial_balance), 2)
        self.accelerator_state: str = "BASELINE"  # "BASELINE" | "ACCELERATED" | "PARACHUTE_DOWNGRADE"
        self.last_trigger_high: float = round(float(initial_balance), 2)
        self.profit_cushion_usd: float = 0.0

        self.daily_profitable_trades: int = 0
        self.daily_losing_trades: int = 0
        self.daily_total_trades: int = 0
        self.daily_realized_pnl: float = 0.0
        self.round_winning_trades: int = 0
        self.win_round_paused_session: Optional[str] = None
        self.win_round_pause_until: Optional[datetime] = None
        
        self.is_daily_locked: bool = False
        self.lock_reason: Optional[str] = None
        self.last_trade_exit_time: Optional[datetime] = None
        self.last_loss_exit_time: Optional[datetime] = None
        self.history: List[Dict[str, Any]] = []

    def rollover_if_new_day(self, current_balance: float, current_date: Optional[date] = None) -> bool:
        """Roll over to a new trading day, recording yesterday's closing balance."""
        today = current_date or datetime.now(timezone.utc).date()
        if today != self.current_date:
            # Finalize previous day closing balance
            self.closing_balance = round(float(current_balance), 2)
            growth = round(self.closing_balance - self.starting_balance, 2)
            growth_pct = round((growth / self.starting_balance * 100.0) if self.starting_balance > 0 else 0.0, 2)
            
            logger.info(
                f"[DAILY ROLLOVER] Account #{self.account_id}: "
                f"Starting: ${self.starting_balance:.2f} -> Closing: ${self.closing_balance:.2f} "
                f"(Delta: ${growth:+.2f}, {growth_pct:+.2f}%) | Wins: {self.daily_profitable_trades}/5"
            )

            # Reset for today
            self.current_date = today
            self.starting_balance = round(float(current_balance), 2)
            self.current_balance = round(float(current_balance), 2)
            self.closing_balance = None
            self.daily_profitable_trades = 0
            self.daily_losing_trades = 0
            self.daily_total_trades = 0
            self.daily_realized_pnl = 0.0
            self.round_winning_trades = 0
            self.win_round_paused_session = None
            self.win_round_pause_until = None
            self.is_daily_locked = False
            self.lock_reason = None
            self.last_trade_exit_time = None
            self.last_loss_exit_time = None
            return True
        return False

    def get_max_safe_risk_usd(self) -> Optional[float]:
        """
        Green-Day Capital Shield: Once meaningful daily profit (>= $2.00) is banked,
        protect at least 40% of realized daily gains so a single subsequent stop-out
        can never erase the day's profit and turn a green day red.
        """
        if not getattr(settings.risk, "enforce_positive_daily_closing_balance", True):
            return None
        if self.daily_realized_pnl >= 2.00:
            protected_floor_usd = max(0.50, round(self.daily_realized_pnl * 0.40, 2))
            return max(1.00, round(self.daily_realized_pnl - protected_floor_usd, 2))
        return None

    def can_open_trade(self, now: Optional[datetime] = None) -> Tuple[bool, str]:
        """Verify whether this account is eligible to open a new trade today."""
        max_winning_trades = getattr(settings.risk, "max_daily_profitable_trades", 5)

        if self.is_daily_locked:
            return False, self.lock_reason or "Account trading locked for today."

        enforce_positive = getattr(settings.risk, "enforce_positive_daily_closing_balance", True)
        is_positive_day = (self.current_balance > self.starting_balance) or (not enforce_positive)
        if self.daily_profitable_trades >= max_winning_trades and is_positive_day:
            self.is_daily_locked = True
            self.lock_reason = (
                f"Daily profit goal reached: 5 profitable trades secured ({self.daily_profitable_trades}/{max_winning_trades}). "
                f"Trading locked to preserve positive closing balance (${self.current_balance:.2f} > ${self.starting_balance:.2f})."
            )
            return False, self.lock_reason

        # Post-loss stabilization cooldown (default 15 minutes) & post-exit anti-whipsaw breather
        post_loss_sec = float(getattr(settings.risk, "post_loss_cooldown_seconds", 900) or 900)
        breather_sec = 90.0
        eval_now = now or datetime.now(timezone.utc)
        if eval_now.tzinfo is None:
            eval_now = eval_now.replace(tzinfo=timezone.utc)
        if self.last_loss_exit_time is not None and post_loss_sec > 0:
            loss_ts = self.last_loss_exit_time if self.last_loss_exit_time.tzinfo is not None else self.last_loss_exit_time.replace(tzinfo=timezone.utc)
            since_loss = (eval_now - loss_ts).total_seconds()
            if 0.0 <= since_loss < post_loss_sec:
                rem = int(post_loss_sec - since_loss)
                return False, f"Post-stopout stabilization cooldown active ({rem}s remaining) to prevent rapid re-entry losses."

        if self.last_trade_exit_time is not None:
            exit_ts = self.last_trade_exit_time if self.last_trade_exit_time.tzinfo is not None else self.last_trade_exit_time.replace(tzinfo=timezone.utc)
            since_exit = (eval_now - exit_ts).total_seconds()
            if 0.0 <= since_exit < breather_sec:
                rem = int(breather_sec - since_exit)
                return False, f"Post-trade anti-whipsaw breather active ({rem}s remaining)."

        # Daily trade count cap
        max_daily_trades = int(getattr(settings.risk, "max_daily_trades", 10) or 0)
        if max_daily_trades > 0 and self.daily_total_trades >= max_daily_trades:
            return False, f"Maximum daily trade count reached ({self.daily_total_trades}/{max_daily_trades})."

        # Daily loss circuit breaker check
        max_daily_loss_pct = getattr(settings.risk, "max_daily_loss_pct", 3.0)
        strict_daily = getattr(settings.risk, "enforce_strict_daily_loss_cap", True)
        if strict_daily:
            effective_loss_pct = max_daily_loss_pct
        elif self.starting_balance < 50.0:
            effective_loss_pct = max(max_daily_loss_pct, 20.0)
        elif self.starting_balance < 250.0:
            effective_loss_pct = max(max_daily_loss_pct, 8.0)
        else:
            effective_loss_pct = max_daily_loss_pct
        if self.starting_balance > 0:
            current_loss_pct = max(0.0, -self.daily_realized_pnl) / self.starting_balance * 100.0
            if current_loss_pct >= effective_loss_pct:
                self.is_daily_locked = True
                self.lock_reason = f"Daily loss limit hit ({current_loss_pct:.2f}% >= {effective_loss_pct}%). Circuit breaker engaged."
                return False, self.lock_reason

        return True, "ELIGIBLE"

    def evaluate_cushion_risk_tier(
        self,
        current_equity: float,
        market_regime: Optional[str] = None
    ) -> Tuple[float, Optional[float], str, str]:
        """
        Model 2: Profit Cushion ('House Money') Dynamic Compounding Protocol.
        Guardrails:
        1. Hysteresis Deadband (+30% trigger, +15% parachute floor, new high required to re-arm).
        2. Conservative Lot Floor & 10% Profit Cushion Dollar Cap.
        3. Market Regime Gating (only trend/killzones; throttled during compression/chop/news).

        Returns:
            (effective_risk_pct, max_cushion_dollar_cap, accelerator_state, reason_description)
        """
        eq = max(0.0, float(current_equity))
        standard_risk = getattr(settings.risk, "max_risk_per_trade_pct", 2.0)
        accelerated_risk = getattr(settings.risk, "cushion_accelerated_risk_pct", 2.75)
        trigger_pct = getattr(settings.risk, "cushion_trigger_growth_pct", 30.0)
        parachute_floor_pct = getattr(settings.risk, "cushion_parachute_floor_pct", 15.0)
        rearm_buffer_pct = getattr(settings.risk, "cushion_rearm_buffer_pct", 5.0)
        max_cushion_alloc_pct = getattr(settings.risk, "max_cushion_risk_allocation_pct", 10.0)
        enabled = getattr(settings.risk, "enable_profit_cushion_accelerator", True)

        if not enabled:
            return standard_risk, None, "BASELINE", "Profit cushion accelerator disabled in settings"

        if self.baseline_capital <= 0:
            self.baseline_capital = eq

        if eq > self.peak_equity:
            self.peak_equity = eq

        growth_usd = round(eq - self.baseline_capital, 2)
        growth_pct = round((growth_usd / self.baseline_capital * 100.0) if self.baseline_capital > 0 else 0.0, 2)
        self.profit_cushion_usd = max(0.0, growth_usd)

        # -----------------------------------------------------------------
        # 1. State Transitions & Hysteresis (Deadband buffer)
        # -----------------------------------------------------------------
        if self.accelerator_state == "BASELINE":
            if growth_pct >= trigger_pct:
                self.accelerator_state = "ACCELERATED"
                self.last_trigger_high = eq
                logger.info(
                    f"[CUSHION ACCELERATOR ARMED] Account #{self.account_id}: "
                    f"Equity ${eq:.2f} reached +{growth_pct:.1f}% (>= +{trigger_pct}% threshold). "
                    f"Profit Cushion: ${self.profit_cushion_usd:.2f}. Risk scaled to {accelerated_risk}%."
                )

        elif self.accelerator_state == "ACCELERATED":
            if eq > self.last_trigger_high:
                self.last_trigger_high = eq

            # Parachute Floor Check: Disengage if equity pulls back below parachute floor (+15%)
            if growth_pct < parachute_floor_pct:
                self.accelerator_state = "PARACHUTE_DOWNGRADE"
                logger.warning(
                    f"[CUSHION PARACHUTE ENGAGED] Account #{self.account_id}: "
                    f"Equity ${eq:.2f} pulled back to +{growth_pct:.1f}% (< +{parachute_floor_pct}% floor). "
                    f"Accelerator disengaged back to {standard_risk}% baseline to shield profits."
                )

        elif self.accelerator_state == "PARACHUTE_DOWNGRADE":
            # Re-arm requires making a clean new high above prior peak + buffer to eliminate whipsaw
            rearm_target = self.last_trigger_high * (1.0 + (rearm_buffer_pct / 100.0))
            if eq >= rearm_target:
                self.accelerator_state = "ACCELERATED"
                self.last_trigger_high = eq
                logger.info(
                    f"[CUSHION ACCELERATOR RE-ARMED] Account #{self.account_id}: "
                    f"Equity ${eq:.2f} broke new high >= ${rearm_target:.2f}. Accelerated tier restored."
                )

        # -----------------------------------------------------------------
        # 2. Risk Calculation & Guardrail Enforcement
        # -----------------------------------------------------------------
        if self.accelerator_state != "ACCELERATED":
            reason = (
                f"Standard Risk ({standard_risk}%): Baseline tier (Growth: {growth_pct:+.1f}%, "
                f"State: {self.accelerator_state})"
            )
            return standard_risk, None, self.accelerator_state, reason

        # Guardrail 3: Market Regime Gating
        non_trending_regimes = ("CHOP", "RANGE", "NEWS_EVENT", "HIGH_VOLATILITY_CHOP", "OFF_HOURS", "ROLLOVER_CAUTION")
        if market_regime and any(r in market_regime.upper() for r in non_trending_regimes):
            reason = (
                f"Regime Gated ({standard_risk}%): Profit cushion active (+{growth_pct:.1f}%), "
                f"but market regime '{market_regime}' is not trending. Sizing throttled to protect capital."
            )
            return standard_risk, None, "ACCELERATED_REGIME_THROTTLED", reason

        # Guardrail 2: Profit Cushion Dollar Cap (max 10% of profit cushion per trade)
        cushion_dollar_cap = round(self.profit_cushion_usd * (max_cushion_alloc_pct / 100.0), 2)
        cushion_dollar_cap = max(1.0, cushion_dollar_cap)

        reason = (
            f"Accelerated Risk ({accelerated_risk}%): Milestone +{growth_pct:.1f}% active. "
            f"Profit Cushion: ${self.profit_cushion_usd:.2f} (Max single risk cap: ${cushion_dollar_cap:.2f})."
        )
        return accelerated_risk, cushion_dollar_cap, "ACCELERATED", reason

    def record_trade_completion(
        self,
        pnl: float,
        new_balance: Optional[float] = None,
        exit_time: Optional[datetime] = None,
        trade_session: Optional[str] = None,
        count_trade: bool = True,
        realized_pnl_delta: Optional[float] = None,
    ) -> Dict[str, Any]:
        """Record realized deal PnL and optionally finalize its containing position."""
        self.daily_realized_pnl = round(self.daily_realized_pnl + (pnl if realized_pnl_delta is None else realized_pnl_delta), 2)
        if count_trade:
            self.daily_total_trades += 1
            if exit_time is not None:
                self.last_trade_exit_time = exit_time
                if pnl < 0:
                    self.last_loss_exit_time = exit_time
        
        if new_balance is not None and new_balance > 0:
            self.current_balance = round(float(new_balance), 2)
        else:
            self.current_balance = round(self.current_balance + pnl, 2)

        if self.current_balance > self.peak_equity:
            self.peak_equity = self.current_balance

        max_winning_trades = getattr(settings.risk, "max_daily_profitable_trades", 5)
        
        if count_trade and pnl > 0:
            self.daily_profitable_trades += 1
            if exit_time is not None or trade_session is not None:
                from datetime import timedelta as _td
                eval_exit = exit_time or datetime.now(timezone.utc)
                if eval_exit.tzinfo is None:
                    eval_exit = eval_exit.replace(tzinfo=timezone.utc)
                if trade_session:
                    sess_key = str(getattr(trade_session, "value", trade_session)).strip().upper()
                else:
                    from state.structure import MarketStructureAnalyzer
                    sess_key = MarketStructureAnalyzer.determine_session(eval_exit).value.upper()
                round_key = f"{eval_exit.date()}:{sess_key}"
                if self.win_round_paused_session and self.win_round_paused_session != round_key:
                    self.win_round_paused_session = None
                    self.round_winning_trades = 0
                if self.win_round_pause_until is not None:
                    wcd = self.win_round_pause_until if self.win_round_pause_until.tzinfo is not None else self.win_round_pause_until.replace(tzinfo=timezone.utc)
                    if eval_exit >= wcd:
                        self.win_round_pause_until = None
                        self.round_winning_trades = 0
                self.round_winning_trades += 1
                if getattr(settings.risk, "enable_win_round_pause", True):
                    wins_per_round = int(getattr(settings.risk, "wins_per_round", 2) or 2)
                    if self.round_winning_trades >= wins_per_round:
                        pause_mode = str(getattr(settings.risk, "win_round_pause_mode", "NEXT_SESSION") or "NEXT_SESSION").upper()
                        if pause_mode == "COOLDOWN":
                            win_cd_mins = int(getattr(settings.risk, "win_round_cooldown_minutes", 90) or 90)
                            self.win_round_pause_until = eval_exit + _td(minutes=win_cd_mins)
                            self.win_round_paused_session = None
                        else:
                            self.win_round_paused_session = round_key
                            self.win_round_pause_until = None
            logger.info(
                f"[PROFITABLE TRADE] Account #{self.account_id}: +${pnl:.2f} "
                f"({self.daily_profitable_trades}/{max_winning_trades} wins today). "
                f"Balance: ${self.current_balance:.2f} (Start: ${self.starting_balance:.2f})"
            )
            
            # Check if 5 profitable trades reached with net positive closing balance
            enforce_positive = getattr(settings.risk, "enforce_positive_daily_closing_balance", True)
            if self.daily_profitable_trades >= max_winning_trades and (self.current_balance > self.starting_balance or not enforce_positive):
                self.is_daily_locked = True
                self.closing_balance = self.current_balance
                self.lock_reason = (
                    f"Daily target achieved: 5 profitable trades completed. "
                    f"Trading locked to guarantee starting balance (${self.starting_balance:.2f}) "
                    f"< closing balance (${self.current_balance:.2f})."
                )
                logger.info(f"[DAILY GOAL ACHIEVED] Account #{self.account_id}: {self.lock_reason}")
        elif count_trade:
            self.daily_losing_trades += 1
            logger.warning(
                f"[LOSS RECORDED] Account #{self.account_id}: ${pnl:.2f}. "
                f"Daily PnL: ${self.daily_realized_pnl:.2f}. Balance: ${self.current_balance:.2f}"
            )

        # Update cushion metrics on trade completion
        self.profit_cushion_usd = max(0.0, round(self.current_balance - self.baseline_capital, 2))

        trade_event = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "pnl": round(pnl, 2),
            "current_balance": self.current_balance,
            "starting_balance": self.starting_balance,
            "baseline_capital": self.baseline_capital,
            "profit_cushion_usd": self.profit_cushion_usd,
            "accelerator_state": self.accelerator_state,
            "profitable_trades": self.daily_profitable_trades,
            "is_net_positive": (self.current_balance > self.starting_balance),
        }
        self.history.append(trade_event)
        return trade_event

    def to_dict(self) -> Dict[str, Any]:
        max_winning = getattr(settings.risk, "max_daily_profitable_trades", 5)
        is_net_positive = (self.current_balance > self.starting_balance)
        growth_over_baseline = round(self.current_balance - self.baseline_capital, 2)
        growth_over_baseline_pct = round((growth_over_baseline / self.baseline_capital * 100.0) if self.baseline_capital > 0 else 0.0, 2)

        return {
            "account_id": self.account_id,
            "date": str(self.current_date),
            "starting_balance": self.starting_balance,
            "current_balance": self.current_balance,
            "closing_balance": self.closing_balance or self.current_balance,
            "baseline_capital": self.baseline_capital,
            "peak_equity": self.peak_equity,
            "profit_cushion_usd": max(0.0, growth_over_baseline),
            "growth_over_baseline_pct": growth_over_baseline_pct,
            "accelerator_state": self.accelerator_state,
            "last_trigger_high": self.last_trigger_high,
            "net_profit_usd": round(self.current_balance - self.starting_balance, 2),
            "net_profit_pct": round(((self.current_balance - self.starting_balance) / self.starting_balance * 100.0) if self.starting_balance > 0 else 0.0, 2),
            "daily_profitable_trades": self.daily_profitable_trades,
            "max_daily_profitable_trades": max_winning,
            "round_winning_trades": self.round_winning_trades,
            "wins_per_round": int(getattr(settings.risk, "wins_per_round", 2) or 2),
            "win_round_paused": bool(self.win_round_paused_session or self.win_round_pause_until),
            "win_round_paused_session": self.win_round_paused_session,
            "daily_total_trades": self.daily_total_trades,
            "is_daily_locked": self.is_daily_locked,
            "lock_reason": self.lock_reason,
            "is_net_positive": is_net_positive,
            "status": "GOAL_REACHED_LOCKED" if (self.is_daily_locked and is_net_positive) else "DRAWDOWN_LOCKED" if self.is_daily_locked else "ACTIVE",
        }


class MultiAccountGovernor:
    """Manages multi-trader execution sessions, 5-win targets, and daily balance preservation."""

    def __init__(self):
        self._accounts: Dict[str, AccountDailySession] = {}

    def get_or_register_account(
        self,
        account_id: str,
        current_balance: float = 100.0,
        current_date: Optional[date] = None,
        baseline_capital: Optional[float] = None
    ) -> AccountDailySession:
        acc_key = str(account_id).strip()
        if acc_key not in self._accounts:
            self._accounts[acc_key] = AccountDailySession(
                account_id=acc_key,
                initial_balance=current_balance,
                current_date=current_date,
                baseline_capital=baseline_capital
            )
        else:
            if current_date is not None:
                self._accounts[acc_key].rollover_if_new_day(current_balance, current_date=current_date)
            elif self._accounts[acc_key].current_date != datetime.now(timezone.utc).date():
                self._accounts[acc_key].rollover_if_new_day(current_balance)
        return self._accounts[acc_key]

    def can_account_trade(
        self,
        account_id: str,
        current_balance: Optional[float] = None,
        current_date: Optional[date] = None,
        now: Optional[datetime] = None
    ) -> Tuple[bool, str]:
        """Check if an individual trader account is authorized to place another trade today."""
        session = self.get_or_register_account(account_id, current_balance or 100.0, current_date=current_date)
        return session.can_open_trade(now=now)

    def get_account_risk_tier(
        self,
        account_id: str,
        current_equity: float,
        market_regime: Optional[str] = None,
        current_date: Optional[date] = None,
    ) -> Tuple[float, Optional[float], str, str]:
        """
        Calculates dynamic risk tier and cushion cap for an account using Model 2 rules.
        Returns:
            (effective_risk_pct, max_cushion_dollar_cap, accelerator_state, reason)
        """
        session = self.get_or_register_account(account_id, current_equity, current_date=current_date)
        return session.evaluate_cushion_risk_tier(current_equity, market_regime=market_regime)

    def record_account_trade(
        self,
        account_id: str,
        pnl: float,
        new_balance: Optional[float] = None,
        current_date: Optional[date] = None,
        exit_time: Optional[datetime] = None,
        trade_session: Optional[str] = None,
        count_trade: bool = True,
        realized_pnl_delta: Optional[float] = None,
    ) -> Dict[str, Any]:
        """Record trade execution outcome for an account."""
        session = self.get_or_register_account(account_id, current_date=current_date)
        return session.record_trade_completion(
            pnl=pnl,
            new_balance=new_balance,
            exit_time=exit_time,
            trade_session=trade_session,
            count_trade=count_trade,
            realized_pnl_delta=realized_pnl_delta,
        )

    def get_active_trader_summaries(self) -> List[Dict[str, Any]]:
        """Returns the real-time status of all managed trader accounts."""
        return [session.to_dict() for session in self._accounts.values()]

    def reset_all(self):
        """Reset internal memory (for testing and new deployment cycles)."""
        self._accounts.clear()


# Global singleton instance
multi_account_governor = MultiAccountGovernor()
