"""
Package latest VPS update bundle into public/vps_update.zip and deploy/vps_update.zip.
Includes all trading engine code, API routes, Caddy provisioning, and bridge scripts.
"""

import os
import zipfile
import shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

INCLUDE_FILES = [
    "service.py",
    "run.py",
    "requirements.txt",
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
    "performance",
    "deploy",
    "scripts",
    "workers",
]

EXCLUDE_EXTS = {".pyc", ".log", ".tmp", ".db", ".db-shm", ".db-wal", ".sqlite", ".sqlite3", ".db-journal", ".zip"}
EXCLUDE_DIRS = {"__pycache__", ".git", ".venv", "node_modules", ".next"}

def build_zip(target_path):
    os.makedirs(os.path.dirname(target_path), exist_ok=True)
    temp_path = target_path + ".tmp"
    with zipfile.ZipFile(temp_path, "w", zipfile.ZIP_DEFLATED) as z:
        for f in INCLUDE_FILES:
            full = os.path.join(ROOT, f)
            if os.path.exists(full):
                z.write(full, f)

        for d in INCLUDE_DIRS:
            dir_full = os.path.join(ROOT, d)
            if not os.path.exists(dir_full):
                continue
            for root, dirs, files in os.walk(dir_full):
                dirs[:] = [sub for sub in dirs if sub not in EXCLUDE_DIRS]
                for file in files:
                    ext = os.path.splitext(file)[1].lower()
                    if ext in EXCLUDE_EXTS:
                        continue
                    file_path = os.path.join(root, file)
                    rel_path = os.path.relpath(file_path, ROOT).replace("\\", "/")
                    if rel_path.startswith("data/") and ext in {".json", ".txt", ".db", ".db-shm", ".db-wal", ".sqlite", ".sqlite3", ".db-journal"}:
                        continue
                    z.write(file_path, rel_path)

    shutil.move(temp_path, target_path)
    size_mb = os.path.getsize(target_path) / (1024 * 1024)
    print(f"Built {target_path} ({size_mb:.2f} MB)")

if __name__ == "__main__":
    build_zip(os.path.join(ROOT, "public", "vps_update.zip"))
    build_zip(os.path.join(ROOT, "deploy", "vps_update.zip"))
