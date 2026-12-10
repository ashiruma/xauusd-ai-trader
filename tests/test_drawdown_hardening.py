"""
Regression tests for drawdown/loss-streak persistence across restarts/reconnects,
directional loss-streak lockout, daily & per-session trade caps, aggregate open-risk cap,
configurable profit-lock ratchets, magic-number position filtering, and ATR-scaled stops.
"""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

import legacy_oct19
from config.settings import MarketRegimeType, OrderSide, SessionName, TradingMode, settings
from data.models import FusedSignal, MarketState, Position
from execution.mt5_adapter import MT5ExecutionAdapter
from execution.paper_adapter import PaperExecutionAdapter
from legacy_oct19.trend_pullback import TrendPullbackStrategy
from risk.risk_engine import RiskEngine
from service import TradingCoordinator


def _market_state(
    ts: datetime,
    price: float = 3760.0,
    atr: float = 4.5,
    session: SessionName = SessionName.NEW_YORK,
    regime: MarketRegimeType = MarketRegimeType.TREND_DOWN,
) -> MarketState:
    return MarketState(
        timestamp=ts,
        symbol="XAUUSD",
        current_price=price,
        bid=price - 0.12,
        ask=price + 0.12,
        spread_points=24.0,
        atr_14=atr,
        rsi_14=45.0,
        ema_9=price + 0.5,
        ema_21=price + 1.2,
        ema_50=price + 3.0,
        ema_200=price + 8.0,
        recent_swing_high=price + 4.0,
        recent_swing_low=price - 4.0,
        session=session,
        regime=regime,
        trend_description="Test regime",
        open_positions_count=0,
    )


def _signal(
    ms: MarketState,
    side: OrderSide = OrderSide.SELL,
    sl_dist: float = 3.0,
    sig_id: str = "SIG_REG",
) -> FusedSignal:
    if side == OrderSide.BUY:
        sl = round(ms.current_price - sl_dist, 2)
        tp = round(ms.current_price + 2.0 * sl_dist, 2)
    else:
        sl = round(ms.current_price + sl_dist, 2)
        tp = round(ms.current_price - 2.0 * sl_dist, 2)
    return FusedSignal(
        signal_id=sig_id,
        timestamp=ms.timestamp,
        symbol="XAUUSD",
        side=side,
        entry=ms.current_price,
        stop_loss=sl,
        take_profit=tp,
        risk_reward=2.0,
        confidence=0.82,
        strategy_id="XAU_TREND_PULLBACK",
        market_regime=ms.regime,
        reasons=["regression"],
        expiry=ms.timestamp + timedelta(hours=1),
        is_valid=True,
    )


class TestPersistentDrawdownAndLossStreak:
    def test_peak_equity_and_consecutive_loss_cooldown_survive_restart_and_reconnect(self, tmp_path):
        state_file = tmp_path / "risk_state.json"
        t0 = datetime(2026, 12, 7, 18, 55, 0, tzinfo=timezone.utc)
        acc_id = "1200084818"

        # Instance 1 establishes peak equity $1000 and suffers 2 consecutive losses (18:55, 19:08)
        engine1 = RiskEngine(state_path=str(state_file))
        engine1.set_emergency_stop(False, "test")
        engine1.load_or_initialize_baseline(acc_id, 1000.0, now=t0)
        engine1.update_account_metrics(993.12, trade_pnl=-6.88, current_time=t0, trade_side="SELL", trade_session="NEW_YORK", account_id=acc_id)
        engine1.update_account_metrics(986.14, trade_pnl=-6.98, current_time=t0 + timedelta(minutes=13), trade_side="SELL", trade_session="NEW_YORK", account_id=acc_id)

        assert engine1.peak_equity == pytest.approx(1000.0)
        assert engine1.consecutive_losses == 2
        assert engine1.cooldown_until is not None
        assert engine1.cooldown_until > t0 + timedelta(minutes=18)

        # First: simulate same-day reconnect 5 minutes after the 2nd loss (19:13) at $986.14
        t_reconnect = t0 + timedelta(minutes=18)
        engine2 = RiskEngine(state_path=str(state_file))
        engine2.set_emergency_stop(False, "test")
        loaded = engine2.load_or_initialize_baseline(acc_id, 986.14, now=t_reconnect)
        assert loaded is True
        assert engine2.peak_equity == pytest.approx(1000.0)
        assert engine2.cooldown_until is not None
        assert engine2.cooldown_until > t_reconnect

        ms = _market_state(t_reconnect)
        dec_cd = legacy_oct19.legacy_evaluate(
            engine2, signal=_signal(ms, OrderSide.SELL), market_state=ms, account_equity=986.14, open_positions_count=0,
        )
        assert dec_cd.approved is False
        assert dec_cd.rejection_code == "REJECT_CONSECUTIVE_LOSSES"

        # Next: simulate process restart / MT5 reconnect on the NEXT UTC day at $910 (9% multi-day drawdown)
        t_next_day = t0 + timedelta(days=1)
        engine_next = RiskEngine(state_path=str(state_file))
        engine_next.set_emergency_stop(False, "test")
        loaded_next = engine_next.load_or_initialize_baseline(acc_id, 910.0, now=t_next_day)
        assert loaded_next is True
        # Peak equity must NOT be overwritten downward to $910 even across UTC days
        assert engine_next.peak_equity == pytest.approx(1000.0)
        ms_next = _market_state(t_next_day)
        # 9% cumulative drawdown triggers REJECT_MAX_DRAWDOWN even with 0% daily loss today
        dec_dd = legacy_oct19.legacy_evaluate(
            engine_next, signal=_signal(ms_next, OrderSide.SELL), market_state=ms_next, account_equity=910.0, open_positions_count=0,
        )
        assert dec_dd.approved is False
        assert dec_dd.rejection_code == "REJECT_MAX_DRAWDOWN"

    def test_prime_initial_state_does_not_wipe_peak_equity_or_cooldown(self, tmp_path, monkeypatch):
        state_file = tmp_path / "risk_state.json"
        monkeypatch.setattr(settings.risk, "risk_state_path", str(state_file))
        t0 = datetime.now(timezone.utc)
        coord = TradingCoordinator()
        # Use a clean account key isolated from PaperExecutionAdapter's default $100,000 balance
        acc_id = "1200084818_ISOLATED"
        coord.risk_engine = RiskEngine(state_path=str(state_file))
        coord.risk_engine.set_emergency_stop(False, "test")
        coord.risk_engine.load_or_initialize_baseline(acc_id, 1000.0, now=t0)
        coord.risk_engine.update_account_metrics(990.0, trade_pnl=-10.0, current_time=t0, trade_side="SELL", account_id=acc_id)
        coord.risk_engine.update_account_metrics(980.0, trade_pnl=-10.0, current_time=t0 + timedelta(minutes=2), trade_side="SELL", account_id=acc_id)
        assert coord.risk_engine.cooldown_until is not None

        mock_adapter = MagicMock()
        mock_adapter.is_connected.return_value = True
        mock_adapter.get_account_info.return_value = {"login": acc_id, "equity": 910.0, "balance": 910.0}
        mock_adapter.get_quote.return_value = {"bid": 3760.0, "ask": 3760.25, "spread_points": 25.0}
        mock_adapter.get_open_positions.return_value = []
        monkeypatch.setattr(coord, "get_active_adapter", lambda: mock_adapter)

        coord.prime_initial_state()
        assert coord.risk_engine.peak_equity == pytest.approx(1000.0)
        assert coord.risk_engine.cooldown_until is not None


class TestDirectionalLockoutAndTradeCaps:
    def test_two_losses_in_sell_locks_sell_but_allows_buy_once_global_cooldown_disabled(self, tmp_path, monkeypatch):
        monkeypatch.setattr(settings.risk, "max_consecutive_losses", 5)
        monkeypatch.setattr(settings.risk, "max_directional_consecutive_losses", 2)
        monkeypatch.setattr(settings.risk, "directional_loss_cooldown_minutes", 60)

        t0 = datetime(2026, 12, 7, 20, 0, 0, tzinfo=timezone.utc)
        engine = RiskEngine(state_path=str(tmp_path / "dir_risk.json"))
        engine.set_emergency_stop(False, "test")
        engine.load_or_initialize_baseline("ACC_DIR", 1000.0, now=t0)

        engine.update_account_metrics(993.0, trade_pnl=-7.0, current_time=t0, trade_side="SELL", trade_session="NEW_YORK", account_id="ACC_DIR")
        engine.update_account_metrics(986.0, trade_pnl=-7.0, current_time=t0 + timedelta(minutes=10), trade_side="SELL", trade_session="NEW_YORK", account_id="ACC_DIR")

        ms = _market_state(t0 + timedelta(minutes=20))
        sell_dec = engine.evaluate(signal=_signal(ms, OrderSide.SELL), market_state=ms, account_equity=986.0, open_positions_count=0)
        assert sell_dec.approved is False
        assert sell_dec.rejection_code == "REJECT_DIRECTIONAL_LOSS_STREAK"

        buy_dec = engine.evaluate(signal=_signal(ms, OrderSide.BUY, sig_id="SIG_BUY"), market_state=ms, account_equity=986.0, open_positions_count=0)
        assert buy_dec.approved is True

        # Same check via LegacyRiskEngine
        engine._recent_signals.clear()
        legacy_sell = legacy_oct19.legacy_evaluate(engine, signal=_signal(ms, OrderSide.SELL, sig_id="SIG_LSELL"), market_state=ms, account_equity=986.0, open_positions_count=0)
        assert legacy_sell.approved is False
        assert legacy_sell.rejection_code == "REJECT_DIRECTIONAL_LOSS_STREAK"

    def test_session_and_daily_trade_caps_block_overtrading(self, tmp_path, monkeypatch):
        monkeypatch.setattr(settings.risk, "max_session_trades", 3)
        monkeypatch.setattr(settings.risk, "max_daily_trades", 6)
        monkeypatch.setattr(settings.risk, "max_daily_profitable_trades", 20)
        monkeypatch.setattr(settings.risk, "daily_profit_target_usd", 500.0)

        t0 = datetime(2026, 12, 7, 16, 0, 0, tzinfo=timezone.utc)
        engine = RiskEngine(state_path=str(tmp_path / "cap_risk.json"))
        engine.set_emergency_stop(False, "test")
        engine.load_or_initialize_baseline("ACC_CAP", 1000.0, now=t0)

        for i in range(3):
            engine.update_account_metrics(
                1000.0 + (i + 1),
                trade_pnl=1.0,
                current_time=t0 + timedelta(minutes=10 * (i + 1)),
                trade_side="BUY",
                trade_session="NEW_YORK",
                account_id="ACC_CAP",
            )

        ms_ny = _market_state(t0 + timedelta(minutes=45), session=SessionName.NEW_YORK)
        dec_ny = engine.evaluate(signal=_signal(ms_ny, OrderSide.BUY), market_state=ms_ny, account_equity=1003.0, open_positions_count=0)
        assert dec_ny.approved is False
        assert dec_ny.rejection_code == "REJECT_MAX_SESSION_TRADES"

        # Different session (LONDON) is allowed until daily cap is reached
        ms_ldn = _market_state(t0 + timedelta(minutes=50), session=SessionName.LONDON)
        dec_ldn = engine.evaluate(signal=_signal(ms_ldn, OrderSide.BUY, sig_id="SIG_LDN"), market_state=ms_ldn, account_equity=1003.0, open_positions_count=0)
        assert dec_ldn.approved is True

        for i in range(3):
            engine.update_account_metrics(
                1004.0 + i,
                trade_pnl=1.0,
                current_time=t0 + timedelta(minutes=60 + i),
                trade_side="BUY",
                trade_session="LONDON",
                account_id="ACC_CAP",
            )

        engine._recent_signals.clear()
        ms_ov = _market_state(t0 + timedelta(minutes=70), session=SessionName.LONDON_NY_OVERLAP)
        dec_daily = engine.evaluate(signal=_signal(ms_ov, OrderSide.BUY, sig_id="SIG_OV"), market_state=ms_ov, account_equity=1006.0, open_positions_count=0)
        assert dec_daily.approved is False
        assert dec_daily.rejection_code == "REJECT_MAX_DAILY_TRADES"

    def test_strict_daily_loss_includes_floating_drawdown_and_no_small_account_override(self, tmp_path, monkeypatch):
        monkeypatch.setattr(settings.risk, "enforce_strict_daily_loss_cap", True)
        monkeypatch.setattr(settings.risk, "max_daily_loss_pct", 3.0)

        t0 = datetime(2026, 12, 7, 16, 0, 0, tzinfo=timezone.utc)
        engine = RiskEngine(state_path=str(tmp_path / "daily_strict.json"))
        engine.set_emergency_stop(False, "test")
        engine.load_or_initialize_baseline("ACC_SMALL", 150.0, now=t0)

        # $0 realized loss, but -$5.25 floating drawdown on $150 account (equity $144.75 -> 3.5% >= 3.0%)
        # Previously loosened to 8% for accounts < $250 and ignored floating loss.
        ms = _market_state(t0 + timedelta(minutes=5))
        dec = legacy_oct19.legacy_evaluate(engine, signal=_signal(ms, OrderSide.BUY), market_state=ms, account_equity=144.75, open_positions_count=1)
        assert dec.approved is False
        assert dec.rejection_code == "REJECT_MAX_DAILY_LOSS"

    def test_aggregate_open_risk_cap_blocks_stacking_excessive_exposure(self, monkeypatch):
        monkeypatch.setattr(settings, "engine_profile", "CURRENT")
        monkeypatch.setattr(settings.risk, "max_total_open_risk_pct", 3.0)
        monkeypatch.setattr(settings.risk, "max_open_positions", 5)

        coord = TradingCoordinator()
        coord.paper_adapter = PaperExecutionAdapter(initial_balance=1000.0)
        coord.execution_adapter = coord.paper_adapter
        settings.trading_mode = TradingMode.PAPER
        coord.risk_engine = RiskEngine()
        coord.risk_engine.set_emergency_stop(False, "test")
        coord.risk_engine.reset_drawdown_baseline(1000.0)

        # Existing open position already risking $25.00 (2.5% of $1,000)
        coord.paper_adapter._positions[7001] = Position(
            ticket=7001,
            symbol="XAUUSD",
            side=OrderSide.SELL,
            lots=0.05,
            entry_price=3760.0,
            current_price=3760.0,
            stop_loss=3765.0,  # $5.00 * 0.05 * 100 = $25.00 open risk
            take_profit=3750.0,
            floating_pnl=0.0,
            magic_number=settings.mt5.magic_number,
            open_time=datetime.now(timezone.utc),
        )
        t0 = datetime(2026, 12, 7, 16, 0, 0, tzinfo=timezone.utc)
        coord.latest_market_state = _market_state(t0)

        # New trade risks ~2% ($20) -> aggregate 4.5% > 3.0% cap -> must be rejected
        sig = _signal(coord.latest_market_state, OrderSide.SELL, sl_dist=3.0, sig_id="SIG_STACK")
        res = coord._evaluate_and_execute_signal(sig)
        assert res is None


class TestConfigurableProfitLocksAndAtrStops:
    def test_live_oct19_does_not_choke_winner_at_1R_or_190_pts_by_default(self, monkeypatch):
        monkeypatch.setattr(settings, "engine_profile", "OCT19_PROVEN")
        monkeypatch.setattr(settings, "trading_mode", TradingMode.LIVE)
        monkeypatch.setattr(settings.risk, "enable_immediate_positive_lock", False)
        monkeypatch.setattr(settings.risk, "enable_r_multiple_ratchet", False)
        monkeypatch.setattr(settings.risk, "enable_step2_ratchet", False)
        monkeypatch.setattr(settings.risk, "break_even_min_r_multiple", 1.20)
        monkeypatch.setattr(settings.risk, "break_even_trigger_points", 220.0)
        monkeypatch.setattr(settings.risk, "trailing_min_r_multiple", 1.60)
        monkeypatch.setattr(settings.risk, "trailing_trigger_points", 320.0)

        coord = TradingCoordinator()
        paper = PaperExecutionAdapter(initial_balance=1000.0)
        monkeypatch.setattr(coord, "get_active_adapter", lambda: paper)

        # Initial SL distance = $3.50 (350 pts). 1.2R = 420 pts.
        paper._positions[8001] = Position(
            ticket=8001,
            symbol="XAUUSD",
            side=OrderSide.SELL,
            lots=0.02,
            entry_price=3760.00,
            current_price=3760.00,
            stop_loss=3763.50,
            take_profit=3753.00,
            floating_pnl=0.0,
            magic_number=settings.mt5.magic_number,
            open_time=datetime.now(timezone.utc),
        )

        # At +200 pts ($2.00) profit: previously choked at +160/+190 pts -> now untouched
        mods_200 = coord.manage_open_positions(current_bid=3757.75, current_ask=3758.00)
        assert mods_200 == []
        assert paper._positions[8001].stop_loss == 3763.50

        # At +350 pts (+1.0R): previously choked by +1R -> +0.40R ratchet -> now untouched
        mods_350 = coord.manage_open_positions(current_bid=3756.25, current_ask=3756.50)
        assert mods_350 == []
        assert paper._positions[8001].stop_loss == 3763.50

        # At +430 pts (> 1.2R = 420 pts): BE lock engages cleanly
        mods_430 = coord.manage_open_positions(current_bid=3755.45, current_ask=3755.70)
        assert len(mods_430) == 1
        assert mods_430[0]["trigger"] == "BREAK_EVEN"
        assert paper._positions[8001].stop_loss == pytest.approx(3760.00 - settings.risk.break_even_lock_points * 0.01)

    def test_atr_scaled_stops_expand_in_high_atr_regime(self, monkeypatch):
        monkeypatch.setattr(settings.risk, "atr_stop_multiplier", 1.10)
        monkeypatch.setattr(settings.risk, "min_structural_stop_dollars", 1.80)
        monkeypatch.setattr(settings.risk, "max_structural_stop_dollars", 6.50)
        monkeypatch.setattr(settings.risk, "target_rr_multiple", 2.00)

        strat = TrendPullbackStrategy()
        t0 = datetime(2026, 12, 7, 16, 0, 0, tzinfo=timezone.utc)
        # High volatility gold session: ATR = $5.50 -> 1.1 * 5.50 = $6.05 stop (not capped at $3.20)
        ms = MarketState(
            timestamp=t0,
            symbol="XAUUSD",
            current_price=3760.0,
            bid=3759.88,
            ask=3760.12,
            spread_points=24.0,
            atr_14=5.50,
            rsi_14=48.0,
            ema_9=3761.0,
            ema_21=3762.5,
            ema_50=3766.0,
            ema_200=3775.0,
            recent_swing_high=3772.0,  # > max_sl_usd so ATR distance is used
            recent_swing_low=3750.0,
            session=SessionName.NEW_YORK,
            regime=MarketRegimeType.TREND_DOWN,
            trend_description="Bearish trend",
            open_positions_count=0,
        )
        setup = strat.evaluate(ms)
        assert setup is not None
        assert setup.side == OrderSide.SELL
        stop_dist = round(setup.stop_loss - setup.entry, 2)
        assert stop_dist == pytest.approx(6.05)
        assert setup.risk_reward == pytest.approx(2.0)

    def test_magic_number_filter_ignores_manual_positions_in_live_management(self, monkeypatch):
        monkeypatch.setattr(settings.risk, "filter_positions_by_magic", True)
        monkeypatch.setattr(settings.risk, "break_even_min_r_multiple", 0.0)
        monkeypatch.setattr(settings.risk, "break_even_trigger_points", 100.0)

        coord = TradingCoordinator()
        manual_pos = Position(
            ticket=5555,
            symbol="XAUUSD.c",
            side=OrderSide.BUY,
            lots=0.02,
            entry_price=3750.0,
            current_price=3753.0,
            stop_loss=3745.0,
            take_profit=3770.0,
            floating_pnl=6.0,
            magic_number=0,  # Manual trade, NOT engine magic_number
            open_time=datetime.now(timezone.utc),
        )
        mock_mt5 = MagicMock(spec=MT5ExecutionAdapter)
        mock_mt5.get_open_positions.return_value = [manual_pos]
        monkeypatch.setattr(coord, "get_active_adapter", lambda: mock_mt5)

        mods = coord.manage_open_positions(current_bid=3753.0, current_ask=3753.2)
        assert mods == []
        mock_mt5.modify_position.assert_not_called()
