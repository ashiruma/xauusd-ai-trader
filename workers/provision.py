from __future__ import annotations

import argparse
import getpass
import os
import re
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

from workers.credential_store import delete_password, store_password
from workers.paths import worker_dir, worker_home
from workers.registry import add_profile, load_profiles, remove_profile, update_profile


def _safe_reference(value: str, label: str) -> str:
    cleaned = value.strip()
    if not cleaned or len(cleaned) > 160 or any(ord(ch) < 32 for ch in cleaned):
        raise ValueError(f"{label} must be a short non-empty reference")
    return cleaned


def add_worker(args: argparse.Namespace) -> None:
    if sys.platform != "win32":
        raise RuntimeError("Run provisioning locally on the Windows VPS")
    if not re.fullmatch(r"\d{5,12}", args.account_login.strip()):
        raise ValueError("MT5 account login must contain 5 to 12 digits")
    server = _safe_reference(args.server, "MT5 server")
    member_ref = _safe_reference(args.member_ref, "Member reference")
    broker_approval = _safe_reference(args.broker_approval_reference, "Broker approval reference")
    member_consent = _safe_reference(args.member_consent_reference, "Member consent reference")
    terminal_path = Path(args.terminal_path).expanduser().resolve()
    if not terminal_path.is_file() or terminal_path.name.casefold() not in ("terminal64.exe", "terminal.exe"):
        raise ValueError("Choose a valid terminal64.exe or terminal.exe path")

    worker_id = uuid.uuid4().hex
    password = getpass.getpass("MT5 trading password (input is hidden): ")
    if not password:
        raise ValueError("Broker password cannot be empty")
    confirm = getpass.getpass("Confirm MT5 trading password: ")
    if password != confirm:
        raise ValueError("Passwords did not match")

    profile = {
        "worker_id": worker_id,
        "member_ref": member_ref,
        "account_login": args.account_login.strip(),
        "server": server,
        "terminal_path": str(terminal_path),
        "expected_account_mode": args.account_mode,
        "broker_approval_reference": broker_approval,
        "member_consent_reference": member_consent,
        "enabled": False,
        "execution_enabled": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    store_password(worker_id, password)
    try:
        add_profile(profile)
    except Exception:
        delete_password(worker_id)
        raise
    worker_dir(worker_id).mkdir(parents=True, exist_ok=True)
    print(f"Provisioned monitor-only worker {worker_id} for MT5 account {profile['account_login']}.")
    print("Worker disabled; order execution disabled. No password was written to the registry or application database.")


def list_workers(_: argparse.Namespace) -> None:
    profiles = load_profiles()
    if not profiles:
        print("No member workers are provisioned.")
        return
    for profile in profiles:
        print(
            f"{profile.get('worker_id')}  member={profile.get('member_ref')}  "
            f"account={profile.get('account_login')}@{profile.get('server')}  "
            f"enabled={bool(profile.get('enabled'))}  execution={bool(profile.get('execution_enabled'))}"
        )


def set_worker_state(args: argparse.Namespace) -> None:
    profile = update_profile(args.worker_id, enabled=args.enabled)
    print(f"Worker {profile['worker_id']} enabled={profile['enabled']}; execution remains disabled.")


def delete_worker(args: argparse.Namespace) -> None:
    delete_password(args.worker_id)
    profile = remove_profile(args.worker_id)
    path = worker_dir(args.worker_id)
    if path.exists():
        profile["runtime_directory"] = str(path)
    print(f"Removed worker profile and its Windows Credential Manager entry: {args.worker_id}")
    print("Runtime logs and its SQLite journal were left on disk for audit; remove them only under your retention policy.")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Provision isolated, monitor-only MT5 workers on the VPS")
    commands = parser.add_subparsers(dest="command", required=True)

    add = commands.add_parser("add", help="Store one member login in Windows Credential Manager")
    add.add_argument("--member-ref", required=True, help="Internal member reference; no email required")
    add.add_argument("--account-login", required=True)
    add.add_argument("--server", required=True, help="Exact MT5 server name")
    add.add_argument("--terminal-path", required=True, help="Unique terminal64.exe path for this account")
    add.add_argument("--account-mode", choices=("DEMO", "REAL"), default="DEMO")
    add.add_argument("--broker-approval-reference", required=True, help="Reference to the written JustMarkets approval")
    add.add_argument("--member-consent-reference", required=True, help="Reference to the member's account-scoped consent")
    add.set_defaults(func=add_worker)

    commands.add_parser("list", help="List metadata without showing credentials").set_defaults(func=list_workers)
    enable = commands.add_parser("enable", help="Start this worker in monitor-only mode")
    enable.add_argument("worker_id")
    enable.set_defaults(func=lambda args: set_worker_state(argparse.Namespace(worker_id=args.worker_id, enabled=True)))
    disable = commands.add_parser("disable", help="Stop this worker")
    disable.add_argument("worker_id")
    disable.set_defaults(func=lambda args: set_worker_state(argparse.Namespace(worker_id=args.worker_id, enabled=False)))
    remove = commands.add_parser("remove", help="Remove a disabled worker profile and stored credential")
    remove.add_argument("worker_id")
    remove.set_defaults(func=delete_worker)
    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    try:
        worker_home().mkdir(parents=True, exist_ok=True)
        args.func(args)
        return 0
    except Exception as exc:
        print(f"Worker operation failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
