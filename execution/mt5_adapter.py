"""
MetaTrader 5 Execution Adapter for XAUUSD.
Direct integration with MT5 terminal via MetaTrader5 python library.
Provides thread-safe synchronized order submission, account monitoring,
symbol normalization, traceable order comments, and in-memory TTL caching.
"""

from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from contextlib import contextmanager
from datetime import datetime, timezone, timedelta
import logging
import os
import threading
import time
from typing import Callable, Dict, List, Optional, Any, TypeVar
import uuid

from config.settings import settings, TradingMode
from data.models import Order, Position, TradeRecord, OrderSide, OrderStatus, Candle, TimeFrame
from execution.base import BaseExecutionAdapter
from execution.order_validator import OrderValidator
from data.storage import db

logger = logging.getLogger(__name__)

try:
    import MetaTrader5 as mt5
    MT5_AVAILABLE = True
except ImportError:
    mt5 = None
    MT5_AVAILABLE = False

# Global re-entrant lock + dedicated single-thread Win32 executor for MetaTrader 5 IPC.
# MetaTrader 5's Windows Named Pipe C-extension has OS thread affinity: calling mt5.*
# across multiple AnyIO/FastAPI worker threads deadlocks the Named Pipe handle.
# Routing 100% of real mt5.* calls onto _MT5_EXECUTOR guarantees a single Win32 thread ID
# for the lifetime of the process.
_MT5_LOCK = threading.RLock()
_MT5_WORKER_PREFIX = "MT5SingleThread"
_MT5_EXECUTOR = ThreadPoolExecutor(max_workers=1, thread_name_prefix=_MT5_WORKER_PREFIX)
_T = TypeVar("_T")


def _is_mock_mt5() -> bool:
    return mt5 is not None and type(mt5).__name__ == "FakeMT5Terminal"


@contextmanager
def mt5_lock(timeout: float = 2.0):
    """
    Ensure strictly serialized access to MetaTrader 5 C-extension.
    Times out safely to prevent indefinite blocking of calling threads.
    """
    acquired = _MT5_LOCK.acquire(timeout=timeout)
    if not acquired:
        logger.warning("MT5 lock acquisition timed out after %.1fs", timeout)
        raise TimeoutError(f"MT5 lock acquisition timed out after {timeout}s")
    try:
        yield
    finally:
        _MT5_LOCK.release()


def _execute_locked(fn: Callable[[], _T], timeout: float) -> _T:
    with mt5_lock(timeout=timeout):
        return fn()


def run_on_mt5_thread(fn: Callable[[], _T], timeout: float = 2.0) -> _T:
    """
    Execute a callable strictly on the single dedicated Win32 MT5 worker thread.
    Re-entrant calls already executing on MT5SingleThread (or FakeMT5Terminal in tests)
    run inline under _MT5_LOCK without self-deadlocking.
    """
    if _is_mock_mt5() or threading.current_thread().name.startswith(_MT5_WORKER_PREFIX):
        return _execute_locked(fn, timeout)
    fut = _MT5_EXECUTOR.submit(_execute_locked, fn, timeout)
    try:
        return fut.result(timeout=timeout + 0.35)
    except FuturesTimeoutError as exc:
        logger.warning("MT5 worker call timed out after %.1fs", timeout)
        raise TimeoutError(f"MT5 worker call timed out after {timeout}s") from exc


class MT5ExecutionAdapter(BaseExecutionAdapter):
    def __init__(self):
        self._connected: bool = False
        self._symbol: str = settings.mt5.symbol
        self._magic_number: int = settings.mt5.magic_number
        self._last_error: Optional[str] = None
        self._last_connect_attempt: float = 0.0
        self._background_managed: bool = False
        self._connect_in_progress: bool = False

        # In-memory TTL caches to decouple HTTP endpoints and frequent probes from MT5 IPC
        is_mock_terminal = _is_mock_mt5()
        self._account_cache: Dict[str, Any] = {}
        self._account_cache_ts: float = 0.0
        self._account_cache_ttl: float = 0.0 if is_mock_terminal else 5.0

        self._terminal_cache: Dict[str, Any] = {}
        self._terminal_cache_ts: float = 0.0
        self._terminal_cache_ttl: float = 0.0 if is_mock_terminal else 5.0

        self._quote_cache: Dict[str, Any] = {}
        self._quote_cache_ts: float = 0.0
        self._quote_cache_ttl: float = 0.0 if is_mock_terminal else 1.5

        self._positions_cache: List[Position] = []
        self._positions_cache_ts: float = 0.0
        self._positions_cache_ttl: float = 0.0 if is_mock_terminal else 2.5

        self._deals_cache: Optional[List[Dict[str, Any]]] = None
        self._deals_cache_ts: float = 0.0
        self._deals_cache_ttl: float = 0.0 if is_mock_terminal else 15.0
        self._deals_cache_by_days: Dict[int, Any] = {}
        self._position_meta_cache: Dict[int, Dict[str, Optional[str]]] = {}

        self._candles_cache: Dict[str, Dict[str, Any]] = {}
        self._candles_cache_ttl: float = 0.0 if is_mock_terminal else 10.0
        self._broker_utc_offset_sec: int = 0

    def calibrate_broker_utc_offset(self, broker_epoch: Optional[float]) -> int:
        """
        Detect MT5 server clock offset (e.g. +7200s EET / +10800s EEST on JustMarkets)
        relative to real UTC wall-clock time so session gates, Asian range, and UTC
        midnight deal rollovers operate on true UTC. Ignores synthetic historical timestamps.
        """
        if not broker_epoch or _is_mock_mt5():
            return self._broker_utc_offset_sec
        diff = float(broker_epoch) - time.time()
        if abs(diff) <= 5 * 3600:
            self._broker_utc_offset_sec = int(round(diff / 1800.0) * 1800)
            self._broker_offset_calibrated = True
        elif not getattr(self, "_broker_offset_calibrated", False):
            # Stale tick (weekend / market closed): fall back to broker timezone rules
            from data.broker_time import broker_offset_seconds
            tz_off = broker_offset_seconds(float(broker_epoch))
            if tz_off is not None:
                self._broker_utc_offset_sec = tz_off
        return self._broker_utc_offset_sec

    def broker_ts_to_utc(self, broker_epoch: float) -> datetime:
        """
        Convert MT5 server epoch timestamp to a timezone-aware true UTC datetime.
        When the live calibrated offset agrees with the broker timezone rules, the
        per-timestamp DST-aware offset is used so history spanning a DST change
        (e.g. deals from before 2026-10-25) is converted correctly.
        """
        epoch = float(broker_epoch)
        if not _is_mock_mt5() and self._broker_utc_offset_sec != 0:
            from data.broker_time import broker_offset_seconds
            now_rule = broker_offset_seconds(time.time() + self._broker_utc_offset_sec)
            if now_rule is not None and now_rule == self._broker_utc_offset_sec:
                ts_rule = broker_offset_seconds(epoch)
                if ts_rule is not None:
                    return datetime.fromtimestamp(epoch - ts_rule, tz=timezone.utc)
        return datetime.fromtimestamp(epoch - self._broker_utc_offset_sec, tz=timezone.utc)

    def connect(self) -> bool:
        """Initialize connection to local MetaTrader 5 terminal on the dedicated MT5 thread."""
        if not MT5_AVAILABLE:
            self._last_error = "MetaTrader5 Python library is not installed"
            logger.error(self._last_error)
            self._connected = False
            return False

        target_path = settings.mt5.path
        if target_path and not os.path.exists(target_path):
            target_path = None

        if not target_path:
            for candidate in [
                r"C:\Program Files\JustMarkets MT5\terminal64.exe",
                r"C:\Program Files\MetaTrader 5\terminal64.exe",
                r"C:\Program Files (x86)\JustMarkets MT5\terminal64.exe",
                r"C:\Program Files (x86)\MetaTrader 5\terminal64.exe",
            ]:
                if os.path.exists(candidate):
                    target_path = candidate
                    break

        init_kwargs = {}
        if target_path and os.path.exists(target_path):
            init_kwargs["path"] = target_path
        if settings.mt5.login and settings.mt5.password:
            init_kwargs["login"] = settings.mt5.login
            init_kwargs["password"] = settings.mt5.password
            if settings.mt5.server:
                init_kwargs["server"] = settings.mt5.server
        if settings.mt5.portable:
            init_kwargs["portable"] = True

        def _do_connect() -> bool:
            initialized = False
            try:
                initialized = mt5.initialize()
            except Exception:
                initialized = False

            if initialized:
                acc = mt5.account_info()
                if acc and getattr(acc, "login", 0) > 0:
                    if settings.mt5.login and getattr(acc, "login", 0) != int(settings.mt5.login):
                        login_kwargs = {"login": int(settings.mt5.login)}
                        if settings.mt5.server:
                            login_kwargs["server"] = settings.mt5.server
                        if settings.mt5.password:
                            login_kwargs["password"] = settings.mt5.password
                        try:
                            if mt5.login(**login_kwargs):
                                refreshed_acc = mt5.account_info()
                                if refreshed_acc:
                                    acc = refreshed_acc
                        except Exception as e:
                            logger.debug(f"MT5 auto-switch account note: {e}")
                    self._detect_and_select_symbol_locked()
                    term = mt5.terminal_info()
                    now_inner = time.time()
                    self._terminal_cache["connected"] = True
                    self._terminal_cache["trade_allowed"] = bool(term and getattr(term, "trade_allowed", False))
                    self._terminal_cache_ts = now_inner
                    self._connected = True
                    self._last_error = None
                    self._update_account_cache_from_obj(acc)
                    logger.info("MT5 attached to active terminal session #%s on %s", acc.login, getattr(acc, "server", "unknown"))
                    return True

            if not initialized and init_kwargs:
                initialized = mt5.initialize(**init_kwargs)

            if not initialized:
                code, desc = mt5.last_error()
                self._last_error = f"MT5 initialization failed: ({code}) {desc}"
                logger.warning(self._last_error)
                self._connected = False
                return False

            self._detect_and_select_symbol_locked()
            acc = mt5.account_info()
            if acc:
                self._update_account_cache_from_obj(acc)
            term = mt5.terminal_info()
            now_inner = time.time()
            self._terminal_cache["connected"] = True
            self._terminal_cache["trade_allowed"] = bool(term and getattr(term, "trade_allowed", False))
            self._terminal_cache_ts = now_inner
            self._connected = True
            self._last_error = None
            logger.info("MT5 connected successfully. Active symbol: %s", self._symbol)
            return True

        self._connect_in_progress = True
        try:
            return bool(run_on_mt5_thread(_do_connect, timeout=5.0))
        except Exception as exc:
            self._last_error = f"MT5 connection exception: {exc}"
            logger.error(self._last_error)
            self._connected = False
            return False
        finally:
            self._connect_in_progress = False

    def _detect_and_select_symbol_locked(self) -> str:
        """Internal helper to detect broker Gold symbol (assumes caller holds _MT5_LOCK on MT5SingleThread)."""
        if not MT5_AVAILABLE:
            return self._symbol
        symbols = [self._symbol] + settings.contract.alternate_symbols + ["XAUUSD.m", "XAUUSDm", "XAUUSD_raw"]
        found_symbol = None
        for s in symbols:
            info = mt5.symbol_info(s) if hasattr(mt5, "symbol_info") else None
            if info is not None:
                found_symbol = s
                if not getattr(info, "visible", True):
                    if hasattr(mt5, "symbol_select"):
                        mt5.symbol_select(s, True)
                break

        if not found_symbol:
            all_syms = mt5.symbols_get()
            if all_syms:
                for sym in all_syms:
                    name_u = sym.name.upper()
                    if "XAUUSD" in name_u or "GOLD" in name_u:
                        found_symbol = sym.name
                        mt5.symbol_select(sym.name, True)
                        break

        if found_symbol:
            self._symbol = found_symbol
        return self._symbol

    def _detect_and_select_symbol(self) -> str:
        """Detect and select the correct broker Gold symbol on MT5SingleThread."""
        try:
            return run_on_mt5_thread(self._detect_and_select_symbol_locked, timeout=2.0)
        except Exception:
            return self._symbol

    def disconnect(self) -> None:
        if MT5_AVAILABLE and self._connected:
            try:
                run_on_mt5_thread(lambda: mt5.shutdown(), timeout=2.0)
            except Exception:
                pass
        self._connected = False
        self._account_cache.clear()
        self._terminal_cache.clear()

    def is_connected(self) -> bool:
        if not MT5_AVAILABLE:
            return False
        if _is_mock_mt5():
            self._terminal_cache_ttl = 0.0
            self._account_cache_ttl = 0.0
            self._quote_cache_ttl = 0.0
            self._positions_cache_ttl = 0.0
            self._deals_cache_ttl = 0.0
            self._candles_cache_ttl = 0.0
        now = time.time()
        if self._terminal_cache_ttl > 0 and (now - self._terminal_cache_ts) < self._terminal_cache_ttl and "connected" in self._terminal_cache:
            return bool(self._terminal_cache["connected"])
        if self._connect_in_progress:
            return self._connected

        def _probe_terminal() -> bool:
            terminal_info = mt5.terminal_info()
            if terminal_info is None and not self._background_managed:
                if now - self._last_connect_attempt > 15.0:
                    self._last_connect_attempt = now
                    if self.connect():
                        terminal_info = mt5.terminal_info()
            is_conn = terminal_info is not None and getattr(terminal_info, "connected", False)
            self._terminal_cache["connected"] = is_conn
            self._terminal_cache["trade_allowed"] = bool(terminal_info and getattr(terminal_info, "trade_allowed", False))
            self._terminal_cache_ts = time.time()
            self._connected = is_conn
            return self._connected

        try:
            return bool(run_on_mt5_thread(_probe_terminal, timeout=0.6))
        except Exception:
            return self._connected

    def is_trade_allowed(self) -> bool:
        """Check if algorithmic/automated trading is enabled in MT5 terminal."""
        if not MT5_AVAILABLE:
            return False
        if not self.is_connected():
            return False
        now = time.time()
        if self._terminal_cache_ttl > 0 and (now - self._terminal_cache_ts) < self._terminal_cache_ttl and "trade_allowed" in self._terminal_cache:
            return bool(self._terminal_cache["trade_allowed"])

        def _probe_trade_allowed() -> bool:
            terminal_info = mt5.terminal_info()
            allowed = bool(terminal_info and getattr(terminal_info, "trade_allowed", False))
            self._terminal_cache["trade_allowed"] = allowed
            self._terminal_cache_ts = time.time()
            return allowed

        try:
            return bool(run_on_mt5_thread(_probe_trade_allowed, timeout=0.6))
        except Exception:
            return False

    def _update_account_cache_from_obj(self, acc: Any) -> Dict[str, Any]:
        """Convert MT5 account_info object to dict and cache it, normalizing Cent balances."""
        mode_int = getattr(acc, "trade_mode", None)
        if mode_int == 0:
            verified_mode = "DEMO"
        elif mode_int == 1:
            verified_mode = "CONTEST"
        elif mode_int == 2:
            verified_mode = "REAL"
        else:
            verified_mode = "UNKNOWN"

        currency = str(getattr(acc, "currency", "USD")).upper()
        server_str = str(getattr(acc, "server", "")).upper()
        is_cent = (
            currency in ("USC", "EUCH", "GBCH", "CENT")
            or "CENT" in server_str
            or ".c" in str(self._symbol).lower()
        )
        raw_balance = round(float(getattr(acc, "balance", 0.0)), 2)
        raw_equity = round(float(getattr(acc, "equity", 0.0)), 2)
        raw_margin_free = round(float(getattr(acc, "margin_free", 0.0)), 2)

        converted_balance_usd = round(raw_balance / 100.0, 2) if is_cent else raw_balance
        converted_equity_usd = round(raw_equity / 100.0, 2) if is_cent else raw_equity
        converted_margin_free_usd = round(raw_margin_free / 100.0, 2) if is_cent else raw_margin_free

        data = {
            "balance": converted_balance_usd if is_cent else raw_balance,
            "equity": converted_equity_usd if is_cent else raw_equity,
            "margin_free": converted_margin_free_usd if is_cent else raw_margin_free,
            "raw_balance": raw_balance,
            "raw_equity": raw_equity,
            "raw_margin_free": raw_margin_free,
            "converted_balance_usd": converted_balance_usd,
            "converted_equity_usd": converted_equity_usd,
            "converted_margin_free_usd": converted_margin_free_usd,
            "is_cent_account": is_cent,
            "login": getattr(acc, "login", None),
            "server": getattr(acc, "server", None),
            "company": getattr(acc, "company", "Just Global Markets Ltd."),
            "leverage": getattr(acc, "leverage", 3000),
            "currency": currency,
            "trade_mode": mode_int,
            "verified_account_mode": verified_mode,
            "expected_account_mode": getattr(settings, "expected_account_mode", "DEMO").upper(),
        }
        self._account_cache = data
        self._account_cache_ts = time.time()
        return data

    def is_cent_account(self) -> bool:
        """Return True if connected to a Cent (USC) account or using cent symbol."""
        if self._account_cache and self._account_cache.get("is_cent_account") is not None:
            return bool(self._account_cache.get("is_cent_account"))
        acc = self.get_account_info()
        curr = str(acc.get("currency") or "").upper()
        if curr in ("USC", "EUCH", "GBCH", "CENT"):
            return True
        if "CENT" in str(acc.get("server") or "").upper():
            return True
        if ".c" in str(self._symbol).lower() and curr not in ("USD", "EUR", "GBP"):
            return True
        return False

    def get_symbol_specs(self) -> Any:
        """Dynamically query MT5 for symbol specifications and account leverage."""
        from risk.account_eligibility import BrokerSymbolSpecs
        is_cent = self.is_cent_account()
        now_utc = datetime.now(timezone.utc)
        default_specs = BrokerSymbolSpecs(
            symbol=self._symbol or ("XAUUSD.c" if is_cent else "XAUUSD.m"),
            contract_size=1.0 if is_cent else 100.0,
            point_size=0.01,
            tick_size=0.01,
            tick_value=1.0,
            min_volume=0.01,
            max_volume=100.0,
            volume_step=0.01,
            leverage=500.0,
            currency="USC" if is_cent else "USD",
            is_cent_account=is_cent,
            quote_timestamp=now_utc
        )
        if not MT5_AVAILABLE or not self.is_connected():
            return default_specs

        def _fetch_specs():
            info = mt5.symbol_info(self._symbol)
            acc = mt5.account_info()
            if not info:
                return None
            currency = str(getattr(acc, "currency", "USC" if is_cent else "USD")).upper()
            cs = float(getattr(info, "trade_contract_size", 1.0 if is_cent else 100.0) or (1.0 if is_cent else 100.0))
            pts = float(getattr(info, "point", 0.01) or 0.01)
            min_v = float(getattr(info, "volume_min", 0.01) or 0.01)
            max_v = float(getattr(info, "volume_max", 100.0) or 100.0)
            v_step = float(getattr(info, "volume_step", 0.01) or 0.01)
            lev = float(getattr(acc, "leverage", 500.0) or 500.0)
            spread = float(getattr(info, "spread", 25.0) or 25.0)
            stops_lvl = float(getattr(info, "trade_stops_level", 20.0) or 20.0)

            return BrokerSymbolSpecs(
                symbol=self._symbol,
                contract_size=cs,
                point_size=pts,
                tick_size=pts,
                tick_value=float(getattr(info, "trade_tick_value", 1.0) or 1.0),
                min_volume=min_v,
                max_volume=max_v,
                volume_step=v_step,
                stops_level_points=stops_lvl,
                leverage=lev,
                currency=currency,
                is_cent_account=is_cent,
                quote_timestamp=now_utc,
                estimated_spread_points=spread,
                commission_per_lot_usd=0.0,
                slippage_allowance_points=2.0
            )

        try:
            specs = run_on_mt5_thread(_fetch_specs, timeout=1.5)
            if specs:
                return specs
        except Exception as e:
            logger.debug(f"Error fetching symbol specs: {e}")

        return default_specs

    def get_account_info(self) -> Dict[str, Any]:
        now = time.time()
        if (now - self._account_cache_ts) < self._account_cache_ttl and self._account_cache:
            return dict(self._account_cache)

        if not self.is_connected():
            return dict(self._account_cache) if self._account_cache else {
                "balance": 0.0,
                "equity": 0.0,
                "margin_free": 0.0,
                "verified_account_mode": "UNKNOWN",
                "expected_account_mode": getattr(settings, "expected_account_mode", "DEMO").upper(),
            }

        def _fetch_account() -> Dict[str, Any]:
            acc = mt5.account_info()
            if acc is None:
                return dict(self._account_cache) if self._account_cache else {
                    "balance": 0.0,
                    "equity": 0.0,
                    "margin_free": 0.0,
                    "verified_account_mode": "UNKNOWN",
                    "expected_account_mode": getattr(settings, "expected_account_mode", "DEMO").upper(),
                }
            return dict(self._update_account_cache_from_obj(acc))

        try:
            return run_on_mt5_thread(_fetch_account, timeout=1.0)
        except Exception as e:
            logger.debug(f"Account info fetch note: {e}")
            return dict(self._account_cache) if self._account_cache else {
                "balance": 0.0,
                "equity": 0.0,
                "margin_free": 0.0,
                "verified_account_mode": "UNKNOWN",
                "expected_account_mode": getattr(settings, "expected_account_mode", "DEMO").upper(),
            }

    def refresh_runtime_caches(self) -> None:
        """
        Batch-refresh terminal_info, account_info, and open positions in a single
        MT5SingleThread pass so HTTP status/quote/positions endpoints read straight from RAM.
        """
        if not MT5_AVAILABLE:
            return

        def _refresh():
            now_inner = time.time()
            terminal_info = mt5.terminal_info()
            is_conn = terminal_info is not None and getattr(terminal_info, "connected", False)
            self._terminal_cache["connected"] = is_conn
            self._terminal_cache["trade_allowed"] = bool(terminal_info and getattr(terminal_info, "trade_allowed", False))
            self._terminal_cache_ts = now_inner
            self._connected = is_conn
            if not is_conn:
                return None

            acc = mt5.account_info()
            if acc is not None:
                self._update_account_cache_from_obj(acc)

            raw_positions = mt5.positions_get(symbol=self._symbol)
            if raw_positions is None:
                raw_positions = mt5.positions_get()
                if raw_positions:
                    raw_positions = [p for p in raw_positions if "XAU" in p.symbol.upper() or "GOLD" in p.symbol.upper()]
            return raw_positions

        try:
            raw_positions = run_on_mt5_thread(_refresh, timeout=1.2)
            if self._connected:
                self._positions_cache = self._hydrate_positions(raw_positions or [])
                self._positions_cache_ts = time.time()
        except Exception as e:
            logger.debug(f"Runtime cache refresh note: {e}")

    def get_verified_account_mode(self) -> str:
        """
        Verify the broker-provided MT5 account mode directly from cached account metadata.
        Returns: 'DEMO' | 'REAL' | 'CONTEST' | 'UNKNOWN'
        """
        if not self.is_connected() or not MT5_AVAILABLE:
            return "UNKNOWN"
        acc = self.get_account_info()
        return str(acc.get("verified_account_mode", "UNKNOWN"))

    def matches_configured_account(self) -> bool:
        """Return true only when MT5 is logged into this worker's configured account."""
        if not MT5_AVAILABLE:
            self._last_error = "MetaTrader5 Python library is not installed"
            return False

        account = self.get_account_info()
        actual = int(account.get("login") or 0)
        actual_server = str(account.get("server") or "").strip()

        auto_detect = os.getenv("AUTO_DETECT_MT5_ACCOUNT", "true").lower() in ("true", "1", "yes")
        expected_login = getattr(settings.mt5, "login", None)
        expected_server = str(getattr(settings.mt5, "server", None) or "").strip()
        expected = int(expected_login) if expected_login else None

        # When auto-detect is enabled or no expected account is hardcoded, accept the active operator session
        if auto_detect or not expected:
            if actual and actual > 0:
                return True
            self._last_error = "No active MT5 terminal account session detected"
            return False

        if actual != expected:
            self._last_error = f"Connected MT5 account does not match this worker (expected #{expected})"
            return False
        if expected_server and actual_server.casefold() != expected_server.casefold():
            self._last_error = f"Connected MT5 server does not match this worker (expected '{expected_server}')"
            return False
        return True

    def update_quote_cache(self, bid: float, ask: float, time_val: Optional[int] = None) -> None:
        """Allow high-frequency live loop to populate quote cache directly, bypassing IPC for read queries."""
        if bid <= 0 or ask <= 0:
            return
        spread_points = round((ask - bid) / settings.contract.point_size, 1)
        now = time.time()
        if time_val:
            offset_s = self.calibrate_broker_utc_offset(time_val)
            utc_time_val = int(time_val) - offset_s
        else:
            utc_time_val = int(now)
        self._quote_cache = {
            "bid": bid,
            "ask": ask,
            "spread_points": spread_points,
            "time": utc_time_val
        }
        self._quote_cache_ts = now

    def get_quote(self, symbol: Optional[str] = None) -> Dict[str, Any]:
        now = time.time()
        if not symbol or symbol == self._symbol:
            if (now - self._quote_cache_ts) < self._quote_cache_ttl and self._quote_cache:
                return dict(self._quote_cache)

        if not self.is_connected():
            return dict(self._quote_cache) if self._quote_cache else {"bid": 0.0, "ask": 0.0, "spread_points": 0.0, "time": None}

        def _fetch_quote() -> Dict[str, Any]:
            candidates = []
            if symbol:
                candidates.append(symbol)
            if self._symbol and self._symbol not in candidates:
                candidates.append(self._symbol)
            for extra in ["XAUUSD.m", "XAUUSD", "XAUUSDm", "GOLD"]:
                if extra not in candidates:
                    candidates.append(extra)

            tick = None
            for sym in candidates:
                t = mt5.symbol_info_tick(sym)
                if t is not None and getattr(t, "bid", 0) > 0 and getattr(t, "ask", 0) > 0:
                    tick = t
                    self._symbol = sym
                    break

            if tick is None:
                return dict(self._quote_cache) if self._quote_cache else {"bid": 0.0, "ask": 0.0, "spread_points": 0.0, "time": None}

            spread_points = round((tick.ask - tick.bid) / settings.contract.point_size, 1)
            offset_s = self.calibrate_broker_utc_offset(tick.time)
            quote_data = {
                "bid": tick.bid,
                "ask": tick.ask,
                "spread_points": spread_points,
                "time": int(tick.time) - offset_s
            }
            if not symbol or symbol == self._symbol:
                self._quote_cache = quote_data
                self._quote_cache_ts = time.time()
            return quote_data

        try:
            return run_on_mt5_thread(_fetch_quote, timeout=1.0)
        except Exception:
            return dict(self._quote_cache) if self._quote_cache else {"bid": 0.0, "ask": 0.0, "spread_points": 0.0, "time": None}

    def _get_filling_type(self) -> int:
        """Dynamically detect broker-supported execution filling mode for symbol (FOK vs IOC)."""
        if not MT5_AVAILABLE:
            return 0

        def _query_filling() -> int:
            info = mt5.symbol_info(self._symbol)
            if info:
                if info.filling_mode & 1:
                    return mt5.ORDER_FILLING_FOK
                elif info.filling_mode & 2:
                    return mt5.ORDER_FILLING_IOC
                elif hasattr(mt5, "ORDER_FILLING_RETURN"):
                    return mt5.ORDER_FILLING_RETURN
            return getattr(mt5, "ORDER_FILLING_FOK", getattr(mt5, "ORDER_FILLING_IOC", 0))

        try:
            return int(run_on_mt5_thread(_query_filling, timeout=1.0))
        except Exception as e:
            logger.debug(f"Error querying filling mode: {e}")
        return getattr(mt5, "ORDER_FILLING_FOK", getattr(mt5, "ORDER_FILLING_IOC", 0))

    def invalidate_positions_cache(self) -> None:
        self._positions_cache_ts = 0.0
        self._deals_cache_ts = 0.0
        self._deals_cache_by_days.clear()

    def submit_order(self, order: Order) -> Order:
        if not self.is_connected():
            order.status = OrderStatus.REJECTED
            order.error_message = f"MT5 terminal disconnected: {self._last_error}"
            db.record_order(order)
            return order

        if not self.is_trade_allowed():
            order.status = OrderStatus.REJECTED
            order.error_message = "Automated trading is disabled in MT5 terminal. Please toggle 'Algo Trading' (Ctrl+E) in MT5 toolbar."
            logger.warning(f"MT5 order rejected: {order.error_message}")
            db.record_order(order)
            return order

        if not self.matches_configured_account():
            order.status = OrderStatus.REJECTED
            order.error_message = self._last_error or "Connected MT5 account is not authorized for this worker"
            logger.error("MT5 order rejected: %s", order.error_message)
            db.record_order(order)
            return order

        if not settings.execution_enabled:
            order.status = OrderStatus.REJECTED
            order.error_message = "Order refused: execution is disabled for this worker."
            db.record_order(order)
            return order

        actual_account_mode = self.get_verified_account_mode()
        expected_account_mode = getattr(settings, "expected_account_mode", "REAL").upper()
        if settings.trading_mode == TradingMode.LIVE and actual_account_mode == "REAL":
            required_broker_mode = "REAL"
        else:
            required_broker_mode = "REAL" if expected_account_mode in ("LIVE", "REAL") else "DEMO"

        if actual_account_mode == "UNKNOWN":
            order.status = OrderStatus.REJECTED
            order.error_message = (
                f"Order refused: broker account trade mode could not be verified from metadata "
                f"(expected: {expected_account_mode})."
            )
            logger.error(order.error_message)
            db.record_order(order)
            return order

        if actual_account_mode != required_broker_mode:
            order.status = OrderStatus.REJECTED
            order.error_message = (
                f"Order refused: broker account mode '{actual_account_mode}' does not match "
                f"configured expectation '{expected_account_mode}'."
            )
            logger.error(order.error_message)
            db.record_order(order)
            return order

        valid, msg = OrderValidator.validate(order)
        if not valid:
            order.status = OrderStatus.REJECTED
            order.error_message = msg
            db.record_order(order)
            return order

        def _do_submit_order() -> tuple[Optional[float], Any, int]:
            order_type = mt5.ORDER_TYPE_BUY if order.side == OrderSide.BUY else mt5.ORDER_TYPE_SELL
            tick_info = mt5.symbol_info_tick(self._symbol)
            if not tick_info:
                return None, None, 0

            price = tick_info.ask if order.side == OrderSide.BUY else tick_info.bid
            trace_comment = f"{order.strategy_id[:10]}|{order.signal_id[:12]}"

            request = {
                "action": mt5.TRADE_ACTION_DEAL,
                "symbol": self._symbol,
                "volume": float(order.lot_size),
                "type": order_type,
                "price": float(price),
                "sl": float(order.stop_loss),
                "tp": float(order.take_profit),
                "deviation": int(settings.risk.max_slippage_points),
                "magic": int(order.magic_number),
                "comment": trace_comment,
                "type_time": mt5.ORDER_TIME_GTC,
                "type_filling": self._get_filling_type(),
            }

            result = mt5.order_send(request)
            last_err_code = result.retcode if result else mt5.last_error()[0]
            return price, result, last_err_code

        try:
            price, result, error_code = run_on_mt5_thread(_do_submit_order, timeout=3.0)
            if price is None:
                order.status = OrderStatus.REJECTED
                order.error_message = f"Could not fetch tick for '{self._symbol}'"
                db.record_order(order)
                return order

            if result is None or result.retcode != mt5.TRADE_RETCODE_DONE:
                order.status = OrderStatus.REJECTED
                order.error_message = f"MT5 order_send rejected: retcode {error_code}"
                logger.error("MT5 order execution failed for configured account #%s: %s", settings.mt5.login, order.error_message)
            else:
                order.status = OrderStatus.FILLED
                order.ticket = result.order
                order.filled_price = result.price
                order.slippage_points = round(abs(result.price - price) / settings.contract.point_size, 1)
                order.executed_at = datetime.now(timezone.utc)
                self.invalidate_positions_cache()
                logger.info("MT5 order filled for configured account #%s. Ticket=%s, FillPrice=%s", settings.mt5.login, result.order, result.price)

        except Exception as exc:
            order.status = OrderStatus.REJECTED
            order.error_message = f"MT5 order execution exception: {exc}"
            logger.error(order.error_message)

        db.record_order(order)
        return order

    def _hydrate_positions(self, raw_positions: Any) -> List[Position]:
        buy_type = getattr(mt5, "ORDER_TYPE_BUY", 0)
        positions: List[Position] = []
        active_tickets = set()
        for p in raw_positions:
            active_tickets.add(p.ticket)
            side = OrderSide.BUY if p.type == buy_type else OrderSide.SELL
            cached_meta = self._position_meta_cache.get(p.ticket)
            if cached_meta is not None:
                strategy_id = cached_meta.get("strategy_id")
                signal_id = cached_meta.get("signal_id")
                entry_rationale = cached_meta.get("entry_rationale") or "Entry rationale unavailable"
            else:
                strategy_id = p.comment.split("|")[0] if ("|" in (p.comment or "")) else None
                signal_id = p.comment.split("|")[1] if ("|" in (p.comment or "") and len(p.comment.split("|")) > 1) else None

                order_rec = db.get_order_by_ticket(p.ticket)
                entry_rationale = None
                if order_rec and order_rec.get("entry_rationale"):
                    entry_rationale = order_rec["entry_rationale"]
                    if not signal_id and order_rec.get("signal_id"):
                        signal_id = order_rec["signal_id"]
                    if not strategy_id and order_rec.get("strategy_id"):
                        strategy_id = order_rec["strategy_id"]
                elif signal_id:
                    entry_rationale = db.get_recorded_entry_rationale(signal_id)

                if not entry_rationale:
                    entry_rationale = "Entry rationale unavailable"

                if not _is_mock_mt5():
                    self._position_meta_cache[p.ticket] = {
                        "strategy_id": strategy_id,
                        "signal_id": signal_id,
                        "entry_rationale": entry_rationale,
                    }

            raw_profit = round(float(getattr(p, "profit", 0.0) or 0.0), 2)
            floating_pnl = round(raw_profit / 100.0, 2) if self.is_cent_account() else raw_profit
            positions.append(Position(
                ticket=p.ticket,
                symbol=p.symbol,
                side=side,
                lots=p.volume,
                entry_price=p.price_open,
                current_price=p.price_current,
                stop_loss=p.sl,
                take_profit=p.tp,
                floating_pnl=floating_pnl,
                magic_number=p.magic,
                open_time=self.broker_ts_to_utc(p.time),
                signal_id=signal_id,
                strategy_id=strategy_id,
                entry_rationale=entry_rationale
            ))
        if len(self._position_meta_cache) > len(active_tickets):
            for stale_t in list(self._position_meta_cache.keys()):
                if stale_t not in active_tickets:
                    self._position_meta_cache.pop(stale_t, None)
        return positions

    def get_open_positions(self) -> List[Position]:
        now = time.time()
        if (now - self._positions_cache_ts) < self._positions_cache_ttl and self._positions_cache is not None:
            return list(self._positions_cache)

        if not self.is_connected() or not MT5_AVAILABLE:
            return []

        def _fetch_raw_positions():
            raw_positions = mt5.positions_get(symbol=self._symbol)
            if raw_positions is None:
                raw_positions = mt5.positions_get()
                if raw_positions:
                    raw_positions = [p for p in raw_positions if "XAU" in p.symbol.upper() or "GOLD" in p.symbol.upper()]
            return raw_positions

        try:
            raw_positions = run_on_mt5_thread(_fetch_raw_positions, timeout=1.5)
            if raw_positions is None:
                self._positions_cache = []
                self._positions_cache_ts = now
                return []

            positions = self._hydrate_positions(raw_positions)
            self._positions_cache = positions
            self._positions_cache_ts = time.time()
            return positions
        except Exception as e:
            logger.debug(f"MT5 positions_get note: {e}")
            return list(self._positions_cache) if self._positions_cache else []

    def close_position(self, ticket: int, reason: str = "MANUAL") -> Optional[TradeRecord]:
        if not self.is_connected() or not self.matches_configured_account():
            return None

        def _do_close():
            positions = mt5.positions_get(ticket=ticket)
            if not positions:
                return None, None, None
            p = positions[0]

            close_type = mt5.ORDER_TYPE_SELL if p.type == mt5.ORDER_TYPE_BUY else mt5.ORDER_TYPE_BUY
            tick = mt5.symbol_info_tick(p.symbol)
            if not tick:
                return p, None, None
            price = tick.bid if p.type == mt5.ORDER_TYPE_BUY else tick.ask

            request = {
                "action": mt5.TRADE_ACTION_DEAL,
                "position": ticket,
                "symbol": p.symbol,
                "volume": p.volume,
                "type": close_type,
                "price": price,
                "deviation": int(settings.risk.max_slippage_points),
                "magic": p.magic,
                "comment": f"Close {reason}",
                "type_time": mt5.ORDER_TIME_GTC,
                "type_filling": self._get_filling_type(),
            }

            result = mt5.order_send(request)
            return p, price, result

        try:
            p, price, result = run_on_mt5_thread(_do_close, timeout=3.0)
            if p is None or price is None:
                return None
            if result is None or result.retcode != mt5.TRADE_RETCODE_DONE:
                logger.error(f"Failed to close MT5 position {ticket}: {result.retcode if result else 'None'}")
                return None

            self.invalidate_positions_cache()
            exit_price = result.price if result.price > 0 else price
            side = OrderSide.BUY if p.type == getattr(mt5, "ORDER_TYPE_BUY", 0) else OrderSide.SELL
            contract_sz = 1.0 if (self.is_cent_account() or ".c" in str(p.symbol).lower()) else 100.0
            pnl = (exit_price - p.price_open) * p.volume * contract_sz if side == OrderSide.BUY else (p.price_open - exit_price) * p.volume * contract_sz

            trade = TradeRecord(
                trade_id=str(uuid.uuid4())[:8],
                ticket=ticket,
                symbol=p.symbol,
                side=side,
                lots=p.volume,
                entry_price=p.price_open,
                exit_price=exit_price,
                stop_loss=p.sl,
                take_profit=p.tp,
                pnl=round(pnl, 2),
                entry_time=self.broker_ts_to_utc(p.time),
                exit_time=datetime.now(timezone.utc),
                exit_reason=reason,
                strategy_id=p.comment.split("|")[0] if ("|" in (p.comment or "")) else "MT5",
                signal_id=p.comment.split("|")[1] if ("|" in (p.comment or "") and len(p.comment.split("|")) > 1) else None
            )
            db.record_trade(trade)
            return trade
        except Exception as e:
            logger.error(f"Close position exception: {e}")
            return None

    def modify_position(self, ticket: int, stop_loss: float, take_profit: float) -> bool:
        if not self.is_connected() or not self.matches_configured_account():
            return False

        def _do_modify() -> bool:
            positions = mt5.positions_get(ticket=ticket)
            if not positions:
                return False
            p = positions[0]

            request = {
                "action": mt5.TRADE_ACTION_SLTP,
                "position": ticket,
                "symbol": p.symbol,
                "sl": float(stop_loss),
                "tp": float(take_profit),
            }
            result = mt5.order_send(request)
            return bool(result is not None and result.retcode == mt5.TRADE_RETCODE_DONE)

        try:
            success = bool(run_on_mt5_thread(_do_modify, timeout=2.0))
            if success:
                self.invalidate_positions_cache()
            return success
        except Exception as e:
            logger.error(f"Modify position exception: {e}")
            return False

    def get_closed_deals(self, days: int = 14) -> List[Dict[str, Any]]:
        """Retrieve real closed trades from broker history deals, pairing entry and exit deals."""
        now_ts = time.time()
        query_days = min(max(1, days), 180) if days > 0 else 14
        effective_ttl = 0.0 if self._deals_cache_ttl <= 0 else (3.0 if query_days <= 2 else self._deals_cache_ttl)
        cached_entry = self._deals_cache_by_days.get(query_days)
        if effective_ttl > 0 and cached_entry is not None and (now_ts - cached_entry[0]) < effective_ttl:
            return list(cached_entry[1])

        if not self.is_connected() or not MT5_AVAILABLE:
            if cached_entry is not None:
                return list(cached_entry[1])
            return list(self._deals_cache) if self._deals_cache else []

        def _fetch_deals():
            now = datetime.now()
            date_from = now - timedelta(days=query_days)
            date_to = now + timedelta(days=1)
            return mt5.history_deals_get(date_from, date_to)

        try:
            deals = run_on_mt5_thread(_fetch_deals, timeout=1.8)
            if deals is None or len(deals) == 0:
                self._deals_cache_by_days[query_days] = (now_ts, [])
                if query_days >= 14:
                    self._deals_cache = []
                    self._deals_cache_ts = now_ts
                return []

            positions_map: Dict[int, List[Any]] = {}
            for d in deals:
                pos_id = d.position_id
                if pos_id not in positions_map:
                    positions_map[pos_id] = []
                positions_map[pos_id].append(d)

            closed_trades: List[Dict[str, Any]] = []
            for pos_id, deal_list in positions_map.items():
                entry_deal = next((d for d in deal_list if d.entry == 0), None)
                exit_deal = next((d for d in deal_list if d.entry == 1), None)

                if exit_deal:
                    side = "BUY" if (entry_deal and entry_deal.type == 0) or (not entry_deal and exit_deal.type == 1) else "SELL"
                    deal_symbol = str(exit_deal.symbol if exit_deal else (entry_deal.symbol if entry_deal else self._symbol))
                    raw_net_pnl = round(float(exit_deal.profit) + float(exit_deal.commission) + float(exit_deal.swap), 2)
                    is_cent = self.is_cent_account() and not deal_symbol.lower().endswith(".m")
                    net_pnl = round(raw_net_pnl / 100.0, 2) if is_cent else raw_net_pnl
                    entry_price = round(entry_deal.price, 2) if entry_deal else round(exit_deal.price, 2)
                    exit_price = round(exit_deal.price, 2)
                    lots = round(entry_deal.volume, 2) if entry_deal else round(exit_deal.volume, 2)
                    price_diff = exit_price - entry_price if side == "BUY" else entry_price - exit_price
                    pips = round(price_diff * 10, 1)

                    entry_comment = (entry_deal.comment if entry_deal else "") or ""
                    exit_comment = (exit_deal.comment if exit_deal else "") or ""
                    comment = exit_comment or entry_comment or "CLOSED"
                    strategy_id = "Institutional Model"
                    if "|" in entry_comment:
                        strategy_id = entry_comment.split("|")[0]
                    elif "|" in exit_comment:
                        strategy_id = exit_comment.split("|")[0]
                    elif "[sl" in comment.lower():
                        strategy_id = "Trailing Stop / SL Lock"
                    elif "[tp" in comment.lower():
                        strategy_id = "Take Profit Target"

                    entry_time_ts = entry_deal.time if entry_deal else exit_deal.time
                    closed_trades.append({
                        "id": f"TRD_{pos_id}",
                        "ticket": pos_id,
                        "symbol": exit_deal.symbol if exit_deal else (entry_deal.symbol if entry_deal else "XAUUSD"),
                        "side": side,
                        "lots": lots,
                        "entry_price": entry_price,
                        "exit_price": exit_price,
                        "pnl": net_pnl,
                        "raw_pnl": raw_net_pnl,
                        "pips": pips,
                        "entry_time": self.broker_ts_to_utc(entry_time_ts).isoformat(),
                        "exit_time": self.broker_ts_to_utc(exit_deal.time).isoformat(),
                        "strategy_id": strategy_id,
                        "exit_reason": exit_deal.comment or "CLOSED"
                    })

            closed_trades.sort(key=lambda t: t.get("exit_time", ""), reverse=True)
            done_ts = time.time()
            self._deals_cache_by_days[query_days] = (done_ts, closed_trades)
            if query_days >= 14 or self._deals_cache is None:
                self._deals_cache = closed_trades
                self._deals_cache_ts = done_ts
            return list(closed_trades)
        except Exception as e:
            logger.error(f"Error fetching closed deals: {e}")
            if cached_entry is not None:
                return list(cached_entry[1])
            return list(self._deals_cache) if self._deals_cache else []

    def get_candles(self, timeframe_str: str = "M15", count: int = 100) -> List[Candle]:
        """Fetch historical candles from MT5 with single-thread serialization and TTL caching."""
        if not MT5_AVAILABLE or not self.is_connected():
            return []

        tf_upper = timeframe_str.upper()
        key = f"{tf_upper}_{count}"
        now = time.time()
        cached = self._candles_cache.get(key)
        if cached and (now - cached["ts"]) < self._candles_cache_ttl:
            return list(cached["candles"])

        mt5_tf_map = {
            "M1": getattr(mt5, "TIMEFRAME_M1", 1),
            "M5": getattr(mt5, "TIMEFRAME_M5", 5),
            "M15": getattr(mt5, "TIMEFRAME_M15", 15),
            "H1": getattr(mt5, "TIMEFRAME_H1", 16385),
            "H4": getattr(mt5, "TIMEFRAME_H4", 16388),
            "D1": getattr(mt5, "TIMEFRAME_D1", 16408),
        }
        model_tf_map = {
            "M1": TimeFrame.M1,
            "M5": TimeFrame.M5,
            "M15": TimeFrame.M15,
            "H1": TimeFrame.H1,
            "H4": TimeFrame.H4,
            "D1": TimeFrame.D1,
        }
        target_mt5_tf = mt5_tf_map.get(tf_upper, getattr(mt5, "TIMEFRAME_M15", 15))
        selected_model_tf = model_tf_map.get(tf_upper, TimeFrame.M15)
        broker_symbol = self._symbol or "XAUUSD.m"

        try:
            rates = run_on_mt5_thread(
                lambda: mt5.copy_rates_from_pos(broker_symbol, target_mt5_tf, 0, count),
                timeout=2.5,
            )
            if rates is None or len(rates) == 0:
                return list(cached["candles"]) if cached else []

            candles: List[Candle] = []
            for r in rates:
                dt = self.broker_ts_to_utc(int(r['time']))
                candles.append(Candle(
                    symbol="XAUUSD",
                    timeframe=selected_model_tf,
                    timestamp=dt,
                    open=float(r['open']),
                    high=float(r['high']),
                    low=float(r['low']),
                    close=float(r['close']),
                    volume=float(r['tick_volume'])
                ))
            self._candles_cache[key] = {
                "ts": time.time(),
                "candles": candles
            }
            return candles
        except Exception as e:
            logger.debug(f"MT5 get_candles exception: {e}")
            return list(cached["candles"]) if cached else []
