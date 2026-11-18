"""
Tests for AI Analyst background queue decoupling and latency/drift validation.
Validates:
1. Non-blocking candidate setup analysis via background worker queue.
2. Freshness checks: STALE_AI_LATENCY_EXPIRY when drift > 0.15 USD (15 points) or elapsed > 3.0s.
3. Coordinator callback execution upon AI decision return.
"""

from datetime import datetime, timezone, timedelta
import threading
import time
import pytest

from config.settings import MarketRegimeType, SessionName, OrderSide
from data.models import MarketState, CandidateSetup, AISignalDecision, Tick
from ai.analyst import AIAnalyst
from ai.provider import DeterministicMockProvider, AIProvider
from service import TradingCoordinator


class DelayedMockProvider(AIProvider):
    def __init__(self, delay_seconds: float = 0.1):
        self.delay_seconds = delay_seconds

    def complete_structured(self, system_prompt: str, user_payload: dict) -> str:
        time.sleep(self.delay_seconds)
        return (
            '{"decision": "BUY", "confidence": 0.85, "setup_valid": true, "entry": 2650.0, '
            '"stop_loss": 2645.0, "take_profit": 2660.0, "risk_reward": 2.0, '
            '"market_regime": "TREND_UP", "strategy_id": "XAU_TREND_PULLBACK", '
            '"reasons": ["Delayed test approval"], "invalidation": "Below 2645", '
            '"signal_expiry": "2026-12-31T00:00:00Z"}'
        )


@pytest.fixture
def mock_market_state_and_setup():
    now = datetime.now(timezone.utc)
    state = MarketState(
        timestamp=now,
        symbol="XAUUSD",
        current_price=2650.0,
        bid=2649.9,
        ask=2650.1,
        spread_points=20.0,
        atr_14=2.0,
        rsi_14=48.0,
        ema_9=2651.0,
        ema_21=2649.5,
        ema_50=2647.0,
        ema_200=2635.0,
        session=SessionName.LONDON,
        regime=MarketRegimeType.TREND_UP,
        trend_description="Bullish trend",
        open_positions_count=0,
    )
    setup = CandidateSetup(
        strategy_id="XAU_TREND_PULLBACK",
        symbol="XAUUSD",
        side=OrderSide.BUY,
        entry=2650.0,
        stop_loss=2645.0,
        take_profit=2660.0,
        risk_reward=2.0,
        reason="Test setup",
        timestamp=now,
        expiry=now + timedelta(hours=2),
    )
    return state, setup


def test_ai_analyst_validate_freshness_within_bounds(mock_market_state_and_setup):
    state, setup = mock_market_state_and_setup
    analyst = AIAnalyst(provider=DeterministicMockProvider(), enable_background_worker=False)

    # Exactly within thresholds: drift = 0.10 (< 0.15), elapsed = 1.5s (< 3.0s)
    is_fresh, drift, elapsed, reason = analyst.validate_decision_freshness(
        setup_entry=setup.entry,
        current_price=2650.10,
        submitted_at=time.time() - 1.5,
        max_drift_usd=0.15,
        max_latency_seconds=3.0,
    )
    assert is_fresh is True
    assert drift == 0.10
    assert 1.4 <= elapsed <= 1.6
    assert reason is None


def test_ai_analyst_validate_freshness_price_drift_exceeded(mock_market_state_and_setup):
    state, setup = mock_market_state_and_setup
    analyst = AIAnalyst(provider=DeterministicMockProvider(), enable_background_worker=False)

    # Drift = 0.20 USD (20 points > 15 points)
    is_fresh, drift, elapsed, reason = analyst.validate_decision_freshness(
        setup_entry=setup.entry,
        current_price=2650.20,
        submitted_at=time.time() - 0.5,
        max_drift_usd=0.15,
        max_latency_seconds=3.0,
    )
    assert is_fresh is False
    assert drift == 0.20
    assert reason == "STALE_AI_LATENCY_EXPIRY"


def test_ai_analyst_validate_freshness_latency_exceeded(mock_market_state_and_setup):
    state, setup = mock_market_state_and_setup
    analyst = AIAnalyst(provider=DeterministicMockProvider(), enable_background_worker=False)

    # Elapsed = 3.5s (> 3.0s)
    is_fresh, drift, elapsed, reason = analyst.validate_decision_freshness(
        setup_entry=setup.entry,
        current_price=2650.02,
        submitted_at=time.time() - 3.5,
        max_drift_usd=0.15,
        max_latency_seconds=3.0,
    )
    assert is_fresh is False
    assert elapsed >= 3.5
    assert reason == "STALE_AI_LATENCY_EXPIRY"


def test_ai_analyst_submit_analysis_asynchronous(mock_market_state_and_setup):
    state, setup = mock_market_state_and_setup
    analyst = AIAnalyst(provider=DelayedMockProvider(delay_seconds=0.15), enable_background_worker=True)

    callback_called = threading.Event()
    callback_result = {}

    def on_done(decision: AISignalDecision, metadata: dict):
        callback_result["decision"] = decision
        callback_result["metadata"] = metadata
        callback_called.set()

    t_start = time.perf_counter()
    req_id = analyst.submit_analysis(
        market_state=state,
        candidate_setup=setup,
        callback=on_done,
    )
    submit_elapsed = (time.perf_counter() - t_start) * 1000.0

    # submit_analysis must return immediately (< 5ms)
    assert submit_elapsed < 5.0, f"Submit took {submit_elapsed:.2f}ms, expected non-blocking <5ms"
    assert req_id.startswith("REQ_")

    # Wait for the background worker to complete
    finished = callback_called.wait(timeout=2.0)
    assert finished is True, "Callback was not invoked in background within timeout"

    assert "decision" in callback_result
    assert callback_result["decision"].decision == OrderSide.BUY
    assert callback_result["metadata"]["setup_entry"] == setup.entry
    assert "submitted_at" in callback_result["metadata"]

    analyst.stop_worker()


def test_coordinator_on_ai_decision_returned_discards_stale_drift(mock_market_state_and_setup):
    state, setup = mock_market_state_and_setup
    coordinator = TradingCoordinator()

    # Pre-populate coordinator latest_market_state with price that has drifted > 0.15 from setup entry 2650.0
    coordinator.latest_market_state = MarketState(
        timestamp=datetime.now(timezone.utc),
        symbol="XAUUSD",
        current_price=2650.35,
        bid=2650.25,
        ask=2650.45,
        spread_points=20.0,
        atr_14=2.0,
        rsi_14=48.0,
        ema_9=2651.0,
        ema_21=2649.5,
        ema_50=2647.0,
        ema_200=2635.0,
        session=SessionName.LONDON,
        regime=MarketRegimeType.TREND_UP,
        trend_description="Bullish trend",
        open_positions_count=0,
    )

    # Mock decision
    decision = AISignalDecision(
        decision=OrderSide.BUY,
        confidence=0.85,
        setup_valid=True,
        entry=2650.0,
        stop_loss=2645.0,
        take_profit=2660.0,
        risk_reward=2.0,
        market_regime=MarketRegimeType.TREND_UP,
        strategy_id="XAU_TREND_PULLBACK",
        reasons=["Valid breakout"],
    )

    metadata = {
        "candidate_setup": setup,
        "submitted_at": time.time() - 0.2,
        "setup_entry": setup.entry,
        "request_id": "REQ_TEST_DRIFT",
    }

    # Intercept discarded events
    discarded_events = []
    def on_event(ev):
        if ev.get("type") == "SIGNAL_DISCARDED":
            discarded_events.append(ev)

    coordinator.register_broadcast_listener(on_event)

    coordinator.on_ai_decision_returned(decision, metadata)

    assert len(discarded_events) == 1
    assert discarded_events[0]["reason"] == "STALE_AI_LATENCY_EXPIRY"
    assert discarded_events[0]["drift_usd"] >= 0.15


def test_coordinator_on_ai_decision_returned_discards_stale_latency(mock_market_state_and_setup):
    state, setup = mock_market_state_and_setup
    coordinator = TradingCoordinator()

    # Price has not drifted
    coordinator.latest_market_state = MarketState(
        timestamp=datetime.now(timezone.utc),
        symbol="XAUUSD",
        current_price=2650.05,
        bid=2649.95,
        ask=2650.05,
        spread_points=10.0,
        atr_14=2.0,
        rsi_14=48.0,
        ema_9=2651.0,
        ema_21=2649.5,
        ema_50=2647.0,
        ema_200=2635.0,
        session=SessionName.LONDON,
        regime=MarketRegimeType.TREND_UP,
        trend_description="Bullish trend",
        open_positions_count=0,
    )

    decision = AISignalDecision(
        decision=OrderSide.BUY,
        confidence=0.85,
        setup_valid=True,
        entry=2650.0,
        stop_loss=2645.0,
        take_profit=2660.0,
        risk_reward=2.0,
        market_regime=MarketRegimeType.TREND_UP,
        strategy_id="XAU_TREND_PULLBACK",
        reasons=["Valid pullback"],
    )

    # Elapsed latency is 3.5 seconds (> 3.0s)
    metadata = {
        "candidate_setup": setup,
        "submitted_at": time.time() - 3.5,
        "setup_entry": setup.entry,
        "request_id": "REQ_TEST_LATENCY",
    }

    discarded_events = []
    def on_event(ev):
        if ev.get("type") == "SIGNAL_DISCARDED":
            discarded_events.append(ev)

    coordinator.register_broadcast_listener(on_event)

    coordinator.on_ai_decision_returned(decision, metadata)

    assert len(discarded_events) == 1
    assert discarded_events[0]["reason"] == "STALE_AI_LATENCY_EXPIRY"
    assert discarded_events[0]["elapsed_seconds"] >= 3.0


def test_coordinator_on_ai_decision_returned_fresh_proceeds_to_fusion(mock_market_state_and_setup):
    state, setup = mock_market_state_and_setup
    coordinator = TradingCoordinator()

    # Market price is exactly at setup entry (0.0 drift)
    coordinator.latest_market_state = state

    decision = AISignalDecision(
        decision=OrderSide.BUY,
        confidence=0.85,
        setup_valid=True,
        entry=2650.0,
        stop_loss=2645.0,
        take_profit=2660.0,
        risk_reward=2.0,
        market_regime=MarketRegimeType.TREND_UP,
        strategy_id="XAU_TREND_PULLBACK",
        reasons=["High confluence breakout"],
    )

    metadata = {
        "candidate_setup": setup,
        "submitted_at": time.time() - 0.5,
        "setup_entry": setup.entry,
        "request_id": "REQ_TEST_FRESH",
    }

    discarded_events = []
    def on_event(ev):
        if ev.get("type") == "SIGNAL_DISCARDED":
            discarded_events.append(ev)

    coordinator.register_broadcast_listener(on_event)

    coordinator.on_ai_decision_returned(decision, metadata)

    # Must NOT discard fresh signal
    assert len(discarded_events) == 0
    assert coordinator.latest_ai_decision is decision
    assert coordinator.latest_fused_signal is not None

