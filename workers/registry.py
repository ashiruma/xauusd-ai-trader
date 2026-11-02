from __future__ import annotations

import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from workers.paths import worker_dir, worker_home


REGISTRY_VERSION = 1


def _registry_path() -> Path:
    return worker_home() / "registry.json"


def load_profiles() -> list[dict[str, Any]]:
    path = _registry_path()
    if not path.exists():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise RuntimeError(f"Worker registry cannot be read: {exc}") from exc
    if not isinstance(data, dict) or data.get("version") != REGISTRY_VERSION or not isinstance(data.get("workers"), list):
        raise RuntimeError("Worker registry has an unsupported format")
    return [item for item in data["workers"] if isinstance(item, dict)]


def save_profiles(profiles: list[dict[str, Any]]) -> None:
    home = worker_home()
    home.mkdir(parents=True, exist_ok=True)
    payload = {
        "version": REGISTRY_VERSION,
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "workers": profiles,
    }
    fd, temp_name = tempfile.mkstemp(prefix="registry-", suffix=".tmp", dir=home)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            json.dump(payload, handle, indent=2)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_name, _registry_path())
    finally:
        if os.path.exists(temp_name):
            os.unlink(temp_name)


def add_profile(profile: dict[str, Any]) -> None:
    profiles = load_profiles()
    if any(item.get("worker_id") == profile.get("worker_id") for item in profiles):
        raise ValueError("Worker ID already exists")
    candidate_path = str(Path(str(profile.get("terminal_path", ""))).resolve()).casefold()
    for item in profiles:
        if str(Path(str(item.get("terminal_path", ""))).resolve()).casefold() == candidate_path:
            raise ValueError("Each member must use a separate MT5 terminal executable path")
        if str(item.get("account_login")) == str(profile.get("account_login")) and str(item.get("server", "")).casefold() == str(profile.get("server", "")).casefold():
            raise ValueError("This MT5 account and server already have a worker")
    profiles.append(profile)
    save_profiles(profiles)


def update_profile(worker_id: str, **changes: Any) -> dict[str, Any]:
    profiles = load_profiles()
    for profile in profiles:
        if profile.get("worker_id") == worker_id:
            profile.update(changes)
            save_profiles(profiles)
            return profile
    raise KeyError("Worker was not found")


def remove_profile(worker_id: str) -> dict[str, Any]:
    profiles = load_profiles()
    match = next((item for item in profiles if item.get("worker_id") == worker_id), None)
    if match is None:
        raise KeyError("Worker was not found")
    if match.get("enabled"):
        raise ValueError("Disable the worker before removing it")
    save_profiles([item for item in profiles if item.get("worker_id") != worker_id])
    return match


def status_path(worker_id: str) -> Path:
    return worker_dir(worker_id) / "status.json"
