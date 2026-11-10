# Test Infrastructure & Architecture: Autonomous MT5 XAUUSD AI Trader

## Overview
This document specifies the end-to-end (E2E) testing infrastructure, architecture, fakes, fixtures, and execution methodologies designed to verify the autonomous MT5 XAUUSD quantitative trading system against user requirements:
- R1: Autonomous Unattended Trading Bot Execution
- R2: Frontend UI/UX Text & Content Consistency
- R3: Frontend Voice Reader Integration
and the foundational execution requirements (R1-R4) from `PROJECT.md`.

---

## 1. Test Architecture & Directory Layout

All E2E test suites adhere strictly to the 4-tier systematic testing methodology and reside in `tests/e2e/`:

```
tests/e2e/
├── __init__.py
├── conftest.py                          # Opaque-box test fixtures, FakeMT5Terminal, FakeGeminiProvider, isolated_db
├── test_autonomous_and_ui_voice.py      # 4-Tier Comprehensive Suite for R1, R2, R3 (35 test cases)
├── test_tier1_features.py               # Tier 1: Core Feature Coverage (R1-R4, 24 tests)
├── test_tier2_boundaries.py             # Tier 2: Boundary & Corner Cases (R1-R4, 24 tests)
├── test_tier3_combinations.py           # Tier 3: Cross-Feature Interactions (7 pairwise combinations)
└── test_tier4_scenarios.py              # Tier 4: Real-World Autonomous Lifecycles (5 complete workflows)
```

---

## 2. Test Isolation & Opaque-Box Fakes

### 2.1 Fake MetaTrader 5 Terminal (`FakeMT5Terminal`)
- **Location**: `tests/e2e/conftest.py`
- **Purpose**: Provides a completely faithful, deterministic, offline replica of the MetaTrader 5 build 6230 terminal environment.
- **Key Capabilities**:
  - Replicates MT5 symbols: `XAUUSD.m`, `XAUUSD`, `GOLD` with real market parameters (point size = 0.01, contract size = 100).
  - Simulates broker execution modes: `ORDER_FILLING_FOK` (0), `ORDER_FILLING_IOC` (1), and `ORDER_FILLING_RETURN` (2).
  - Emulates algorithmic trading permission state (`trade_allowed: bool`) for testing `Ctrl+E` algo trading enforcement.
  - Realistic order execution: calculates fill price at ask for BUY and bid for SELL, records tickets, maintains open positions, tracks floating P&L, and enforces MT5 comment length constraints (<= 31 characters).
  - Generates synthetic 15-minute historical rate arrays (`copy_rates_from_pos`) for priming technical indicators at spot gold $4,162+.

### 2.2 Fake Google Gemini AI Provider (`FakeGeminiProvider`)
- **Location**: `tests/e2e/conftest.py`
- **Purpose**: Conforms to `AIProvider` contract (`complete_structured`) and tests LLM decision support across all operational and degradation regimes.
- **Operational Modes**:
  - `BUY_CONFIRM`: Generates structured JSON validating bullish continuation at $4,162+ with >=0.85 confidence.
  - `SELL_CONFIRM`: Generates structured JSON validating bearish reversal.
  - `NO_TRADE`: Generates structured JSON declining setup due to adverse market regime.
  - `RATE_LIMIT_429`: Raises `httpx.HTTPStatusError` with 429 Too Many Requests to test graceful quantitative fallback.
  - `TIMEOUT`: Raises `httpx.TimeoutException` to test resilient network timeout handling.
  - `NETWORK_ERROR`: Raises `httpx.ConnectError` to test complete internet outage.
  - `MALFORMED_JSON`: Returns corrupt or markdown-fenced text to verify schema validation defenses.

### 2.3 Simulated Web Speech API & Text Cleaner (`TextCleanerSimulator`, `VoiceManagerSimulator`)
- **Location**: `tests/e2e/test_autonomous_and_ui_voice.py`
- **Purpose**: Deterministically simulates client-side Web Speech API browser integration, markdown stripping, sentence chunking, priority preemption, and playback state machine without external browser headless dependencies.
- **Key Capabilities**:
  - `TextCleanerSimulator`: Strips URLs, markdown syntax (`**`, `*`, `[text](url)`, `#`, ````), and raw HTML, collapsing whitespace and splitting sentences into discrete audio utterances (<=200 chars).
  - `VoiceManagerSimulator`: Implements three-state playback (`idle`, `playing`, `paused`), priority queue preemption (`ALERT` > `LESSON` > `NORMAL`), and Chrome 15-second keepalive emulation.
  - `format_trade_voice_callout`: Generates standardized spoken callouts for order fills, break-even locks, and position close events.

### 2.4 Isolated Database Fixture (`isolated_db`)
- Creates a dedicated SQLite database per test in `tmp_path`, monkeypatching all storage references (`data.storage.db`, `service.db`, `api.app.db`, `risk.risk_engine.db`).
- Guarantees zero pollution of production database `data/xauusd_trader.db` and ensures tests are strictly isolated and order-independent.

### 2.5 FastAPI TestClient & WebSocket Fixture (`client`)
- Uses Starlette/FastAPI `TestClient` with WebSocket support to test `/ws/terminal` real-time broadcasting, keepalive ping/pong, and REST endpoints.

---

## 3. Systematic 4-Tier Test Suite Summary (`test_autonomous_and_ui_voice.py`)

### Tier 1: Feature Coverage (21 Tests)
- **R1: Autonomous Unattended Trading Bot Execution (7 tests)**:
  - `test_tier1_r1_01_settings_autonomous_execution_flag`: Validates `autonomous_execution` flag in `Settings` defaulting to `True`.
  - `test_tier1_r1_02_lifespan_autonomous_mode_selection`: Verifies `api/app.py` lifespan auto-starts MT5 live loop and binds execution adapter when autonomous execution is active.
  - `test_tier1_r1_03_live_trader_background_thread_daemon`: Confirms non-blocking thread launch (`LiveTraderLoop`) permitting instant HTTP port binding.
  - `test_tier1_r1_04_vps_task_scheduler_script_integrity`: Validates `deploy/vps/install_autostart_task.ps1` scheduled task configuration (interactive logon, `RestartCount 5`, `Highest` runlevel).
  - `test_tier1_r1_05_vps_start_daemon_bat_quickedit_suppression`: Asserts `deploy/vps/start_daemon.bat` disables QuickEdit mode and contains an infinite supervisor restart loop.
  - `test_tier1_r1_06_pm2_ecosystem_configuration`: Validates `ecosystem.config.js` daemon settings, auto-restart policy, and environment flags.
  - `test_tier1_r1_07_risk_engine_uncompromised_in_autonomous_loop`: Proves that 16-point RiskEngine evaluates every tick and strictly enforces spread caps and emergency stop locks during autonomous operation.
- **R2: Frontend UI/UX Text & Content Consistency (7 tests)**:
  - `test_tier1_r2_01_strategies_heading_capital_preservation_protocol`: Verifies "Capital Preservation Protocol" replaces contradictory "Guarantee" headings.
  - `test_tier1_r2_02_homepage_five_quantitative_models_alignment`: Asserts home page states 5 quantitative execution models to include Model 05 ICT/SMC.
  - `test_tier1_r2_03_why_gold_school_preview_link_target`: Verifies "View School Preview" link targets `/school-preview`.
  - `test_tier1_r2_04_member_nav_menu_glyph_zero_emojis`: Verifies elimination of unicode hamburger character `☰` in favor of accessible SVG icons.
  - `test_tier1_r2_05_metric_labels_pnl_standardization`: Asserts unification of terminal metric copy to "P&L".
  - `test_tier1_r2_06_partner_config_centralization`: Verifies centralized broker partner configuration imports from `@/lib/partner`.
  - `test_tier1_r2_07_zero_unicode_emojis_across_frontend_surface`: Scans all frontend components for zero unicode emojis in compliance with Universal System Rule 1.
- **R3: Frontend Voice Reader Integration (6 tests)**:
  - `test_tier1_r3_01_text_cleaner_markdown_stripping`: Verifies stripping of markdown tags, links, and code blocks while preserving spoken terms.
  - `test_tier1_r3_02_text_cleaner_sentence_chunking`: Verifies sentence boundary splitting within <=200 character audio envelopes.
  - `test_tier1_r3_03_voice_manager_state_machine_contract`: Verifies full `idle` -> `playing` -> `paused` -> `resumed` -> `idle` state lifecycle.
  - `test_tier1_r3_04_voice_manager_priority_preemption`: Verifies `ALERT` callouts immediately preempt lower-priority `LESSON` or `NORMAL` audio streams.
  - `test_tier1_r3_05_trade_callout_speech_formatting`: Validates natural-language audio formatting for order fills, break-even adjustments, and trade closures.
  - `test_tier1_r3_06_voice_reader_button_component_contract`: Asserts `VoiceReaderButton` structure, hook/API integration, SVG playback controls, and unmount cleanup.

### Tier 2: Boundary & Corner Cases (8 Tests)
- `test_tier2_r1_boundary_rapid_tick_burst_under_autonomous_mode`: 100 rapid ticks processed under 50ms without deadlocks or state desynchronization.
- `test_tier2_r1_boundary_transient_mt5_error_auto_recovery`: Transient MT5 IPC disconnection auto-recovers on next polling cycle without process crash.
- `test_tier2_r1_boundary_graceful_shutdown_timeout`: Clean termination of `LiveTrader` thread within timeout bounds.
- `test_tier2_r2_boundary_all_link_hrefs_point_to_valid_routes`: Validates that all internal navigation links target valid application pages.
- `test_tier2_r3_boundary_text_cleaner_empty_and_whitespace`: Empty text, whitespace, or pure punctuation strings handled safely without errors.
- `test_tier2_r3_boundary_text_cleaner_massive_unpunctuated_text`: Long 2,500-character unpunctuated text safely chunked without buffer overflow.
- `test_tier2_r3_boundary_voice_synthesis_unsupported_environment`: Graceful fallback and disabled state when browser SpeechSynthesis is absent.
- `test_tier2_r3_boundary_rapid_consecutive_toggle_clicks`: 20 rapid play/pause/stop clicks maintain deterministic state without audio overlap.

### Tier 3: Cross-Feature Combinations (4 Tests)
- `test_tier3_cross_autonomous_bot_fill_generates_voice_alert`: Autonomous bot order fill directly triggers speech callout generation.
- `test_tier3_cross_voice_alert_interrupts_ongoing_academy_lesson`: Real-time trade alert immediately preempts active Forex School lesson audio.
- `test_tier3_cross_emergency_stop_halts_autonomous_loop_and_emits_alert`: Operator emergency stop halts automated risk approval and generates high-priority voice warning.
- `test_tier3_cross_yesterday_balance_floor_guard_in_autonomous_loop`: Capital shield enforces yesterday closing balance floor, halting new entries during account recovery.

### Tier 4: Real-World Scenarios (3 Tests)
- `test_tier4_scenario_unattended_vps_boot_and_trading_lifecycle`: Complete unattended production flow: VPS boot -> Task Scheduler daemon -> QuickEdit suppressed -> Lifespan auto-start -> Market tick at $4,162 -> 16-point Risk approval -> FOK execution -> BE lock -> Trade close -> Voice callout -> Clean exit.
- `test_tier4_scenario_frontend_user_journey_with_voice_assistance`: User journey across homepage, school preview, lesson audio player, AI Assistant voice reading, and zero-emoji compliance.
- `test_tier4_scenario_vps_crash_recovery_and_state_reconciliation`: Reconnection after unexpected shutdown, deal history reconciliation, and capital floor preservation.

---

## 4. Test Execution Commands

To execute the new Autonomous, UI, and Voice E2E test suite:

```powershell
pytest tests/e2e/test_autonomous_and_ui_voice.py -v
```

To execute the complete E2E test suite:

```powershell
pytest tests/e2e/ -v
```

To execute the entire project test suite:

```powershell
pytest -v
```
