from __future__ import annotations

import os
from pathlib import Path


def worker_home() -> Path:
    configured = os.environ.get("VELARION_WORKER_HOME")
    if configured:
        return Path(configured).expanduser().resolve()
    local_app_data = os.environ.get("LOCALAPPDATA")
    if local_app_data:
        return Path(local_app_data) / "Velarion" / "member_workers"
    return Path(__file__).resolve().parents[1] / "data" / "member_workers"


def worker_dir(worker_id: str) -> Path:
    if not worker_id or any(ch not in "0123456789abcdef-" for ch in worker_id.lower()):
        raise ValueError("Invalid worker ID")
    return worker_home() / worker_id
