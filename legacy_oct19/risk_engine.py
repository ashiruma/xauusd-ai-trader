"""
Deterministic Risk Engine for XAUUSD.
The unbypassable institutional gatekeeper between Strategy/AI proposals and Broker Execution.
If ANY mandatory rule fails: REJECT TRADE.
"""

from datetime import datetime, timezone, timedelta
import uuid
from typing import Optional, Dict, Any, List
from config.settings import settings, SessionName
from data.models import FusedSignal, RiskDecision, MarketState, OrderSide
from legacy_oct19.position_sizer import PositionSizer

# Oct 19 2026 risk parameters that were live while the engine was filling real broker orders.
# Multi-trade enabled: concurrency follows settings.risk.max_open_positions (default 5).
OCT19_MAX_OPEN_POSITIONS = None
OCT19_DAILY_PROFIT_TARGET_PCT = 5.0


def _utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is not None and dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt
from news.news_engine import news_engine, NewsImpactStatus
from data.storage import db
from risk.risk_engine import RiskEngine as _SharedRiskEngine


class LegacyRiskEngine(_SharedRiskEngine):
    def __init__(self, initial_equity: Optional[float] = None):
        from risk.risk_engine import RiskEngine as SharedRiskEngine
        SharedRiskEngine.__init__(self, initial_equity=initial_equity)
        self._emergency_stop = settings.emergency_stop
        self._emergency_reason = settings.emergency_stop_reason
        self._recent_signals: Dict[str, datetime] = {}
        
        # State tracking for account drawdown & daily loss - dynamically initialized
        self.initial_equity: Optional[float] = initial_equity
        self.peak_equity: Optional[float] = initial_equity
        self.daily_starting_equity: Optional[float] = initial_equity
        self.daily_pnl: float = 0.0
        self.round_winning_trades: int = 0
        self.win_round_paused_session: Optional[str] = None
        self.win_round_pause_until: Optional[datetime] = None
        self.consecutive_losses: int = 0
        self.cooldown_until: Optional[datetime] = None
        self.current_day = datetime.now(timezone.utc).date()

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

    def update_account_metrics(self, current_equity: float, trade_pnl: Optional[float] = None, current_time: Optional[datetime] = None) -> None:
        """Update peak equity, daily P&L, and consecutive loss tracking."""
        today = (current_time or datetime.now(timezone.utc)).date()
        if today != self.current_day:
            self.current_day = today
            self.daily_starting_equity = current_equity
            self.daily_pnl = 0.0
            self.round_winning_trades = 0
            self.win_round_paused_session = None
            self.win_round_pause_until = None
            self.consecutive_losses = 0
            self.cooldown_until = None

        if current_equity > 0:
            if self.initial_equity is None or self.initial_equity <= 0:
                self.initial_equity = current_equity
            if self.peak_equity is None or self.peak_equity <= 0 or current_equity > self.peak_equity:
                self.peak_equity = current_equity
            if self.daily_starting_equity is None or self.daily_starting_equity <= 0:
                self.daily_starting_equity = current_equity

        if trade_pnl is not None:
            self.daily_pnl += trade_pnl
            if trade_pnl < 0:
                # If already in cooldown, ignore further loss counting
                now_time = _utc(current_time or datetime.now(timezone.utc))
                if _utc(self.cooldown_until) and now_time < _utc(self.cooldown_until):
                    # do not increment consecutive losses during active cooldown
                    pass
                else:
                    self.consecutive_losses += 1
                    # Trigger cooldown immediately when losses reach the allowed maximum
                    if self.consecutive_losses >= settings.risk.max_consecutive_losses:
                        cd_mins = int(getattr(settings.risk, "consecutive_loss_cooldown_minutes", 240) or 240)
                        self.cooldown_until = now_time + timedelta(minutes=cd_mins)
            else:
                if trade_pnl > 0:
                    now_time = _utc(current_time or datetime.now(timezone.utc))
                    from state.structure import MarketStructureAnalyzer
                    round_key = f"{now_time.date()}:{MarketStructureAnalyzer.determine_session(now_time).value.upper()}"
                    if getattr(self, "win_round_paused_session", None) and self.win_round_paused_session != round_key:
                        self.win_round_paused_session = None
                        self.round_winning_trades = 0
                    self.round_winning_trades = int(getattr(self, "round_winning_trades", 0)) + 1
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

    def reset_drawdown_baseline(self, current_equity: Optional[float] = None) -> None:
        """Reset peak and starting equity baselines, e.g. after re-depositing or calibrating."""
        if current_equity is not None and current_equity > 0:
            self.initial_equity = current_equity
            self.peak_equity = current_equity
            self.daily_starting_equity = current_equity
        elif self.initial_equity is not None and self.initial_equity > 0:
            self.peak_equity = self.initial_equity
            self.daily_starting_equity = self.initial_equity
        self.daily_pnl = 0.0
        self.round_winning_trades = 0
        self.win_round_paused_session = None
        self.win_round_pause_until = None
        self.consecutive_losses = 0
        self.cooldown_until = None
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
        now = _utc(market_state.timestamp) if (market_state and market_state.timestamp) else datetime.now(timezone.utc)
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

        # 5. Duplicate Signal Protection
        last_sig_time = self._recent_signals.get(signal.strategy_id)
        if last_sig_time:
            time_since = (now - _utc(last_sig_time)).total_seconds()
            if time_since < settings.risk.duplicate_signal_window_seconds:
                return reject("REJECT_DUPLICATE_SIGNAL", f"Duplicate signal within lockout window ({time_since:.0f}s < {settings.risk.duplicate_signal_window_seconds}s)")

        # 6. Max Open Positions
        tier_params = settings.risk.get_tier_parameters(account_equity)
        tier_max = tier_params.get("max_concurrent_positions")
        max_positions = OCT19_MAX_OPEN_POSITIONS or tier_max or settings.risk.max_open_positions
        max_positions = min(settings.risk.max_open_positions, max_positions)
        if open_positions_count >= max_positions:
            return reject("REJECT_MAX_POSITIONS", f"Open positions ({open_positions_count}) reached maximum allowed ({max_positions})")

        # 7. Max Daily Loss Limit (realized check first; floating check after peak drawdown)
        strict_daily = getattr(settings.risk, "enforce_strict_daily_loss_cap", True)
        realized_daily_loss_pct = 0.0
        floating_daily_loss_pct = 0.0
        if self.daily_starting_equity and self.daily_starting_equity > 0:
            realized_daily_loss_pct = max(0.0, -self.daily_pnl) / self.daily_starting_equity * 100.0
            if strict_daily:
                floating_daily_loss_pct = max(0.0, self.daily_starting_equity - account_equity) / self.daily_starting_equity * 100.0
        if strict_daily:
            eff_daily_loss_pct = settings.risk.max_daily_loss_pct
        else:
            eff_daily_loss_pct = max(settings.risk.max_daily_loss_pct, 8.0) if (self.daily_starting_equity and self.daily_starting_equity < 250.0) else settings.risk.max_daily_loss_pct
        if realized_daily_loss_pct >= eff_daily_loss_pct:
            return reject("REJECT_MAX_DAILY_LOSS", f"Daily loss limit reached ({realized_daily_loss_pct:.2f}% >= {eff_daily_loss_pct}%)")

        # 8. Max Total Drawdown Limit (checked before floating-only daily loss so peak drawdown reports REJECT_MAX_DRAWDOWN)
        drawdown_pct = 0.0
        if self.peak_equity and self.peak_equity > 0:
            drawdown_pct = (self.peak_equity - account_equity) / self.peak_equity * 100.0
        if drawdown_pct >= settings.risk.max_drawdown_pct:
            return reject("REJECT_MAX_DRAWDOWN", f"Account drawdown limit exceeded ({drawdown_pct:.2f}% >= {settings.risk.max_drawdown_pct}%)")

        if strict_daily and floating_daily_loss_pct >= eff_daily_loss_pct:
            return reject("REJECT_MAX_DAILY_LOSS", f"Daily floating loss limit reached ({floating_daily_loss_pct:.2f}% >= {eff_daily_loss_pct}%)")
        # Daily profit target lockout: scale dynamically by percentage for accounts < $400
        # (avoiding an inappropriate $20 implied target on a $10 micro account)
        daily_target_pct = getattr(settings.risk, "daily_profit_target_pct", 10.0)
        if self.daily_starting_equity and self.daily_starting_equity < 400.0:
            target_usd = round(self.daily_starting_equity * (daily_target_pct / 100.0), 2)
        else:
            target_usd = getattr(settings.risk, "daily_profit_target_usd", 20.0)

        if target_usd is not None and self.daily_pnl >= target_usd:
            return reject("REJECT_DAILY_PROFIT_GOAL_REACHED", f"Daily profit target reached (${self.daily_pnl:.2f} >= ${target_usd:.2f})")

        # 7b. Daily & Per-Session Trade Count Caps (anti-overtrading)
        max_daily_trades = int(getattr(settings.risk, "max_daily_trades", 10) or 0)
        cur_daily_trades = int(getattr(self, "daily_total_trades", 0) or 0)
        if max_daily_trades > 0 and cur_daily_trades >= max_daily_trades:
            return reject(
                "REJECT_MAX_DAILY_TRADES",
                f"Maximum daily trades reached ({cur_daily_trades} >= {max_daily_trades})"
            )
        max_sess_trades = int(getattr(settings.risk, "max_session_trades", 5) or 0)
        sess_counts = getattr(self, "session_trade_counts", None)
        if max_sess_trades > 0 and isinstance(sess_counts, dict) and market_state and market_state.session:
            sess_key = market_state.session.value.upper()
            sess_cnt = int(sess_counts.get(sess_key, 0))
            if sess_cnt >= max_sess_trades:
                return reject(
                    "REJECT_MAX_SESSION_TRADES",
                    f"Maximum trades for {sess_key} session reached ({sess_cnt} >= {max_sess_trades})"
                )

        # 7c. Win-Round Pause (pause after every 2 winning trades until the next round)
        if hasattr(self, "is_win_round_paused"):
            win_paused, win_pause_reason = self.is_win_round_paused(
                now,
                session_name=market_state.session if market_state else None,
            )
            if win_paused:
                return reject(
                    "REJECT_WIN_ROUND_PAUSE",
                    win_pause_reason or "Win-round pause active until the next trading round",
                )
        elif getattr(settings.risk, "enable_win_round_pause", True):
            win_cd = _utc(getattr(self, "win_round_pause_until", None))
            if win_cd and now < win_cd:
                mins_left = max(1.0, (win_cd - now).total_seconds() / 60.0)
                return reject(
                    "REJECT_WIN_ROUND_PAUSE",
                    f"Win-round pause active ({mins_left:.0f}m remaining until next round)",
                )
            elif win_cd and now >= win_cd:
                self.win_round_pause_until = None
                self.round_winning_trades = 0
            paused_sess = getattr(self, "win_round_paused_session", None)
            if paused_sess:
                if market_state and market_state.session:
                    cur_round_key = f"{now.date()}:{market_state.session.value.upper()}"
                else:
                    from state.structure import MarketStructureAnalyzer
                    cur_round_key = f"{now.date()}:{MarketStructureAnalyzer.determine_session(now).value.upper()}"
                if cur_round_key == paused_sess:
                    return reject(
                        "REJECT_WIN_ROUND_PAUSE",
                        f"Win-round pause active in {cur_round_key.split(':', 1)[-1]} round. Paused until next trading round.",
                    )
                self.win_round_paused_session = None
                self.round_winning_trades = 0

        # 9. Consecutive Losses Cooldown (Global & Per-Direction)
        cd_until = _utc(self.cooldown_until)
        if cd_until and now < cd_until:
            mins_left = (cd_until - now).total_seconds() / 60.0
            return reject("REJECT_CONSECUTIVE_LOSSES", f"Consecutive loss cooldown active ({mins_left:.0f}m remaining)")
        elif cd_until and now >= cd_until:
            self.cooldown_until = None
            self.consecutive_losses = 0

        if self.consecutive_losses >= settings.risk.max_consecutive_losses:
            return reject("REJECT_CONSECUTIVE_LOSSES", f"Consecutive loss cooldown active ({self.consecutive_losses} >= {settings.risk.max_consecutive_losses})")

        sig_side_key = signal.side.value.upper() if signal.side in (OrderSide.BUY, OrderSide.SELL) else None
        dir_cd_map = getattr(self, "directional_cooldown_until", None)
        dir_loss_map = getattr(self, "directional_consecutive_losses", None)
        if sig_side_key and isinstance(dir_cd_map, dict):
            dir_cd_utc = _utc(dir_cd_map.get(sig_side_key))
            if dir_cd_utc and now < dir_cd_utc:
                mins_left = (dir_cd_utc - now).total_seconds() / 60.0
                return reject(
                    "REJECT_DIRECTIONAL_LOSS_STREAK",
                    f"{sig_side_key} direction locked after consecutive {sig_side_key} losses ({mins_left:.0f}m remaining)"
                )
            elif dir_cd_utc and now >= dir_cd_utc:
                dir_cd_map[sig_side_key] = None
                if isinstance(dir_loss_map, dict):
                    dir_loss_map[sig_side_key] = 0
        if sig_side_key and isinstance(dir_loss_map, dict):
            max_dir_losses = int(getattr(settings.risk, "max_directional_consecutive_losses", 2) or 2)
            cur_dir_losses = int(dir_loss_map.get(sig_side_key, 0))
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
        if account_equity <= 250.0:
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

        # 15. Deterministic Position Sizing Calculation
        effective_risk_pct = getattr(self, "max_risk_per_trade_pct", settings.risk.max_risk_per_trade_pct)
        if account_equity >= 1000.0 and effective_risk_pct > 2.0:
            effective_risk_pct = 1.0

        contract_sz = getattr(symbol_specs, "contract_size", settings.contract.contract_size) if symbol_specs else settings.contract.contract_size
        pt_sz = getattr(symbol_specs, "point_size", settings.contract.point_size) if symbol_specs else settings.contract.point_size
        min_v = getattr(symbol_specs, "min_volume", settings.contract.min_lot) if symbol_specs else settings.contract.min_lot
        max_v = getattr(symbol_specs, "max_volume", settings.contract.max_lot) if symbol_specs else settings.contract.max_lot
        v_step = getattr(symbol_specs, "volume_step", settings.contract.lot_step) if symbol_specs else settings.contract.lot_step
        spread_pts = getattr(symbol_specs, "estimated_spread_points", 0.0) if symbol_specs else 0.0
        comm_lot = getattr(symbol_specs, "commission_per_lot_usd", 0.0) if symbol_specs else 0.0
        slip_pts = getattr(symbol_specs, "slippage_allowance_points", 0.0) if symbol_specs else 0.0
        hard_cap = tier_params.get("hard_risk_cap_pct", settings.risk.max_micro_risk_pct)

        lot_size, risk_usd, stop_pts = PositionSizer.calculate_lot_size(
            account_equity=account_equity,
            entry_price=signal.entry,
            stop_loss=signal.stop_loss,
            risk_pct=effective_risk_pct,
            risk_ceiling_pct=hard_cap,
            contract_size=contract_sz,
            point_size=pt_sz,
            min_lot=min_v,
            max_lot=max_v,
            lot_step=v_step,
            spread_points=spread_pts,
            commission_per_lot=comm_lot,
            slippage_points=slip_pts,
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
        approval = RiskDecision(
            signal_id=signal.signal_id,
            timestamp=now,
            approved=True,
            rejection_code=None,
            reason=f"Approved {signal.side.value} {lot_size:.2f} lots at ${signal.entry:.2f} (Risk: ${risk_usd:.2f}, R:R: {signal.risk_reward:.2f})",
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





# Keep direct legacy imports on the exact same risk evaluator and state accounting
# as the CURRENT runtime and backtest profiles.
LegacyRiskEngine.evaluate = _SharedRiskEngine.evaluate
LegacyRiskEngine.update_account_metrics = _SharedRiskEngine.update_account_metrics
LegacyRiskEngine.reset_drawdown_baseline = _SharedRiskEngine.reset_drawdown_baseline
