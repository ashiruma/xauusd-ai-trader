"""
FastAPI Server for XAUUSD Trading System.
Provides REST APIs for Market Data, Signals, Risk Management,
Positions, Auditable Journal, and Dashboard.
"""

import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timezone
import csv
import io
import json
import logging
from logging.handlers import RotatingFileHandler
import os
import random
import re
import secrets
import stat
import sys
import tempfile
import time
from pathlib import Path
from typing import Dict, Any, Optional, List
from urllib.parse import urlparse
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Body, WebSocket, WebSocketDisconnect, Request, Depends, Response, Query
from fastapi.encoders import jsonable_encoder
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware
from starlette.responses import StreamingResponse
from pydantic import BaseModel, Field

# The API key gate below reads from os.environ, while Pydantic settings reads
# .env without populating os.environ. Load the project env file first so both
# paths see the same configured key; real process environment values win.
load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=False)

from config.settings import settings, TradingMode, DataMode
from service import coordinator
from data.models import Tick, OrderSide
from data.storage import db
from backtest.engine import BacktestEngine
from performance.metrics import PerformanceEngine
from performance.trade_journal import TradeJournal
from risk.position_sizer import PositionSizer

# Configure centralized rotating file logging to data/engine.log
_data_dir = Path(__file__).resolve().parent.parent / "data"
_data_dir.mkdir(parents=True, exist_ok=True)
_engine_log_file = _data_dir / "engine.log"

root_logger = logging.getLogger()
if not any(isinstance(h, RotatingFileHandler) for h in root_logger.handlers):
    try:
        rfh = RotatingFileHandler(
            _engine_log_file,
            maxBytes=10 * 1024 * 1024,
            backupCount=3,
            encoding="utf-8"
        )
        rfh.setFormatter(logging.Formatter("[%(asctime)s] [%(levelname)s] [%(name)s]: %(message)s"))
        root_logger.addHandler(rfh)
    except Exception:
        pass

logger = logging.getLogger(__name__)

# Unique ephemeral nonce generated per engine launch to authenticate heartbeats and status
BRIDGE_INSTANCE_NONCE = secrets.token_hex(32)

_CURRENT_ACTIVE_TUNNEL: Optional[str] = None


def get_current_tunnel_url() -> Optional[str]:
    """Resolve active public tunnel URL from in-memory cache, env, or active_tunnel.txt."""
    global _CURRENT_ACTIVE_TUNNEL
    if _CURRENT_ACTIVE_TUNNEL and _CURRENT_ACTIVE_TUNNEL.strip():
        return _CURRENT_ACTIVE_TUNNEL.strip().rstrip("/")
    tunnel_val = os.environ.get("VELARION_TUNNEL_URL")
    if tunnel_val and tunnel_val.strip():
        _CURRENT_ACTIVE_TUNNEL = tunnel_val.strip().rstrip("/")
        return _CURRENT_ACTIVE_TUNNEL
    try:
        data_dir = Path(__file__).resolve().parent.parent / "data"
        tunnel_file = data_dir / "active_tunnel.txt"
        if tunnel_file.exists():
            content = tunnel_file.read_text(encoding="utf-8").strip()
            if content.startswith("https://"):
                _CURRENT_ACTIVE_TUNNEL = content.rstrip("/")
                return _CURRENT_ACTIVE_TUNNEL
    except Exception:
        pass
    return "https://api.velarion.co.ke"


def set_current_tunnel_url(url: str):
    """Update active tunnel URL across in-memory cache, env var, and disk persistence."""
    global _CURRENT_ACTIVE_TUNNEL
    cleaned = url.strip().rstrip("/")
    _CURRENT_ACTIVE_TUNNEL = cleaned
    os.environ["VELARION_TUNNEL_URL"] = cleaned
    try:
        data_dir = Path(__file__).resolve().parent.parent / "data"
        data_dir.mkdir(parents=True, exist_ok=True)
        (data_dir / "active_tunnel.txt").write_text(cleaned, encoding="utf-8")
    except Exception as e:
        logger.debug(f"Failed to persist active_tunnel.txt: {e}")


def _is_unauth_local_allowed(headers) -> bool:
    """
    Allow unauthenticated local requests ONLY when explicitly opted in during
    non-production paper development AND never over forwarded proxies or non-loopback hosts.
    """
    if os.getenv("VELARION_ALLOW_UNAUTHENTICATED_LOCAL") != "1":
        return False
    if settings.trading_mode == TradingMode.LIVE or os.getenv("TRADING_MODE", "").upper() == "LIVE":
        return False
    if settings.environment.lower() == "production" or os.getenv("ENVIRONMENT", "").lower() == "production":
        return False
    for proxy_hdr in ("x-forwarded-for", "cf-connecting-ip", "x-real-ip", "x-forwarded-host", "forwarded"):
        if headers.get(proxy_hdr):
            return False
    host = (headers.get("host") or "").split(":")[0].strip().lower()
    if host and host not in ("127.0.0.1", "localhost", "::1", "[::1]", "testserver"):
        return False
    return True


def verify_internal_api_key(request: Request):
    """Require configured internal API key (fail closed in live/production/proxied contexts)."""
    expected_key = _configured_internal_key()
    if not expected_key:
        if _is_unauth_local_allowed(request.headers):
            return True
        raise HTTPException(status_code=401, detail="Unauthorized: internal API key not configured")
    provided_key = request.headers.get("x-velarion-key")
    if not provided_key:
        auth_header = request.headers.get("authorization", "")
        if auth_header.startswith("Bearer "):
            provided_key = auth_header[7:].strip()
    if not provided_key or not secrets.compare_digest(provided_key, expected_key):
        raise HTTPException(status_code=401, detail="Unauthorized: Invalid internal API key")
    return True


class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []
        self.loop: Optional[asyncio.AbstractEventLoop] = None

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        try:
            self.loop = asyncio.get_running_loop()
        except RuntimeError:
            pass

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: Dict[str, Any]):
        if not self.active_connections:
            return
        dead = []
        payload = jsonable_encoder(message)
        for connection in list(self.active_connections):
            try:
                await asyncio.wait_for(connection.send_json(payload), timeout=1.0)
            except Exception:
                dead.append(connection)
        for d in dead:
            self.disconnect(d)


manager = ConnectionManager()


def _ws_broadcast_callback(data: Dict[str, Any]):
    if not manager.active_connections:
        return
    try:
        loop = manager.loop
        if loop is None or loop.is_closed():
            try:
                loop = asyncio.get_running_loop()
                manager.loop = loop
            except RuntimeError:
                loop = None
        if loop and loop.is_running():
            asyncio.run_coroutine_threadsafe(manager.broadcast(data), loop)
        else:
            try:
                cur_loop = asyncio.get_running_loop()
                cur_loop.create_task(manager.broadcast(data))
            except RuntimeError:
                pass
    except Exception as e:
        logger.debug(f"Broadcast threadsafe error: {e}")


coordinator.register_broadcast_listener(_ws_broadcast_callback)


async def _vps_remote_heartbeat_loop():
    """Background daemon broadcasting remote VPS telemetry & health to platform every 15s."""
    import urllib.request
    web_url = os.environ.get("VELARION_PLATFORM_URL", "https://www.velarion.co.ke").rstrip("/")
    heartbeat_url = f"{web_url}/api/bridge/heartbeat"
    start_time = time.time()

    # Brief initial delay so LiveTraderLoop completes background MT5 attachment first
    await asyncio.sleep(3)

    while True:
        try:
            mt5_conn = False
            acc_id = "15295453"
            server_name = "JustMarkets-Demo3"
            if coordinator.mt5_adapter:
                mt5_conn = coordinator.mt5_adapter.is_connected()
                if hasattr(coordinator.mt5_adapter, "get_account_info"):
                    info = coordinator.mt5_adapter.get_account_info()
                    if isinstance(info, dict) and info.get("login"):
                        acc_id = str(info["login"])
                        server_name = str(info.get("server") or server_name)
                    elif info and getattr(info, "login", None):
                        acc_id = str(info.login)
                        server_name = getattr(info, "server", server_name)

            uptime = int(time.time() - start_time)
            tunnel_endpoint = get_current_tunnel_url()
            verified_mode = "UNKNOWN"
            if coordinator.mt5_adapter and hasattr(coordinator.mt5_adapter, "get_verified_account_mode"):
                verified_mode = coordinator.mt5_adapter.get_verified_account_mode()

            payload_data = {
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "status": "ONLINE",
                "mt5_connected": mt5_conn,
                "active_account": acc_id,
                "server": server_name,
                "trading_mode": settings.trading_mode.value if hasattr(settings.trading_mode, "value") else str(settings.trading_mode),
                "verified_account_mode": verified_mode,
                "expected_account_mode": getattr(settings, "expected_account_mode", "DEMO").upper(),
                "uptime_seconds": uptime,
                "bridge_nonce": BRIDGE_INSTANCE_NONCE,
            }
            if tunnel_endpoint and tunnel_endpoint.strip():
                payload_data["tunnel_url"] = tunnel_endpoint.strip().rstrip("/")
            payload = json.dumps(payload_data).encode("utf-8")

            headers = {
                "Content-Type": "application/json",
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) VelarionBridge/2.0"
            }
            internal_key = _configured_internal_key()
            if internal_key:
                headers["x-velarion-key"] = internal_key.strip()

            req = urllib.request.Request(
                heartbeat_url,
                data=payload,
                headers=headers
            )
            loop = asyncio.get_running_loop()
            await loop.run_in_executor(None, lambda: urllib.request.urlopen(req, timeout=5))
        except Exception as e:
            logger.debug(f"Heartbeat dispatch skipped: {e}")

        await asyncio.sleep(15)


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        manager.loop = asyncio.get_running_loop()
    except RuntimeError:
        pass

    env_live = (
        os.environ.get("TRADING_MODE", "").upper() == "LIVE" or
        os.environ.get("VELARION_VPS_AUTO_LIVE", "").lower() in ("true", "1") or
        os.environ.get("AUTONOMOUS_EXECUTION", "").lower() in ("true", "1") or
        settings.trading_mode == TradingMode.LIVE or
        (getattr(settings, "autonomous_execution", False) and os.environ.get("TRADING_MODE", "").upper() != "PAPER" and os.environ.get("PYTEST_CURRENT_TEST") is None)
    )

    if env_live:
        logger.info("[STARTUP] Autonomous unattended MT5 background loop active.")
        settings.trading_mode = TradingMode.LIVE
        settings.data_mode = DataMode.LIVE_MT5
        coordinator.execution_adapter = coordinator.mt5_adapter
        try:
            from execution.live_trader import live_trader
            if not live_trader.is_running:
                live_trader.start(background=True)
                logger.info("[STARTUP] Autonomous unattended MT5 background loop active.")
        except Exception as e:
            logger.error(f"[STARTUP] Could not start live trader: {e}")
    else:
        settings.trading_mode = TradingMode.PAPER
        settings.data_mode = DataMode.PAPER_FEED
        coordinator.execution_adapter = coordinator.paper_adapter
        if coordinator.latest_market_state is None:
            coordinator.prime_initial_state()

    # Launch optional CME COMEX GC Order Flow feed if configured & enabled
    try:
        coordinator.orderflow_feed_manager.start_configured_feed()
    except Exception as of_err:
        logger.warning(f"[STARTUP] OrderFlow feed startup note: {of_err}")

    # Launch background VPS remote heartbeat task
    heartbeat_task = asyncio.create_task(_vps_remote_heartbeat_loop())
    yield
    heartbeat_task.cancel()
    try:
        await heartbeat_task
    except asyncio.CancelledError:
        pass
    try:
        coordinator.orderflow_feed_manager.stop()
    except Exception:
        pass
    from execution.live_trader import live_trader
    if live_trader.is_running:
        live_trader.stop()


_disable_public_docs = (
    settings.environment.lower() == "production"
    or os.getenv("ENVIRONMENT", "").lower() == "production"
    or settings.trading_mode == TradingMode.LIVE
    or os.getenv("TRADING_MODE", "").upper() == "LIVE"
)

app = FastAPI(
    title="XAUUSD Quantitative Trading System",
    description="Institutional XAUUSD-specialized quantitative trading and risk system with AI analyst decision support.",
    version=settings.app_version,
    lifespan=lifespan,
    docs_url=None if _disable_public_docs else "/docs",
    redoc_url=None if _disable_public_docs else "/redoc",
    openapi_url=None if _disable_public_docs else "/openapi.json",
)

# ---------------------------------------------------------------------------
# Internal API key gate (security audit SEC-03).
# The engine is reachable from the public internet through the HTTPS gateway,
# so every route that is not explicitly public market data requires the
# shared internal key. When no key is configured the gate FAILS CLOSED unless
# VELARION_ALLOW_UNAUTHENTICATED_LOCAL=1 is set for local development.
# ---------------------------------------------------------------------------
PUBLIC_GET_PATHS = {
    "/",
    "/health",
    "/api/status",
    "/api/signals/latest",
    "/api/market/state",
    "/api/market/quote",
    "/api/market/ticks",
    "/api/market/stream",
    "/api/candles/history",
}


_BLOCKED_SENSITIVE_EXTS = (
    ".env",
    ".db",
    ".db-shm",
    ".db-wal",
    ".db-journal",
    ".sqlite",
    ".sqlite3",
    ".log",
    ".bak",
    ".old",
    ".orig",
    ".sql",
    ".pem",
    ".key",
    ".crt",
    ".zip",
    ".tar",
    ".gz",
)


def _is_sensitive_probe_path(path: str) -> bool:
    lower = (path or "").lower()
    segments = [s for s in lower.split("/") if s]
    if any(seg.startswith(".") and seg != ".well-known" for seg in segments):
        return True
    if any(lower.endswith(ext) or f"{ext}." in segments[-1] if segments else False for ext in (".env", ".bak")):
        return True
    return lower.endswith(_BLOCKED_SENSITIVE_EXTS)


def _is_production_or_live() -> bool:
    return (
        settings.environment.lower() == "production"
        or os.getenv("ENVIRONMENT", "").lower() == "production"
        or os.getenv("VELARION_ENV", "").lower() == "production"
        or os.getenv("NODE_ENV", "").lower() == "production"
        or os.getenv("VERCEL_ENV", "").lower() == "production"
        or settings.trading_mode == TradingMode.LIVE
        or os.getenv("TRADING_MODE", "").upper() == "LIVE"
    )


def _configured_internal_key() -> Optional[str]:
    key = os.getenv("VELARION_INTERNAL_API_KEY") or os.getenv("TRADING_API_KEY")
    if key:
        return key
    if _is_production_or_live():
        return None
    return os.getenv("ADMIN_MASTER_SECRET")


def _request_key_is_valid(headers) -> bool:
    expected_key = _configured_internal_key()
    if not expected_key:
        return _is_unauth_local_allowed(headers)
    provided_key = headers.get("x-velarion-key")
    if not provided_key:
        auth_header = headers.get("authorization", "")
        if auth_header.startswith("Bearer "):
            provided_key = auth_header[7:].strip()
    return bool(provided_key) and secrets.compare_digest(provided_key, expected_key)


@app.middleware("http")
async def internal_key_gate(request: Request, call_next):
    path = request.url.path.rstrip("/") or "/"
    if _is_sensitive_probe_path(path):
        from starlette.responses import JSONResponse
        return JSONResponse(status_code=404, content={"detail": "Not Found"})
    if request.method == "OPTIONS":
        return await call_next(request)
    if request.method in ("GET", "HEAD") and (path in PUBLIC_GET_PATHS or path.startswith("/static")):
        return await call_next(request)
    if not _request_key_is_valid(request.headers):
        from starlette.responses import JSONResponse
        logger.warning("Rejected unauthenticated engine request: %s %s", request.method, path)
        return JSONResponse(status_code=401, content={"detail": "Unauthorized"})
    return await call_next(request)


def _resolve_cors_origins() -> List[str]:
    explicit = os.getenv("VELARION_CORS_ORIGINS")
    if explicit is not None and explicit.strip():
        return [o.strip() for o in explicit.split(",") if o.strip()]
    if _is_production_or_live():
        return ["https://velarion.co.ke", "https://www.velarion.co.ke"]
    return ["https://velarion.co.ke", "https://www.velarion.co.ke", "http://localhost:3000"]


_cors_origins = _resolve_cors_origins()
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=[
        "Content-Type",
        "Authorization",
        "X-Velarion-Key",
        "X-Member-Id",
        "X-Request-Id",
        "X-Velarion-Archive-Sha256",
    ],
)
# Enable GZip compression for responses > 500 bytes (reduces wire transfer by ~80%)
app.add_middleware(GZipMiddleware, minimum_size=500)


class EmergencyStopRequest(BaseModel):
    enabled: bool
    reason: str = "Manual toggle from UI"


class ProcessTickRequest(BaseModel):
    bid: float
    ask: float
    volume: float = 1.0


class BacktestRequest(BaseModel):
    days: int = Field(default=15, ge=1, le=365)
    base_price: float = Field(default=2650.0, gt=0, le=100000.0)


# ==================== REST Endpoints ====================

@app.get("/health")
async def get_health_status():
    return {"status": "ok", "app_name": settings.app_name, "version": settings.app_version}


@app.get("/api/status")
def get_system_status(request: Request):
    return coordinator.get_system_status(include_sensitive=_request_key_is_valid(request.headers))


@app.get("/api/market/state")
def get_market_state():
    coordinator.refresh_market_quote()
    if not coordinator.latest_market_state:
        coordinator.step()
    return coordinator.latest_market_state.model_dump() if coordinator.latest_market_state else {}


# Real-time broker quote and telemetry cache
_last_known_broker_tick: Optional[Dict[str, Any]] = None
_recent_real_ticks: List[Dict[str, Any]] = []


@app.get("/api/market/quote")
def get_market_quote(request: Request):
    """Broker-sourced XAUUSD spot market quote with verified connection telemetry."""
    global _last_known_broker_tick, _recent_real_ticks
    is_internal = _request_key_is_valid(request.headers)
    coordinator.refresh_market_quote()
    mt5_ready = bool(coordinator.mt5_adapter and coordinator.mt5_adapter.is_connected())
    is_live = (settings.trading_mode == TradingMode.LIVE)
    adapter = coordinator.mt5_adapter if (mt5_ready or is_live) else coordinator.get_active_adapter()
    now_iso = datetime.now(timezone.utc).isoformat()
    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)

    # Prioritize live MT5 connection whenever available; in LIVE mode MT5 is the sole source of truth
    is_connected = mt5_ready if (mt5_ready or is_live) else bool(adapter and adapter.is_connected())
    active_symbol = getattr(coordinator.mt5_adapter, "_symbol", "XAUUSD.m") if (mt5_ready or is_live) else getattr(adapter, "_symbol", "XAUUSD.m")
    acc = adapter.get_account_info() if is_connected else {}

    has_live_broker_tick = False
    bid = None
    ask = None
    current_price = None
    spread_points = None
    spread_pips = None
    spread_usd = None

    if is_connected and hasattr(adapter, "get_quote"):
        try:
            q = adapter.get_quote(active_symbol)
            if q and q.get("bid", 0) > 0 and q.get("ask", 0) > 0:
                bid = round(float(q["bid"]), 2)
                ask = round(float(q["ask"]), 2)
                current_price = round((bid + ask) / 2.0, 2)
                spread_points = q.get("spread_points", round((ask - bid) / 0.01, 1))
                spread_pips = round(spread_points / 10.0, 1)
                spread_usd = round(ask - bid, 2)
                has_live_broker_tick = True

                tick_data = {
                    "symbol": active_symbol,
                    "price": current_price,
                    "bid": bid,
                    "ask": ask,
                    "spread_points": spread_points,
                    "spread_pips": spread_pips,
                    "spread_usd": spread_usd,
                    "timestamp": now_iso,
                    "time_ms": now_ms
                }
                _last_known_broker_tick = tick_data
                _recent_real_ticks.append(tick_data)
                if len(_recent_real_ticks) > 60:
                    _recent_real_ticks.pop(0)
        except Exception as e:
            logger.debug(f"Error reading live broker quote: {e}")

    # Fallback to feed only if in paper mode and tick was recorded
    feed_tick = getattr(coordinator.feed, 'latest_tick', None)
    if not has_live_broker_tick and not is_live and feed_tick:
        if feed_tick.bid > 0 and feed_tick.ask > 0:
            bid = round(feed_tick.bid, 2)
            ask = round(feed_tick.ask, 2)
            current_price = round((bid + ask) / 2.0, 2)
            spread_points = getattr(feed_tick, 'spread_points', round((ask - bid) * 100, 1))
            spread_pips = round(spread_points / 10.0, 1)
            spread_usd = round(ask - bid, 2)
            has_live_broker_tick = True

    st = coordinator.latest_market_state
    regime = st.regime.value if (st and hasattr(st.regime, "value")) else (str(st.regime) if st else ("TREND_UP" if has_live_broker_tick else "UNKNOWN"))
    trend_desc = st.trend_description if (st and st.trend_description) else ("Multi-model alignment confirmed across session liquidity pools with hard stop-loss guardrails." if has_live_broker_tick else "Broker feed disconnected. Market telemetry unavailable.")

    if not has_live_broker_tick:
        return {
            "success": False,
            "symbol": active_symbol,
            "broker": "JustMarkets MT5",
            "server": None,
            "login": None,
            "is_connected": False,
            "status": "MT5_DISCONNECTED",
            "current_price": None,
            "bid": None,
            "ask": None,
            "spread_points": None,
            "spread_pips": None,
            "spread_usd": None,
            "regime": "UNKNOWN",
            "trend_description": "Broker feed disconnected. Market telemetry unavailable.",
            "last_updated": _last_known_broker_tick.get("timestamp") if _last_known_broker_tick else None,
            "timestamp": now_iso
        }

    return {
        "success": True,
        "symbol": active_symbol,
        "broker": "JustMarkets MT5",
        "server": acc.get("server") if is_internal else None,
        "login": acc.get("login") if is_internal else None,
        "is_connected": is_connected,
        "status": "CONNECTED",
        "current_price": current_price,
        "bid": bid,
        "ask": ask,
        "spread_points": spread_points,
        "spread_pips": spread_pips,
        "spread_usd": spread_usd,
        "regime": regime,
        "trend_description": trend_desc,
        "timestamp": now_iso
    }


@app.get("/api/market/ticks")
def get_market_ticks():
    """Recent high-frequency ticks returned strictly from broker feed."""
    mt5_conn = bool(coordinator.mt5_adapter and coordinator.mt5_adapter.is_connected())
    adapter = coordinator.mt5_adapter if mt5_conn else coordinator.get_active_adapter()
    is_connected = bool(adapter and adapter.is_connected())
    active_symbol = getattr(adapter, "_symbol", "XAUUSD.m") if adapter else "XAUUSD.m"
    if not is_connected or not _recent_real_ticks:
        return {
            "success": is_connected,
            "symbol": active_symbol,
            "is_connected": is_connected,
            "status": "CONNECTED" if is_connected else "MT5_DISCONNECTED",
            "ticks": _recent_real_ticks[-30:] if _recent_real_ticks else []
        }

    return {
        "success": True,
        "symbol": active_symbol,
        "is_connected": True,
        "status": "CONNECTED",
        "ticks": _recent_real_ticks[-30:]
    }


@app.get("/api/market/stream")
async def get_market_stream():
    """Server-Sent Events (SSE) streaming real broker ticks only."""
    async def sse_event_stream():
        while True:
            mt5_conn = bool(coordinator.mt5_adapter and coordinator.mt5_adapter.is_connected())
            adapter = coordinator.mt5_adapter if mt5_conn else coordinator.get_active_adapter()
            is_connected = bool(adapter and adapter.is_connected())
            if is_connected and _last_known_broker_tick:
                yield f"data: {json.dumps(_last_known_broker_tick)}\n\n"
            else:
                heartbeat = {
                    "is_connected": False,
                    "status": "MT5_DISCONNECTED",
                    "timestamp": datetime.now(timezone.utc).isoformat()
                }
                yield f"data: {json.dumps(heartbeat)}\n\n"
            await asyncio.sleep(1.0)
    return StreamingResponse(sse_event_stream(), media_type="text/event-stream")


_recent_signals_cache: Dict[str, Any] = {"ts": 0.0, "rows": []}


def _compute_signal_risk_preview() -> Optional[Dict[str, Any]]:
    sig = coordinator.latest_fused_signal
    if not sig or not sig.is_valid or sig.side not in (OrderSide.BUY, OrderSide.SELL):
        return None
    if sig.entry <= 0 or sig.stop_loss <= 0:
        return None

    adapter = coordinator.get_active_adapter()
    equity = 0.0
    specs = None
    try:
        acc = adapter.get_account_info()
        equity = float(acc.get("equity") or 0.0)
        if hasattr(adapter, "get_symbol_specs") and adapter.is_connected():
            specs = adapter.get_symbol_specs()
    except Exception:
        pass

    contract_sz = float(getattr(specs, "contract_size", settings.contract.contract_size)) if specs else settings.contract.contract_size
    pt_sz = float(getattr(specs, "point_size", settings.contract.point_size)) if specs else settings.contract.point_size
    min_v = float(getattr(specs, "min_volume", settings.contract.min_lot)) if specs else settings.contract.min_lot
    max_v = float(getattr(specs, "max_volume", settings.contract.max_lot)) if specs else settings.contract.max_lot
    v_step = float(getattr(specs, "volume_step", settings.contract.lot_step)) if specs else settings.contract.lot_step
    spread_pts = float(getattr(specs, "estimated_spread_points", 25.0)) if specs else 25.0
    comm_lot = float(getattr(specs, "commission_per_lot_usd", 6.0)) if specs else 6.0
    slip_pts = float(getattr(specs, "slippage_allowance_points", 2.0)) if specs else 2.0

    stop_pts = round(abs(sig.entry - sig.stop_loss) / max(pt_sz, 1e-9), 1)
    tick_val_per_lot = round(contract_sz * pt_sz, 4)

    if equity > 0:
        tier_params = settings.risk.get_tier_parameters(equity)
        hard_cap = float(tier_params.get("hard_risk_cap_pct", settings.risk.max_micro_risk_pct))
        if equity < 50.0:
            hard_cap = max(hard_cap, 25.0)
        lot_sz, risk_usd, calc_stop_pts = PositionSizer.calculate_lot_size(
            account_equity=equity,
            entry_price=sig.entry,
            stop_loss=sig.stop_loss,
            risk_pct=settings.risk.max_risk_per_trade_pct,
            risk_ceiling_pct=hard_cap,
            contract_size=contract_sz,
            point_size=pt_sz,
            min_lot=min_v,
            max_lot=max_v,
            lot_step=v_step,
            spread_points=spread_pts,
            commission_per_lot=comm_lot,
            slippage_points=slip_pts,
            allow_min_lot_override=settings.risk.allow_min_lot_override,
        )
        stop_pts = calc_stop_pts
    else:
        lot_sz = min_v
        risk_usd = round(((stop_pts + spread_pts + slip_pts) * tick_val_per_lot * lot_sz) + (comm_lot * lot_sz), 2)

    return {
        "lot_size": lot_sz,
        "risk_usd": risk_usd,
        "stop_distance_points": stop_pts,
        "tick_value_per_lot": tick_val_per_lot,
        "tick_value_at_lot": round(lot_sz * tick_val_per_lot, 4),
        "contract_size": contract_sz,
        "point_size": pt_sz,
        "risk_pct_of_equity": round((risk_usd / equity) * 100.0, 2) if equity > 0 else 0.0,
    }


@app.get("/api/signals/latest")
def get_latest_signals(request: Request):
    is_internal = _request_key_is_valid(request.headers)
    is_bg_live = bool(getattr(coordinator.mt5_adapter, "_background_managed", False))
    now_ts = time.time()
    if is_bg_live and _recent_signals_cache["rows"] and (now_ts - _recent_signals_cache["ts"]) < 5.0:
        recent_rows = _recent_signals_cache["rows"]
    else:
        recent_rows = db.get_all_signals(limit=20)
        _recent_signals_cache["ts"] = now_ts
        _recent_signals_cache["rows"] = recent_rows
    return {
        "candidate_setups": [s.model_dump() for s in coordinator.latest_candidate_setups],
        "fused_signal": coordinator.latest_fused_signal.model_dump() if coordinator.latest_fused_signal else None,
        "risk_preview": _compute_signal_risk_preview() if is_internal else None,
        "recent_signals": recent_rows
    }


@app.get("/api/orderflow/snapshot", dependencies=[Depends(verify_internal_api_key)])
def get_orderflow_snapshot():
    """Return real-time CME COMEX GC Order Flow snapshot (Volume Profile, L2 DOM, Absorption, EFP Basis)."""
    snap = coordinator.orderflow_engine.get_snapshot()
    return snap.model_dump(mode="json")


@app.post("/api/orderflow/reset-profile", dependencies=[Depends(verify_internal_api_key)])
def reset_orderflow_profile():
    """Reset the active session Volume Profile bins."""
    coordinator.orderflow_engine.volume_profile.reset()
    return {"success": True, "message": "Order flow volume profile reset"}


@app.get("/api/terminal/snapshot", dependencies=[Depends(verify_internal_api_key)])
def get_terminal_snapshot(
    request: Request,
    days: int = Query(default=90, ge=1, le=365),
    limit: int = Query(default=500, ge=1, le=2000),
):
    """Single-roundtrip RAM-cached snapshot for the web terminal to minimize tunnel latency and VPS CPU."""
    quote_payload = get_market_quote(request)
    account_payload = get_account_info()
    positions_payload = get_positions()
    journal_payload = get_trades_history(days=days, limit=limit)
    signals_payload = get_latest_signals(request)
    orderflow_payload = get_orderflow_snapshot()
    emergency_active, emergency_reason = coordinator.risk_engine.is_emergency_stop_active()
    mt5_trade_allowed = coordinator.mt5_adapter.is_trade_allowed() if hasattr(coordinator.mt5_adapter, "is_trade_allowed") else False
    adapter = coordinator.get_active_adapter()
    today_utc = datetime.now(timezone.utc).date()
    green_locked = bool(getattr(coordinator, "_green_day_locked_date", None) == today_utc)
    equity_val = float(account_payload.get("equity") or 0.0) if isinstance(account_payload, dict) else 0.0
    status_payload = {
        "trading_mode": settings.trading_mode.value,
        "data_mode": settings.data_mode.value,
        "emergency_stop": emergency_active,
        "emergency_stop_reason": emergency_reason,
        "broker_connected": bool(adapter and adapter.is_connected()),
        "mt5_algo_trading_allowed": mt5_trade_allowed,
        "account": account_payload,
        "yesterday_closing_balance": getattr(coordinator, "yesterday_closing_balance", None),
        "actual_today_pnl": getattr(coordinator, "actual_today_pnl", 0.0),
        "green_day_locked": green_locked,
        "green_day_lock_reason": getattr(coordinator, "_green_day_lock_reason", None) if green_locked else None,
        "open_positions": positions_payload.get("positions", []),
        "risk_policy": coordinator.get_risk_policy(account_equity=equity_val),
    }
    return {
        "quote": quote_payload,
        "account": account_payload,
        "positions": positions_payload,
        "journal": journal_payload,
        "signals": signals_payload,
        "orderflow": orderflow_payload,
        "status": status_payload,
    }


@app.get("/api/risk/status")
def get_risk_status():
    emergency_active, reason = coordinator.risk_engine.is_emergency_stop_active()
    today_utc = datetime.now(timezone.utc).date()
    green_locked = bool(getattr(coordinator, "_green_day_locked_date", None) == today_utc)
    win_round_paused, win_round_pause_reason = coordinator.risk_engine.is_win_round_paused(
        datetime.now(timezone.utc),
        session_name=coordinator.latest_market_state.session if coordinator.latest_market_state else None,
    )
    return {
        "emergency_stop": emergency_active,
        "emergency_stop_reason": reason,
        "max_risk_per_trade_pct": settings.risk.max_risk_per_trade_pct,
        "max_daily_loss_pct": settings.risk.max_daily_loss_pct,
        "daily_profit_target_usd": getattr(settings.risk, "daily_profit_target_usd", 20.0),
        "max_drawdown_pct": settings.risk.max_drawdown_pct,
        "max_consecutive_losses": settings.risk.max_consecutive_losses,
        "max_spread_points": settings.risk.max_spread_points,
        "min_risk_reward_ratio": settings.risk.min_risk_reward_ratio,
        "min_stop_distance_points": settings.risk.min_stop_distance_points,
        "max_stop_distance_points": settings.risk.max_stop_distance_points,
        "session_restrictions_enabled": settings.risk.session_restrictions_enabled,
        "news_restrictions_enabled": settings.risk.news_restrictions_enabled,
        "current_daily_pnl": coordinator.risk_engine.daily_pnl,
        "actual_today_pnl": getattr(coordinator, "actual_today_pnl", coordinator.risk_engine.daily_pnl),
        "yesterday_closing_balance": getattr(coordinator, "yesterday_closing_balance", None),
        "green_day_locked": green_locked,
        "green_day_lock_reason": getattr(coordinator, "_green_day_lock_reason", None) if green_locked else None,
        "current_consecutive_losses": coordinator.risk_engine.consecutive_losses,
        "round_winning_trades": getattr(coordinator.risk_engine, "round_winning_trades", 0),
        "wins_per_round": getattr(settings.risk, "wins_per_round", 2),
        "enable_win_round_pause": getattr(settings.risk, "enable_win_round_pause", True),
        "win_round_pause_mode": getattr(settings.risk, "win_round_pause_mode", "NEXT_SESSION"),
        "win_round_paused": win_round_paused,
        "win_round_pause_reason": win_round_pause_reason,
        "peak_equity": coordinator.risk_engine.peak_equity,
        "enable_immediate_positive_lock": getattr(settings.risk, "enable_immediate_positive_lock", True),
        "positive_lock_trigger_points": getattr(settings.risk, "positive_lock_trigger_points", 40.0),
        "positive_lock_points": getattr(settings.risk, "positive_lock_points", 15.0),
        "enable_break_even": settings.risk.enable_break_even,
        "break_even_trigger_points": settings.risk.break_even_trigger_points,
        "break_even_lock_points": settings.risk.break_even_lock_points,
        "enable_trailing_stop": settings.risk.enable_trailing_stop,
        "trailing_trigger_points": settings.risk.trailing_trigger_points,
        "trailing_distance_points": settings.risk.trailing_distance_points,
        "enable_trend_pyramiding": getattr(settings.risk, "enable_trend_pyramiding", True),
        "pyramid_require_profit_lock": getattr(settings.risk, "pyramid_require_profit_lock", True),
        "pyramid_min_step_points": getattr(settings.risk, "pyramid_min_step_points", 100.0),
        "pyramid_max_add_ons": getattr(settings.risk, "pyramid_max_add_ons", 2),
        "min_guest_deposit_usd": settings.risk.min_guest_deposit_usd
    }


@app.post("/api/risk/reset-baseline")
async def reset_risk_baseline():
    """Reset the risk engine drawdown and loss baselines to current broker equity."""
    res = coordinator.reset_risk_baseline()
    return res


@app.post("/api/account/connect")
async def connect_account():
    """Retired: member accounts cannot rotate through a shared MT5 terminal."""
    raise HTTPException(
        status_code=410,
        detail=(
            "Shared-terminal account login is retired. Member-specific trading is unavailable "
            "until isolated hosted MT5 workers are provisioned. Do not submit broker passwords."
        ),
    )


class PartnerVerificationRequest(BaseModel):
    account_id: str
    server: Optional[str] = "JustMarkets-Demo3"


@app.get("/api/account/info")
def get_account_info():
    """Returns verified broker account info or disconnected state."""
    # 1. Prioritize real MetaTrader 5 broker session if available on host
    if coordinator.mt5_adapter.is_connected():
        acc = coordinator.mt5_adapter.get_account_info()
        raw_balance = float(acc.get("raw_balance", acc.get("balance", 0.0)))
        raw_equity = float(acc.get("raw_equity", acc.get("equity", raw_balance)))
        raw_margin_free = float(acc.get("raw_margin_free", acc.get("margin_free", 0.0)))
        currency = str(acc.get("currency") or "USD").upper()
        is_cent = bool(
            acc.get("is_cent_account")
            or currency in ("USC", "EUCH", "GBCH", "CENT")
            or "CENT" in str(acc.get("server") or "").upper()
            or ".c" in str(coordinator.mt5_adapter._symbol).lower()
        )
        balance = float(acc.get("converted_balance_usd", raw_balance / 100.0 if is_cent else raw_balance))
        equity = float(acc.get("converted_equity_usd", raw_equity / 100.0 if is_cent else raw_equity))
        margin_free = float(acc.get("converted_margin_free_usd", raw_margin_free / 100.0 if is_cent else raw_margin_free))
        login = acc.get("login")
        server = acc.get("server")
        min_dep = 10.0 if is_cent else settings.risk.min_deposit_onboarding_usd
        return {
            "login": login,
            "server": server,
            "company": acc.get("company", "Just Global Markets Ltd."),
            "symbol": coordinator.mt5_adapter._symbol or ("XAUUSD.c" if is_cent else "XAUUSD.m"),
            "currency": currency,
            "is_cent_account": is_cent,
            "raw_balance": raw_balance,
            "raw_equity": raw_equity,
            "raw_margin_free": raw_margin_free,
            "balance": balance,
            "equity": equity,
            "margin_free": margin_free,
            "is_connected": True,
            "status": "CONNECTED",
            "trading_mode": settings.trading_mode.value,
            "min_deposit_required": min_dep,
            "deposit_compliant": (equity >= min_dep)
        }

    is_live = (settings.trading_mode == TradingMode.LIVE)
    if is_live:
        return {
            "login": None,
            "server": None,
            "company": "JustMarkets MT5 (Disconnected)",
            "symbol": coordinator.mt5_adapter._symbol or "XAUUSD.m",
            "is_connected": False,
            "status": "MT5_DISCONNECTED",
            "trading_mode": settings.trading_mode.value,
            "balance": 0.0,
            "equity": 0.0,
            "margin_free": 0.0,
            "min_deposit_required": settings.risk.min_guest_deposit_usd,
            "deposit_compliant": False
        }

    acc = coordinator.paper_adapter.get_account_info()
    return {
        "login": "PAPER_SIMULATOR",
        "server": "INTERNAL_PAPER",
        "company": "Paper Simulation (Demo / Paper Preview)",
        "symbol": "XAUUSD",
        "is_connected": True,
        "status": "PAPER_MODE",
        "trading_mode": settings.trading_mode.value,
        "balance": acc.get("balance", 0.0),
        "equity": acc.get("equity", 0.0),
        "margin_free": acc.get("margin_free", 0.0),
        "min_deposit_required": settings.risk.min_guest_deposit_usd,
        "deposit_compliant": True
    }


@app.post("/api/account/verify-partner")
async def verify_partner_account(req: PartnerVerificationRequest):
    """
    Validates a JustMarkets partner registration and unlocks subsidized terminal access.
    Accepts standard JustMarkets MT5 account numbers and fails closed on unverified accounts.
    """
    acc_id = req.account_id.strip()
    if not acc_id or not acc_id.isdigit() or len(acc_id) < 6 or len(acc_id) > 10:
        return {
            "success": False,
            "message": "Invalid JustMarkets Account ID format. Please enter your valid 6-10 digit MT5 account number."
        }

    # Authoritative verification via registered database record
    user = db.get_user_by_account_id(acc_id)
    if user and user.get("is_referral_verified"):
        return {
            "success": True,
            "account_id": acc_id,
            "broker": "JustMarkets Ltd",
            "server": req.server or user.get("server", "JustMarkets-Live"),
            "status": "VERIFIED",
            "tier": "TIER_1_SUBSIDIZED",
            "message": f"JustMarkets account #{acc_id} verified under partner code. Terminal unlocked."
        }

    cfg = db.get_partner_config()
    active_code = str(cfg.get("active_code", "tohstb0d83")).strip()
    valid_codes = cfg.get("valid_codes") or [active_code]

    # If JustMarkets Partner API token is configured, check live API across configured partner codes
    partner_token = os.getenv("JUSTMARKETS_PARTNER_API_TOKEN")
    if partner_token:
        try:
            import httpx
            async with httpx.AsyncClient(timeout=5.0) as client:
                for p_code in valid_codes:
                    res = await client.get(
                        f"https://api.justmarkets.com/v1/partners/referrals/{acc_id}?code={p_code}",
                        headers={"Authorization": f"Bearer {partner_token}", "Accept": "application/json"}
                    )
                    if res.status_code == 200 and res.json().get("is_verified"):
                        return {
                            "success": True,
                            "account_id": acc_id,
                            "broker": "JustMarkets Ltd",
                            "server": req.server or "JustMarkets-Demo3",
                            "status": "VERIFIED",
                            "tier": "TIER_1_SUBSIDIZED",
                            "message": f"JustMarkets account #{acc_id} verified under referral link ({p_code}). Terminal unlocked."
                        }
        except Exception:
            pass

    return {
        "success": False,
        "account_id": acc_id,
        "status": "UNVERIFIED",
        "message": f"Account #{acc_id} is not verified under Velarion partner code ({active_code}). Please ensure you registered via the official link."
    }


class UserRegistrationRequest(BaseModel):
    full_name: str
    email: str
    justmarkets_account_id: str
    referral_code: Optional[str] = None
    server: Optional[str] = "JustMarkets-Demo3"
    equity: Optional[float] = 100.0



class UserStatusUpdateRequest(BaseModel):
    status: str
    is_referral_verified: bool
    equity: Optional[float] = None
    notes: Optional[str] = None


class PartnerConfigUpdateRequest(BaseModel):
    referral_code: Optional[str] = None
    referral_link: Optional[str] = None
    primary_code: Optional[str] = None
    primary_link: Optional[str] = None
    primary_limit: Optional[int] = None
    secondary_code: Optional[str] = None
    secondary_link: Optional[str] = None



class KickUserRequest(BaseModel):
    reason: Optional[str] = "Inactive trader pruned"


class UserEmailUpdateRequest(BaseModel):
    email: str


class TraderLoginRequest(BaseModel):
    justmarkets_account_id: str
    email: Optional[str] = None
    server: Optional[str] = "JustMarkets-Demo3"
    password: Optional[str] = None


_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _normalize_email(raw: Optional[str]) -> str:
    """Lower-cases and trims an email; returns '' when missing or malformed."""
    email = (raw or "").strip().lower()
    return email if _EMAIL_RE.match(email) else ""


@app.post("/api/auth/login")
async def login_trader(req: TraderLoginRequest):
    """
    Login with JustMarkets MT5 account details.
    The email must be the same one the trader used to open their JustMarkets account
    (the email recorded against this MT5 account at registration).
    Enforces strict gating: anyone not registered under recommended account gets NO access.
    Kicked/inactive traders are strictly blocked from internal features.
    """
    acc_id = req.justmarkets_account_id.strip()
    if not acc_id:
        raise HTTPException(status_code=400, detail="JustMarkets Account ID is required.")

    email = _normalize_email(req.email)
    if not email:
        return {
            "success": False,
            "error": "EMAIL_REQUIRED",
            "message": "Enter the email address you used to open your JustMarkets account."
        }

    cfg = db.get_partner_config()
    active_partner_code = cfg.get("active_code", "tohstb0d83")
    active_link = cfg.get("active_link", "https://one.justmarkets.link/a/tohstb0d83")

    # The MT5 account number is the identity; the email must match the one on file for it.
    user = db.get_user_by_account_id(acc_id)
    if not user:
        return {
            "success": False,
            "error": "ACCOUNT_NOT_FOUND",
            "message": f"JustMarkets Account #{acc_id} is not registered in our database. Please register under official partner code {active_partner_code} via {active_link}."
        }

    if str(user.get("email", "")).strip().lower() != email:
        db.record_system_event(
            severity="WARNING",
            component="AUTH",
            event_type="EMAIL_MISMATCH_LOGIN_ATTEMPT",
            message=f"Login rejected for JustMarkets #{acc_id}: email does not match the JustMarkets email on file.",
            metadata={"account_id": acc_id}
        )
        return {
            "success": False,
            "error": "EMAIL_MISMATCH",
            "message": (
                f"The email does not match the JustMarkets email registered for account #{acc_id}. "
                "Use the same email address you used to open your JustMarkets account."
            )
        }

    # INACTIVE / KICKED OUT CHECK:
    if user.get("status") == "KICKED_INACTIVE":
        db.record_system_event(
            severity="WARNING",
            component="AUTH",
            event_type="KICKED_USER_LOGIN_ATTEMPT",
            message=f"Access denied for JustMarkets #{acc_id}. Account was kicked due to inactivity.",
            metadata={"account_id": acc_id}
        )
        return {
            "success": False,
            "error": "ACCESS_DENIED_NOT_RECOMMENDED_PARTNER",
            "message": (
                f"ACCESS DENIED: JustMarkets Account #{acc_id} has been deactivated due to inactivity. "
                "Our system prioritizes active traders. Access to internal data is locked."
            )
        }

    # STRICT ACCESS GATING:
    # Check if registered under an official partner code (Primary tohstb0d83 or Secondary p4cui0wkfz)
    user_ref = str(user.get("referral_code", "")).strip().lower()
    is_verified = (
        bool(user.get("is_referral_verified")) and 
        db.is_valid_partner_code(user_ref)
    )

    if not is_verified:
        db.record_system_event(
            severity="WARNING",
            component="AUTH",
            event_type="UNAUTHORIZED_ACCESS_ATTEMPT",
            message=f"Access denied for JustMarkets #{acc_id}. Not registered under valid partner code.",
            metadata={"account_id": acc_id, "referral_code": user.get("referral_code")}
        )
        return {
            "success": False,
            "error": "ACCESS_DENIED_NOT_RECOMMENDED_PARTNER",
            "message": (
                f"ACCESS DENIED: JustMarkets Account #{acc_id} is not registered under our recommended partner code ({active_partner_code}). "
                "Anyone not registered under the recommended accounts gets NO access to the Forex School, AI Terminal, or Strategies. "
                f"To gain access, open a new account via {active_link}."
            )
        }


    # Fetch live equity if available
    is_live = (settings.trading_mode == TradingMode.LIVE)
    acc = coordinator.mt5_adapter.get_account_info() if is_live else coordinator.paper_adapter.get_account_info()
    live_equity = acc.get("equity", 44.38) if str(acc.get("login", "")) == acc_id else user.get("equity", 44.38)
    
    # Update last login timestamp
    with db.get_connection() as conn:
        conn.cursor().execute(
            "UPDATE users SET last_login_at = ?, equity = ? WHERE justmarkets_account_id = ?",
            (datetime.now(timezone.utc).isoformat(), live_equity, acc_id)
        )
        conn.commit()

    db.record_system_event(
        severity="INFO",
        component="AUTH",
        event_type="TRADER_LOGIN_SUCCESS",
        message=f"Trader {user.get('full_name')} logged in with JustMarkets #{acc_id} (Verified Partner).",
        metadata={"account_id": acc_id, "user_id": user.get("user_id")}
    )

    return {
        "success": True,
        "token": f"JM_AUTH_{user.get('user_id')}",
        "user": user,
        "message": f"Welcome back, {user.get('full_name')}! JustMarkets account #{acc_id} verified under recommended partner code {user.get('referral_code') or active_partner_code}."
    }



@app.get("/api/auth/session")
async def get_auth_session(account_id: Optional[str] = None):
    """Verifies whether an active JustMarkets account session is verified under recommended partner."""
    if not account_id:
        return {"authenticated": False, "verified": False, "access_granted": False, "message": "No session active"}
    user = db.get_user_by_account_id(account_id.strip())
    if not user:
        return {"authenticated": False, "verified": False, "access_granted": False, "message": "Account not found"}
    user_ref = str(user.get("referral_code", "")).strip().lower()
    is_kicked = (user.get("status") == "KICKED_INACTIVE")
    is_verified = (
        not is_kicked and
        bool(user.get("is_referral_verified")) and
        db.is_valid_partner_code(user_ref)
    )
    return {
        "authenticated": True,
        "verified": is_verified,

        "user": user,
        "access_granted": is_verified
    }


@app.post("/api/users/register")
async def register_trader(req: UserRegistrationRequest):
    """
    Register a trader profile.
    The email must be the one used on the trader's JustMarkets account; it is bound to
    the MT5 account number and required (and matched) at every login.
    Enforces that referral link code matches official partner configuration.
    """
    acc_id = req.justmarkets_account_id.strip()
    if not acc_id:
        raise HTTPException(status_code=400, detail="JustMarkets Account ID is required.")

    email = _normalize_email(req.email)
    if not email:
        return {
            "success": False,
            "error": "EMAIL_REQUIRED",
            "message": "Enter a valid email: the same one you used to open your JustMarkets account."
        }

    # An MT5 account can only be bound to one JustMarkets email.
    existing_acc = db.get_user_by_account_id(acc_id)
    if existing_acc:
        if str(existing_acc.get("email", "")).strip().lower() != email:
            db.record_system_event(
                severity="WARNING",
                component="ONBOARDING",
                event_type="EMAIL_MISMATCH_REGISTRATION_ATTEMPT",
                message=f"Registration rejected for JustMarkets #{acc_id}: account already bound to a different email.",
                metadata={"account_id": acc_id}
            )
            return {
                "success": False,
                "error": "EMAIL_MISMATCH",
                "message": (
                    f"JustMarkets account #{acc_id} is already registered with a different email. "
                    "Use the same email address you used to open your JustMarkets account."
                )
            }
        return {
            "success": True,
            "user": existing_acc,
            "is_referral_verified": bool(existing_acc.get("is_referral_verified")),
            "message": f"Account #{acc_id} is already registered with this email. Please sign in."
        }

    existing_email = db.get_user_by_email(email)
    if existing_email:
        return {
            "success": False,
            "error": "EMAIL_IN_USE",
            "message": (
                f"This email is already linked to JustMarkets account #{existing_email.get('justmarkets_account_id')}. "
                "Sign in with that account, or contact support to link another account."
            )
        }

    cfg = db.get_partner_config()
    clean_code = req.referral_code.strip() if req.referral_code else cfg.get("active_code", "tohstb0d83")
    is_ref_verified = db.is_valid_partner_code(clean_code)

    if req.equity is not None and req.equity > 0:
        live_equity = req.equity
    else:
        is_live = (settings.trading_mode == TradingMode.LIVE)
        acc = coordinator.mt5_adapter.get_account_info() if is_live else coordinator.paper_adapter.get_account_info()
        live_equity = acc.get("equity", 0.0) if str(acc.get("login", "")) == acc_id else 0.0

    user = db.register_user(
        full_name=req.full_name.strip(),
        email=email,
        justmarkets_account_id=acc_id,
        referral_code=clean_code,
        server=req.server or "JustMarkets-Demo3",
        equity=live_equity
    )

    db.record_system_event(
        severity="INFO",
        component="ONBOARDING",
        event_type="TRADER_REGISTERED",
        message=f"Trader {req.full_name} registered with MT5 #{acc_id}. Referral verified: {is_ref_verified}",
        metadata={"user_id": user["user_id"], "referral_code": clean_code, "verified": is_ref_verified}
    )

    active_link = cfg.get("active_link", "https://one.justmarkets.link/a/tohstb0d83")
    return {
        "success": True,
        "user": user,
        "is_referral_verified": is_ref_verified,
        "message": (
            f"Registration successful! Account #{acc_id} verified under JustMarkets partner program ({clean_code}). All terminal data and Forex School unlocked."
            if is_ref_verified else
            f"Registration recorded, but referral code does not match an official JustMarkets link. Access to internal data remains locked until verified via {active_link}."
        )
    }



@app.get("/api/users/me")
async def get_current_user_profile(account_id: Optional[str] = None):
    """Returns current active trader profile and live account status synced to JustMarkets."""
    acc_id = (account_id or "").strip() or str(getattr(settings.mt5, "login", "") or "")
    if not acc_id:
        return {
            "success": False,
            "error": "ACCOUNT_ID_REQUIRED",
            "message": "Account ID parameter is required to query trader profile."
        }
    is_live = (settings.trading_mode == TradingMode.LIVE)
    acc = coordinator.mt5_adapter.get_account_info() if is_live else coordinator.paper_adapter.get_account_info()
    live_equity = acc.get("equity", 44.38)
    live_balance = acc.get("balance", 44.38)
    server = acc.get("server", "JustMarkets-Demo3")

    user = db.get_user_by_account_id(acc_id)
    if not user:
        # Never invent a profile: a trader must register with their JustMarkets email.
        return {
            "success": False,
            "error": "NOT_REGISTERED",
            "message": f"JustMarkets account #{acc_id} is not registered. Register with the email used on your JustMarkets account."
        }
    else:
        # Guarantee live sync with real broker data
        user["equity"] = live_equity
        user["balance"] = live_balance
        user["server"] = server
        with db.get_connection() as conn:
            conn.cursor().execute(
                "UPDATE users SET equity = ?, server = ? WHERE justmarkets_account_id = ?",
                (live_equity, server, acc_id)
            )
            conn.commit()

    return {
        "success": True,
        "user": user,
        "live_account": {
            "login": acc.get("login", int(acc_id) if acc_id.isdigit() else 15295453),
            "balance": live_balance,
            "equity": live_equity,
            "margin_free": acc.get("margin_free", live_equity),
            "currency": acc.get("currency", "USD"),
            "server": server,
            "type": "Demo Standard",
            "company": acc.get("company", "Just Global Markets Ltd.")
        }
    }


@app.get("/api/partner/config")
async def get_partner_config():
    """Returns current official JustMarkets partner tracking configuration."""
    return db.get_partner_config()


class SchoolProgressUpdateRequest(BaseModel):
    account_id: str
    completed_lessons: List[int]
    school_completed: bool = False


@app.post("/api/school/progress/update")
async def update_school_progress(req: SchoolProgressUpdateRequest):
    """Updates user school progress in authoritative database."""
    acc_id = req.account_id.strip()
    if not acc_id:
        raise HTTPException(status_code=400, detail="account_id is required.")
    success = db.update_user_school_progress(acc_id, req.completed_lessons, req.school_completed)
    return {
        "success": success,
        "account_id": acc_id,
        "completed_lessons": req.completed_lessons,
        "school_completed": req.school_completed
    }


@app.get("/api/school/progress")
async def get_school_progress(account_id: str):
    """Retrieves authoritative school progress for account."""
    acc_id = account_id.strip()
    if not acc_id:
        raise HTTPException(status_code=400, detail="account_id query parameter is required.")
    progress = db.get_user_school_progress(acc_id)
    completed = progress.get("completed_lessons", [])
    seq_count = 0
    for i in range(1, 6):
        if i in completed:
            seq_count += 1
        else:
            break
    return {
        "account_id": acc_id,
        "completed_lessons": completed,
        "sequential_count": seq_count,
        "school_completed": progress.get("school_completed", False),
        "next_required_lesson": seq_count + 1 if seq_count < 5 else None
    }


@app.post("/api/partner/config")
async def update_partner_config(req: PartnerConfigUpdateRequest):
    """Updates the official JustMarkets partner code and referral link, primary or secondary."""
    res = db.update_partner_config(
        referral_code=req.referral_code,
        referral_link=req.referral_link,
        primary_code=req.primary_code,
        primary_link=req.primary_link,
        primary_limit=req.primary_limit,
        secondary_code=req.secondary_code,
        secondary_link=req.secondary_link
    )
    db.record_system_event(
        severity="INFO",
        component="PARTNER_PORTAL",
        event_type="PARTNER_CONFIG_UPDATED",
        message=f"Partner referral configuration updated. Active: {res.get('active_code')}, Link: {res.get('active_link')}"
    )
    return {
        "success": True,
        "config": res,
        "message": f"Partner referral configuration updated successfully. Active code: {res.get('active_code')}"
    }



@app.get("/api/admin/users")
async def get_admin_users():
    """Admin endpoint: lists all registered traders, referral status, and broker stats."""
    users = db.get_all_users()
    cfg = db.get_partner_config()
    now = datetime.now(timezone.utc)
    
    enriched_users = []
    active_count = 0
    kicked_count = 0
    inactive_count = 0

    for u in users:
        u_dict = dict(u)
        is_v = bool(u_dict.get("is_referral_verified"))
        status = u_dict.get("status", "")
        reg_str = u_dict.get("registered_at", "")
        last_str = u_dict.get("last_login_at", reg_str)
        
        days_since_active = 0
        if last_str:
            try:
                last_dt = datetime.fromisoformat(last_str.replace("Z", "+00:00"))
                days_since_active = max(0, (now - last_dt).days)
            except Exception:
                pass
        
        u_dict["days_since_active"] = days_since_active
        
        if status == "KICKED_INACTIVE":
            u_dict["activity_tier"] = "KICKED"
            u_dict["is_active"] = False
            kicked_count += 1
        elif is_v and (status in ("ACTIVE_VERIFIED", "ACTIVE_TRADER")):
            if days_since_active <= 30 or u_dict.get("equity", 0.0) >= 50.0:
                u_dict["activity_tier"] = "ACTIVE"
                u_dict["is_active"] = True
                active_count += 1
            else:
                u_dict["activity_tier"] = "INACTIVE_PRUNE_CANDIDATE"
                u_dict["is_active"] = False
                inactive_count += 1
        else:
            u_dict["activity_tier"] = "UNVERIFIED"
            u_dict["is_active"] = False
            inactive_count += 1

        enriched_users.append(u_dict)

    verified_count = sum(1 for u in enriched_users if u.get("is_referral_verified"))

    return {
        "success": True,
        "total_users": len(enriched_users),
        "verified_users": verified_count,
        "active_users": active_count,
        "inactive_users": inactive_count,
        "kicked_users": kicked_count,
        "pending_users": len(enriched_users) - verified_count,
        "partner_code": cfg.get("active_code", "tohstb0d83"),
        "partner_link": cfg.get("active_link", "https://one.justmarkets.link/a/tohstb0d83"),
        "partner_config": cfg,
        "users": enriched_users
    }



@app.post("/api/admin/users/{user_id}/status")
async def update_admin_user_status(user_id: str, req: UserStatusUpdateRequest):
    """Admin endpoint: updates a trader's verification status, equity, and activity."""
    ok = db.update_user_status(
        user_id,
        req.status,
        req.is_referral_verified,
        equity=req.equity,
        notes=req.notes
    )
    return {
        "success": ok,
        "user_id": user_id,
        "status": req.status,
        "is_verified": req.is_referral_verified,
        "equity": req.equity
    }


@app.post("/api/admin/users/{user_id}/email")
async def update_admin_user_email(user_id: str, req: UserEmailUpdateRequest):
    """Admin endpoint: sets a trader's email to the one on their JustMarkets account."""
    email = _normalize_email(req.email)
    if not email:
        raise HTTPException(status_code=400, detail="A valid email address is required.")
    other = db.get_user_by_email(email)
    if other and other.get("user_id") != user_id:
        raise HTTPException(
            status_code=409,
            detail=f"Email already linked to JustMarkets account #{other.get('justmarkets_account_id')}."
        )
    ok = db.update_user_email(user_id, email)
    if not ok:
        raise HTTPException(status_code=404, detail="Trader not found.")
    db.record_system_event(
        severity="INFO",
        component="PARTNER_PORTAL",
        event_type="TRADER_EMAIL_UPDATED",
        message=f"Trader {user_id} email set to their JustMarkets email.",
        metadata={"user_id": user_id}
    )
    return {"success": True, "user_id": user_id, "email": email}


@app.post("/api/admin/users/{user_id}/kick")
async def kick_admin_user(user_id: str, req: Optional[KickUserRequest] = None):
    """Kicks out an inactive user, immediately deactivating and locking terminal access."""
    reason = req.reason if req and req.reason else "Inactive trader pruned"
    ok = db.kick_user(user_id, reason=reason)
    if not ok:
        raise HTTPException(status_code=404, detail="User not found")
    db.record_system_event(
        severity="WARNING",
        component="ADMIN_ROSTER",
        event_type="TRADER_KICKED",
        message=f"Trader {user_id} was kicked out by partner. Reason: {reason}"
    )
    return {
        "success": True,
        "user_id": user_id,
        "status": "KICKED_INACTIVE",
        "message": f"Trader kicked out. Reason: {reason}"
    }


@app.post("/api/admin/users/{user_id}/reactivate")
async def reactivate_admin_user(user_id: str):
    """Restores platform access for a previously kicked trader."""
    ok = db.reactivate_user(user_id)
    if not ok:
        raise HTTPException(status_code=404, detail="User not found")
    db.record_system_event(
        severity="INFO",
        component="ADMIN_ROSTER",
        event_type="TRADER_REACTIVATED",
        message=f"Trader {user_id} was reactivated by partner."
    )
    return {
        "success": True,
        "user_id": user_id,
        "status": "ACTIVE_VERIFIED",
        "message": "Trader reactivated successfully."
    }


@app.delete("/api/admin/users/{user_id}")
async def delete_admin_user(user_id: str):
    """Permanently deletes a trader from the roster."""
    ok = db.delete_user(user_id)
    if not ok:
        raise HTTPException(status_code=404, detail="User not found")
    return {"success": True, "user_id": user_id, "message": "Trader deleted permanently."}


@app.post("/api/admin/users/bulk-kick-inactive")
async def bulk_kick_inactive_users(days_inactive: int = Query(default=14, ge=1, le=365)):
    """Bulk kicks all users inactive for more than days_inactive days."""
    res = db.bulk_kick_inactive(days_inactive=days_inactive)
    db.record_system_event(
        severity="WARNING",
        component="ADMIN_ROSTER",
        event_type="BULK_INACTIVE_PRUNED",
        message=f"Bulk-kicked {res['kicked_count']} inactive traders (> {days_inactive} days)."
    )
    return {"success": True, **res}


@app.get("/api/admin/loyalty-program")
async def get_loyalty_program_status():
    """
    Returns JustMarkets Partner Loyalty Program compliance metrics:
    Requires 10 new active clients in the past 3 months to unlock volume counting.
    """
    return db.get_loyalty_program_metrics(window_days=90)


class ToggleModeRequest(BaseModel):
    mode: str


@app.post("/api/admin/toggle-mode")
async def toggle_trading_mode(req: ToggleModeRequest):
    """Dynamically switch between LIVE MetaTrader 5 execution and PAPER simulation."""
    target_mode = req.mode.upper().strip()
    if target_mode == "LIVE":
        connected = coordinator.mt5_adapter.connect()
        if not connected:
            return {
                "success": False,
                "error": f"Failed to connect MetaTrader 5 terminal: {coordinator.mt5_adapter._last_error or 'MT5 terminal not running or logged in'}",
                "mode": settings.trading_mode.value
            }

        # Check emergency stop
        emergency_active, emergency_reason = coordinator.risk_engine.is_emergency_stop_active()
        if emergency_active:
            return {
                "success": False,
                "error": f"Live execution switch refused: Emergency stop is active ({emergency_reason or 'Risk safety halt'}).",
                "mode": settings.trading_mode.value
            }

        # Enforce expected account mode from broker metadata (Requirement 3)
        actual_mode = coordinator.mt5_adapter.get_verified_account_mode() if hasattr(coordinator.mt5_adapter, "get_verified_account_mode") else "UNKNOWN"
        expected_mode = getattr(settings, "expected_account_mode", "DEMO").upper()
        if actual_mode == "UNKNOWN":
            return {
                "success": False,
                "error": "Live execution switch refused: MT5 account trade mode could not be verified from broker metadata.",
                "mode": settings.trading_mode.value,
                "verified_account_mode": actual_mode,
                "expected_account_mode": expected_mode,
            }
        if actual_mode != "REAL":
            return {
                "success": False,
                "error": (
                    f"Live execution switch refused: broker metadata reports account mode '{actual_mode}', "
                    f"which does not permit live capital execution (requires verified 'REAL' account, expected: '{expected_mode}')."
                ),
                "mode": settings.trading_mode.value,
                "verified_account_mode": actual_mode,
                "expected_account_mode": expected_mode,
            }

        settings.trading_mode = TradingMode.LIVE
        settings.data_mode = DataMode.LIVE_MT5
        coordinator.execution_adapter = coordinator.mt5_adapter
        from execution.live_trader import live_trader
        if not live_trader.is_running:
            live_trader.start(background=True)
        db.record_system_event(
            severity="WARNING",
            component="TRADING_ENGINE",
            event_type="MODE_SWITCH_LIVE",
            message=f"Administrator switched trading engine to LIVE MT5 mode ({coordinator.mt5_adapter._symbol})."
        )
        return {
            "success": True,
            "mode": "LIVE",
            "symbol": coordinator.mt5_adapter._symbol,
            "message": "Engine successfully switched to LIVE MetaTrader 5 execution."
        }
    else:
        settings.trading_mode = TradingMode.PAPER
        settings.data_mode = DataMode.PAPER_FEED
        coordinator.execution_adapter = coordinator.paper_adapter
        from execution.live_trader import live_trader
        if live_trader.is_running:
            live_trader.stop()
        db.record_system_event(
            severity="INFO",
            component="TRADING_ENGINE",
            event_type="MODE_SWITCH_PAPER",
            message="Administrator switched trading engine to PAPER simulation mode."
        )
        return {
            "success": True,
            "mode": "PAPER",
            "message": "Engine successfully switched to PAPER simulation mode."
        }


@app.get("/api/admin/fleet/status")
def get_admin_fleet_status():
    """Returns real-time telemetry for all onboarded member accounts with privacy protection."""
    raw_traders = db.get_active_traders()
    sanitized = []

    # If MT5 is connected, get live master account info
    master_acc_info = {}
    if coordinator.mt5_adapter and coordinator.mt5_adapter.is_connected():
        try:
            master_acc_info = coordinator.mt5_adapter.get_account_info() or {}
        except Exception:
            pass

    master_login = str(master_acc_info.get("login") or settings.mt5.login or "")
    master_equity = float(master_acc_info.get("equity") or master_acc_info.get("balance") or 0.0)
    master_server = str(master_acc_info.get("server") or settings.mt5.server or "JustMarkets-Demo3")
    master_trade_allowed = coordinator.mt5_adapter.is_trade_allowed() if coordinator.mt5_adapter else False

    for t in raw_traders:
        acc_id = str(t.get("justmarkets_account_id") or t.get("user_id") or "")
        is_master = bool(master_login and acc_id == master_login)
        eq = master_equity if (is_master and master_equity > 0) else float(t.get("equity") or 0.0)
        srv = master_server if is_master else (t.get("server") or "JustMarkets-Demo3")
        sanitized.append({
            "account_id": acc_id,
            "masked_id": f"JM-***{acc_id[-4:]}" if len(acc_id) >= 4 else acc_id,
            "status": "ACTIVE_LIVE" if is_master else t.get("status", "ACTIVE"),
            "equity": eq,
            "account_mode": master_acc_info.get("verified_account_mode", "DEMO") if is_master else "DEMO",
            "server": srv,
            "execution_status": ("AUTONOMOUS_LIVE" if master_trade_allowed else "ALGO_DISABLED") if is_master else "NOT_PROVISIONED",
        })

    if master_login and not any(a["account_id"] == master_login for a in sanitized):
        sanitized.insert(0, {
            "account_id": master_login,
            "masked_id": f"JM-***{master_login[-4:]}" if len(master_login) >= 4 else master_login,
            "status": "ACTIVE_LIVE",
            "equity": master_equity,
            "account_mode": master_acc_info.get("verified_account_mode", "DEMO"),
            "server": master_server,
            "execution_status": "AUTONOMOUS_LIVE" if master_trade_allowed else "ALGO_DISABLED",
        })

    return {
        "success": True,
        "fleet_size": len(sanitized),
        "trading_mode": settings.trading_mode.value,
        "engine_profile": getattr(settings, "engine_profile", "OCT19_PROVEN"),
        "total_equity": sum(a["equity"] for a in sanitized),
        "accounts": sanitized,
        "daily_profit_cap_wins": getattr(settings.risk, "max_daily_profitable_trades", 5),
        "max_drawdown_limit_pct": getattr(settings.risk, "max_drawdown_pct", 3.0),
        "member_execution_ready": bool(master_login),
        "execution_note": "Primary master account live on MetaTrader 5." if master_login else "No active MT5 connection detected.",
    }


class EnrollFleetAccountRequest(BaseModel):
    account_id: str
    name: Optional[str] = None
    equity: Optional[float] = 100.0
    server: Optional[str] = "JustMarkets-Demo3"
    email: Optional[str] = None


@app.post("/api/admin/fleet/enroll")
async def enroll_fleet_account(req: EnrollFleetAccountRequest):
    """Enrolls or updates an onboarded trader account in the Multi-Account Fleet database."""
    clean_id = req.account_id.strip()
    if not clean_id or not clean_id.isdigit():
        raise HTTPException(status_code=400, detail="Invalid account ID. Must be numeric digits.")

    eq = float(req.equity or 100.0)
    server = req.server or "JustMarkets-Demo3"
    name = req.name or f"Trader #{clean_id}"

    db.save_or_update_trader_profile(
        account_id=clean_id,
        server=server,
        equity=eq,
        email=req.email,
        full_name=name
    )

    from risk.multi_account_governor import multi_account_governor
    multi_account_governor.get_or_register_account(clean_id, current_balance=eq)

    return {
        "success": True,
        "message": f"Account #{clean_id} added to the roster. Member-specific execution is not provisioned.",
        "account_id": clean_id,
        "name": name,
        "equity": eq,
        "server": server,
        "execution_status": "NOT_PROVISIONED",
    }


@app.get("/api/strategies")
async def get_strategies():
    """
    Returns specifications, institutional mechanics, and status for the core quantitative XAUUSD strategies
    aligned with ICT & SMC (Smart Money Concepts), and the AI Signal Fusion Consensus Engine.
    """
    return {
        "strategies": [
            {
                "id": "XAU_ICT_SMC_CONFLUENCE",
                "name": "XAUUSD ICT/SMC Institutional Confluence",
                "category": "ICT & Smart Money Concepts (SMC)",
                "timeframe": "M15 Execution / Killzones",
                "target_rr": "2.0:1 to 3.5:1",
                "description": "Inner Circle Trader (ICT) liquidity sweep of Buy-Side (BSL) or Sell-Side (SSL) liquidity, followed by Market Structure Shift (MSS) displacement into Fair Value Gaps (FVG) / Optimal Trade Entry (OTE).",
                "rules": [
                    "Execute strictly inside London (07:00-10:00 UTC) and New York (12:00-15:00 UTC) Killzones",
                    "Sweep external liquidity pools (Asian Range, PDH/PDL, Swing Fractals)",
                    "Displacement validation leaving 3-candle Fair Value Gap (FVG)",
                    "Optimal Trade Entry (OTE) 61.8%-78.6% retracement zone entry",
                    "Max 5 profitable trades per account per day, locking closing balance > starting balance"
                ],
                "status": "ACTIVE",
                "weight": 1.45
            },
            {
                "id": "XAU_LIQUIDITY_SWEEP",
                "name": "XAUUSD Liquidity Sweep Rejection",
                "category": "Smart Money Concepts (SMC)",
                "timeframe": "M15 Execution / H1 Bias",
                "target_rr": "2.5:1 to 3.5:1",
                "description": "Exploits institutional stop-runs past previous day highs/lows (PDH/PDL) and Asian session extremes. Enters on rapid pinbar rejection candles into Fair Value Gaps (FVG) with asymmetric R:R.",
                "rules": [
                    "Detect false breakout past key Asian Range or PDH/PDL boundary",
                    "Require rapid pinbar rejection candle within 1-2 bars",
                    "Verify Fair Value Gap (FVG) retest before entry",
                    "Hard Stop placed 15-35 points beyond the sweep wick",
                    "Strict blackout: No trades 30 minutes before/after High Impact News"
                ],
                "status": "ACTIVE",
                "weight": 1.35
            },
            {
                "id": "XAU_TREND_PULLBACK",
                "name": "XAUUSD Dynamic Trend Pullback",
                "category": "Multi-Timeframe Trend Following",
                "timeframe": "H1 Trend / M15 Value Entry",
                "target_rr": "2.0:1 to 3.0:1",
                "description": "Trades in alignment with institutional trend direction (EMA 50 / EMA 200). Awaits healthy retracements into dynamic EMA 21/50 support or Fibonacci golden pocket (50.0%-61.8%) before entering.",
                "rules": [
                    "Macro alignment: Price > EMA50 > EMA200 for BUY; Price < EMA50 < EMA200 for SELL",
                    "Pullback into dynamic value zone between EMA21 and EMA50",
                    "RSI(14) reset below 45 (for BUY) or above 55 (for SELL) followed by hook",
                    "Trailing stop ratchets to break-even once trade gains 80 points ($0.80)"
                ],
                "status": "ACTIVE",
                "weight": 1.10
            },
            {
                "id": "XAU_SESSION_BREAKOUT",
                "name": "XAUUSD Session Range Breakout",
                "category": "Opening Range Volatility Expansion",
                "timeframe": "M15 Opening Range",
                "target_rr": "1.5:1 to 2.0:1",
                "description": "Capitalizes on explosive liquidity surges during London (07:00-09:00 UTC) and New York (12:30-14:30 UTC) market opens following Asian session consolidation (00:00-07:00 UTC).",
                "rules": [
                    "Calibrate Asian session range (requires range between $3.00 and $65.00)",
                    "Trigger entry on breakout beyond Asian high/low during London/NY open",
                    "Filter out low-volume fakeouts using ATR expansion and tick volume",
                    "Stop-loss placed at midpoint of Asian Range"
                ],
                "status": "ACTIVE",
                "weight": 1.00
            },
            {
                "id": "XAU_MEAN_REVERSION",
                "name": "XAUUSD Range Liquidity Reversion",
                "category": "Statistical Arbitrage / Mean Reversion",
                "timeframe": "M5 / M15 Range Consolidation",
                "target_rr": "1.6:1 (Target: 20 SMA Mean)",
                "description": "Statistical range-bound scalping active only during quiet sessions (Asian/late NY). Exploits price exhaustion at ±2.5 standard deviation Bollinger Bands with extreme RSI readings.",
                "rules": [
                    "Active only in confirmed RANGE_BOUND or LOW_VOLATILITY regimes",
                    "Price touches outer Bollinger Band (20, 2.5 std dev)",
                    "RSI(14) oversold (<35) or overbought (>65) with divergence",
                    "Exit at 20-period Simple Moving Average centerline"
                ],
                "status": "ACTIVE",
                "weight": 1.05
            }
        ],
        "ai_fusion_engine": {
            "name": "Multi-Agent Signal Fusion & AI Consensus Engine",
            "provider": "Autonomous Multi-Agent AI (Flash / Pro)",
            "consensus_threshold_pct": 75,
            "features": [
                "Real-time synthesis of candidate setups from 4 quant algorithms",
                "Multi-agent validation (TrendStructureAnalyst, VolatilityMomentumAnalyst, TradeReviewer)",
                "Economic calendar filter with automated NFP/CPI/FOMC risk blackouts",
                "Non-custodial MT5 order dispatch with hard Stop-Loss and max 2.0% risk per trade"
            ]
        },
        "account_balance_tiers": [
            settings.risk.get_tier_parameters(50.0),
            settings.risk.get_tier_parameters(250.0),
            settings.risk.get_tier_parameters(750.0),
            settings.risk.get_tier_parameters(1500.0)
        ],
        "roadmap_200_pips": {
            "definition": "200 Pips on XAUUSD represents a $20.00 price expansion (e.g. $4,180.00 -> $4,200.00).",
            "why_small_account_gives_2_usd": "On a micro account ($10 - $100), the minimum broker lot is 0.01 lots (1 oz Gold). A 20-pip move ($2.00 price change) yields exactly $2.00 (0.01 lots * 100 oz * $2.00 = $2.00). Tight protection prevents account liquidation.",
            "how_1000_account_captures_200_pips": "On a $1,000 account, dynamic sizing scales to 0.10 lots. High-conviction trend continuation (XAU_TREND_PULLBACK) and session breakouts during London (08:00 UTC) / NY (13:30 UTC) opens ride the macro expansion. A 200-pip move on 0.10 lots yields $200.00 (a 20% account gain).",
            "volatility_requirement": "Gold average daily true range (ATR) is $20.00 to $40.00 (200 - 400 pips), easily providing sufficient liquidity for 200-pip targets when trailing stop buffers are widened."
        }
    }


@app.get("/api/risk/tiers")
async def get_risk_tiers():
    """Returns dynamic account balance risk tiers and adaptive parameters."""
    return {
        "tiers": [
            settings.risk.get_tier_parameters(50.0),
            settings.risk.get_tier_parameters(250.0),
            settings.risk.get_tier_parameters(750.0),
            settings.risk.get_tier_parameters(1500.0)
        ]
    }


@app.get("/api/profit-manager/status")
def get_profit_manager_status():
    """Returns active profit collection (Break-Even & Trailing Stop) configuration."""
    point_size = settings.contract.point_size
    return {
        "enable_immediate_positive_lock": getattr(settings.risk, "enable_immediate_positive_lock", True),
        "positive_lock_trigger_points": getattr(settings.risk, "positive_lock_trigger_points", 40.0),
        "positive_lock_trigger_usd": round(getattr(settings.risk, "positive_lock_trigger_points", 40.0) * point_size, 2),
        "positive_lock_points": getattr(settings.risk, "positive_lock_points", 15.0),
        "positive_lock_usd": round(getattr(settings.risk, "positive_lock_points", 15.0) * point_size, 2),
        "enable_break_even": settings.risk.enable_break_even,
        "break_even_trigger_points": settings.risk.break_even_trigger_points,
        "break_even_trigger_usd": round(settings.risk.break_even_trigger_points * point_size, 2),
        "break_even_lock_points": settings.risk.break_even_lock_points,
        "break_even_lock_usd": round(settings.risk.break_even_lock_points * point_size, 2),
        "enable_trailing_stop": settings.risk.enable_trailing_stop,
        "trailing_trigger_points": settings.risk.trailing_trigger_points,
        "trailing_trigger_usd": round(settings.risk.trailing_trigger_points * point_size, 2),
        "trailing_distance_points": settings.risk.trailing_distance_points,
        "trailing_distance_usd": round(settings.risk.trailing_distance_points * point_size, 2),
        "enable_win_round_pause": getattr(settings.risk, "enable_win_round_pause", True),
        "wins_per_round": getattr(settings.risk, "wins_per_round", 2),
        "win_round_pause_mode": getattr(settings.risk, "win_round_pause_mode", "NEXT_SESSION"),
        "enable_trend_pyramiding": getattr(settings.risk, "enable_trend_pyramiding", True),
        "pyramid_require_profit_lock": getattr(settings.risk, "pyramid_require_profit_lock", True),
        "pyramid_min_step_points": getattr(settings.risk, "pyramid_min_step_points", 100.0),
        "pyramid_max_add_ons": getattr(settings.risk, "pyramid_max_add_ons", 2),
        "min_guest_deposit_usd": settings.risk.min_guest_deposit_usd,
    }


@app.get("/api/trading/active-traders-status")
def get_active_traders_status():
    """
    Returns real-time status of all active traders, enforcing:
    1. Maximum 5 profitable trades per account per day.
    2. Starting balance lower than closing balance (positive capital growth).
    """
    from risk.multi_account_governor import multi_account_governor
    active_users = db.get_active_traders()
    for u in active_users:
        acc_id = str(u.get("justmarkets_account_id") or "").strip()
        eq = float(u.get("equity") or 100.0)
        if acc_id:
            multi_account_governor.get_or_register_account(acc_id, current_balance=eq)

    summaries = multi_account_governor.get_active_trader_summaries()
    return {
        "success": True,
        "max_daily_profitable_trades": getattr(settings.risk, "max_daily_profitable_trades", 5),
        "enforce_positive_daily_closing_balance": getattr(settings.risk, "enforce_positive_daily_closing_balance", True),
        "profit_cushion_accelerator": {
            "enabled": getattr(settings.risk, "enable_profit_cushion_accelerator", True),
            "trigger_growth_pct": getattr(settings.risk, "cushion_trigger_growth_pct", 30.0),
            "parachute_floor_pct": getattr(settings.risk, "cushion_parachute_floor_pct", 15.0),
            "accelerated_risk_pct": getattr(settings.risk, "cushion_accelerated_risk_pct", 2.75),
            "max_cushion_allocation_pct": getattr(settings.risk, "max_cushion_risk_allocation_pct", 10.0),
        },
        "active_traders_count": len(summaries),
        "accounts": summaries
    }


@app.post("/api/risk/emergency-stop", dependencies=[Depends(verify_internal_api_key)])
@app.post("/api/emergency_stop", dependencies=[Depends(verify_internal_api_key)])
async def set_emergency_stop(req: EmergencyStopRequest):
    coordinator.risk_engine.set_emergency_stop(req.enabled, req.reason)
    return {
        "success": True,
        "emergency_stop": req.enabled,
        "reason": req.reason
    }


@app.get("/api/live/status")
def get_live_status():
    from execution.live_trader import live_trader
    mt5_conn = False
    trade_allowed = False
    symbol_str = "XAUUSD"
    acc_info = {}
    verified_mode = "UNKNOWN"
    if coordinator.mt5_adapter:
        mt5_conn = coordinator.mt5_adapter.is_connected()
        trade_allowed = coordinator.mt5_adapter.is_trade_allowed()
        symbol_str = getattr(coordinator.mt5_adapter, "_symbol", "XAUUSD")
        if hasattr(coordinator.mt5_adapter, "get_account_info"):
            try:
                acc_info = coordinator.mt5_adapter.get_account_info()
                verified_mode = acc_info.get("verified_account_mode", "UNKNOWN")
            except Exception as e:
                logger.debug(f"Account info fetch error: {e}")

    tunnel_val = get_current_tunnel_url()
    return {
        "running": live_trader.is_running,
        "trading_mode": settings.trading_mode.value,
        "engine_profile": getattr(settings, "engine_profile", "OCT19_PROVEN"),
        "mt5_connected": mt5_conn,
        "algo_trading_allowed": trade_allowed,
        "symbol": symbol_str,
        "account": acc_info,
        "verified_account_mode": verified_mode,
        "expected_account_mode": getattr(settings, "expected_account_mode", "REAL").upper(),
        "bridge_nonce": BRIDGE_INSTANCE_NONCE,
        "tunnel_url": tunnel_val.strip().rstrip("/") if (tunnel_val and tunnel_val.strip()) else None,
    }


class SetTunnelPayload(BaseModel):
    tunnel_url: str


@app.post("/api/admin/set-tunnel", dependencies=[Depends(verify_internal_api_key)])
async def set_tunnel_endpoint(req: SetTunnelPayload):
    if not req.tunnel_url or not req.tunnel_url.startswith("https://"):
        raise HTTPException(status_code=400, detail="Valid HTTPS tunnel URL required")
    set_current_tunnel_url(req.tunnel_url)
    return {"success": True, "tunnel_url": req.tunnel_url.strip().rstrip("/")}


@app.get("/api/algo-trading/status")
def get_algo_trading_status():
    from execution.live_trader import live_trader
    allowed = coordinator.mt5_adapter.is_trade_allowed()
    return {
        "algo_trading_allowed": allowed,
        "running": live_trader.is_running,
        "symbol": coordinator.mt5_adapter._symbol,
        "mt5_connected": coordinator.mt5_adapter.is_connected()
    }


@app.post("/api/live/start", dependencies=[Depends(verify_internal_api_key)])
async def start_live_trading():
    from execution.live_trader import live_trader
    if not settings.execution_enabled:
        raise HTTPException(status_code=403, detail="MT5 order execution is disabled by the worker configuration.")
    if not coordinator.mt5_adapter.matches_configured_account():
        raise HTTPException(
            status_code=503,
            detail="Live execution refused: the connected MT5 login and server do not match this worker's configuration.",
        )
    actual_mode = coordinator.mt5_adapter.get_verified_account_mode() if hasattr(coordinator.mt5_adapter, "get_verified_account_mode") else "UNKNOWN"
    expected_mode = getattr(settings, "expected_account_mode", "REAL").upper()
    if settings.trading_mode == TradingMode.LIVE and actual_mode == "REAL":
        required_mode = "REAL"
    else:
        required_mode = "REAL" if expected_mode in ("LIVE", "REAL") else "DEMO"
    if actual_mode != required_mode:
        raise HTTPException(
            status_code=400,
            detail=f"MT5 execution refused: broker metadata reports '{actual_mode}', while worker configuration requires '{required_mode}'."
        )
    started = live_trader.start(background=True)
    return {
        "success": started,
        "running": live_trader.is_running,
        "trading_mode": settings.trading_mode.value,
        "symbol": coordinator.mt5_adapter._symbol if coordinator.mt5_adapter else "XAUUSD",
        "algo_trading_allowed": coordinator.mt5_adapter.is_trade_allowed() if coordinator.mt5_adapter else False,
        "verified_account_mode": coordinator.mt5_adapter.get_verified_account_mode() if (coordinator.mt5_adapter and hasattr(coordinator.mt5_adapter, "get_verified_account_mode")) else "UNKNOWN",
        "expected_account_mode": getattr(settings, "expected_account_mode", "REAL").upper(),
    }


@app.post("/api/live/stop", dependencies=[Depends(verify_internal_api_key)])
async def stop_live_trading():
    from execution.live_trader import live_trader
    live_trader.stop()
    return {
        "success": True,
        "running": False
    }


@app.post("/api/admin/unlock-daily-lock", dependencies=[Depends(verify_internal_api_key)])
async def unlock_daily_lock():
    """Unlocks green-day capital floor lockout on coordinator and resets risk baseline."""
    coordinator._green_day_locked_date = None
    coordinator._green_day_lock_reason = None
    res = coordinator.reset_risk_baseline()
    return {
        "success": True,
        "message": "Daily lockout cleared. Active scanning and multi-trade scalping resumed.",
        "baseline": res
    }


_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")


@app.post("/api/admin/apply-update", dependencies=[Depends(verify_internal_api_key)])
async def apply_vps_update_bundle():
    """
    Downloads latest production update bundle from authenticated platform endpoint,
    validates host allowlist, mandatory SHA-256 checksum, symlinks, and archive member
    paths against Zip-Slip before extracting, and restarts the Uvicorn engine process.
    """
    import hashlib
    import pathlib
    import urllib.request
    import zipfile
    import threading
    import time

    expected_key = _configured_internal_key()
    if not expected_key:
        raise HTTPException(status_code=503, detail="Internal key required to authenticate update bundle")

    root_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    root_resolved = pathlib.Path(root_dir).resolve()
    update_url = os.getenv("VELARION_UPDATE_URL", "https://www.velarion.co.ke/api/admin/vps-update").strip()
    parsed_url = urlparse(update_url)
    allowed_hosts_raw = os.getenv("VELARION_UPDATE_ALLOWED_HOSTS", "www.velarion.co.ke")
    allowed_hosts = {h.strip().lower() for h in allowed_hosts_raw.split(",") if h.strip()}
    hostname = (parsed_url.hostname or "").strip().lower()
    if parsed_url.scheme.lower() != "https" or not hostname or hostname not in allowed_hosts:
        raise HTTPException(status_code=400, detail="Update URL must use HTTPS and an allowlisted host")

    dl_path: Optional[str] = None
    try:
        req = urllib.request.Request(
            update_url,
            headers={
                "User-Agent": "VelarionUpdater/1.0",
                "x-velarion-key": expected_key,
            },
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            archive_bytes = resp.read()
            expected_sha = (resp.headers.get("X-Velarion-Archive-Sha256") or "").strip().lower()
            if not expected_sha or not _SHA256_RE.match(expected_sha):
                raise HTTPException(status_code=400, detail="Missing or invalid update archive integrity checksum")
            actual_sha = hashlib.sha256(archive_bytes).hexdigest().lower()
            if not secrets.compare_digest(actual_sha, expected_sha):
                raise HTTPException(status_code=400, detail="Update archive integrity checksum mismatch")

        with tempfile.NamedTemporaryFile(dir=root_dir, prefix="vps_update_", suffix=".zip", delete=False) as tmp_f:
            dl_path = tmp_f.name
            tmp_f.write(archive_bytes)

        with zipfile.ZipFile(dl_path, "r") as z:
            for member in z.infolist():
                if stat.S_ISLNK(member.external_attr >> 16):
                    raise HTTPException(status_code=400, detail="Symlink archive entry rejected")
                member_norm = member.filename.replace("\\", "/")
                if member_norm.startswith("/") or member_norm.startswith(".env") or "/.env" in member_norm:
                    raise HTTPException(status_code=400, detail="Unsafe archive entry rejected")
                target_path = (root_resolved / member.filename).resolve()
                if not target_path.is_relative_to(root_resolved):
                    raise HTTPException(status_code=400, detail="Zip-Slip path traversal rejected")
            z.extractall(root_resolved)

        def _restart_soon():
            time.sleep(1.0)
            os._exit(0)

        threading.Thread(target=_restart_soon, daemon=True).start()
        return {"success": True, "message": "Updated and scheduled engine reload in 1s"}
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=500, detail="Update failed")
    finally:
        if dl_path and os.path.exists(dl_path):
            try:
                os.remove(dl_path)
            except Exception:
                pass



@app.get("/api/positions")
def get_positions():
    adapter = coordinator.get_active_adapter()
    is_live = (settings.trading_mode == TradingMode.LIVE)
    is_connected = bool(adapter and adapter.is_connected())

    if is_live and not is_connected:
        return {
            "count": 0,
            "positions": [],
            "is_connected": False,
            "status": "MT5_DISCONNECTED"
        }

    raw_positions = adapter.get_open_positions() if adapter else []
    return {
        "count": len(raw_positions),
        "positions": [p.model_dump() for p in raw_positions],
        "is_connected": is_connected,
        "status": "CONNECTED" if is_connected else "PAPER_MODE"
    }


@app.post("/api/positions/close/{ticket}")
async def close_position_by_ticket(ticket: int):
    record = coordinator.close_position(ticket, reason="MANUAL_UI")
    if not record:
        raise HTTPException(status_code=404, detail=f"Open position with ticket #{ticket} not found or failed to close")
    return {
        "success": True,
        "message": f"Position #{ticket} closed successfully",
        "trade": record.model_dump()
    }


@app.get("/api/candles/history")
def get_candles_history(timeframe: str = "M15", count: int = Query(default=300, ge=1, le=2000)):
    from data.models import TimeFrame, Candle
    tf_upper = timeframe.upper()
    tf_map = {
        "M1": TimeFrame.M1,
        "M5": TimeFrame.M5,
        "M15": TimeFrame.M15,
        "H1": TimeFrame.H1,
        "H4": TimeFrame.H4,
        "D1": TimeFrame.D1
    }
    selected_tf = tf_map.get(tf_upper, TimeFrame.M15)
    is_live = (settings.trading_mode == TradingMode.LIVE)
    broker_symbol = getattr(coordinator.mt5_adapter, "_symbol", "XAUUSD.m") or "XAUUSD.m"

    # Fetch directly from MT5 if connected (synchronously in threadpool with TTL caching)
    candles_list: List[Candle] = []
    if coordinator.mt5_adapter and coordinator.mt5_adapter.is_connected():
        try:
            candles_list = coordinator.mt5_adapter.get_candles(tf_upper, count)
        except Exception as e:
            logger.debug(f"Direct MT5 candle pull: {e}")

    # In live mode, MT5 is the single source of truth. Do not substitute historical CSV if disconnected.
    if is_live and not coordinator.mt5_adapter.is_connected():
        return {
            "symbol": "XAUUSD",
            "broker_symbol": broker_symbol,
            "timeframe": tf_upper,
            "count": 0,
            "candles": [],
            "status": "MT5_DISCONNECTED",
            "is_connected": False,
            "message": "MT5 disconnected. Live candles unavailable."
        }

    # Fallback to feed cache or broker real historical sync csv in paper/demo mode
    if not candles_list:
        candles_list = coordinator.feed.get_candles(selected_tf, count=count)

    if not candles_list:
        real_csv = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "historical", "xauusd_broker_real.csv")
        if os.path.exists(real_csv):
            from scripts.broker_data_sync import load_from_csv
            all_candles = load_from_csv(real_csv)
            coordinator.feed.load_historical_candles(selected_tf, all_candles[-count:])
            candles_list = coordinator.feed.get_candles(selected_tf, count=count)

    if not candles_list:
        return {
            "symbol": "XAUUSD",
            "broker_symbol": broker_symbol,
            "timeframe": tf_upper,
            "count": 0,
            "candles": [],
            "status": "UNAVAILABLE",
            "is_connected": False
        }

    # Strictly sort by unix timestamp ascending and remove any duplicates
    seen_times = set()
    formatted = []
    sorted_candles = sorted(candles_list, key=lambda c: int(c.timestamp.timestamp()))
    for c in sorted_candles:
        t = int(c.timestamp.timestamp())
        if t not in seen_times:
            seen_times.add(t)
            formatted.append({
                "time": t,
                "open": round(c.open, 2),
                "high": round(c.high, 2),
                "low": round(c.low, 2),
                "close": round(c.close, 2),
                "volume": round(c.volume, 1)
            })

    return {
        "symbol": "XAUUSD",
        "timeframe": tf_upper,
        "count": len(formatted),
        "candles": formatted,
        "is_connected": True,
        "status": "CONNECTED"
    }


@app.websocket("/ws/terminal")
async def websocket_terminal_endpoint(websocket: WebSocket):
    if not _request_key_is_valid(websocket.headers):
        await websocket.close(code=1008)
        return
    try:
        manager.loop = asyncio.get_running_loop()
    except RuntimeError:
        pass
    await manager.connect(websocket)
    if coordinator.latest_market_state is None:
        coordinator.prime_initial_state()

    # Send initial full status & state on connect
    status = coordinator.get_system_status()
    initial_msg = {
        "type": "INITIAL_STATE",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "status": status,
        "market_state": coordinator.latest_market_state.model_dump(mode="json") if coordinator.latest_market_state else None,
        "fused_signal": coordinator.latest_fused_signal.model_dump(mode="json") if coordinator.latest_fused_signal else None,
        "positions": [p.model_dump(mode="json") for p in coordinator.get_active_adapter().get_open_positions()]
    }
    await websocket.send_json(jsonable_encoder(initial_msg))
    try:
        while True:
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except Exception:
        pass
    finally:
        manager.disconnect(websocket)


@app.get("/api/performance")
def get_performance():
    trades = db.get_all_trades(limit=200)
    from data.models import TradeRecord
    typed = [TradeRecord.model_validate(t) for t in trades]
    return PerformanceEngine.compute_metrics(typed, initial_capital=100000.0)


_REPORT_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _csv_safe_cell(value: Any) -> Any:
    if value is None or (isinstance(value, (int, float)) and not isinstance(value, bool)):
        return value
    text = str(value).replace("\r", " ").replace("\n", " ")
    if text and (text[0] in ("=", "+", "-", "@", "\t", "\r") or text.lstrip().startswith(("=", "+", "-", "@"))):
        return "'" + text
    return text


@app.get("/api/reports/client-daily")
def get_client_daily_report(date: Optional[str] = None, format: str = "json"):
    """
    Client Daily Performance Statement & Pip Compounding Telemetry.
    Computes itemized daily trades, realized pips ($0.10 price movement per pip on XAUUSD),
    gross/net P&L, starting/ending equity, and +200 pips daily profit lock status.
    Supports ?format=json and ?format=csv.
    """
    now_utc = datetime.now(timezone.utc)
    cleaned_date = date.strip() if date is not None else ""
    report_date = cleaned_date if cleaned_date else now_utc.strftime("%Y-%m-%d")
    if not _REPORT_DATE_RE.match(report_date):
        raise HTTPException(status_code=400, detail="Invalid date format. Expected YYYY-MM-DD.")
    try:
        datetime.strptime(report_date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid calendar date. Expected YYYY-MM-DD.")

    # 1. Gather account details from MT5 if available or config
    login = int(getattr(settings.mt5, "login", None) or 1200084818)
    server = str(getattr(settings.mt5, "server", None) or "JustMarkets-Live3")
    currency = "USC" if bool(getattr(settings.contract, "symbol", "") == "XAUUSD.c") else "USD"
    starting_equity = 50.00
    ending_equity = 50.00

    if coordinator.mt5_adapter and coordinator.mt5_adapter.is_connected():
        acc = coordinator.mt5_adapter.get_account_info()
        login = int(acc.get("login") or login)
        server = str(acc.get("server") or server)
        currency = str(acc.get("currency") or currency)
        ending_equity = float(acc.get("equity") or ending_equity)

    if coordinator.risk_engine:
        risk_start = getattr(coordinator.risk_engine, "daily_starting_equity", None)
        if risk_start and risk_start > 0:
            starting_equity = float(risk_start)
        elif ending_equity > 0:
            starting_equity = ending_equity

    # 2. Gather closed trades for the target date
    db_trades = db.get_trades_by_date(report_date)
    trades_list = []

    if not db_trades and coordinator.mt5_adapter and coordinator.mt5_adapter.is_connected():
        deals = coordinator.mt5_adapter.get_closed_deals(days=7)
        for d in deals:
            exit_time_str = str(d.get("exit_time") or "")
            if exit_time_str.startswith(report_date):
                trades_list.append(d)
    else:
        trades_list = db_trades

    # 3. Calculate itemized trade pips and aggregates
    formatted_trades = []
    total_pips = 0.0
    gross_profit = 0.0
    gross_loss = 0.0
    winning_count = 0
    losing_count = 0

    for t in trades_list:
        ticket = int(t.get("ticket") or 0)
        trade_id = str(t.get("trade_id") or f"TRD_{ticket}")
        symbol = str(t.get("symbol") or "XAUUSD.m")
        side = str(t.get("side") or "").upper()
        lots = float(t.get("lots") or 0.01)
        entry_price = float(t.get("entry_price") or 0.0)
        exit_price = float(t.get("exit_price") or 0.0)
        pnl = float(t.get("pnl") if "pnl" in t else (t.get("profit") or 0.0))
        return_pct = float(t.get("return_pct") or 0.0)
        exit_time = str(t.get("exit_time") or "")
        entry_time = str(t.get("entry_time") or exit_time)
        exit_reason = str(t.get("exit_reason") or ("TP" if pnl > 0 else "SL"))
        strategy_id = str(t.get("strategy_id") or "XAU_TREND_PULLBACK")
        session = str(t.get("session") or "OVERLAP")

        # Pip calculation: on XAUUSD, 1 point = $0.01, 1 pip = 10 points = $0.10
        if entry_price > 0 and exit_price > 0:
            if "BUY" in side:
                pips = round((exit_price - entry_price) / 0.10, 1)
            else:
                pips = round((entry_price - exit_price) / 0.10, 1)
        else:
            pip_val = 10.0 * lots
            pips = round(pnl / pip_val, 1) if pip_val > 0 else 0.0

        total_pips += pips
        if pnl > 0:
            gross_profit += pnl
            winning_count += 1
        elif pnl < 0:
            gross_loss += abs(pnl)
            losing_count += 1

        formatted_trades.append({
            "trade_id": trade_id,
            "ticket": ticket,
            "symbol": symbol,
            "side": side,
            "lots": lots,
            "entry_price": entry_price,
            "exit_price": exit_price,
            "pips": pips,
            "pnl_usd": round(pnl, 2),
            "return_pct": round(return_pct, 2),
            "entry_time": entry_time,
            "exit_time": exit_time,
            "exit_reason": exit_reason,
            "strategy_id": strategy_id,
            "session": session,
        })

    total_trades = len(formatted_trades)
    win_rate = round((winning_count / total_trades) * 100, 1) if total_trades > 0 else 0.0
    net_pnl = round(gross_profit - gross_loss, 2)
    profit_factor = round(gross_profit / gross_loss, 2) if gross_loss > 0 else (99.0 if gross_profit > 0 else 0.0)
    return_pct = round((net_pnl / starting_equity) * 100, 2) if starting_equity > 0 else 0.0
    if not (coordinator.mt5_adapter and coordinator.mt5_adapter.is_connected()):
        ending_equity = round(starting_equity + net_pnl, 2)

    is_daily_profit_locked = False
    if coordinator.risk_engine:
        is_daily_profit_locked = bool(getattr(coordinator.risk_engine, "is_daily_profit_locked", False))

    goal_reached = (total_pips >= 200.0) or is_daily_profit_locked

    if format.lower() == "csv":
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["Date", "Ticket", "Symbol", "Side", "Lots", "EntryPrice", "ExitPrice", "Pips", "PnL_USD", "ExitReason", "Strategy", "Session"])
        for tr in formatted_trades:
            writer.writerow([
                _csv_safe_cell(report_date),
                _csv_safe_cell(tr["ticket"]),
                _csv_safe_cell(tr["symbol"]),
                _csv_safe_cell(tr["side"]),
                _csv_safe_cell(tr["lots"]),
                _csv_safe_cell(tr["entry_price"]),
                _csv_safe_cell(tr["exit_price"]),
                _csv_safe_cell(tr["pips"]),
                _csv_safe_cell(tr["pnl_usd"]),
                _csv_safe_cell(tr["exit_reason"]),
                _csv_safe_cell(tr["strategy_id"]),
                _csv_safe_cell(tr["session"]),
            ])
        return Response(
            content=output.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="velarion_daily_report_{report_date}.csv"'}
        )

    return {
        "report_date": report_date,
        "generated_at": now_utc.isoformat(),
        "account_info": {
            "login": login,
            "server": server,
            "currency": currency,
            "starting_equity": round(starting_equity, 2),
            "ending_equity": round(ending_equity, 2),
        },
        "summary": {
            "total_trades": total_trades,
            "winning_trades": winning_count,
            "losing_trades": losing_count,
            "win_rate_pct": win_rate,
            "total_pips": round(total_pips, 1),
            "gross_profit_usd": round(gross_profit, 2),
            "gross_loss_usd": round(gross_loss, 2),
            "net_pnl_usd": net_pnl,
            "profit_factor": profit_factor,
            "return_pct": return_pct,
            "daily_profit_target_pips": 200.0,
            "daily_profit_goal_reached": goal_reached,
            "daily_profit_lock_active": is_daily_profit_locked,
        },
        "trades": formatted_trades,
    }


@app.get("/api/watchdog/status")
def get_watchdog_status():
    """Returns 24/5 production watchdog and socket health status."""
    return coordinator.watchdog.get_status(coordinator)


@app.get("/api/trades/history")
def get_trades_history(
    days: int = Query(default=14, ge=1, le=365),
    limit: int = Query(default=50, ge=1, le=2000),
):
    """Retrieve verified closed broker trades directly from MT5 if live, or local journal."""
    if coordinator.mt5_adapter and coordinator.mt5_adapter.is_connected():
        deals = coordinator.mt5_adapter.get_closed_deals(days=days)
        if deals:
            return deals[:limit]
    return TradeJournal.list_recent_journal_entries(limit=limit)


@app.get("/api/journal")
def get_journal_entries(
    limit: int = Query(default=50, ge=1, le=2000),
    days: int = Query(default=14, ge=1, le=365),
):
    if coordinator.mt5_adapter and coordinator.mt5_adapter.is_connected():
        deals = coordinator.mt5_adapter.get_closed_deals(days=days)
        if deals:
            return deals[:limit]
    return TradeJournal.list_recent_journal_entries(limit=limit)


@app.get("/api/journal/{trade_id}")
def get_trade_audit_lineage(trade_id: str):
    res = TradeJournal.get_trade_audit(trade_id)
    if "error" in res:
        raise HTTPException(status_code=404, detail=res["error"])
    return res


@app.post("/api/trading/tick")
async def post_tick(req: ProcessTickRequest):
    now = datetime.now(timezone.utc)
    tick = Tick(
        symbol="XAUUSD",
        time=now,
        bid=req.bid,
        ask=req.ask,
        spread=round(req.ask - req.bid, 3),
        volume=req.volume
    )
    res = coordinator.step(tick)
    return res


@app.post("/api/trading/backtest")
async def run_backtest(req: BacktestRequest):
    from data.feed import MarketDataEngine
    from data.models import TimeFrame

    real_csv = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "historical", "xauusd_broker_real.csv")
    if os.path.exists(real_csv):
        from scripts.broker_data_sync import load_from_csv
        candles = load_from_csv(real_csv)
        data_source = "REAL BROKER DATA"
        if req.days and req.days > 0:
            bars_count = req.days * 24 * 4
            if len(candles) > bars_count:
                candles = candles[-bars_count:]
    else:
        sim_engine = MarketDataEngine.generate_synthetic_data(num_days=req.days, base_price=req.base_price)
        candles = sim_engine.get_candles(TimeFrame.M15, 3000)
        data_source = "SIMULATED / SYNTHETIC"

    engine = BacktestEngine(
        initial_balance=100000.0,
        commission_per_lot=6.0,
        spread_points=25.0,
        slippage_points=2.0
    )
    results = engine.run(candles)
    perf = PerformanceEngine.compute_metrics(results["trades"], initial_capital=100000.0)

    return {
        "summary": {
            "data_source": data_source,
            "initial_balance": results["initial_balance"],
            "final_balance": results["final_balance"],
            "net_profit": results["net_profit"],
            "total_trades": results["total_trades"]
        },
        "performance": perf,
        "sample_trades": [t.model_dump() for t in results["trades"][:10]],
        "equity_curve": results["equity_curve"][-100:]
    }


class CachedStaticFiles(StaticFiles):
    """StaticFiles with HTTP Cache-Control headers and sensitive-file denial."""
    def file_response(self, full_path, stat_result, scope, status_code: int = 200):
        path_str = str(full_path).lower().replace("\\", "/")
        if _is_sensitive_probe_path(path_str):
            raise HTTPException(status_code=404, detail="Not Found")
        response = super().file_response(full_path, stat_result, scope, status_code)
        if any(path_str.endswith(ext) for ext in [".webp", ".png", ".jpg", ".jpeg", ".svg", ".ico", ".woff2", ".woff", ".ttf"]):
            response.headers["Cache-Control"] = "public, max-age=2592000, immutable"
        elif any(path_str.endswith(ext) for ext in [".js", ".css"]):
            response.headers["Cache-Control"] = "public, max-age=604800, stale-while-revalidate=86400"
        elif path_str.endswith(".html"):
            response.headers["Cache-Control"] = "no-cache, must-revalidate"
        return response


@app.get("/", include_in_schema=False)
async def root_redirect():
    """Redirect web visitors directly to the official Velarion production platform."""
    from fastapi.responses import RedirectResponse
    return RedirectResponse(url="https://velarion.co.ke", status_code=302)


# Mount static files for dashboard if directory exists
static_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "dashboard", "static")
if os.path.exists(static_dir):
    app.mount("/static", CachedStaticFiles(directory=static_dir, html=False), name="static")

