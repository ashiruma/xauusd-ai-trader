"""
Tests for Live Trader tick processing loop latency budget (< 5ms).
Validates:
1. coordinator.step(tick, synchronous_ai=False) completes well under 5 milliseconds.
2. Even when AI Analyst background analysis is queued with an intentional delay,
   the synchronous tick processing path is not blocked.
"""

from datetime import datetime, timezone
import time
import pytest

from config.settings import OrderSide, MarketRegimeType, SessionName
from data.models import Tick, MarketState, CandidateSetup
from ai.analyst import AIAnalyst
from ai.provider import AIProvider
from service import TradingCoordinator
from execution.live_trader import LiveTrader


class VerySlowMockProvider(AIProvider):
    """Simulates a slow LLM call (e.g. 500ms network round-trip)."""
    def complete_structured(self, system_prompt: str, user_payload: dict) -> str:
        time.sleep(0.5)
        return (
            '{"decision": "NO_TRADE", "confidence": 0.5, "setup_valid": false, "entry": 2650.0, '
            '"stop_loss": 2645.0, "take_profit": 2660.0, "risk_reward": 2.0, '
            '"market_regime": "RANGE", "strategy_id": "MOCK", "reasons": ["Slow test"]}'
        )


def test_coordinator_step_latency_under_5ms():
    coordinator = TradingCoordinator()
    # Install slow provider to guarantee that if coordinator blocks synchronously on AI, it will fail 5ms threshold
    coordinator.ai_analyst = AIAnalyst(provider=VerySlowMockProvider(), enable_background_worker=True)

    latencies_ms = []

    # Warm-up step
    base_price = 2650.0
    warmup_tick = Tick(
        time=datetime.now(timezone.utc),
        symbol="XAUUSD",
        bid=base_price,
        ask=base_price + 0.20,
        spread=20.0,
        volume=1.0,
    )
    coordinator.step(warmup_tick, synchronous_ai=False)

    # Measure 30 consecutive ticks
    for i in range(30):
        tick = Tick(
            time=datetime.now(timezone.utc),
            symbol="XAUUSD",
            bid=base_price + (i * 0.01),
            ask=base_price + (i * 0.01) + 0.20,
            spread=20.0,
            volume=1.0,
        )
        t_start = time.perf_counter()
        res = coordinator.step(tick, synchronous_ai=False)
        duration_ms = (time.perf_counter() - t_start) * 1000.0
        latencies_ms.append(duration_ms)
        assert res is not None

    avg_latency = sum(latencies_ms) / len(latencies_ms)
    max_latency = max(latencies_ms)

    # The 5ms budget is strictly enforced
    assert avg_latency < 5.0, f"Average step latency {avg_latency:.2f}ms exceeded 5ms budget"
    # Even worst-case tick in the run must not block for the 500ms AI call
    assert max_latency < 50.0, f"Max step latency {max_latency:.2f}ms indicates blocking call"

    coordinator.ai_analyst.stop_worker()


def test_live_trader_latency_tracking_attributes():
    trader = LiveTrader(poll_interval_sec=0.1)
    assert hasattr(trader, "last_step_latency_ms")
    assert hasattr(trader, "max_step_latency_ms")
    assert trader.last_step_latency_ms == 0.0
    assert trader.max_step_latency_ms == 0.0
