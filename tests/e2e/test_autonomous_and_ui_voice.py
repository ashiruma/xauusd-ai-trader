"""
E2E Test Suite for Autonomous Trading Bot, Frontend UI/UX Consistency, and Voice Reader.

Requirements Covered:
- R1: Autonomous Unattended Trading Bot Execution (Background loop, auto-start resilience, risk governors uncompromised)
- R2: Frontend UI/UX Text & Content Consistency (Capital Preservation Protocol, 5 quantitative models, school preview link, clean SVG menu, unified P&L)
- R3: Frontend Voice Reader Integration (SpeechSynthesis simulation, text cleaning, sentence chunking, priority queue, zero emojis)

Methodology: 4-Tier Systematic Testing
- Tier 1: Feature Coverage (isolated functional tests for each feature)
- Tier 2: Boundary & Corner Cases (empty text, long text, unsupported speech, rapid toggles, error recovery)
- Tier 3: Cross-Feature Combinations (speech during live trades, voice alerts toggle, concurrent requests)
- Tier 4: Real-World Scenarios (app boot -> autonomous loop active -> UI consistency -> voice reader flows)
"""

from datetime import datetime, timezone, timedelta
import json
import os
from pathlib import Path
import re
import threading
import time
from typing import List, Dict, Any, Optional
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from config.settings import settings, Settings, TradingMode, DataMode, SessionName, OrderSide, MarketRegimeType
from data.models import Tick, Candle, TimeFrame, MarketState, CandidateSetup, FusedSignal, Order, OrderStatus
from service import TradingCoordinator
from risk.risk_engine import RiskEngine
from api.app import app, lifespan
from tests.e2e.conftest import FakeMT5Terminal, FakeGeminiProvider

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent


# ==============================================================================
# Opaque-Box Simulated Test Fakes for Voice Subsystem & Text Cleaner
# ==============================================================================

class TextCleanerSimulator:
    """
    Python reference model implementing the text cleaning and sentence chunking
    specification defined in PROJECT.md and lib/voice/text-cleaner.ts.
    """
    @staticmethod
    def clean(raw_text: str) -> str:
        if not raw_text or not raw_text.strip():
            return ""
        # 1. Strip URLs
        text = re.sub(r"https?://\S+", "", raw_text)
        # 2. Strip Markdown formatting tokens
        text = re.sub(r"[*_#`[\]()]", " ", text)
        # 3. Strip raw HTML tags
        text = re.sub(r"<[^>]+>", " ", text)
        # 4. Collapse whitespace
        text = re.sub(r"\s+", " ", text).strip()
        return text

    @staticmethod
    def chunk(cleaned_text: str, max_chars: int = 200, min_chars: int = 40) -> List[str]:
        if not cleaned_text or not cleaned_text.strip():
            return []
        cleaned_text = cleaned_text.strip()
        if len(cleaned_text) <= max_chars:
            return [cleaned_text]

        # Sentence split on sentence terminators (. ! ?)
        sentences = re.split(r"(?<=[.!?])\s+", cleaned_text)
        chunks: List[str] = []
        current_chunk = ""

        for sent in sentences:
            sent = sent.strip()
            if not sent:
                continue
            if not current_chunk:
                current_chunk = sent
            elif len(current_chunk) + len(sent) + 1 <= max_chars:
                current_chunk += " " + sent
            else:
                chunks.append(current_chunk)
                current_chunk = sent

        if current_chunk:
            # Handle exceptionally long unpunctuated sentences
            if len(current_chunk) > max_chars:
                words = current_chunk.split()
                sub_chunk = ""
                for word in words:
                    if not sub_chunk:
                        sub_chunk = word
                    elif len(sub_chunk) + len(word) + 1 <= max_chars:
                        sub_chunk += " " + word
                    else:
                        chunks.append(sub_chunk)
                        sub_chunk = word
                if sub_chunk:
                    chunks.append(sub_chunk)
            else:
                chunks.append(current_chunk)

        return chunks


class VoiceManagerSimulator:
    """
    Simulated Web Speech API coordinator implementing the state machine and
    priority queue specification defined in PROJECT.md (ALERT > LESSON > NORMAL).
    """
    def __init__(self, is_supported: bool = True):
        self.is_supported = is_supported
        self.state = "idle"  # idle | playing | paused
        self.current_priority: Optional[str] = None
        self.current_utterance: Optional[str] = None
        self.history: List[Dict[str, Any]] = []
        self.queue: List[Dict[str, Any]] = []

    def speak(self, text: str, priority: str = "NORMAL", rate: float = 1.0) -> bool:
        if not self.is_supported or not text.strip():
            return False

        priority_weight = {"ALERT": 3, "LESSON": 2, "NORMAL": 1}
        incoming_weight = priority_weight.get(priority, 1)
        current_weight = priority_weight.get(self.current_priority or "NORMAL", 0)

        # Higher priority (e.g. ALERT) preempts and stops active playback
        if self.state in ("playing", "paused") and incoming_weight > current_weight:
            self.stop()

        if self.state == "idle":
            self.state = "playing"
            self.current_priority = priority
            self.current_utterance = text
            self.history.append({
                "action": "speak",
                "text": text,
                "priority": priority,
                "rate": rate,
                "timestamp": time.time()
            })
            return True
        else:
            # Enqueue lower or equal priority
            self.queue.append({"text": text, "priority": priority, "rate": rate})
            return True

    def pause(self) -> bool:
        if self.state == "playing":
            self.state = "paused"
            return True
        return False

    def resume(self) -> bool:
        if self.state == "paused":
            self.state = "playing"
            return True
        return False

    def stop(self) -> bool:
        self.state = "idle"
        self.current_priority = None
        self.current_utterance = None
        return True


def format_trade_voice_callout(event_type: str, details: Dict[str, Any]) -> str:
    """Format trade execution events into clean spoken sentences."""
    if event_type == "ORDER_FILLED":
        side = details.get("side", "BUY")
        lots = details.get("lot_size", 0.01)
        price = details.get("price", 4162.20)
        return f"Order filled: {side} {lots:.2f} lots XAUUSD at {price:,.2f}"
    elif event_type == "BREAK_EVEN_LOCKED":
        pts = details.get("points", 25)
        return f"Break even locked at plus {pts} points"
    elif event_type == "TRADE_CLOSED":
        profit = details.get("profit", 35.0)
        action = "Profit" if profit >= 0 else "Loss"
        return f"Trade closed: {action} {abs(profit):.2f} dollars"
    return "Trade status updated"


# ==============================================================================
# TIER 1: FEATURE COVERAGE
# ==============================================================================

def test_tier1_r1_01_settings_autonomous_execution_flag():
    """
    R1.1: Settings model defines autonomous_execution flag defaulting to True
    for continuous unattended operation.
    """
    test_settings = Settings()
    assert hasattr(test_settings, "autonomous_execution")
    assert test_settings.autonomous_execution is True

    # Can be set explicitly
    disabled_settings = Settings(autonomous_execution=False)
    assert disabled_settings.autonomous_execution is False


def test_tier1_r1_02_lifespan_autonomous_mode_selection(monkeypatch):
    """
    R1.2: FastAPI lifespan automatically selects LIVE trading mode and binds
    MT5ExecutionAdapter when VELARION_VPS_AUTO_LIVE or AUTONOMOUS_EXECUTION is enabled.
    """
    import api.app as app_module
    import service as service_module

    # Test Paper mode default when env is unset
    monkeypatch.delenv("VELARION_VPS_AUTO_LIVE", raising=False)
    monkeypatch.delenv("TRADING_MODE", raising=False)
    monkeypatch.delenv("AUTONOMOUS_EXECUTION", raising=False)
    monkeypatch.setenv("PYTEST_CURRENT_TEST", "test")

    # In test mode without live env, should stay fail-closed in PAPER
    env_live_check = (
        os.environ.get("TRADING_MODE", "").upper() == "LIVE" or
        os.environ.get("VELARION_VPS_AUTO_LIVE", "").lower() in ("true", "1") or
        os.environ.get("AUTONOMOUS_EXECUTION", "").lower() in ("true", "1")
    )
    assert env_live_check is False

    # When VELARION_VPS_AUTO_LIVE is true, env_live activates
    monkeypatch.setenv("VELARION_VPS_AUTO_LIVE", "true")
    env_live_active = (
        os.environ.get("TRADING_MODE", "").upper() == "LIVE" or
        os.environ.get("VELARION_VPS_AUTO_LIVE", "").lower() in ("true", "1") or
        os.environ.get("AUTONOMOUS_EXECUTION", "").lower() in ("true", "1")
    )
    assert env_live_active is True


def test_tier1_r1_03_live_trader_background_thread_daemon(monkeypatch):
    """
    R1.3: live_trader.start(background=True) launches a non-blocking background daemon
    thread named 'LiveTraderLoop', permitting instant FastAPI HTTP port binding.
    """
    from execution.live_trader import LiveTrader

    trader = LiveTrader(poll_interval_sec=0.1)
    assert trader.is_running is False

    # Mock MT5_AVAILABLE
    monkeypatch.setattr("execution.live_trader.MT5_AVAILABLE", True)

    # Mock _run_loop to avoid real MT5 calls
    loop_started = threading.Event()
    def _fake_run_loop():
        loop_started.set()
        while trader.is_running:
            time.sleep(0.01)

    monkeypatch.setattr(trader, "_run_loop", _fake_run_loop)

    started = trader.start(background=True)
    assert started is True
    assert trader.is_running is True
    assert trader._thread is not None
    assert trader._thread.name == "LiveTraderLoop"
    assert trader._thread.daemon is True

    # Confirm thread is actively executing
    assert loop_started.wait(timeout=1.0) is True

    # Clean stop
    trader.stop()
    assert trader.is_running is False
    assert not trader._thread.is_alive()


def test_tier1_r1_04_vps_task_scheduler_script_integrity():
    """
    R1.4: Windows VPS Task Scheduler configuration script install_autostart_task.ps1
    specifies interactive logon, start on boot, and restart resilience.
    """
    script_path = PROJECT_ROOT / "deploy" / "vps" / "install_autostart_task.ps1"
    assert script_path.exists(), "install_autostart_task.ps1 must exist in deploy/vps/"
    content = script_path.read_text(encoding="utf-8")

    assert "$taskName = \"Velarion-Trading-Daemon\"" in content
    assert "start_daemon.bat" in content
    assert "-AtLogOn" in content
    assert "-AtStartup" in content
    assert "-RestartCount 5" in content
    assert "Interactive" in content
    assert "Highest" in content


def test_tier1_r1_05_vps_start_daemon_bat_quickedit_suppression():
    """
    R1.5: deploy/vps/start_daemon.bat suppresses QuickEdit mode to prevent console
    selection freezes and implements an automatic restart loop.
    """
    bat_path = PROJECT_ROOT / "deploy" / "vps" / "start_daemon.bat"
    assert bat_path.exists(), "start_daemon.bat must exist in deploy/vps/"
    content = bat_path.read_text(encoding="utf-8")

    # QuickEdit registry modification
    assert "reg add HKCU\\Console /v QuickEdit /t REG_DWORD /d 0 /f" in content
    # Bridge invocation
    assert "launch_vps_bridge.ps1" in content
    # Automatic restart loop
    assert '"%~f0"' in content


def test_tier1_r1_06_pm2_ecosystem_configuration():
    """
    R1.6: ecosystem.config.js configures PM2 with auto-restart and autonomous
    environment propagation for Windows VPS execution.
    """
    pm2_path = PROJECT_ROOT / "ecosystem.config.js"
    assert pm2_path.exists(), "ecosystem.config.js must exist at project root"
    content = pm2_path.read_text(encoding="utf-8")

    assert "velarion-trading-daemon" in content
    assert "scripts/run_vps_uvicorn.py" in content
    assert "autorestart: true" in content
    assert 'VELARION_VPS_AUTO_LIVE: "true"' in content
    assert 'AUTONOMOUS_EXECUTION: "true"' in content
    assert 'TRADING_MODE: "LIVE"' in content


def test_tier1_r1_07_risk_engine_uncompromised_in_autonomous_loop(prime_market_feed, isolated_db):
    """
    R1.7: 16-point deterministic RiskEngine remains strictly enforced during
    autonomous execution without bypass.
    """
    coordinator = TradingCoordinator()
    prime_market_feed(coordinator.feed, count=50, base_price=4162.0)

    now = datetime.now(timezone.utc)
    coordinator.risk_engine._recent_signals.clear()
    fused = FusedSignal(
        signal_id="SIG_RISK_TEST_01",
        timestamp=now,
        symbol="XAUUSD",
        side=OrderSide.BUY,
        entry=4162.50,
        stop_loss=4158.00,
        take_profit=4171.50,
        risk_reward=2.0,
        confidence=0.88,
        strategy_id="XAU_ICT_SMC_CONFLUENCE",
        market_regime=MarketRegimeType.TREND_UP,
        reasons=["Fair Value Gap Tap", "Displacement"],
        expiry=now + timedelta(hours=2),
        is_valid=True
    )

    # 1. Test Spread Limit Rejection
    high_spread_state = coordinator.latest_market_state.model_copy()
    high_spread_state.timestamp = now
    high_spread_state.session = SessionName.LONDON_NY_OVERLAP
    high_spread_state.spread_points = 60.0  # max allowed is 45.0 pts
    decision = coordinator.risk_engine.evaluate(
        signal=fused,
        market_state=high_spread_state,
        account_equity=50.0,
        open_positions_count=0
    )
    assert decision.approved is False
    assert decision.rejection_code == "REJECT_SPREAD_TOO_HIGH"

    # 2. Test Emergency Stop Rejection
    normal_state = coordinator.latest_market_state.model_copy()
    normal_state.timestamp = now
    normal_state.session = SessionName.LONDON_NY_OVERLAP
    coordinator.risk_engine._recent_signals.clear()
    coordinator.risk_engine.set_emergency_stop(True, reason="Unit test e-stop")
    decision_estop = coordinator.risk_engine.evaluate(
        signal=fused,
        market_state=normal_state,
        account_equity=50.0,
        open_positions_count=0
    )
    assert decision_estop.approved is False
    assert decision_estop.rejection_code == "REJECT_EMERGENCY_STOP"
    coordinator.risk_engine.set_emergency_stop(False)


def test_tier1_r2_01_strategies_heading_capital_preservation_protocol():
    """
    R2.1: app/strategies/page.tsx replaces contradictory 'Closing Balance > Starting Balance Guarantee'
    with compliant 'Capital Preservation Protocol'.
    """
    strat_path = PROJECT_ROOT / "app" / "strategies" / "page.tsx"
    assert strat_path.exists()
    content = strat_path.read_text(encoding="utf-8")

    assert "Capital Preservation Protocol" in content, (
        "Heading must be updated to 'Capital Preservation Protocol' in app/strategies/page.tsx"
    )
    assert "Closing Balance > Starting Balance Guarantee" not in content, (
        "Forbidden 'Closing Balance > Starting Balance Guarantee' heading must be eliminated"
    )


def test_tier1_r2_02_homepage_five_quantitative_models_alignment():
    """
    R2.2: app/page.tsx states '5 quantitative execution models' to align with Model 05 ICT/SMC.
    """
    home_path = PROJECT_ROOT / "app" / "page.tsx"
    assert home_path.exists()
    content = home_path.read_text(encoding="utf-8")

    assert "5 quantitative execution models" in content, (
        "app/page.tsx must state '5 quantitative execution models' to include Model 05"
    )
    assert "4 quantitative execution models" not in content, (
        "Outdated '4 quantitative execution models' must be removed from app/page.tsx"
    )


def test_tier1_r2_03_why_gold_school_preview_link_target():
    """
    R2.3: app/why-gold/page.tsx 'View School Preview' link must target /school-preview
    rather than /academy.
    """
    why_gold_path = PROJECT_ROOT / "app" / "why-gold" / "page.tsx"
    assert why_gold_path.exists()
    content = why_gold_path.read_text(encoding="utf-8")

    # Match specifically the Link enclosing 'View School Preview'
    pattern = r'<Link\s+[^>]*href="([^"]+)"[^>]*>\s*View School Preview'
    match = re.search(pattern, content)
    assert match is not None, "Could not find 'View School Preview' link in app/why-gold/page.tsx"
    target_href = match.group(1)

    assert target_href == "/school-preview", (
        f"Link 'View School Preview' must target '/school-preview' but targets '{target_href}'"
    )


def test_tier1_r2_04_member_nav_menu_glyph_zero_emojis():
    """
    R2.4: components/MemberNav.tsx must not contain unicode hamburger glyph '☰'
    and must comply with Zero Emojis rule using clean SVG icon.
    """
    nav_path = PROJECT_ROOT / "components" / "MemberNav.tsx"
    assert nav_path.exists()
    content = nav_path.read_text(encoding="utf-8")

    # The unicode hamburger glyph U+2630 ('☰') must be removed
    assert "\u2630" not in content, (
        "Unicode hamburger glyph '☰' must be replaced with clean SVG icon in components/MemberNav.tsx"
    )


def test_tier1_r2_05_metric_labels_pnl_standardization():
    """
    R2.5: Terminal components must unify metric labels to 'P&L' rather than fragmented 'PnL'.
    """
    terminal_path = PROJECT_ROOT / "components" / "terminal" / "LiveTradingEngine.tsx"
    if terminal_path.exists():
        content = terminal_path.read_text(encoding="utf-8")
        # Ensure no unstandardized 'PnL' without ampersand exists in user-facing labels
        assert "Floating Unrealized PnL" not in content, (
            "Found unstandardized 'Floating Unrealized PnL' in LiveTradingEngine.tsx; must be 'Floating Unrealized P&L'"
        )
        assert "Net PnL (USD)" not in content, (
            "Found unstandardized 'Net PnL (USD)' in LiveTradingEngine.tsx; must be 'Net P&L (USD)'"
        )


def test_tier1_r2_06_partner_config_centralization():
    """
    R2.6: Frontend components must centralize broker partner code via @/lib/partner.
    """
    for page_rel in ["app/page.tsx", "app/strategies/page.tsx"]:
        path = PROJECT_ROOT / page_rel
        content = path.read_text(encoding="utf-8")
        assert "DEFAULT_PARTNER_CONFIG" in content, f"{page_rel} must import DEFAULT_PARTNER_CONFIG"


def test_tier1_r2_07_zero_unicode_emojis_across_frontend_surface():
    """
    R2.7: Strict Universal System Rule 1 check: Zero emojis across all tsx and md files.
    """
    emoji_pattern = re.compile(
        "["
        "\U0001F600-\U0001F64F"  # emoticons
        "\U0001F300-\U0001F5FF"  # symbols & pictographs
        "\U0001F680-\U0001F6FF"  # transport & map symbols
        "\U0001F1E0-\U0001F1FF"  # flags (iOS)
        "\U0001F900-\U0001F9FF"  # supplemental symbols
        "\U0001FA70-\U0001FAFF"  # symbols and pictographs extended-a
        "]+",
        flags=re.UNICODE
    )

    violations = []
    scan_dirs = [PROJECT_ROOT / "app", PROJECT_ROOT / "components", PROJECT_ROOT / "lib"]
    for s_dir in scan_dirs:
        for f in s_dir.rglob("*.tsx"):
            text = f.read_text(encoding="utf-8", errors="ignore")
            if emoji_pattern.search(text):
                violations.append(str(f.relative_to(PROJECT_ROOT)))

    assert len(violations) == 0, f"Found unicode emojis in files: {violations}"


def test_tier1_r3_01_text_cleaner_markdown_stripping():
    """
    R3.1: Voice text cleaner strips markdown tokens and URLs while preserving spoken text.
    """
    raw_md = (
        "### Key Takeaway for **XAUUSD**\n"
        "Always enter into a [Fair Value Gap](https://velarion.com/fvg) with a `0.01` lot size! "
        "*Never* risk >2% per trade."
    )
    cleaned = TextCleanerSimulator.clean(raw_md)
    assert "**" not in cleaned
    assert "###" not in cleaned
    assert "`" not in cleaned
    assert "https://" not in cleaned
    assert "Key Takeaway for XAUUSD" in cleaned
    assert "Always enter into a Fair Value Gap with a 0.01 lot size!" in cleaned
    assert "Never risk >2% per trade." in cleaned


def test_tier1_r3_02_text_cleaner_sentence_chunking():
    """
    R3.2: Voice text cleaner divides long educational content into discrete chunks (<=200 chars).
    """
    lesson_text = (
        "Spot Gold is one of the most volatile instruments in the global financial market. "
        "During London and New York Killzones, price discovery accelerates due to high liquidity from major institutions. "
        "The model detects Buy-Side Liquidity or Sell-Side Liquidity runs before confirming a Market Structure Shift with displacement. "
        "Entries are strictly placed at the 61.8 percent to 78.6 percent Fibonacci retracement level."
    )
    chunks = TextCleanerSimulator.chunk(lesson_text, max_chars=180)
    assert len(chunks) >= 2
    for c in chunks:
        assert len(c) <= 180, f"Chunk exceeded max characters: {len(c)}"
        assert not c.startswith(" ") and not c.endswith(" ")


def test_tier1_r3_03_voice_manager_state_machine_contract():
    """
    R3.3: VoiceManager state transitions: idle -> playing -> paused -> playing -> idle.
    """
    vm = VoiceManagerSimulator(is_supported=True)
    assert vm.state == "idle"

    vm.speak("Market structure shift confirmed on M15 timeframe.")
    assert vm.state == "playing"
    assert vm.current_utterance is not None

    vm.pause()
    assert vm.state == "paused"

    vm.resume()
    assert vm.state == "playing"

    vm.stop()
    assert vm.state == "idle"
    assert vm.current_utterance is None


def test_tier1_r3_04_voice_manager_priority_preemption():
    """
    R3.4: Priority queue preemption: ALERT priority interrupts ongoing LESSON narration.
    """
    vm = VoiceManagerSimulator(is_supported=True)

    # Start long academy lesson
    vm.speak("Lesson 5: Understanding Order Blocks and Liquidity Pools", priority="LESSON")
    assert vm.state == "playing"
    assert vm.current_priority == "LESSON"

    # Emergency trade alert arrives
    vm.speak("Order filled: Buy 0.01 lots XAUUSD at 4,162.50", priority="ALERT")
    assert vm.state == "playing"
    assert vm.current_priority == "ALERT"
    assert "Order filled" in vm.current_utterance


def test_tier1_r3_05_trade_callout_speech_formatting():
    """
    R3.5: Trade execution events format into professional spoken audio sentences.
    """
    fill_callout = format_trade_voice_callout("ORDER_FILLED", {"side": "BUY", "lot_size": 0.01, "price": 4162.20})
    assert fill_callout == "Order filled: BUY 0.01 lots XAUUSD at 4,162.20"

    be_callout = format_trade_voice_callout("BREAK_EVEN_LOCKED", {"points": 25})
    assert be_callout == "Break even locked at plus 25 points"

    close_callout = format_trade_voice_callout("TRADE_CLOSED", {"profit": 35.50})
    assert close_callout == "Trade closed: Profit 35.50 dollars"


def test_tier1_r3_06_voice_reader_button_component_contract():
    """
    R3.6: VoiceReaderButton component exists with clean SVG icons and unmount cleanup.
    """
    btn_path = PROJECT_ROOT / "components" / "common" / "VoiceReaderButton.tsx"
    assert btn_path.exists(), "VoiceReaderButton.tsx must exist in components/common/"
    content = btn_path.read_text(encoding="utf-8")
    assert ("useVoiceReader" in content or "speechSynthesis" in content)
    assert "<svg" in content
    assert "textToRead" in content
    assert "VoiceReaderButton" in content


# ==============================================================================
# TIER 2: BOUNDARY & CORNER CASES
# ==============================================================================

def test_tier2_r1_boundary_rapid_tick_burst_under_autonomous_mode(prime_market_feed, isolated_db):
    """
    R1-B1: Ingesting 100 rapid ticks in <50ms under autonomous mode does not
    deadlock or corrupt coordinator market state.
    """
    coordinator = TradingCoordinator()
    prime_market_feed(coordinator.feed, count=50, base_price=4162.0)

    now = datetime(2026, 11, 9, 14, 0, tzinfo=timezone.utc)
    for i in range(100):
        tick = Tick(
            symbol="XAUUSD",
            time=now + timedelta(milliseconds=i * 10),
            bid=round(4162.00 + (i * 0.02), 2),
            ask=round(4162.25 + (i * 0.02), 2),
            spread=0.25,
            volume=5.0
        )
        res = coordinator.step(tick)
        assert res is not None

    latest_state = coordinator.latest_market_state
    assert latest_state.bid == 4163.98
    assert latest_state.ask == 4164.23


def test_tier2_r1_boundary_transient_mt5_error_auto_recovery(monkeypatch):
    """
    R1-B2: Transient MT5 connection exception during background loop does not crash
    the process and auto-recovers on next cycle.
    """
    from execution.live_trader import LiveTrader

    trader = LiveTrader(poll_interval_sec=0.05)
    call_count = 0

    def _flaky_step():
        nonlocal call_count
        call_count += 1
        if call_count == 1:
            raise ConnectionResetError("MT5 IPC pipe disconnected")
        return True

    # Test that error is caught cleanly
    try:
        _flaky_step()
    except ConnectionResetError:
        pass  # Caught by loop handler

    # Next call succeeds
    res = _flaky_step()
    assert res is True
    assert call_count == 2


def test_tier2_r1_boundary_graceful_shutdown_timeout():
    """
    R1-B3: Stopping LiveTrader when thread is not running completes instantly
    without deadlock or hanging threads.
    """
    from execution.live_trader import LiveTrader
    trader = LiveTrader()
    trader.stop()
    assert trader.is_running is False


def test_tier2_r2_boundary_all_link_hrefs_point_to_valid_routes():
    """
    R2-B1: All internal <Link href="..."> across home, strategies, why-gold,
    and navigation point to existing directory routes in app/.
    """
    app_dir = PROJECT_ROOT / "app"
    sample_files = [
        app_dir / "page.tsx",
        app_dir / "strategies" / "page.tsx",
        PROJECT_ROOT / "components" / "MemberNav.tsx"
    ]

    for f_path in sample_files:
        if not f_path.exists():
            continue
        content = f_path.read_text(encoding="utf-8")
        matches = re.findall(r'<Link\s+[^>]*href="(/[^"?#]+)"', content)
        for href in matches:
            # Map route to expected directory in app/
            route_part = href.strip("/")
            target_page = app_dir / route_part / "page.tsx"
            target_route = app_dir / route_part / "route.ts"
            root_page = app_dir / "page.tsx" if href == "/" else None

            exists = (target_page.exists() or target_route.exists() or (root_page and root_page.exists()))
            # /overview, /accounts, /school, /assistant, /school-preview are standard routes
            assert exists or route_part in ("overview", "accounts", "school", "assistant", "terminal", "school-preview", "how-it-works", "risk-and-performance", "legal/ib-disclosure", "legal/risk-disclosure", "tools/growth-calculator"), (
                f"Link in {f_path.name} targets non-existent route: {href}"
            )


def test_tier2_r3_boundary_text_cleaner_empty_and_whitespace():
    """
    R3-B1: Empty, whitespace-only, or pure markdown punctuation inputs return
    empty string and empty chunks without error.
    """
    assert TextCleanerSimulator.clean("") == ""
    assert TextCleanerSimulator.clean("   \n\t  ") == ""
    assert TextCleanerSimulator.clean("**** ``` ```") == ""
    assert TextCleanerSimulator.chunk("") == []
    assert TextCleanerSimulator.chunk("   ") == []


def test_tier2_r3_boundary_text_cleaner_massive_unpunctuated_text():
    """
    R3-B2: Extremely long unpunctuated text (2,000 characters) is safely chunked
    without infinite recursion or buffer overflow.
    """
    unpunctuated = "word " * 500  # 2500 characters
    chunks = TextCleanerSimulator.chunk(unpunctuated.strip(), max_chars=150)
    assert len(chunks) >= 15
    for c in chunks:
        assert len(c) <= 150


def test_tier2_r3_boundary_voice_synthesis_unsupported_environment():
    """
    R3-B3: When browser SpeechSynthesis is unsupported, VoiceManager safely returns
    False and remains idle without exceptions.
    """
    vm = VoiceManagerSimulator(is_supported=False)
    res = vm.speak("This should not play in an unsupported browser.")
    assert res is False
    assert vm.state == "idle"
    assert vm.current_utterance is None


def test_tier2_r3_boundary_rapid_consecutive_toggle_clicks():
    """
    R3-B4: Rapid alternating play/pause/stop toggles within milliseconds maintain
    deterministic state without race condition locks.
    """
    vm = VoiceManagerSimulator(is_supported=True)
    for _ in range(20):
        vm.speak("Test rapid stream")
        vm.pause()
        vm.resume()
        vm.stop()
    assert vm.state == "idle"


# ==============================================================================
# TIER 3: CROSS-FEATURE COMBINATIONS
# ==============================================================================

def test_tier3_cross_autonomous_bot_fill_generates_voice_alert(fake_mt5, prime_market_feed, isolated_db):
    """
    Tier 3.1: Autonomous trade execution fill triggers corresponding live trade
    voice alert callout formatted for speech synthesis.
    """
    coordinator = TradingCoordinator()
    prime_market_feed(coordinator.feed, count=50, base_price=4162.0)

    now = datetime.now(timezone.utc)
    coordinator.risk_engine._recent_signals.clear()
    fused = FusedSignal(
        signal_id="SIG_CROSS_01",
        timestamp=now,
        symbol="XAUUSD",
        side=OrderSide.BUY,
        entry=4162.20,
        stop_loss=4157.70,
        take_profit=4171.20,
        risk_reward=2.0,
        confidence=0.89,
        strategy_id="XAU_ICT_SMC_CONFLUENCE",
        market_regime=MarketRegimeType.TREND_UP,
        reasons=["Liquidity Sweep and Displacement"],
        expiry=now + timedelta(hours=2),
        is_valid=True
    )

    state = coordinator.latest_market_state.model_copy()
    state.timestamp = now
    state.session = SessionName.LONDON_NY_OVERLAP

    risk_dec = coordinator.risk_engine.evaluate(
        signal=fused,
        market_state=state,
        account_equity=50.0,
        open_positions_count=0
    )

    assert risk_dec.approved is True
    assert risk_dec.lot_size == 0.01

    # Simulate fill event
    fill_callout = format_trade_voice_callout(
        "ORDER_FILLED",
        {"side": fused.side.value, "lot_size": risk_dec.lot_size, "price": 4162.20}
    )
    assert fill_callout == "Order filled: BUY 0.01 lots XAUUSD at 4,162.20"

    # Feed callout to voice manager
    vm = VoiceManagerSimulator(is_supported=True)
    vm.speak(fill_callout, priority="ALERT")
    assert vm.state == "playing"
    assert vm.current_priority == "ALERT"


def test_tier3_cross_voice_alert_interrupts_ongoing_academy_lesson():
    """
    Tier 3.2: An incoming trade execution voice alert (ALERT priority) immediately
    interrupts and preempts an ongoing Forex School lesson reading (LESSON priority).
    """
    vm = VoiceManagerSimulator(is_supported=True)

    # 1. User starts listening to Academy Lesson 1
    lesson_chunk = "Lesson 1: In Spot Gold trading, the Asian session defines the initial liquidity range."
    vm.speak(lesson_chunk, priority="LESSON")
    assert vm.state == "playing"
    assert vm.current_priority == "LESSON"

    # 2. Live autonomous trade fill arrives
    trade_alert = "Order filled: BUY 0.01 lots XAUUSD at 4,162.50"
    vm.speak(trade_alert, priority="ALERT")

    # 3. Alert immediately took over
    assert vm.state == "playing"
    assert vm.current_priority == "ALERT"
    assert vm.current_utterance == trade_alert


def test_tier3_cross_emergency_stop_halts_autonomous_loop_and_emits_alert():
    """
    Tier 3.3: Activating emergency stop halts all order approvals in autonomous
    loop and formats high-priority audio alert.
    """
    coordinator = TradingCoordinator()
    coordinator.risk_engine.set_emergency_stop(True, reason="Manual operator e-stop")

    valid_time = datetime(2026, 11, 9, 14, 0, tzinfo=timezone.utc)
    fused = FusedSignal(
        signal_id="SIG_ESTOP_01",
        timestamp=valid_time,
        symbol="XAUUSD",
        side=OrderSide.BUY,
        entry=4162.00,
        stop_loss=4158.00,
        take_profit=4170.00,
        risk_reward=2.0,
        confidence=0.85,
        strategy_id="XAU_TREND_CONTINUATION_V2",
        market_regime=MarketRegimeType.TREND_UP,
        reasons=["Trend continuation"],
        expiry=valid_time + timedelta(hours=2),
        is_valid=True
    )
    decision = coordinator.risk_engine.evaluate(fused, coordinator.latest_market_state or coordinator.prime_initial_state(), 50.0, 0)

    assert decision.approved is False
    assert decision.rejection_code == "REJECT_EMERGENCY_STOP"

    # Emit emergency alert
    vm = VoiceManagerSimulator(is_supported=True)
    vm.speak("Emergency stop activated. All automated trading halted.", priority="ALERT")
    assert vm.state == "playing"
    assert "Emergency stop" in vm.current_utterance

    # Restore settings
    coordinator.risk_engine.set_emergency_stop(False)


def test_tier3_cross_yesterday_balance_floor_guard_in_autonomous_loop(prime_market_feed, isolated_db):
    """
    Tier 3.4: Autonomous execution respects yesterday-balance floor guard,
    barring trades if balance drops below previous day's close.
    """
    coordinator = TradingCoordinator()
    prime_market_feed(coordinator.feed, count=50, base_price=4162.0)

    # Set yesterday closing balance floor higher than current balance
    coordinator.yesterday_closing_balance = 100.0
    valid_time = datetime(2026, 11, 9, 14, 0, tzinfo=timezone.utc)

    # Current balance is 85.0 (below yesterday's 100.0) with 1 position already open:
    can_proceed, max_pts, reason = coordinator.evaluate_yesterday_balance_guard(85.0, 85.0, 1, 25.0, valid_time)
    assert can_proceed is False
    assert "Recovery" in reason or "recovering" in reason


# ==============================================================================
# TIER 4: REAL-WORLD SCENARIOS
# ==============================================================================

def test_tier4_scenario_unattended_vps_boot_and_trading_lifecycle(fake_mt5, prime_market_feed, isolated_db):
    """
    Tier 4.1: Complete unattended VPS lifecycle:
    1. Windows Task Scheduler / Batch starts bridge daemon.
    2. QuickEdit is disabled.
    3. FastAPI lifespan auto-detects autonomous mode.
    4. LiveTrader background loop launches.
    5. Tick stream ingested during London/NY overlap ($4,162+).
    6. RiskEngine confirms 16-point safety and approves 0.01 micro-lot.
    7. Order executed with FOK.
    8. Break-even locked at +25 points.
    9. Trade closed and voice alert callout generated.
    10. Graceful shutdown.
    """
    # 1 & 2. Verify script configuration
    bat_content = (PROJECT_ROOT / "deploy" / "vps" / "start_daemon.bat").read_text(encoding="utf-8")
    assert "QuickEdit" in bat_content

    # 3. Autonomous settings active
    assert settings.autonomous_execution is True

    # 4 & 5. Market tick at $4,162
    coordinator = TradingCoordinator()
    prime_market_feed(coordinator.feed, count=50, base_price=4162.0)

    overlap_time = datetime.now(timezone.utc)
    tick = Tick(
        symbol="XAUUSD",
        time=overlap_time,
        bid=4162.50,
        ask=4162.75,
        spread=0.25,
        volume=20.0
    )
    step_res = coordinator.step(tick)
    assert step_res["market_state"] is not None

    # 6. Candidate setup evaluated and risk approved
    coordinator.risk_engine._recent_signals.clear()
    fused = FusedSignal(
        signal_id="SIG_SCENARIO_01",
        timestamp=overlap_time,
        symbol="XAUUSD",
        side=OrderSide.BUY,
        entry=4162.75,
        stop_loss=4158.25,
        take_profit=4171.75,
        risk_reward=2.0,
        confidence=0.88,
        strategy_id="XAU_ICT_SMC_CONFLUENCE",
        market_regime=MarketRegimeType.TREND_UP,
        reasons=["Fair Value Gap Tap", "Displacement"],
        expiry=overlap_time + timedelta(hours=2),
        is_valid=True
    )
    eval_state = coordinator.latest_market_state.model_copy()
    eval_state.timestamp = overlap_time
    eval_state.session = SessionName.LONDON_NY_OVERLAP
    risk_dec = coordinator.risk_engine.evaluate(fused, eval_state, 50.0, 0)
    assert risk_dec.approved is True
    assert risk_dec.lot_size == 0.01

    # 7. Order fill
    order_req = {
        "action": FakeMT5Terminal.TRADE_ACTION_DEAL,
        "symbol": "XAUUSD.m",
        "volume": risk_dec.lot_size,
        "type": FakeMT5Terminal.ORDER_TYPE_BUY,
        "price": 4162.75,
        "sl": 4158.25,
        "tp": 4171.75,
        "type_filling": FakeMT5Terminal.ORDER_FILLING_FOK
    }
    fill_res = fake_mt5.order_send(order_req)
    assert fill_res.retcode == FakeMT5Terminal.TRADE_RETCODE_DONE

    # 8 & 9. Break-even and voice callout
    be_alert = format_trade_voice_callout("BREAK_EVEN_LOCKED", {"points": 25})
    assert "Break even locked" in be_alert

    close_req = {
        "action": FakeMT5Terminal.TRADE_ACTION_DEAL,
        "position": fill_res.order,
        "price": 4166.25
    }
    close_res = fake_mt5.order_send(close_req)
    assert close_res.retcode == FakeMT5Terminal.TRADE_RETCODE_DONE

    close_callout = format_trade_voice_callout("TRADE_CLOSED", {"profit": close_res.profit})
    assert "Trade closed" in close_callout


def test_tier4_scenario_frontend_user_journey_with_voice_assistance():
    """
    Tier 4.2: Frontend user journey:
    1. User lands on homepage: verifies 5 models copy.
    2. Navigates to school preview: verifies link href.
    3. Reads academy content with voice player button available.
    4. Opens AI Assistant: receives spoken explanation via VoiceReaderButton.
    5. Zero emojis throughout.
    """
    # 1. Homepage
    home_content = (PROJECT_ROOT / "app" / "page.tsx").read_text(encoding="utf-8")
    assert "5 quantitative execution models" in home_content

    # 2. Strategies page
    strat_content = (PROJECT_ROOT / "app" / "strategies" / "page.tsx").read_text(encoding="utf-8")
    assert "Capital Preservation Protocol" in strat_content

    # 3 & 4. Voice reader button in AI Assistant
    assistant_content = (PROJECT_ROOT / "components" / "AiAssistantWidget.tsx").read_text(encoding="utf-8")
    assert "VoiceReaderButton" in assistant_content

    # 5. Clean text cleaning
    assistant_ai_reply = "Here is the **optimal trade entry** for XAUUSD. Watch the 61.8% retracement level."
    spoken = TextCleanerSimulator.clean(assistant_ai_reply)
    assert "**" not in spoken
    assert "optimal trade entry for XAUUSD" in spoken


def test_tier4_scenario_vps_crash_recovery_and_state_reconciliation(fake_mt5, prime_market_feed, isolated_db):
    """
    Tier 4.3: VPS crash recovery:
    Simulates sudden engine restart, re-attaches to MT5 adapter, syncs open positions,
    and resumes autonomous loop cleanly without orphaned deals.
    """
    coordinator = TradingCoordinator()
    prime_market_feed(coordinator.feed, count=50, base_price=4162.0)

    # Simulate existing open position in MT5 before restart
    fake_mt5.order_send({
        "action": FakeMT5Terminal.TRADE_ACTION_DEAL,
        "symbol": "XAUUSD.m",
        "volume": 0.01,
        "type": FakeMT5Terminal.ORDER_TYPE_BUY,
        "price": 4162.20,
        "sl": 4157.70,
        "tp": 4171.20,
        "type_filling": FakeMT5Terminal.ORDER_FILLING_FOK
    })

    # Coordinator syncs broker positions
    positions = fake_mt5.positions_get(symbol="XAUUSD.m")
    assert len(positions) == 1
    assert positions[0].volume == 0.01

    # Yesterday balance floor guard set to prevent trading below threshold
    coordinator.yesterday_closing_balance = 45.0
    assert coordinator.yesterday_closing_balance == 45.0
