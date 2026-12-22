"""
AI Analyst Engine for XAUUSD.
Constructs structured inputs, invokes the AI Provider, and strictly validates
output against AISignalDecision schema.
"""

import json
import logging
import queue
import threading
import time
import uuid
from typing import Dict, Any, List, Optional, Callable, NamedTuple
from pydantic import ValidationError

from config.settings import settings
from data.models import MarketState, CandidateSetup, AISignalDecision, OrderSide, MarketRegimeType
from ai.provider import AIProvider, get_ai_provider
from data.storage import db

logger = logging.getLogger(__name__)


class AnalysisRequest(NamedTuple):
    request_id: str
    market_state: MarketState
    candidate_setup: Optional[CandidateSetup]
    news_status: str
    recent_performance_summary: Optional[Dict[str, Any]]
    submitted_at: float
    setup_entry: float
    callback: Optional[Callable[[AISignalDecision, Dict[str, Any]], None]]
    candidate_setups: Optional[List[CandidateSetup]] = None

SYSTEM_PROMPT = """
You are the Senior Quantitative Analyst for an institutional XAUUSD (Gold) trading system.
Your role is DECISION SUPPORT and VALIDATION. You do NOT execute trades.
Analyze the structured market data, technical regime, session dynamics, and candidate setup.

You MUST respond strictly with a valid JSON object matching this schema:
{
  "decision": "BUY" | "SELL" | "NO_TRADE",
  "confidence": float between 0.0 and 1.0,
  "setup_valid": boolean,
  "entry": float,
  "stop_loss": float,
  "take_profit": float,
  "risk_reward": float,
  "market_regime": "TREND_UP" | "TREND_DOWN" | "RANGE" | "HIGH_VOLATILITY" | "LOW_VOLATILITY" | "NEWS_EVENT" | "UNCERTAIN",
  "strategy_id": string,
  "reasons": [string],
  "invalidation": string,
  "signal_expiry": string
}

Rules:
1. If the candidate setup violates structure, risk parameters, or macro caution, output "decision": "NO_TRADE" and "setup_valid": false.
2. Ensure stop_loss and take_profit provide a minimum 1.3 risk/reward.
3. Return raw JSON ONLY. No markdown formatting, no conversational preamble.
"""


class AIAnalyst:
    def __init__(self, provider: Optional[AIProvider] = None, enable_background_worker: bool = True):
        self.provider = provider or get_ai_provider()
        self._analysis_queue: queue.Queue[Optional[AnalysisRequest]] = queue.Queue(maxsize=100)
        self._worker_thread: Optional[threading.Thread] = None
        self._running: bool = False
        self._lock = threading.Lock()
        if enable_background_worker:
            self.start_worker()

    def start_worker(self) -> None:
        with self._lock:
            if not self._running:
                self._running = True
                self._worker_thread = threading.Thread(
                    target=self._worker_loop,
                    name="AIAnalystBackgroundWorker",
                    daemon=True
                )
                self._worker_thread.start()

    def stop_worker(self, timeout: float = 2.0) -> None:
        with self._lock:
            if self._running:
                self._running = False
                try:
                    self._analysis_queue.put_nowait(None)
                except Exception:
                    pass
                if self._worker_thread and self._worker_thread.is_alive():
                    self._worker_thread.join(timeout=timeout)
                self._worker_thread = None

    def submit_analysis(
        self,
        market_state: MarketState,
        candidate_setup: Optional[CandidateSetup],
        news_status: str = "NORMAL",
        recent_performance_summary: Optional[Dict[str, Any]] = None,
        callback: Optional[Callable[[AISignalDecision, Dict[str, Any]], None]] = None,
        candidate_setups: Optional[List[CandidateSetup]] = None,
    ) -> str:
        """
        Non-blocking enqueue of candidate setup analysis into background queue.
        Returns request_id immediately without blocking the tick loop.
        """
        if not self._running:
            self.start_worker()

        req_id = f"REQ_{uuid.uuid4().hex[:10]}"
        entry_px = candidate_setup.entry if candidate_setup else market_state.current_price
        req = AnalysisRequest(
            request_id=req_id,
            market_state=market_state,
            candidate_setup=candidate_setup,
            news_status=news_status,
            recent_performance_summary=recent_performance_summary,
            submitted_at=time.time(),
            setup_entry=entry_px,
            callback=callback,
            candidate_setups=list(candidate_setups) if candidate_setups else None,
        )
        try:
            self._analysis_queue.put_nowait(req)
        except queue.Full:
            logger.warning("AI Analyst queue full; dropping candidate setup analysis request.")
        return req_id

    def _worker_loop(self) -> None:
        while self._running:
            try:
                req = self._analysis_queue.get(timeout=0.5)
            except queue.Empty:
                continue

            if req is None or not self._running:
                break

            try:
                decision = self.analyze_setup(
                    market_state=req.market_state,
                    candidate_setup=req.candidate_setup,
                    news_status=req.news_status,
                    recent_performance_summary=req.recent_performance_summary
                )
                if req.callback:
                    metadata = {
                        "request_id": req.request_id,
                        "submitted_at": req.submitted_at,
                        "setup_entry": req.setup_entry,
                        "candidate_setup": req.candidate_setup,
                        "candidate_setups": req.candidate_setups,
                        "market_state": req.market_state
                    }
                    try:
                        req.callback(decision, metadata)
                    except Exception as cb_err:
                        logger.error(f"Error in AI Analyst callback: {cb_err}", exc_info=True)
            except Exception as e:
                logger.error(f"Error processing AI Analyst background item: {e}", exc_info=True)
            finally:
                self._analysis_queue.task_done()

    @staticmethod
    def validate_decision_freshness(
        setup_entry: float,
        current_price: float,
        submitted_at: float,
        max_drift_usd: float = 0.15,
        max_latency_seconds: float = 3.0
    ) -> tuple[bool, float, float, Optional[str]]:
        """
        Validates that market price has not drifted beyond 15 points (0.15 USD)
        from setup entry price and that elapsed latency is under 3.0 seconds.
        Returns: (is_valid, drift, elapsed, discard_reason)
        """
        elapsed = round(time.time() - submitted_at, 4)
        drift = round(abs(current_price - setup_entry), 4)
        if drift > max_drift_usd or elapsed > max_latency_seconds:
            return False, drift, elapsed, "STALE_AI_LATENCY_EXPIRY"
        return True, drift, elapsed, None

    def analyze_setup(
        self,
        market_state: MarketState,
        candidate_setup: Optional[CandidateSetup],
        news_status: str = "NORMAL",
        recent_performance_summary: Optional[Dict[str, Any]] = None
    ) -> AISignalDecision:
        """
        Send structured market state and candidate setup to AI model.
        Strictly validate returned JSON against AISignalDecision.
        """
        ai_decision_id = f"AI_{uuid.uuid4().hex[:12]}"
        setup_id = candidate_setup.strategy_id if candidate_setup else None

        # Build clean structured payload - DO NOT dump raw unstructured history
        payload = {
            "symbol": market_state.symbol,
            "timestamp": market_state.timestamp.isoformat(),
            "current_price": market_state.current_price,
            "bid": market_state.bid,
            "ask": market_state.ask,
            "spread_points": market_state.spread_points,
            "market_regime": market_state.regime.value,
            "session": market_state.session.value,
            "indicators": {
                "atr_14": market_state.atr_14,
                "rsi_14": market_state.rsi_14,
                "ema_9": market_state.ema_9,
                "ema_21": market_state.ema_21,
                "ema_50": market_state.ema_50,
                "ema_200": market_state.ema_200
            },
            "market_structure": {
                "recent_swing_high": market_state.recent_swing_high,
                "recent_swing_low": market_state.recent_swing_low,
                "previous_day_high": market_state.previous_day_high,
                "previous_day_low": market_state.previous_day_low,
                "asian_range_high": market_state.asian_range_high,
                "asian_range_low": market_state.asian_range_low
            },
            "news_status": news_status,
            "candidate_setup": {
                "strategy_id": candidate_setup.strategy_id,
                "side": candidate_setup.side.value,
                "entry": candidate_setup.entry,
                "stop_loss": candidate_setup.stop_loss,
                "take_profit": candidate_setup.take_profit,
                "risk_reward": candidate_setup.risk_reward,
                "reason": candidate_setup.reason,
                "expiry": candidate_setup.expiry.isoformat()
            } if candidate_setup else None,
            "recent_performance": recent_performance_summary or {"win_rate": 0.5, "consecutive_losses": 0}
        }

        is_fallback = False
        try:
            try:
                raw_response = self.provider.complete_structured(SYSTEM_PROMPT, payload)
            except Exception as prov_err:
                logger.warning(f"AI Provider ({type(self.provider).__name__}) unavailable or failed: {prov_err}. Activating deterministic quantitative fallback.")
                from ai.provider import DeterministicMockProvider
                raw_response = DeterministicMockProvider().complete_structured(SYSTEM_PROMPT, payload)
                is_fallback = True

            # Clean markdown fences if model inadvertently added them
            clean_json = raw_response.strip()
            if clean_json.startswith("```json"):
                clean_json = clean_json[7:]
            if clean_json.startswith("```"):
                clean_json = clean_json[3:]
            if clean_json.endswith("```"):
                clean_json = clean_json[:-3]
            clean_json = clean_json.strip()

            parsed = json.loads(clean_json)
            decision = AISignalDecision.model_validate(parsed)
            if is_fallback:
                decision.reasons.append(f"AI Provider fallback engaged: {type(self.provider).__name__} offline or error")
            
        except (json.JSONDecodeError, ValidationError, Exception) as exc:
            logger.error(f"AI response schema validation failed: {exc}")
            # Rejection fallback: safety first
            decision = AISignalDecision(
                decision=OrderSide.NO_TRADE,
                confidence=0.0,
                setup_valid=False,
                entry=candidate_setup.entry if candidate_setup else 0.0,
                stop_loss=candidate_setup.stop_loss if candidate_setup else 0.0,
                take_profit=candidate_setup.take_profit if candidate_setup else 0.0,
                risk_reward=candidate_setup.risk_reward if candidate_setup else 0.0,
                market_regime=market_state.regime,
                strategy_id=candidate_setup.strategy_id if candidate_setup else "ERROR",
                reasons=[f"AI output failed schema validation: {str(exc)[:150]}"],
                invalidation="Schema violation",
                signal_expiry=""
            )

        # Audit decision in database
        provider_name = type(self.provider).__name__
        db.record_ai_decision(ai_decision_id, setup_id, decision, provider_name)
        
        return decision
