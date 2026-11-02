from __future__ import annotations

import json
import os
import signal
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

from workers.credential_store import read_password
from workers.paths import worker_dir, worker_home
from workers.registry import load_profiles


PROJECT_ROOT = Path(__file__).resolve().parents[1]
POLL_SECONDS = 3.0


def _worker_environment(profile: dict[str, Any]) -> dict[str, str]:
    env = os.environ.copy()
    for key in list(env):
        upper = key.upper()
        if upper in {
            "MT5__LOGIN", "MT5__PASSWORD", "MT5__SERVER", "MT5__PATH", "MT5__PORTABLE",
            "TRADING_MODE", "DATA_MODE", "EXPECTED_ACCOUNT_MODE", "EXECUTION_ENABLED",
            "EMERGENCY_STOP", "DB_PATH", "ADMIN_MASTER_SECRET", "TRADING_API_KEY",
            "VELARION_INTERNAL_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY",
        } or upper.startswith("SUPABASE_"):
            env.pop(key, None)
    env["VELARION_WORKER_HOME"] = str(worker_home())
    env["PYTHONPATH"] = str(PROJECT_ROOT)
    env["PYTHONUNBUFFERED"] = "1"
    return env


def _start(profile: dict[str, Any]) -> subprocess.Popen[bytes]:
    worker_id = str(profile["worker_id"])
    directory = worker_dir(worker_id)
    directory.mkdir(parents=True, exist_ok=True)
    log_path = directory / "worker.log"
    log_handle = log_path.open("ab", buffering=0)
    env = _worker_environment(profile)
    creationflags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
    process = subprocess.Popen(
        [sys.executable, "-m", "workers.member_worker"],
        cwd=directory,
        env=env,
        stdin=subprocess.PIPE,
        stdout=log_handle,
        stderr=subprocess.STDOUT,
        creationflags=creationflags,
    )
    log_handle.close()
    try:
        handoff = json.dumps({"profile": profile, "password": read_password(worker_id)}, separators=(",", ":")).encode("utf-8") + b"\n"
        if process.stdin is None:
            raise RuntimeError("Worker credential pipe could not be opened")
        process.stdin.write(handoff)
        process.stdin.flush()
        process.stdin.close()
        del handoff
    except Exception:
        process.kill()
        process.wait(timeout=5)
        raise
    return process


def _stop(process: subprocess.Popen[bytes]) -> None:
    if process.poll() is not None:
        return
    try:
        process.send_signal(signal.CTRL_BREAK_EVENT if os.name == "nt" else signal.SIGTERM)
        process.wait(timeout=10)
    except Exception:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()


def run() -> None:
    if os.name != "nt":
        raise RuntimeError("MT5 member workers require the Windows VPS")
    processes: dict[str, subprocess.Popen[bytes]] = {}
    stopping = False

    def request_stop(_signum: int, _frame: Any) -> None:
        nonlocal stopping
        stopping = True

    signal.signal(signal.SIGINT, request_stop)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, request_stop)

    print(f"Velarion monitor-only worker supervisor started. Home: {worker_home()}", flush=True)
    try:
        while not stopping:
            profiles = load_profiles()
            enabled_ids = {str(item.get("worker_id")) for item in profiles if item.get("enabled") is True}

            for worker_id in list(processes):
                process = processes[worker_id]
                if worker_id not in enabled_ids or process.poll() is not None:
                    _stop(process)
                    del processes[worker_id]

            for profile in profiles:
                worker_id = str(profile.get("worker_id") or "")
                if profile.get("enabled") is not True or worker_id in processes:
                    continue
                if profile.get("execution_enabled") is not False:
                    print(f"Refusing to start {worker_id}: this supervisor only starts monitor-only workers.", flush=True)
                    continue
                try:
                    processes[worker_id] = _start(profile)
                    print(f"Started monitor-only worker {worker_id}.", flush=True)
                except Exception as exc:
                    print(f"Could not start worker {worker_id}: {exc}", flush=True)

            time.sleep(POLL_SECONDS)
    finally:
        for process in processes.values():
            _stop(process)
        print("Velarion worker supervisor stopped.", flush=True)


if __name__ == "__main__":
    run()
