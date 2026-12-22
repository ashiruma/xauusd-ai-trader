"""Defensive security verification tests for Milestone M3 (Python/FastAPI remediation)."""

import csv
import gc
import hashlib
import io
import os
import stat
import subprocess
import threading
import zipfile
from datetime import datetime, timezone, timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient

from api import app as app_module
from config.settings import TradingMode, settings
from data.models import FusedSignal, MarketRegimeType, OrderSide, Position
from data.storage import DatabaseStorage
from scripts import pack_vps_update
from tests.conftest import PYTEST_INTERNAL_KEY
from voice import audio_mastering


@pytest.fixture
def internal_client() -> TestClient:
    return TestClient(app_module.app, headers={"x-velarion-key": PYTEST_INTERNAL_KEY})


@pytest.fixture
def public_client() -> TestClient:
    return TestClient(app_module.app, headers={})


def test_status_redacts_sensitive_account_and_positions_when_unauthenticated(monkeypatch):
    monkeypatch.setenv("VELARION_INTERNAL_API_KEY", "m3-status-secret")
    monkeypatch.delenv("VELARION_ALLOW_UNAUTHENTICATED_LOCAL", raising=False)

    mock_adapter = MagicMock()
    mock_adapter.is_connected.return_value = True
    mock_adapter.get_account_info.return_value = {
        "login": 88776655,
        "server": "JustMarkets-Live3",
        "company": "Just Global Markets Ltd.",
        "balance": 12500.50,
        "equity": 12640.75,
        "margin_free": 11900.00,
    }
    mock_pos = Position(
        ticket=771122,
        symbol="XAUUSD.m",
        side=OrderSide.BUY,
        lots=0.25,
        entry_price=2650.0,
        current_price=2655.0,
        stop_loss=2640.0,
        take_profit=2675.0,
        floating_pnl=125.0,
        open_time=datetime.now(timezone.utc),
        magic_number=100101,
    )
    mock_adapter.get_open_positions.return_value = [mock_pos]

    monkeypatch.setattr(app_module.coordinator, "mt5_adapter", mock_adapter)
    monkeypatch.setattr(app_module.coordinator, "execution_adapter", mock_adapter)
    monkeypatch.setattr(app_module.coordinator, "get_active_adapter", lambda: mock_adapter)
    monkeypatch.setattr(app_module.coordinator, "yesterday_closing_balance", 12000.0)
    monkeypatch.setattr(app_module.coordinator, "actual_today_pnl", 500.5)

    bare = TestClient(app_module.app, headers={})
    pub_res = bare.get("/api/status")
    assert pub_res.status_code == 200
    pub = pub_res.json()
    assert pub["connected"] is True
    assert pub["broker_connected"] is True
    assert pub["account"] == {"connected": True}
    for secret_field in ("login", "server", "balance", "equity", "margin_free", "company"):
        assert secret_field not in pub["account"]
    assert pub["open_positions"] == []
    assert pub["yesterday_closing_balance"] is None
    assert pub["actual_today_pnl"] is None
    assert "risk_policy" not in pub

    authed_res = bare.get("/api/status", headers={"x-velarion-key": "m3-status-secret"})
    assert authed_res.status_code == 200
    priv = authed_res.json()
    assert priv["account"]["login"] == 88776655
    assert priv["account"]["balance"] == 12500.50
    assert priv["account"]["equity"] == 12640.75
    assert len(priv["open_positions"]) == 1
    assert priv["open_positions"][0]["ticket"] == 771122
    assert "risk_policy" in priv


def test_signals_latest_redacts_risk_preview_when_unauthenticated(monkeypatch):
    monkeypatch.setenv("VELARION_INTERNAL_API_KEY", "m3-signals-secret")
    monkeypatch.delenv("VELARION_ALLOW_UNAUTHENTICATED_LOCAL", raising=False)

    now = datetime.now(timezone.utc)
    fake_signal = FusedSignal(
        signal_id="SIG_M3_REDACT",
        timestamp=now,
        symbol="XAUUSD",
        side=OrderSide.BUY,
        entry=2650.0,
        stop_loss=2645.0,
        take_profit=2660.0,
        risk_reward=2.0,
        confidence=0.85,
        strategy_id="XAU_TREND_PULLBACK",
        market_regime=MarketRegimeType.TREND_UP,
        reasons=["Test setup"],
        expiry=now + timedelta(minutes=15),
        is_valid=True,
    )
    mock_adapter = MagicMock()
    mock_adapter.is_connected.return_value = True
    mock_adapter.get_account_info.return_value = {"equity": 5000.0, "balance": 5000.0}

    monkeypatch.setattr(app_module.coordinator, "latest_fused_signal", fake_signal)
    monkeypatch.setattr(app_module.coordinator, "get_active_adapter", lambda: mock_adapter)

    bare = TestClient(app_module.app, headers={})
    pub_res = bare.get("/api/signals/latest")
    assert pub_res.status_code == 200
    assert pub_res.json()["risk_preview"] is None

    auth_res = bare.get("/api/signals/latest", headers={"x-velarion-key": "m3-signals-secret"})
    assert auth_res.status_code == 200
    preview = auth_res.json()["risk_preview"]
    assert isinstance(preview, dict)
    assert preview["lot_size"] > 0
    assert "risk_pct_of_equity" in preview


def _build_in_memory_zip_with_symlink() -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        info = zipfile.ZipInfo("safe_link.txt")
        info.create_system = 3  # Unix permissions
        info.external_attr = (stat.S_IFLNK | 0o777) << 16
        z.writestr(info, "/etc/passwd")
    return buf.getvalue()


def test_apply_update_enforces_checksum_host_allowlist_and_symlink_rejection(
    internal_client: TestClient, monkeypatch
):
    archive_bytes = _build_in_memory_zip_with_symlink()
    valid_sha = hashlib.sha256(archive_bytes).hexdigest()

    class _FakeResp:
        def __init__(self, payload: bytes, headers: dict):
            self._payload = payload
            self.headers = headers

        def read(self):
            return self._payload

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    # 1. Non-allowlisted update host is rejected before network fetch
    monkeypatch.setenv("VELARION_UPDATE_URL", "https://untrusted.example/update.zip")
    with patch("urllib.request.urlopen") as mock_urlopen:
        res = internal_client.post("/api/admin/apply-update")
        assert res.status_code == 400
        assert "allowlisted" in res.json()["detail"].lower()
        mock_urlopen.assert_not_called()

    # 2. Non-HTTPS update URL is rejected before network fetch
    monkeypatch.setenv("VELARION_UPDATE_URL", "http://www.velarion.co.ke/api/admin/vps-update")
    with patch("urllib.request.urlopen") as mock_urlopen:
        res = internal_client.post("/api/admin/apply-update")
        assert res.status_code == 400
        mock_urlopen.assert_not_called()

    # Reset to default allowlisted HTTPS URL
    monkeypatch.setenv("VELARION_UPDATE_URL", "https://www.velarion.co.ke/api/admin/vps-update")

    # 3. Missing X-Velarion-Archive-Sha256 header fails closed (400)
    with patch("urllib.request.urlopen", return_value=_FakeResp(archive_bytes, {})):
        res = internal_client.post("/api/admin/apply-update")
        assert res.status_code == 400
        assert "checksum" in res.json()["detail"].lower()

    # 4. Malformed X-Velarion-Archive-Sha256 header fails closed (400)
    with patch(
        "urllib.request.urlopen",
        return_value=_FakeResp(archive_bytes, {"X-Velarion-Archive-Sha256": "invalid-short-sha"}),
    ):
        res = internal_client.post("/api/admin/apply-update")
        assert res.status_code == 400

    # 5. Mismatched SHA-256 fails closed (400)
    wrong_sha = "0" * 64
    with patch(
        "urllib.request.urlopen",
        return_value=_FakeResp(archive_bytes, {"X-Velarion-Archive-Sha256": wrong_sha}),
    ):
        res = internal_client.post("/api/admin/apply-update")
        assert res.status_code == 400
        assert "mismatch" in res.json()["detail"].lower()

    # 6. Valid SHA-256 but symlink member in zip is rejected (400) and leaves no residual file
    with patch(
        "urllib.request.urlopen",
        return_value=_FakeResp(archive_bytes, {"X-Velarion-Archive-Sha256": valid_sha}),
    ):
        res = internal_client.post("/api/admin/apply-update")
        assert res.status_code == 400
        assert "symlink" in res.json()["detail"].lower()

    repo_root = Path(__file__).resolve().parent.parent
    assert not (repo_root / "vps_update_remote.zip").exists()
    assert not list(repo_root.glob("vps_update_*.zip"))


def test_secret_separation_rejects_admin_master_secret_in_production_and_live(monkeypatch):
    monkeypatch.delenv("VELARION_INTERNAL_API_KEY", raising=False)
    monkeypatch.delenv("TRADING_API_KEY", raising=False)
    monkeypatch.delenv("VELARION_ALLOW_UNAUTHENTICATED_LOCAL", raising=False)
    monkeypatch.setenv("ADMIN_MASTER_SECRET", "admin-cookie-secret-only")

    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "environment", "production")
    assert app_module._configured_internal_key() is None

    bare = TestClient(app_module.app, headers={"x-velarion-key": "admin-cookie-secret-only"})
    assert bare.post("/api/risk/emergency-stop", json={"enabled": True}).status_code == 401

    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "environment", "development")
    monkeypatch.setenv("TRADING_MODE", "LIVE")
    monkeypatch.setattr(settings, "trading_mode", TradingMode.LIVE)
    assert app_module._configured_internal_key() is None
    assert bare.get("/api/positions").status_code == 401


def test_cors_hardening_and_query_bounds(internal_client: TestClient, monkeypatch):
    # Verify CORSMiddleware has explicit allow_headers (no wildcard '*')
    cors_mw = [m for m in app_module.app.user_middleware if m.cls is CORSMiddleware]
    assert cors_mw, "CORSMiddleware must be registered"
    allow_headers = cors_mw[0].kwargs.get("allow_headers", [])
    assert "*" not in allow_headers
    assert "X-Velarion-Key" in allow_headers

    # Production/LIVE default CORS origins exclude localhost
    monkeypatch.delenv("VELARION_CORS_ORIGINS", raising=False)
    monkeypatch.setenv("VELARION_ENV", "production")
    prod_origins = app_module._resolve_cors_origins()
    assert "http://localhost:3000" not in prod_origins
    assert "https://www.velarion.co.ke" in prod_origins

    # Query and Pydantic body bounds return 422
    assert internal_client.get("/api/candles/history?count=999999").status_code == 422
    assert internal_client.get("/api/trades/history?days=99999").status_code == 422
    assert internal_client.get("/api/trades/history?limit=99999").status_code == 422
    assert internal_client.get("/api/journal?limit=99999").status_code == 422
    assert internal_client.get("/api/terminal/snapshot?days=99999").status_code == 422
    assert internal_client.post("/api/trading/backtest", json={"days": 99999}).status_code == 422


def test_client_daily_report_validates_date_and_neutralizes_csv_formulas(
    internal_client: TestClient, monkeypatch
):
    assert internal_client.get("/api/reports/client-daily?format=json").status_code == 200
    assert internal_client.get("/api/reports/client-daily?date=&format=csv").status_code == 200
    assert internal_client.get("/api/reports/client-daily?date=not-a-date").status_code == 400
    assert internal_client.get("/api/reports/client-daily?date=2026-02-30").status_code == 400
    assert internal_client.get("/api/reports/client-daily?date=2026-13-45").status_code == 400
    assert internal_client.get("/api/reports/client-daily?date=2026-10-05;evil").status_code == 400

    synthetic_trades = [
        {
            "trade_id": "TRD_CSV_SAFE_1",
            "ticket": 1001,
            "symbol": "=SUM(1,1)",
            "side": "BUY",
            "lots": 0.01,
            "entry_price": 2650.0,
            "exit_price": 2645.0,
            "pnl": -5.0,
            "return_pct": -1.0,
            "entry_time": "2026-10-05T08:00:00+00:00",
            "exit_time": "2026-10-05T08:15:00+00:00",
            "exit_reason": "+cmd|test",
            "strategy_id": "-1+1",
            "session": "@SUM(A1)",
        }
    ]
    monkeypatch.setattr(app_module.db, "get_trades_by_date", lambda target_date: synthetic_trades)

    res = internal_client.get("/api/reports/client-daily?date=2026-10-05&format=csv")
    assert res.status_code == 200
    assert 'filename="velarion_daily_report_2026-10-05.csv"' in res.headers.get("content-disposition", "")

    rows = list(csv.reader(io.StringIO(res.text)))
    assert len(rows) == 2
    data_row = rows[1]
    assert data_row[2].startswith("'=")
    assert data_row[9].startswith("'+")
    assert data_row[10].startswith("'-")
    assert data_row[11].startswith("'@")
    # Numeric Pips / PnL_USD remain unprefixed numeric strings
    assert data_row[8] == "-5.0"


def test_audio_mastering_has_zero_emojis_and_enforces_subprocess_timeout(tmp_path):
    source = Path(audio_mastering.__file__).read_text(encoding="utf-8")
    for ch in source:
        code = ord(ch)
        assert not (0x2600 <= code <= 0x27BF or 0x1F300 <= code <= 0x1FAFF), (
            f"Unexpected emoji character U+{code:04X} in voice/audio_mastering.py"
        )

    in_audio = tmp_path / "sample.mp3"
    in_audio.write_bytes(b"ID3test")
    out_audio = tmp_path / "sample_mastered.mp3"

    with patch("voice.audio_mastering.subprocess.run") as mock_run:
        mock_run.return_value = SimpleNamespace(returncode=0, stdout=b"", stderr=b"")
        result = audio_mastering.master_vocal_track(str(in_audio), str(out_audio))
        assert result == str(out_audio)
        assert mock_run.call_args.kwargs.get("timeout") == 30

    with patch(
        "voice.audio_mastering.subprocess.run",
        side_effect=subprocess.TimeoutExpired(cmd=["ffmpeg"], timeout=30),
    ):
        fallback = audio_mastering.master_vocal_track(str(in_audio), str(out_audio))
        assert fallback == str(in_audio)


def test_pack_vps_update_excludes_ui_build_scripts_and_sensitive_files(tmp_path):
    bundle_path = tmp_path / "test_vps_update.zip"
    pack_vps_update.build_zip(str(bundle_path))
    assert bundle_path.exists()

    with zipfile.ZipFile(bundle_path, "r") as z:
        names = z.namelist()

    script_entries = [n for n in names if n.startswith("scripts/")]
    assert "scripts/run_vps_uvicorn.py" in script_entries
    assert "scripts/broker_data_sync.py" in script_entries
    assert "scripts/build_velarion_ui.py" not in script_entries
    assert "scripts/pack_vps_update.py" not in script_entries
    assert not any(os.path.basename(n).startswith(".env") for n in names)
    assert not any(n.endswith((".db", ".db-wal", ".db-shm", ".log", ".pyc")) for n in names)
    assert not any(n.startswith("data/") and n.endswith(".json") for n in names)


def test_database_storage_releases_sqlite_handles_on_close_and_gc(tmp_path):
    db_file = tmp_path / "win_lock_test.db"
    storage = DatabaseStorage(db_path=str(db_file))

    def worker():
        with storage.get_connection() as conn:
            conn.execute("SELECT 1").fetchone()

    t = threading.Thread(target=worker)
    t.start()
    t.join()

    storage.close()
    os.remove(db_file)
    assert not db_file.exists()

    # Also verify GC/finalizer releases handles even if close() was omitted
    db_file_gc = tmp_path / "win_lock_gc_test.db"
    storage_gc = DatabaseStorage(db_path=str(db_file_gc))
    with storage_gc.get_connection() as conn:
        conn.execute("SELECT 1").fetchone()
    del storage_gc
    gc.collect()

    os.remove(db_file_gc)
    assert not db_file_gc.exists()
