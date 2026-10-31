"""Regression tests for SEC-03: engine API must reject callers without the internal key."""

import pytest
from fastapi.testclient import TestClient

from api.app import app


@pytest.fixture
def anon():
    # Explicit empty headers -> no internal key attached.
    return TestClient(app, headers={})


@pytest.fixture
def forged():
    return TestClient(app, headers={"x-velarion-key": "forged-key"})


PROTECTED = [
    ("post", "/api/positions/close/123"),
    ("post", "/api/admin/toggle-mode"),
    ("post", "/api/admin/fleet/enroll"),
    ("delete", "/api/admin/users/1"),
    ("post", "/api/admin/users/1/status"),
    ("post", "/api/admin/users/bulk-kick-inactive"),
    ("get", "/api/admin/users"),
    ("post", "/api/live/start"),
    ("post", "/api/live/stop"),
    ("post", "/api/risk/emergency-stop"),
    ("post", "/api/risk/reset-baseline"),
    ("post", "/api/account/connect"),
    ("post", "/api/trading/tick"),
    ("get", "/api/auth/session?account_id=15295453"),
    ("get", "/api/users/me?account_id=15295453"),
    ("get", "/api/account/info"),
    ("get", "/api/live/status"),
    ("get", "/api/positions"),
]


@pytest.mark.parametrize("method,path", PROTECTED)
def test_protected_routes_reject_missing_key(anon, method, path):
    assert getattr(anon, method)(path).status_code == 401


@pytest.mark.parametrize("method,path", PROTECTED)
def test_protected_routes_reject_forged_key(forged, method, path):
    assert getattr(forged, method)(path).status_code == 401


def test_public_market_data_stays_public(anon):
    assert anon.get("/api/status").status_code == 200
    assert anon.get("/api/market/quote").status_code == 200


def test_gate_fails_closed_without_configured_key(anon, monkeypatch):
    monkeypatch.delenv("VELARION_INTERNAL_API_KEY", raising=False)
    monkeypatch.delenv("TRADING_API_KEY", raising=False)
    monkeypatch.delenv("VELARION_ALLOW_UNAUTHENTICATED_LOCAL", raising=False)
    assert anon.post("/api/positions/close/1").status_code == 401
    assert anon.post("/api/risk/emergency-stop", json={"enabled": True}).status_code == 401


def test_cors_does_not_allow_arbitrary_origin(anon):
    r = anon.get("/api/status", headers={"Origin": "https://attacker.example"})
    assert r.headers.get("access-control-allow-origin") not in ("*", "https://attacker.example")
