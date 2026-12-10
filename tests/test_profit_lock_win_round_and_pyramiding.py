"""
Comprehensive tests for:
1. Profit-first locking (reduces losing streaks by locking profit early once clearing spread).
2. 2-Win Round Pause (pauses trading after every 2 winning trades until the next round).
3. Lock-first Trend Pyramiding (maximizes winning trades by opening add-on trades in the same trend direction).
"""

from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock

import pytest

import legacy_oct19
from backtest.engine import BacktestEngine
from config.settings import MarketRegimeType, OrderSide, SessionName, TradingMode, settings
from data.feed import MarketDataEngine
from data.models import FusedSignal, MarketState, Position, TimeFrame
from execution.paper_adapter import PaperExecutionAdapter
from performance.metrics import PerformanceEngine
from risk.risk_engine import RiskEngine
from service import TradingCoordinator


def _make_market_state(
    ts: datetime,
    price: float = 4180.0,
    side: OrderSide = OrderSide.BUY,
    session: SessionName = SessionName.LONDON,
    atr: float = 2.2,
) -> MarketState:
    if side == OrderSide.BUY:
        regime = MarketRegimeType.TREND_UP
        ema_9 = price - 0.50
        ema_21 = price - 1.50
        ema_50 = price - 3.50
        ema_200 = price - 9.00
        rsi = 58.0
        m1_imp = 0.35
    else:
        regime = MarketRegimeType.TREND_DOWN
        ema_9 = price + 0.50
        ema_21 = price + 1.50
        ema_50 = price + 3.50
        ema_200 = price + 9.00
        rsi = 42.0
        m1_imp = -0.35

    return MarketState(
        timestamp=ts,
        symbol="XAUUSD",
        current_price=price,
        bid=round(price - 0.10, 2),
        ask=round(price + 0.10, 2),
        spread_points=20.0,
        atr_14=atr,
        rsi_14=rsi,
        ema_9=ema_9,
        ema_21=ema_21,
        ema_50=ema_50,
        ema_200=ema_200,
        recent_swing_high=price + 5.0,
        recent_swing_low=price - 5.0,
        session=session,
        regime=regime,
        trend_description="Test trend",
        open_positions_count=0,
        m1_impulse_dollars=m1_imp,
    )


def _make_signal(ms: MarketState, side: OrderSide = OrderSide.BUY, sig_id: str = "SIG_WIN_ROUND") -> FusedSignal:
    sl = round(ms.current_price - 2.50, 2) if side == OrderSide.BUY else round(ms.current_price + 2.50, 2)
    tp = round(ms.current_price + 5.00, 2) if side == OrderSide.BUY else round(ms.current_price - 5.00, 2)
    return FusedSignal(
        signal_id=sig_id,
        timestamp=ms.timestamp,
        symbol="XAUUSD",
        side=side,
        entry=ms.current_price,
        stop_loss=sl,
        take_profit=tp,
        risk_reward=2.0,
        confidence=0.84,
        strategy_id="XAU_TREND_PULLBACK",
        market_regime=ms.regime,
        reasons=["Test signal"],
        expiry=ms.timestamp + timedelta(hours=1),
        is_valid=True,
    )


class TestProfitFirstLocking:
    def test_oct19_live_locks_profit_early_to_prevent_reversal_loss(self, monkeypatch):
        """
        Even on OCT19_PROVEN in LIVE mode, once a trade moves +40 pts ($0.40) into profit,
        SL locks at +15 pts ($0.15) so a subsequent reversal closes as a net-positive win
        instead of a full stop-loss hit.
        """
        monkeypatch.setattr(settings, "engine_profile", "OCT19_PROVEN")
        monkeypatch.setattr(settings, "trading_mode", TradingMode.LIVE)

        coord = TradingCoordinator()
        paper = PaperExecutionAdapter(initial_balance=500.0)
        monkeypatch.setattr(coord, "get_active_adapter", lambda: paper)

        paper._positions[9101] = Position(
            ticket=9101,
            symbol="XAUUSD",
            side=OrderSide.BUY,
            lots=0.02,
            entry_price=4180.00,
            current_price=4180.00,
            stop_loss=4177.00,
            take_profit=4186.00,
            floating_pnl=0.0,
            magic_number=settings.mt5.magic_number,
            open_time=datetime.now(timezone.utc),
        )

        # +45 pts favorable move -> immediately locks +15 pts ($0.15) profit
        mods = coord.manage_open_positions(current_bid=4180.45, current_ask=4180.65)
        assert len(mods) == 1
        assert mods[0]["trigger"] == "POSITIVE_LOCK"
        assert mods[0]["new_sl"] == pytest.approx(4180.15)
        assert paper._positions[9101].stop_loss == pytest.approx(4180.15)

        # Market then reverses sharply down to 4179.50 -> closes at locked SL in profit (not -$3.00 SL!)
        paper.update_market_quote(bid=4180.10, ask=4180.30)
        closed = paper.pop_closed_trades()
        assert len(closed) == 1
        net_pnl = round(closed[0].pnl - closed[0].commission, 2)
        assert net_pnl > 0.0

    def test_sell_profit_first_lock_and_trailing_progression(self, monkeypatch):
        monkeypatch.setattr(settings, "engine_profile", "OCT19_PROVEN")
        monkeypatch.setattr(settings, "trading_mode", TradingMode.LIVE)

        coord = TradingCoordinator()
        paper = PaperExecutionAdapter(initial_balance=500.0)
        monkeypatch.setattr(coord, "get_active_adapter", lambda: paper)

        paper._positions[9102] = Position(
            ticket=9102,
            symbol="XAUUSD",
            side=OrderSide.SELL,
            lots=0.02,
            entry_price=4180.00,
            current_price=4180.00,
            stop_loss=4183.00,
            take_profit=4174.00,
            floating_pnl=0.0,
            magic_number=settings.mt5.magic_number,
            open_time=datetime.now(timezone.utc),
        )

        # Step 1: +45 pts -> POSITIVE_LOCK at 4179.85
        m1 = coord.manage_open_positions(current_bid=4179.35, current_ask=4179.55)
        assert len(m1) == 1
        assert m1[0]["trigger"] == "POSITIVE_LOCK"
        assert m1[0]["new_sl"] == pytest.approx(4179.85)

        # Step 2: +90 pts -> BREAK_EVEN at 4179.75
        m2 = coord.manage_open_positions(current_bid=4178.90, current_ask=4179.10)
        assert len(m2) == 1
        assert m2[0]["trigger"] == "BREAK_EVEN"
        assert m2[0]["new_sl"] == pytest.approx(4179.75)

        # Step 3: +200 pts -> TRAILING_STOP at ask + 0.80 = 4178.80
        m3 = coord.manage_open_positions(current_bid=4177.80, current_ask=4178.00)
        assert len(m3) == 1
        assert m3[0]["trigger"] == "TRAILING_STOP"
        assert m3[0]["new_sl"] == pytest.approx(4178.80)


class TestTwoWinRoundPause:
    def test_pauses_after_two_wins_until_next_session_round_and_persists(self, tmp_path, monkeypatch):
        monkeypatch.setattr(settings.risk, "enable_win_round_pause", True)
        monkeypatch.setattr(settings.risk, "wins_per_round", 2)
        monkeypatch.setattr(settings.risk, "win_round_pause_mode", "NEXT_SESSION")
        monkeypatch.setattr(settings.risk, "daily_profit_target_usd", 500.0)
        monkeypatch.setattr(settings.risk, "max_daily_profitable_trades", 10)

        state_file = tmp_path / "win_round_state.json"
        t_london = datetime(2026, 12, 9, 8, 30, 0, tzinfo=timezone.utc)
        acc_id = "ACC_WIN_ROUND"

        engine = RiskEngine(state_path=str(state_file))
        engine.set_emergency_stop(False, "test")
        engine.load_or_initialize_baseline(acc_id, 1000.0, now=t_london)

        # Win #1 in LONDON -> still eligible for trade #2 in LONDON
        engine.update_account_metrics(
            1005.0,
            trade_pnl=5.0,
            current_time=t_london,
            trade_side="BUY",
            trade_session="LONDON",
            account_id=acc_id,
        )
        assert engine.round_winning_trades == 1
        ms_ldn = _make_market_state(t_london + timedelta(minutes=10), session=SessionName.LONDON)
        dec1 = engine.evaluate(_make_signal(ms_ldn, sig_id="SIG_1"), ms_ldn, 1005.0, 0)
        assert dec1.approved is True

        # Win #2 in LONDON -> pauses for rest of LONDON round
        engine.update_account_metrics(
            1010.0,
            trade_pnl=5.0,
            current_time=t_london + timedelta(minutes=25),
            trade_side="BUY",
            trade_session="LONDON",
            account_id=acc_id,
        )
        assert engine.round_winning_trades == 2
        assert engine.win_round_paused_session == "2026-12-09:LONDON"

        ms_ldn_later = _make_market_state(t_london + timedelta(minutes=40), session=SessionName.LONDON)
        dec2 = engine.evaluate(_make_signal(ms_ldn_later, sig_id="SIG_2"), ms_ldn_later, 1010.0, 0)
        assert dec2.approved is False
        assert dec2.rejection_code == "REJECT_WIN_ROUND_PAUSE"

        # LegacyRiskEngine (OCT19_PROVEN) also enforces the exact same pause
        dec2_legacy = legacy_oct19.legacy_evaluate(
            engine,
            signal=_make_signal(ms_ldn_later, sig_id="SIG_2L"),
            market_state=ms_ldn_later,
            account_equity=1010.0,
            open_positions_count=0,
        )
        assert dec2_legacy.approved is False
        assert dec2_legacy.rejection_code == "REJECT_WIN_ROUND_PAUSE"

        # Restart persistence: reloaded RiskEngine remains paused during LONDON
        reloaded = RiskEngine(state_path=str(state_file))
        reloaded.set_emergency_stop(False, "test")
        reloaded.load_or_initialize_baseline(acc_id, 1010.0, now=t_london + timedelta(minutes=45))
        dec_reloaded = reloaded.evaluate(_make_signal(ms_ldn_later, sig_id="SIG_R"), ms_ldn_later, 1010.0, 0)
        assert dec_reloaded.approved is False
        assert dec_reloaded.rejection_code == "REJECT_WIN_ROUND_PAUSE"

        # Next round starts (LONDON_NY_OVERLAP at 12:15 UTC) -> automatically unpauses & resets round counter!
        t_overlap = datetime(2026, 12, 9, 12, 15, 0, tzinfo=timezone.utc)
        ms_ov = _make_market_state(t_overlap, session=SessionName.LONDON_NY_OVERLAP)
        dec_next_round = reloaded.evaluate(_make_signal(ms_ov, sig_id="SIG_NEXT"), ms_ov, 1010.0, 0)
        assert dec_next_round.approved is True
        assert reloaded.round_winning_trades == 0
        assert reloaded.win_round_paused_session is None

    def test_win_round_cooldown_mode_pauses_and_resumes_after_minutes(self, tmp_path, monkeypatch):
        monkeypatch.setattr(settings.risk, "enable_win_round_pause", True)
        monkeypatch.setattr(settings.risk, "wins_per_round", 2)
        monkeypatch.setattr(settings.risk, "win_round_pause_mode", "COOLDOWN")
        monkeypatch.setattr(settings.risk, "win_round_cooldown_minutes", 60)
        monkeypatch.setattr(settings.risk, "daily_profit_target_usd", 500.0)

        t0 = datetime(2026, 12, 9, 8, 0, 0, tzinfo=timezone.utc)
        engine = RiskEngine(state_path=str(tmp_path / "cd_win.json"))
        engine.set_emergency_stop(False, "test")
        engine.load_or_initialize_baseline("ACC_CD", 1000.0, now=t0)

        engine.update_account_metrics(1004.0, trade_pnl=4.0, current_time=t0, trade_session="LONDON", account_id="ACC_CD")
        engine.update_account_metrics(1008.0, trade_pnl=4.0, current_time=t0 + timedelta(minutes=10), trade_session="LONDON", account_id="ACC_CD")

        # 30 minutes later: still paused
        ms_mid = _make_market_state(t0 + timedelta(minutes=40), session=SessionName.LONDON)
        dec_mid = engine.evaluate(_make_signal(ms_mid, sig_id="SIG_MID"), ms_mid, 1008.0, 0)
        assert dec_mid.approved is False
        assert dec_mid.rejection_code == "REJECT_WIN_ROUND_PAUSE"

        # 65 minutes after 2nd win: pause expired -> resumes for next round!
        ms_after = _make_market_state(t0 + timedelta(minutes=75), session=SessionName.LONDON)
        dec_after = engine.evaluate(_make_signal(ms_after, sig_id="SIG_AFTER"), ms_after, 1008.0, 0)
        assert dec_after.approved is True
        assert engine.round_winning_trades == 0


class TestLockFirstTrendPyramiding:
    def test_pyramiding_waits_for_profit_lock_then_adds_same_direction_trade(self, monkeypatch):
        monkeypatch.setattr(settings, "engine_profile", "CURRENT")
        monkeypatch.setattr(settings, "trading_mode", TradingMode.PAPER)
        monkeypatch.setattr(settings.risk, "enable_trend_pyramiding", True)
        monkeypatch.setattr(settings.risk, "pyramid_require_profit_lock", True)
        monkeypatch.setattr(settings.risk, "pyramid_min_step_points", 100.0)
        monkeypatch.setattr(settings.risk, "pyramid_max_add_ons", 2)
        monkeypatch.setattr(settings.risk, "pyramid_min_cooldown_seconds", 60)

        coord = TradingCoordinator()
        coord.paper_adapter = PaperExecutionAdapter(initial_balance=1000.0)
        coord.execution_adapter = coord.paper_adapter
        coord.risk_engine = RiskEngine()
        coord.risk_engine.set_emergency_stop(False, "test")
        coord.risk_engine.reset_drawdown_baseline(1000.0)

        t0 = datetime(2026, 12, 9, 9, 0, 0, tzinfo=timezone.utc)
        # Base BUY position opened at 4180.00, SL still below entry (not yet locked!)
        coord.paper_adapter._positions[7101] = Position(
            ticket=7101,
            symbol="XAUUSD",
            side=OrderSide.BUY,
            lots=0.04,
            entry_price=4180.00,
            current_price=4181.20,
            stop_loss=4177.50,
            take_profit=4186.00,
            floating_pnl=4.80,
            magic_number=settings.mt5.magic_number,
            open_time=t0,
        )
        coord.paper_adapter._latest_bid = 4181.20
        coord.paper_adapter._latest_ask = 4181.40

        ms_up = _make_market_state(t0 + timedelta(minutes=5), price=4181.30, side=OrderSide.BUY, session=SessionName.LONDON)
        coord.latest_market_state = ms_up

        # Before profit lock: MUST NOT pyramid!
        res_unlocked = coord.evaluate_trend_pyramiding(ms_up)
        assert res_unlocked is None
        assert len(coord.paper_adapter.get_open_positions()) == 1

        # Lock profit first via manage_open_positions (+120 pts -> BE lock at 4180.25)
        mods = coord.manage_open_positions(current_bid=4181.20, current_ask=4181.40)
        assert len(mods) == 1
        assert coord.paper_adapter._positions[7101].stop_loss == pytest.approx(4180.25)

        # Now existing trade has locked profit ($0 open risk) AND extended +120 pts in TREND_UP -> opens BUY add-on!
        addon_order = coord.evaluate_trend_pyramiding(ms_up)
        assert addon_order is not None
        assert addon_order.side == OrderSide.BUY
        assert addon_order.strategy_id == "XAU_TREND_PYRAMID"
        assert len(coord.paper_adapter.get_open_positions()) == 2

        # Counter-trend / reversal regime must NOT open another add-on
        ms_down = _make_market_state(t0 + timedelta(minutes=10), price=4183.00, side=OrderSide.SELL, session=SessionName.LONDON)
        coord.latest_market_state = ms_down
        assert coord.evaluate_trend_pyramiding(ms_down) is None

    def test_pyramiding_respects_win_round_pause(self, monkeypatch):
        monkeypatch.setattr(settings, "engine_profile", "CURRENT")
        monkeypatch.setattr(settings, "trading_mode", TradingMode.PAPER)
        monkeypatch.setattr(settings.risk, "enable_win_round_pause", True)
        monkeypatch.setattr(settings.risk, "wins_per_round", 2)
        monkeypatch.setattr(settings.risk, "enable_trend_pyramiding", True)

        coord = TradingCoordinator()
        coord.paper_adapter = PaperExecutionAdapter(initial_balance=1000.0)
        coord.execution_adapter = coord.paper_adapter
        coord.risk_engine = RiskEngine()
        coord.risk_engine.set_emergency_stop(False, "test")
        coord.risk_engine.reset_drawdown_baseline(1000.0)

        t0 = datetime(2026, 12, 9, 9, 0, 0, tzinfo=timezone.utc)
        # Simulate 2 wins already closed in LONDON -> round is paused!
        coord.risk_engine.update_account_metrics(1004.0, trade_pnl=4.0, current_time=t0, trade_session="LONDON", persist=False)
        coord.risk_engine.update_account_metrics(1008.0, trade_pnl=4.0, current_time=t0 + timedelta(minutes=5), trade_session="LONDON", persist=False)

        coord.paper_adapter._positions[7201] = Position(
            ticket=7201,
            symbol="XAUUSD",
            side=OrderSide.BUY,
            lots=0.02,
            entry_price=4180.00,
            current_price=4181.50,
            stop_loss=4180.25,  # Already profit-locked
            take_profit=4186.00,
            floating_pnl=3.00,
            magic_number=settings.mt5.magic_number,
            open_time=t0,
        )
        coord.paper_adapter._latest_bid = 4181.50
        coord.paper_adapter._latest_ask = 4181.70

        ms = _make_market_state(t0 + timedelta(minutes=10), price=4181.60, side=OrderSide.BUY, session=SessionName.LONDON)
        coord.latest_market_state = ms
        assert coord.evaluate_trend_pyramiding(ms) is None
        assert len(coord.paper_adapter.get_open_positions()) == 1


class TestBacktestIntegrationAndStreaks:
    def test_backtest_with_profit_lock_win_round_pause_and_pyramiding(self):
        sim_data = MarketDataEngine.generate_synthetic_data(num_days=20, base_price=2650.0)
        candles = sim_data.get_candles(TimeFrame.M15, 2000)

        engine = BacktestEngine(initial_balance=10000.0, execution_latency_ms=150.0)
        engine.risk_engine.set_emergency_stop(False, "backtest")
        res = engine.run(candles)
        metrics = PerformanceEngine.compute_metrics(res["trades"], initial_capital=10000.0)

        assert "pyramid_trades_opened" in res
        assert "max_consecutive_wins" in metrics
        assert "max_consecutive_losses" in metrics
        assert metrics["max_consecutive_losses"] <= settings.risk.max_consecutive_losses + 2
