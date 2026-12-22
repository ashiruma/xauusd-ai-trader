"""
Package latest VPS update bundle into deploy/vps_update.zip.
Includes all trading engine code, API routes, Caddy provisioning, and strictly allowlisted runtime scripts.
"""

import glob
import os
import shutil
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

INCLUDE_FILES = [
    "service.py",
    "run.py",
    "requirements.txt",
    "engine_profiles.py",
]

RUNTIME_SCRIPT_FILES = [
    "scripts/run_vps_uvicorn.py",
    "scripts/launch_vps_bridge.ps1",
    "scripts/setup_caddy_gateway.ps1",
    "scripts/setup_vps.ps1",
    "scripts/status_vps.ps1",
    "scripts/manage_onboarded_accounts.py",
    "scripts/broker_data_sync.py",
    "scripts/sync_mt5_account.py",
]

INCLUDE_DIRS = [
    "api",
    "config",
    "data",
    "execution",
    "risk",
    "state",
    "strategy",
    "fusion",
    "legacy_oct19",
    "ai",
    "news",
    "orderflow",
    "performance",
    "deploy",
    "workers",
]

EXCLUDE_EXTS = {
    ".pyc", ".log", ".tmp", ".db", ".db-shm", ".db-wal",
    ".sqlite", ".sqlite3", ".db-journal", ".zip", ".bak",
    ".old", ".orig", ".pem", ".key", ".crt",
}
EXCLUDE_DIRS = {"__pycache__", ".git", ".venv", "node_modules", ".next"}


def _is_excluded_file(rel_path: str) -> bool:
    norm = rel_path.replace("\\", "/")
    basename = os.path.basename(norm).lower()
    ext = os.path.splitext(basename)[1].lower()
    if basename.startswith(".env"):
        return True
    if ext in EXCLUDE_EXTS:
        return True
    if norm.startswith("data/") and ext in {".json", ".txt", ".db", ".db-shm", ".db-wal", ".sqlite", ".sqlite3", ".db-journal"}:
        return True
    return False


def build_zip(target_path):
    os.makedirs(os.path.dirname(target_path), exist_ok=True)
    temp_path = target_path + ".tmp"
    added = set()
    with zipfile.ZipFile(temp_path, "w", zipfile.ZIP_DEFLATED) as z:
        script_candidates = list(INCLUDE_FILES) + list(RUNTIME_SCRIPT_FILES)
        for bat_path in sorted(glob.glob(os.path.join(ROOT, "scripts", "start_*.bat"))):
            script_candidates.append(os.path.relpath(bat_path, ROOT).replace("\\", "/"))

        for f in script_candidates:
            rel_norm = f.replace("\\", "/")
            if rel_norm in added or _is_excluded_file(rel_norm):
                continue
            full = os.path.join(ROOT, rel_norm)
            if os.path.isfile(full):
                z.write(full, rel_norm)
                added.add(rel_norm)

        for d in INCLUDE_DIRS:
            dir_full = os.path.join(ROOT, d)
            if not os.path.exists(dir_full):
                continue
            for root, dirs, files in os.walk(dir_full):
                dirs[:] = [sub for sub in dirs if sub not in EXCLUDE_DIRS]
                for file in files:
                    file_path = os.path.join(root, file)
                    rel_path = os.path.relpath(file_path, ROOT).replace("\\", "/")
                    if rel_path in added or _is_excluded_file(rel_path):
                        continue
                    z.write(file_path, rel_path)
                    added.add(rel_path)

    shutil.move(temp_path, target_path)
    size_mb = os.path.getsize(target_path) / (1024 * 1024)
    print(f"Built {target_path} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    build_zip(os.path.join(ROOT, "deploy", "vps_update.zip"))
