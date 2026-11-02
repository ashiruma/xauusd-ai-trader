from __future__ import annotations

import sys


SERVICE_NAME = "Velarion.MT5.MemberWorker"


def _keyring():
    if sys.platform != "win32":
        raise RuntimeError("MT5 member credentials can only be stored on the Windows VPS")
    try:
        import keyring
    except ImportError as exc:
        raise RuntimeError("Install Python keyring before provisioning an MT5 worker") from exc
    backend = keyring.get_keyring()
    if backend.__class__.__name__ != "WinVaultKeyring":
        raise RuntimeError("Windows Credential Manager is unavailable; refusing an insecure credential backend")
    return keyring


def store_password(worker_id: str, password: str) -> None:
    if not password:
        raise ValueError("Broker password cannot be empty")
    _keyring().set_password(SERVICE_NAME, worker_id, password)


def read_password(worker_id: str) -> str:
    password = _keyring().get_password(SERVICE_NAME, worker_id)
    if not password:
        raise RuntimeError(f"No Windows Credential Manager entry exists for worker {worker_id}")
    return password


def delete_password(worker_id: str) -> None:
    keyring = _keyring()
    try:
        keyring.delete_password(SERVICE_NAME, worker_id)
    except keyring.errors.PasswordDeleteError:
        pass
