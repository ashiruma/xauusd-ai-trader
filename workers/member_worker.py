from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path
from typing import Any


MAX_HANDOFF_BYTES = 16_384


def _read_handoff() -> dict[str, Any]:
    line = sys.stdin.buffer.readline(MAX_HANDOFF_BYTES + 1)
    if not line or len(line) > MAX_HANDOFF_BYTES:
        raise RuntimeError("Worker credential handoff is missing or too large")
    payload = json.loads(line.decode("utf-8"))
    profile = payload.get("profile")
    password = payload.get("password")
    if not isinstance(profile, dict) or not isinstance(password, str) or not password:
        raise RuntimeError("Worker credential handoff is invalid")
    return {"profile": profile, "password": password}


def _set_worker_environment(profile: dict[str, Any], password: str) -> tuple[Path, Path]:
    worker_id = str(profile.get("worker_id") or "")
    if not worker_id or any(ch not in "0123456789abcdef-" for ch in worker_id.lower()):
        raise RuntimeError("Worker ID is invalid")
    if profile.get("execution_enabled") is not False:
        raise RuntimeError("Order execution is not provisioned by this worker release")

    login = str(profile.get("account_login") or "")
    server = str(profile.get("server") or "").strip()
    terminal_path = Path(str(profile.get("terminal_path") or "")).resolve()
    expected_mode = str(profile.get("expected_account_mode") or "DEMO").upper()
    if not login.isdigit() or not 5 <= len(login) <= 12 or not server:
        raise RuntimeError("Worker account login or server is invalid")
    if expected_mode not in ("DEMO", "REAL") or not terminal_path.is_file():
        raise RuntimeError("Worker account mode or terminal path is invalid")

    worker_dir = Path(os.environ["VELARION_WORKER_HOME"]) / worker_id
    worker_dir.mkdir(parents=True, exist_ok=True)
    db_path = worker_dir / "engine.sqlite"
    status_path = worker_dir / "status.json"
    os.environ.update({
        "VELARION_WORKER_ID": worker_id,
        "VELARION_WORKER_STATUS_PATH": str(status_path),
        "TRADING_MODE": "LIVE",
        "DATA_MODE": "LIVE_MT5",
        "EXPECTED_ACCOUNT_MODE": expected_mode,
        "EXECUTION_ENABLED": "false",
        "EMERGENCY_STOP": "true",
        "DB_PATH": str(db_path),
        "MT5__LOGIN": login,
        "MT5__PASSWORD": password,
        "MT5__SERVER": server,
        "MT5__PATH": str(terminal_path),
        "MT5__PORTABLE": "true",
    })
    return worker_dir, status_path


def _write_status(status_path: Path, account_id: str, server: str, connected: bool, status: str) -> None:
    payload = {
        "account_id": account_id,
        "server": server,
        "mt5_connected": bool(connected),
        "is_connected": bool(connected),
        "status": status,
        "updated_at": time.time(),
    }
    temp_path = status_path.with_suffix(".tmp")
    temp_path.write_text(json.dumps(payload), encoding="utf-8")
    temp_path.replace(status_path)


def main() -> int:
    handoff = _read_handoff()
    profile = handoff["profile"]
    worker_dir, status_path = _set_worker_environment(profile, handoff["password"])
    account_id = str(profile["account_login"])
    server = str(profile["server"])
    _write_status(status_path, account_id, server, False, "CONNECTING")

    from config.settings import settings
    from execution.live_trader import live_trader
    from service import coordinator

    try:
        if not coordinator.mt5_adapter.matches_configured_account():
            _write_status(status_path, account_id, server, False, "DISCONNECTED")
            print("Worker refused startup: configured MT5 account or server did not match.", flush=True)
            return 2
        actual_mode = coordinator.mt5_adapter.get_verified_account_mode()
        if actual_mode != settings.expected_account_mode.upper():
            _write_status(status_path, account_id, server, False, "UNAVAILABLE")
            print("Worker refused startup: broker account mode did not match worker configuration.", flush=True)
            return 2
        if settings.execution_enabled:
            raise RuntimeError("This worker release must remain monitor-only")

        print(f"MT5 monitor connected for account {account_id} on {server}; order execution is disabled.", flush=True)
        started = live_trader.start(background=False)
        if not started:
            _write_status(status_path, account_id, server, False, "DISCONNECTED")
            return 2
        return 0
    except KeyboardInterrupt:
        return 0
    finally:
        _write_status(status_path, account_id, server, False, "DISCONNECTED")
        try:
            live_trader.stop()
            coordinator.mt5_adapter.disconnect()
        except Exception:
            pass


if __name__ == "__main__":
    raise SystemExit(main())
