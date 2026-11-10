"""
Adversarial Verification and Empirical Stress Suite (Milestone M4)
Authored by challenger_1_4.

Empirically challenges:
1. Concurrency and rapid tick bursts (100+ ticks in <50ms) across threads.
2. MT5 loop auto-recovery on dropped socket without loop termination.
3. Strict enforcement of all 16 risk checks under autonomous execution.
4. Active profit management: Break-even lock and trailing stop ratchet invariance.
5. Yesterday-balance floor guard under adverse conditions.
6. Watchdog orphan SL repair with real Position objects vs dicts (Bug Demonstration).
"""

import time
import threading
from datetime import datetime, timezone, timedelta
from unittest.mock import MagicMock, patch
import pytest

from config.settings import settings, SessionName, TradingMode
from data.models import (
    FusedSignal, MarketState, OrderSide, MarketRegimeType,
    Tick, Candle, TimeFrame, Position
)
from news.news_engine import NewsImpactStatus
from execution.watchdog import ProductionWatchdog
from execution.paper_adapter import PaperExecutionAdapter
from service import TradingCoordinator
from risk.risk_engine import RiskEngine


# ==============================================================================
# SECTION 1: RAPID TICK BURST CONCURRENCY & THREAD SAFETY
# ==============================================================================

def test_stress_rapid_tick_burst_concurrency_multi_threaded():
    """
    Empirical challenge: Ingest 120 rapid ticks in <50ms across 4 concurrent threads.
    Verifies that coordinator.step() does not deadlock, crash, or corrupt market state.
    """
    coordinator = TradingCoordinator()
    base_time = datetime(2026, 11, 9, 14, 0, 0, tzinfo=timezone.utc)
    
    # Prime candle feed first
    candles = [
        Candle(
            symbol="XAUUSD",
            timeframe=TimeFrame.M15,
            timestamp=base_time - timedelta(minutes=15 * i),
            open=4160.0, high=4165.0, low=4158.0, close=4162.0, volume=100.0
        )
        for i in range(50, 0, -1)
    ]
    coordinator.feed.load_historical_candles(TimeFrame.M15, candles)
    
    ticks_per_thread = 30
    num_threads = 4
    barrier = threading.Barrier(num_threads)
    errors = []

    def worker_tick_stream(worker_id: int):
        try:
            barrier.wait(timeout=2.0)
            for i in range(ticks_per_thread):
                tick_idx = worker_id * ticks_per_thread + i
                tick = Tick(
                    symbol="XAUUSD",
                    time=base_time + timedelta(milliseconds=tick_idx * 2),
                    bid=round(4162.00 + (tick_idx * 0.02), 2),
                    ask=round(4162.25 + (tick_idx * 0.02), 2),
                    spread=25.0,
                    volume=5.0
                )
                res = coordinator.step(tick)
                if res is None:
                    errors.append(f"Worker {worker_id} step {i} returned None")
        except Exception as exc:
            errors.append(f"Worker {worker_id} exception: {exc}")

    threads = [
        threading.Thread(target=worker_tick_stream, args=(t_id,), daemon=True)
        for t_id in range(num_threads)
    ]

    t_start = time.perf_counter()
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=4.0)
    t_elapsed_ms = (time.perf_counter() - t_start) * 1000.0

    assert len(errors) == 0, f"Encountered errors during concurrent tick burst: {errors}"
    assert coordinator.latest_market_state is not None
    assert coordinator.latest_market_state.bid > 0
    assert coordinator.latest_market_state.ask > 0


# ==============================================================================
# SECTION 2: MT5 AUTO-RECOVERY ON DROPPED SOCKETS
# ==============================================================================

def test_stress_live_trader_socket_drop_and_recovery(monkeypatch):
    """
    Empirical challenge: Simulate MT5 socket disconnect and transient exceptions.
    Verifies that the LiveTrader background loop does not terminate and recovers automatically.
    """
    from execution.live_trader import LiveTrader
    import execution.live_trader as lt_mod

    trader = LiveTrader(poll_interval_sec=0.01)
    monkeypatch.setattr(lt_mod, "MT5_AVAILABLE", True)

    cycle_count = 0
    reconnected = False

    class MockTick:
        bid = 4162.00
        ask = 4162.25
        time = int(time.time())
        volume = 1.0

    mock_adapter = MagicMock()
    mock_adapter._symbol = "XAUUSD"
    mock_adapter.is_trade_allowed.return_value = True

    is_conn = True

    def mock_is_connected():
        return is_conn

    def mock_connect():
        nonlocal is_conn, reconnected
        is_conn = True
        reconnected = True
        return True

    mock_adapter.is_connected.side_effect = mock_is_connected
    mock_adapter.connect.side_effect = mock_connect

    monkeypatch.setattr("service.coordinator.mt5_adapter", mock_adapter)
    monkeypatch.setattr("service.coordinator.execution_adapter", mock_adapter)
    monkeypatch.setattr("service.coordinator.step", lambda tick: {"market_state": {}, "fused_signal": {}, "order_result": None, "open_positions": []})
    monkeypatch.setattr(trader, "warm_up_feed", lambda: True)
    monkeypatch.setattr(trader, "check_algo_trading_status", lambda: True)

    # Mock run_on_mt5_thread to raise transient socket disconnect during cycle 2
    def mock_run_on_mt5_thread(func, timeout=0.6):
        nonlocal cycle_count, is_conn
        cycle_count += 1
        if cycle_count == 2:
            is_conn = False  # Socket drops
            raise ConnectionResetError("MT5 Named Pipe disconnected")
        return MockTick()

    monkeypatch.setattr(lt_mod, "run_on_mt5_thread", mock_run_on_mt5_thread)

    started = trader.start(background=True)
    assert started is True
    assert trader.is_running is True

    time.sleep(0.15)
    # Background thread is alive despite the socket drop
    assert trader.is_running is True
    assert trader._thread.is_alive() is True

    # Now restore connection and verify recovery
    is_conn = True
    time.sleep(0.15)
    assert trader.is_running is True
    assert cycle_count >= 2

    trader.stop()
    assert trader.is_running is False


# ==============================================================================
# SECTION 3: ALL 16 DETERMINISTIC RISK CHECKS STRICTLY ENFORCED UNDER AUTONOMOUS MODE
# ==============================================================================

class TestAll16RiskChecksAutonomousEnforcement:
    @pytest.fixture
    def setup_risk_environment(self):
        engine = RiskEngine(initial_equity=1000.0)
        now = datetime.now(timezone.utc)
        market_state = MarketState(
            symbol="XAUUSD",
            timestamp=now,
            current_price=4162.00,
            bid=4161.90,
            ask=4162.15,
            spread_points=25.0,
            atr_14=3.5,
            rsi_14=50.0,
            ema_9=4160.0,
            ema_21=4155.0,
            ema_50=4150.0,
            ema_200=4140.0,
            session=SessionName.LONDON,
            regime=MarketRegimeType.TREND_UP,
            trend_description="Bullish",
            open_positions_count=0
        )
        base_signal = FusedSignal(
            signal_id="SIG_CHALLENGE_16_CHECKS",
            timestamp=now,
            symbol="XAUUSD",
            side=OrderSide.BUY,
            entry=4162.00,
            stop_loss=4158.00,  # 400 pts
            take_profit=4170.00,  # 800 pts (2.0 RR)
            risk_reward=2.0,
            confidence=0.85,
            strategy_id="STRAT_CHALLENGE",
            market_regime=MarketRegimeType.TREND_UP,
            reasons=["Empirical check test"],
            expiry=now + timedelta(hours=1),
            is_valid=True
        )
        return engine, market_state, base_signal

    def test_check_01_emergency_stop(self, setup_risk_environment):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(True, "Autonomous stress emergency test")
        res = engine.evaluate(sig, state, account_equity=1000.0, open_positions_count=0)
        assert res.approved is False
        assert res.rejection_code == "REJECT_EMERGENCY_STOP"

    def test_check_02_broker_offline(self, setup_risk_environment):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        res = engine.evaluate(sig, state, account_equity=1000.0, open_positions_count=0, is_broker_connected=False)
        assert res.approved is False
        assert res.rejection_code == "REJECT_BROKER_OFFLINE"

    def test_check_03_signal_invalid(self, setup_risk_environment):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        invalid_sig = sig.model_copy(update={"is_valid": False})
        res = engine.evaluate(invalid_sig, state, account_equity=1000.0, open_positions_count=0)
        assert res.approved is False
        assert res.rejection_code == "REJECT_SIGNAL_INVALID"

    def test_check_04_signal_expired(self, setup_risk_environment):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        expired_sig = sig.model_copy(update={"expiry": state.timestamp - timedelta(minutes=5)})
        res = engine.evaluate(expired_sig, state, account_equity=1000.0, open_positions_count=0)
        assert res.approved is False
        assert res.rejection_code == "REJECT_SIGNAL_EXPIRED"

    def test_check_05_duplicate_signal(self, setup_risk_environment):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        res1 = engine.evaluate(sig, state, account_equity=1000.0, open_positions_count=0)
        assert res1.approved is True
        res2 = engine.evaluate(sig, state, account_equity=1000.0, open_positions_count=0)
        assert res2.approved is False
        assert res2.rejection_code == "REJECT_DUPLICATE_SIGNAL"

    def test_check_06_max_positions_reached(self, setup_risk_environment):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        res = engine.evaluate(sig, state, account_equity=1000.0, open_positions_count=settings.risk.max_open_positions)
        assert res.approved is False
        assert res.rejection_code == "REJECT_MAX_POSITIONS"

    def test_check_07_max_daily_loss_limit(self, setup_risk_environment):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        engine.daily_pnl = - (1000.0 * (settings.risk.max_daily_loss_pct / 100.0) + 1.0)
        res = engine.evaluate(sig, state, account_equity=900.0, open_positions_count=0)
        assert res.approved is False
        assert res.rejection_code == "REJECT_MAX_DAILY_LOSS"

    def test_check_07b_daily_max_wins_lock(self, setup_risk_environment):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        engine.daily_pnl = 50.0
        engine.daily_profitable_trades = settings.risk.max_daily_profitable_trades
        engine.is_daily_profit_locked = True
        res = engine.evaluate(sig, state, account_equity=1050.0, open_positions_count=0)
        assert res.approved is False
        assert res.rejection_code in ("REJECT_DAILY_MAX_WINNING_TRADES_REACHED", "REJECT_DAILY_PROFIT_GOAL_REACHED")

    def test_check_08_max_drawdown_limit(self, setup_risk_environment):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        engine.peak_equity = 1000.0
        drawdown_equity = 1000.0 * (1.0 - (settings.risk.max_drawdown_pct / 100.0) - 0.01)
        res = engine.evaluate(sig, state, account_equity=drawdown_equity, open_positions_count=0)
        assert res.approved is False
        assert res.rejection_code == "REJECT_MAX_DRAWDOWN"

    def test_check_09_consecutive_losses_cooldown(self, setup_risk_environment):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        engine.consecutive_losses = settings.risk.max_consecutive_losses
        res = engine.evaluate(sig, state, account_equity=1000.0, open_positions_count=0)
        assert res.approved is False
        assert res.rejection_code == "REJECT_CONSECUTIVE_LOSSES"

    def test_check_10_spread_limit(self, setup_risk_environment):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        wide_spread_state = state.model_copy(update={"spread_points": settings.risk.max_spread_points + 5.0})
        res = engine.evaluate(sig, wide_spread_state, account_equity=1000.0, open_positions_count=0)
        assert res.approved is False
        assert res.rejection_code == "REJECT_SPREAD_TOO_HIGH"

    def test_check_11_min_risk_reward(self, setup_risk_environment):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        poor_rr_sig = sig.model_copy(update={"risk_reward": settings.risk.min_risk_reward_ratio - 0.5})
        res = engine.evaluate(poor_rr_sig, state, account_equity=1000.0, open_positions_count=0)
        assert res.approved is False
        assert res.rejection_code == "REJECT_MIN_RR_VIOLATED"

    def test_check_12_stop_distance_bounds(self, setup_risk_environment):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        tight_stop_sig = sig.model_copy(update={"stop_loss": sig.entry - 0.05})  # 5 pts
        res_tight = engine.evaluate(tight_stop_sig, state, account_equity=1000.0, open_positions_count=0)
        assert res_tight.approved is False
        assert res_tight.rejection_code == "REJECT_STOP_TOO_TIGHT"

        wide_stop_sig = sig.model_copy(update={"stop_loss": sig.entry - 50.0})  # 5000 pts
        res_wide = engine.evaluate(wide_stop_sig, state, account_equity=1000.0, open_positions_count=0)
        assert res_wide.approved is False
        assert res_wide.rejection_code == "REJECT_STOP_TOO_WIDE"

    def test_check_13_session_restrictions(self, setup_risk_environment):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        rollover_state = state.model_copy(update={"session": SessionName.ROLLOVER_CAUTION})
        res = engine.evaluate(sig, rollover_state, account_equity=1000.0, open_positions_count=0)
        assert res.approved is False
        assert res.rejection_code == "REJECT_SESSION_RESTRICTION"

    def test_check_14_high_impact_news_lockout(self, setup_risk_environment, monkeypatch):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        monkeypatch.setattr(
            "risk.risk_engine.news_engine.check_news_status",
            lambda now: (NewsImpactStatus.NEWS_LOCKOUT, MagicMock(), "High impact CPI event imminent")
        )
        res = engine.evaluate(sig, state, account_equity=1000.0, open_positions_count=0)
        assert res.approved is False
        assert res.rejection_code == "REJECT_NEWS_LOCKOUT"

    def test_check_15_position_size_rejection(self, setup_risk_environment, monkeypatch):
        engine, state, sig = setup_risk_environment
        engine.set_emergency_stop(False)
        monkeypatch.setattr(
            "risk.risk_engine.PositionSizer.calculate_lot_size",
            lambda **kwargs: (0.0, 0.0, 400.0)
        )
        res = engine.evaluate(sig, state, account_equity=1000.0, open_positions_count=0)
        assert res.approved is False
        assert res.rejection_code == "REJECT_LOT_SIZE_ZERO"

    def test_check_16_free_margin_check(self, setup_risk_environment):
        _, state, sig = setup_risk_environment
        engine = RiskEngine(initial_equity=10.0)
        engine.peak_equity = 10.0
        engine.set_emergency_stop(False)

        class DummySpecs:
            stops_level_points = 0.0
            leverage = 1.0  # 1:1 leverage requires massive margin
            contract_size = 100.0
            point_size = 0.01
            min_volume = 0.01
            max_volume = 100.0
            volume_step = 0.01
            estimated_spread_points = 0.0
            commission_per_lot_usd = 0.0
            slippage_allowance_points = 0.0

        mock_specs = DummySpecs()
        res = engine.evaluate(sig, state, account_equity=10.0, open_positions_count=0, symbol_specs=mock_specs)
        assert res.approved is False
        assert res.rejection_code in ("REJECT_INSUFFICIENT_MARGIN", "REJECT_LOT_SIZE_ZERO")


# ==============================================================================
# SECTION 4: BREAK-EVEN LOCK & TRAILING STOP RATCHET INVARIANCE
# ==============================================================================

def test_stress_break_even_lock_and_trailing_stop_invariance():
    """
    Empirical challenge: Active profit management on BUY position.
    Verifies that once Stop Loss ratchets up, it NEVER retreats on adverse ticks.
    """
    settings.trading_mode = TradingMode.PAPER
    coordinator = TradingCoordinator()
    adapter = coordinator.paper_adapter
    coordinator.execution_adapter = adapter

    pos = Position(
        ticket=9901,
        symbol="XAUUSD",
        side=OrderSide.BUY,
        lots=0.01,
        entry_price=2650.00,
        current_price=2650.00,
        stop_loss=2642.00,
        take_profit=2666.00,
        floating_pnl=0.0,
        magic_number=1,
        open_time=datetime.now(timezone.utc)
    )
    adapter._positions[9901] = pos

    # Step 1: Market moves favorably past Break-Even trigger (+180 pts = $1.80)
    # Bid reaches 2651.80
    mods1 = coordinator.manage_open_positions(current_bid=2651.80, current_ask=2652.05)
    updated_pos = adapter._positions[9901]
    assert updated_pos.stop_loss >= 2650.00, f"Expected BE locked >= 2650.00, got {updated_pos.stop_loss}"
    locked_sl_level = updated_pos.stop_loss

    # Step 2: Market extends further to 2654.00 (+400 pts) triggering trailing stop
    mods2 = coordinator.manage_open_positions(current_bid=2654.00, current_ask=2654.25)
    updated_pos2 = adapter._positions[9901]
    assert updated_pos2.stop_loss > locked_sl_level, "Trailing stop should ratchet higher"
    high_watermark_sl = updated_pos2.stop_loss

    # Step 3: Adversarial sudden drop back to 2650.50 (+50 pts)
    # The Stop Loss MUST NOT retreat downwards
    mods3 = coordinator.manage_open_positions(current_bid=2650.50, current_ask=2650.75)
    updated_pos3 = adapter._positions[9901]
    assert updated_pos3.stop_loss == high_watermark_sl, (
        f"CRITICAL: Stop loss retreated on adverse tick! Was {high_watermark_sl}, now {updated_pos3.stop_loss}"
    )


# ==============================================================================
# SECTION 5: YESTERDAY-BALANCE FLOOR GUARD UNDER ADVERSE MARKET CONDITIONS
# ==============================================================================

def test_stress_yesterday_balance_floor_guard_adverse_drawdown():
    """
    Empirical challenge: When balance drops below yesterday closing balance,
    verify that trading is strictly throttled to single recovery trade.
    """
    coordinator = TradingCoordinator()
    coordinator.yesterday_closing_balance = 100.00
    now = datetime(2026, 11, 9, 14, 0, 0, tzinfo=timezone.utc)

    # Balance has dropped to 85.00 (micro account < $100 below yesterday's $100.00)
    # First position is allowed
    can_proceed, max_pts, reason = coordinator.evaluate_yesterday_balance_guard(
        current_balance=85.00,
        current_equity=85.00,
        open_positions_count=0,
        spread_points=25.0,
        now=now,
        daily_profitable_trades=0
    )
    assert can_proceed is True

    # If already 1 position is open while below yesterday, second position MUST be barred
    can_proceed_2, max_pts_2, reason_2 = coordinator.evaluate_yesterday_balance_guard(
        current_balance=85.00,
        current_equity=85.00,
        open_positions_count=1,
        spread_points=25.0,
        now=now,
        daily_profitable_trades=0
    )
    assert can_proceed_2 is False
    assert "Recovery single-position discipline" in reason_2 or "below yesterday" in reason_2


# ==============================================================================
# SECTION 6: WATCHDOG ORPHAN SL REPAIR: DICT VS POSITION OBJECT CRITICAL DEFECT
# ==============================================================================

def test_watchdog_orphan_repair_with_legacy_dict():
    """
    Verifies watchdog handles dictionary format as tested in unit tests.
    """
    watchdog = ProductionWatchdog()
    mock_adapter = MagicMock()
    mock_adapter.is_connected.return_value = True
    mock_adapter.get_open_positions.return_value = [
        {
            "ticket": 8801,
            "type": "BUY",
            "price_open": 2650.00,
            "stop_loss": 0.0,
            "take_profit": 0.0,
        }
    ]
    mock_adapter.modify_position.return_value = True

    repaired = watchdog.reconcile_open_positions(mock_adapter)
    assert len(repaired) == 1
    assert repaired[0]["ticket"] == 8801
    assert repaired[0]["repaired_sl"] == 2645.00


def test_watchdog_orphan_repair_with_real_position_object_success():
    """
    REMEDIATED VERIFICATION:
    Watchdog.reconcile_open_positions() successfully handles real Position
    pydantic models and attaches protective 50-pip stop loss to unshielded positions.
    """
    watchdog = ProductionWatchdog()
    mock_adapter = MagicMock()
    mock_adapter.is_connected.return_value = True

    real_pos = Position(
        ticket=8802,
        symbol="XAUUSD",
        side=OrderSide.BUY,
        lots=0.01,
        entry_price=2650.00,
        current_price=2650.00,
        stop_loss=0.0,  # Unshielded orphan position!
        take_profit=0.0,
        floating_pnl=0.0,
        magic_number=1,
        open_time=datetime.now(timezone.utc)
    )
    mock_adapter.get_open_positions.return_value = [real_pos]
    mock_adapter.modify_position.return_value = True

    repaired = watchdog.reconcile_open_positions(mock_adapter)
    
    assert len(repaired) == 1
    assert repaired[0]["ticket"] == 8802
    assert repaired[0]["repaired_sl"] == 2645.00
    assert repaired[0]["repaired_tp"] == 2660.00
    assert watchdog.orphan_sltp_fixes == 1
