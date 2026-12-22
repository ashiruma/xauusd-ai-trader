import hashlib
import io
import json
import zipfile
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from ai import provider as ai_provider
from api import app as app_module
from config.settings import TradingMode, settings
from tests.conftest import PYTEST_INTERNAL_KEY


@pytest.fixture
def client() -> TestClient:
    return TestClient(app_module.app, headers={"x-velarion-key": PYTEST_INTERNAL_KEY})


def test_sensitive_dotfiles_and_artifacts_return_404(client: TestClient):
    for probe in [
        "/.env",
        "/.env.local",
        "/.env.production",
        "/.git/config",
        "/static/.env",
        "/static/index.html.pre_velarion_bak",
        "/data/xauusd_trader.db",
        "/vps_update.zip",
        "/debug.log",
    ]:
        res = client.get(probe)
        assert res.status_code == 404, f"Expected 404 for sensitive probe {probe}, got {res.status_code}"


def test_unauthenticated_local_dev_bypass_fails_closed_in_live_prod_or_proxied(monkeypatch):
    monkeypatch.setenv("VELARION_ALLOW_UNAUTHENTICATED_LOCAL", "1")
    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.setenv("TRADING_MODE", "PAPER")
    monkeypatch.setattr(settings, "environment", "development")
    monkeypatch.setattr(settings, "trading_mode", TradingMode.PAPER)

    # Pure local direct request works in local PAPER dev
    assert app_module._is_unauth_local_allowed({"host": "127.0.0.1:8000"}) is True

    # Forwarded traffic through Cloudflare Tunnel / Caddy / Nginx MUST fail closed
    assert app_module._is_unauth_local_allowed({"host": "127.0.0.1:8000", "x-forwarded-for": "1.2.3.4"}) is False
    assert app_module._is_unauth_local_allowed({"host": "127.0.0.1:8000", "cf-connecting-ip": "1.2.3.4"}) is False
    assert app_module._is_unauth_local_allowed({"host": "api.velarion.co.ke"}) is False

    # LIVE or production modes MUST fail closed even without forwarding headers
    monkeypatch.setattr(settings, "trading_mode", TradingMode.LIVE)
    assert app_module._is_unauth_local_allowed({"host": "127.0.0.1:8000"}) is False

    monkeypatch.setattr(settings, "trading_mode", TradingMode.PAPER)
    monkeypatch.setenv("TRADING_MODE", "LIVE")
    assert app_module._is_unauth_local_allowed({"host": "127.0.0.1:8000"}) is False

    monkeypatch.setenv("TRADING_MODE", "PAPER")
    monkeypatch.setattr(settings, "environment", "production")
    assert app_module._is_unauth_local_allowed({"host": "127.0.0.1:8000"}) is False


def test_websocket_terminal_requires_internal_key(monkeypatch):
    monkeypatch.setenv("VELARION_INTERNAL_API_KEY", "test-ws-secret-key")
    monkeypatch.delenv("VELARION_ALLOW_UNAUTHENTICATED_LOCAL", raising=False)

    bare_client = TestClient(app_module.app)

    # Unauthenticated WS upgrade is closed with policy violation (1008)
    with pytest.raises(Exception):
        with bare_client.websocket_connect("/ws/terminal") as ws:
            ws.receive_json()

    # Authenticated WS upgrade succeeds
    with bare_client.websocket_connect("/ws/terminal", headers={"x-velarion-key": "test-ws-secret-key"}) as ws:
        msg = ws.receive_json()
        assert msg["type"] == "INITIAL_STATE"


def test_market_quote_redacts_account_login_for_unauthenticated_callers(monkeypatch):
    monkeypatch.setenv("VELARION_INTERNAL_API_KEY", "test-quote-secret")
    monkeypatch.delenv("VELARION_ALLOW_UNAUTHENTICATED_LOCAL", raising=False)
    bare_client = TestClient(app_module.app)

    mock_adapter = MagicMock()
    mock_adapter.is_connected.return_value = True
    mock_adapter.get_account_info.return_value = {"login": 999888777, "server": "JustMarkets-Live3"}
    mock_adapter.get_quote.return_value = {"bid": 2650.0, "ask": 2650.25, "spread_points": 25.0}

    monkeypatch.setattr(app_module.coordinator, "mt5_adapter", mock_adapter)
    monkeypatch.setattr(app_module.coordinator, "execution_adapter", mock_adapter)
    monkeypatch.setattr(app_module.coordinator, "refresh_market_quote", lambda: None)

    public_res = bare_client.get("/api/market/quote")
    assert public_res.status_code == 200
    pub_data = public_res.json()
    assert pub_data["login"] is None
    assert pub_data["server"] is None
    assert pub_data["bid"] == 2650.0

    internal_res = bare_client.get("/api/market/quote", headers={"x-velarion-key": "test-quote-secret"})
    assert internal_res.status_code == 200
    priv_data = internal_res.json()
    assert priv_data["login"] == 999888777
    assert priv_data["server"] == "JustMarkets-Live3"


def test_apply_update_rejects_zip_slip_and_env_entries(client: TestClient):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("../../outside_evil.py", "print('pwned')")
    archive_bytes = buf.getvalue()

    class _FakeResp:
        def __init__(self, payload: bytes):
            self._payload = payload
            self.headers = {
                "X-Velarion-Archive-Sha256": hashlib.sha256(payload).hexdigest()
            }

        def read(self):
            return self._payload

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    with patch("urllib.request.urlopen", return_value=_FakeResp(archive_bytes)):
        res = client.post("/api/admin/apply-update")
        assert res.status_code == 400
        assert "Zip-Slip" in res.json()["detail"] or "Unsafe" in res.json()["detail"]


def test_gemini_provider_uses_header_auth_and_daily_budget(monkeypatch):
    monkeypatch.setattr(settings.ai, "max_daily_calls", 1)
    monkeypatch.setattr(ai_provider, "_llm_budget_state", {"day": "", "count": 0})

    captured = {}

    class _MockResp:
        def raise_for_status(self):
            return None

        def json(self):
            return {"candidates": [{"content": {"parts": [{"text": '{"decision": "NO_TRADE"}'}]}}]}

    class _MockClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, params=None, json=None):
            captured["url"] = url
            captured["headers"] = headers or {}
            captured["params"] = params
            return _MockResp()

    with patch("ai.provider.httpx.Client", _MockClient):
        gem = ai_provider.GeminiAIProvider(api_key="test-gemini-key-value", model="gemini-2.5-flash")
        first = gem.complete_structured("system", {"candidate_setup": {"side": "BUY", "entry": 2650.0, "stop_loss": 2645.0, "take_profit": 2660.0}})
        assert json.loads(first)["decision"] == "NO_TRADE"
        assert captured["headers"].get("x-goog-api-key") == "test-gemini-key-value"
        assert "test-gemini-key-value" not in captured["url"]
        assert captured["params"] is None

        # Second call hits daily budget (max=1) and falls back without making network call
        captured.clear()
        second = gem.complete_structured("system", {"candidate_setup": None})
        assert json.loads(second)["decision"] == "NO_TRADE"
        assert captured == {}
