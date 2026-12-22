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

        self._positions_cache: Optional[List[Position]] = None
        self._positions_cache_ts: float = 0.0
        self._positions_cache_ttl: float = 0.0 if is_mock_terminal else 2.5
        self._position_snapshot_verified: bool = False
        self._position_snapshot_error: Optional[str] = "No successful broker position snapshot yet"
        self._position_snapshot_error_ts: Optional[str] = None
        self._unprotected_position_tickets: set[int] = set()
        self._unreconciled_orders: Dict[str, Order] = {}

        self._history_snapshot_verified: bool = False
        self._history_snapshot_error: Optional[str] = "No successful broker history snapshot yet"
        self._history_snapshot_error_ts: Optional[str] = None
        self._history_snapshot_success_ts: Optional[str] = None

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
        # The account currency is authoritative. A .c symbol suffix alone must
        # never scale a USD-denominated account balance by 1/100.
        is_cent = currency in {"USC", "CENT"}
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
        return curr in {"USC", "CENT"}

    def get_symbol_specs(self) -> Any:
        """Return fresh broker specs; do not synthesize defaults for live risk calculations."""
        from risk.account_eligibility import BrokerSymbolSpecs
        if not MT5_AVAILABLE or not self.is_connected():
            return None

        def _fetch_specs():
            info = mt5.symbol_info(self._symbol)
            account = mt5.account_info()
            if info is None or account is None:
                return None
            currency = str(getattr(account, "currency", "")).upper()
            if currency not in {"USD", "USC", "CENT"}:
                raise ValueError(f"Unsupported account currency for USD risk sizing: {currency or 'UNKNOWN'}")
            values = {
                "contract_size": float(getattr(info, "trade_contract_size", 0.0) or 0.0),
                "point_size": float(getattr(info, "point", 0.0) or 0.0),
                "min_volume": float(getattr(info, "volume_min", 0.0) or 0.0),
                "max_volume": float(getattr(info, "volume_max", 0.0) or 0.0),
                "volume_step": float(getattr(info, "volume_step", 0.0) or 0.0),
            }
            if any(value <= 0 for value in values.values()):
                raise ValueError(f"Invalid broker symbol specifications: {values}")
            now_utc = datetime.now(timezone.utc)
            return BrokerSymbolSpecs(
                symbol=self._symbol,
                contract_size=values["contract_size"],
                point_size=values["point_size"],
                tick_size=float(getattr(info, "trade_tick_size", values["point_size"]) or values["point_size"]),
                tick_value=float(getattr(info, "trade_tick_value", 0.0) or 0.0),
                min_volume=values["min_volume"],
                max_volume=values["max_volume"],
                volume_step=values["volume_step"],
                stops_level_points=float(getattr(info, "trade_stops_level", 0.0) or 0.0),
                leverage=float(getattr(account, "leverage", 0.0) or 0.0),
                currency=currency,
                # Equity/history are normalized separately. XAUUSD price movement
                # times the broker's actual contract size is already USD risk.
                account_currency_to_usd=1.0,
                is_cent_account=currency in {"USC", "CENT"},
                quote_timestamp=now_utc,
                estimated_spread_points=float(getattr(info, "spread", 0.0) or 0.0),
                commission_per_lot_usd=float(getattr(settings.risk, "estimated_commission_per_lot_usd", 6.0)),
                slippage_allowance_points=float(getattr(settings.risk, "max_slippage_points", 20.0)),
            )

        try:
            return run_on_mt5_thread(_fetch_specs, timeout=1.5)
        except Exception as exc:
            logger.error("Could not verify broker symbol specifications: %s", exc)
            return None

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

    def _query_raw_positions(self) -> Any:
        """Fetch all broker positions or raise; None is an MT5 error, never an empty result."""
        raw_positions = mt5.positions_get(symbol=self._symbol)
        if raw_positions is None:
            symbol_error = mt5.last_error() if hasattr(mt5, "last_error") else "unknown MT5 error"
            raw_positions = mt5.positions_get()
            if raw_positions is None:
                account_error = mt5.last_error() if hasattr(mt5, "last_error") else "unknown MT5 error"
                raise RuntimeError(
                    f"positions_get failed for symbol ({symbol_error}) and account ({account_error})"
                )
            raw_positions = [
                p for p in raw_positions
                if "XAU" in str(getattr(p, "symbol", "")).upper()
                or "GOLD" in str(getattr(p, "symbol", "")).upper()
            ]
        return raw_positions

    def _record_position_query_error(self, error: Any) -> None:
        self._position_snapshot_verified = False
        self._position_snapshot_error = str(error)
        self._position_snapshot_error_ts = datetime.now(timezone.utc).isoformat()
        logger.error("MT5 position snapshot unavailable at %s: %s", self._position_snapshot_error_ts, self._position_snapshot_error)

    def _accept_position_snapshot(self, raw_positions: Any) -> List[Position]:
        positions = self._hydrate_positions(raw_positions)
        self._positions_cache = positions
        self._positions_cache_ts = time.time()
        active_tickets = {int(position.ticket) for position in positions}
        self._unprotected_position_tickets.intersection_update(active_tickets)

        for order_id, order in list(self._unreconciled_orders.items()):
            matches = [
                position for position in positions
                if position.symbol == self._symbol
                and position.magic_number == order.magic_number
                and position.side == order.side
            ]
            if order.position_ticket:
                by_position = [position for position in matches if position.ticket == order.position_ticket]
                if by_position:
                    matches = by_position
            if len(matches) != 1 and order.broker_order_id:
                by_order = [position for position in matches if position.ticket == order.broker_order_id]
                if by_order:
                    matches = by_order
            if len(matches) != 1 and order.signal_id:
                by_signal = [
                    position for position in matches
                    if position.signal_id and str(position.signal_id).startswith(order.signal_id[:12])
                ]
                if by_signal:
                    matches = by_signal
            if len(matches) > 1 and order.actual_volume:
                by_volume = [
                    position for position in matches
                    if abs(position.lots - order.actual_volume) <= max(0.0001, settings.contract.lot_step / 2)
                ]
                if len(by_volume) == 1:
                    matches = by_volume
            if len(matches) != 1:
                continue
            position = matches[0]
            order.position_ticket = int(position.ticket)
            order.ticket = int(position.ticket)
            covered = position.stop_loss > 0 and (
                (order.side == OrderSide.BUY and position.stop_loss < position.entry_price)
                or (order.side == OrderSide.SELL and position.stop_loss > position.entry_price)
            )
            order.protective_stop_verified = bool(covered)
            if covered:
                order.error_message = None
            else:
                self._unprotected_position_tickets.add(int(position.ticket))
                order.error_message = f"Protective stop coverage not confirmed for filled position {position.ticket}"
            db.record_order(order)
            self._unreconciled_orders.pop(order_id, None)

        for position in positions:
            covered = position.stop_loss > 0 and (
                (position.side == OrderSide.BUY and position.stop_loss < position.entry_price)
                or (position.side == OrderSide.SELL and position.stop_loss > position.entry_price)
            )
            if covered:
                self._unprotected_position_tickets.discard(position.ticket)
            else:
                self._unprotected_position_tickets.add(int(position.ticket))
        self._position_snapshot_verified = not self._unprotected_position_tickets and not self._unreconciled_orders
        if self._unprotected_position_tickets:
            self._position_snapshot_error = (
                "Protective stop is not confirmed for position(s): "
                + ",".join(str(ticket) for ticket in sorted(self._unprotected_position_tickets))
            )
            self._position_snapshot_error_ts = datetime.now(timezone.utc).isoformat()
        elif self._unreconciled_orders:
            self._position_snapshot_error = "One or more executed orders are awaiting broker position reconciliation"
            self._position_snapshot_error_ts = datetime.now(timezone.utc).isoformat()
        else:
            self._position_snapshot_error = None
            self._position_snapshot_error_ts = None
        return list(positions)

    def get_position_state_status(self) -> Dict[str, Any]:
        """Expose whether cached positions represent a fresh, successful broker snapshot."""
        now = time.time()
        freshness = max(float(self._positions_cache_ttl), 2.5)
        age = max(0.0, now - self._positions_cache_ts) if self._positions_cache_ts else None
        fresh = bool(
            self._position_snapshot_verified
            and self._positions_cache is not None
            and age is not None
            and age <= freshness
        )
        if not fresh and self._position_snapshot_verified:
            self._position_snapshot_verified = False
            self._position_snapshot_error = "Last successful broker position snapshot is stale"
            self._position_snapshot_error_ts = datetime.now(timezone.utc).isoformat()
        fresh = fresh and not self._unprotected_position_tickets and not self._unreconciled_orders
        return {
            "verified": fresh,
            "stale": self._positions_cache is not None and not fresh,
            "snapshot_age_seconds": age,
            "last_success_at": datetime.fromtimestamp(self._positions_cache_ts, timezone.utc).isoformat()
            if self._positions_cache_ts else None,
            "last_error": self._position_snapshot_error,
            "last_error_at": self._position_snapshot_error_ts,
        }

    def refresh_runtime_caches(self) -> None:
        """Refresh account and position caches without replacing good data on a failed query."""
        if not MT5_AVAILABLE:
            self._record_position_query_error("MetaTrader5 Python library is unavailable")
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
                raise RuntimeError("MT5 terminal is disconnected")

            acc = mt5.account_info()
            if acc is not None:
                self._update_account_cache_from_obj(acc)
            return self._query_raw_positions()

        try:
            raw_positions = run_on_mt5_thread(_refresh, timeout=1.2)
            self._accept_position_snapshot(raw_positions)
        except Exception as exc:
            self._record_position_query_error(exc)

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
        # A write can change broker exposure; require a new successful snapshot before another entry.
        self._positions_cache_ts = 0.0
        self._position_snapshot_verified = False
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

        def _do_submit_order() -> tuple[Optional[float], Any, int, Optional[str]]:
            order_type = mt5.ORDER_TYPE_BUY if order.side == OrderSide.BUY else mt5.ORDER_TYPE_SELL
            tick_info = mt5.symbol_info_tick(self._symbol)
            if not tick_info:
                return None, None, 0, None

            bid_px = float(getattr(tick_info, "bid", 0.0) or 0.0)
            ask_px = float(getattr(tick_info, "ask", 0.0) or 0.0)
            price = ask_px if order.side == OrderSide.BUY else bid_px

            sym_info = mt5.symbol_info(self._symbol) if hasattr(mt5, "symbol_info") else None
            point = float(getattr(sym_info, "point", 0.0) or settings.contract.point_size or 0.01)
            raw_digits = getattr(sym_info, "digits", None)
            digits = int(raw_digits) if isinstance(raw_digits, int) and 0 <= raw_digits <= 8 else 2
            stops_level_pts = float(getattr(sym_info, "trade_stops_level", 0.0) or 0.0)
            min_stop_dist = stops_level_pts * point

            sl_px = round(float(order.stop_loss), digits) if order.stop_loss else 0.0
            tp_px = round(float(order.take_profit), digits) if order.take_profit else 0.0

            # Pre-validate SL/TP against live MT5 closing-side quote & trade_stops_level to prevent retcode 10016
            if order.side == OrderSide.BUY:
                ref_px = bid_px if bid_px > 0 else price
                if sl_px > 0 and (sl_px >= ref_px or (ref_px - sl_px) < (min_stop_dist - 1e-9)):
                    return (
                        price,
                        None,
                        10016,
                        f"INVALID_STOPS_PRECHECK: BUY SL {sl_px} violates live bid {ref_px} / stops_level {stops_level_pts:.0f} pts",
                    )
                if tp_px > 0 and (tp_px <= ref_px or (tp_px - ref_px) < (min_stop_dist - 1e-9)):
                    return (
                        price,
                        None,
                        10016,
                        f"INVALID_STOPS_PRECHECK: BUY TP {tp_px} violates live bid {ref_px} / stops_level {stops_level_pts:.0f} pts",
                    )
            else:
                ref_px = ask_px if ask_px > 0 else price
                if sl_px > 0 and (sl_px <= ref_px or (sl_px - ref_px) < (min_stop_dist - 1e-9)):
                    return (
                        price,
                        None,
                        10016,
                        f"INVALID_STOPS_PRECHECK: SELL SL {sl_px} violates live ask {ref_px} / stops_level {stops_level_pts:.0f} pts",
                    )
                if tp_px > 0 and (tp_px >= ref_px or (ref_px - tp_px) < (min_stop_dist - 1e-9)):
                    return (
                        price,
                        None,
                        10016,
                        f"INVALID_STOPS_PRECHECK: SELL TP {tp_px} violates live ask {ref_px} / stops_level {stops_level_pts:.0f} pts",
                    )

            trace_comment = f"{order.strategy_id[:10]}|{order.signal_id[:12]}"

            request = {
                "action": mt5.TRADE_ACTION_DEAL,
                "symbol": self._symbol,
                "volume": float(order.lot_size),
                "type": order_type,
                "price": round(float(price), digits),
                "sl": sl_px,
                "tp": tp_px,
                "deviation": int(settings.risk.max_slippage_points),
                "magic": int(order.magic_number),
                "comment": trace_comment,
                "type_time": mt5.ORDER_TIME_GTC,
                "type_filling": self._get_filling_type(),
            }

            result = mt5.order_send(request)
            last_err_code = result.retcode if result else mt5.last_error()[0]
            return price, result, last_err_code, None

        try:
            price, result, error_code, precheck_error = run_on_mt5_thread(_do_submit_order, timeout=3.0)
            if precheck_error:
                order.status = OrderStatus.REJECTED
                order.error_message = precheck_error
                logger.warning("MT5 order precheck rejected: %s", precheck_error)
                db.record_order(order)
                return order
            if price is None:
                order.status = OrderStatus.REJECTED
                order.error_message = f"Could not fetch tick for '{self._symbol}'"
                db.record_order(order)
                return order

            done_code = getattr(mt5, "TRADE_RETCODE_DONE", 10009)
            partial_code = getattr(mt5, "TRADE_RETCODE_DONE_PARTIAL", 10010)
            placed_code = getattr(mt5, "TRADE_RETCODE_PLACED", 10008)
            if result is None or error_code == placed_code:
                order.status = OrderStatus.EXECUTION_UNKNOWN
                order.broker_order_id = int(getattr(result, "order", 0) or 0) or None if result is not None else None
                order.error_message = f"MT5 order may be accepted but fill is not confirmed (retcode {error_code}); reconcile before retry"
                self._unreconciled_orders[order.order_id] = order
                self.invalidate_positions_cache()
                logger.critical(order.error_message)
                db.record_system_event(
                    severity="CRITICAL", component="MT5ExecutionAdapter",
                    event_type="ORDER_EXECUTION_UNKNOWN", message=order.error_message,
                    correlation_id=order.order_id,
                )
                db.record_order(order)
                return order

            if error_code not in (done_code, partial_code):
                order.status = OrderStatus.REJECTED
                order.error_message = f"MT5 order_send rejected: retcode {error_code}"
                logger.error("MT5 order execution failed for configured account #%s: %s", settings.mt5.login, order.error_message)
            else:
                requested_volume = float(order.lot_size)
                reported_volume = getattr(result, "volume", None)
                actual_volume = requested_volume if reported_volume is None and error_code == done_code else float(reported_volume or 0.0)
                if not (actual_volume > 0.0 and actual_volume <= requested_volume + max(1e-8, settings.contract.lot_step / 2)):
                    order.status = OrderStatus.EXECUTION_UNKNOWN
                    order.error_message = f"MT5 reported fill retcode {error_code} with unverifiable volume {reported_volume!r}; reconcile before retry"
                    order.broker_order_id = int(getattr(result, "order", 0) or 0) or None
                    order.broker_deal_id = int(getattr(result, "deal", 0) or 0) or None
                    order.position_ticket = int(getattr(result, "position", 0) or 0) or None
                    self._unreconciled_orders[order.order_id] = order
                    self.invalidate_positions_cache()
                    logger.critical(order.error_message)
                    db.record_system_event(
                        severity="CRITICAL", component="MT5ExecutionAdapter",
                        event_type="ORDER_FILL_VOLUME_UNVERIFIED", message=order.error_message,
                        correlation_id=order.order_id,
                    )
                else:
                    order.actual_volume = round(min(actual_volume, requested_volume), 8)
                    order.lot_size = order.actual_volume
                    order.broker_order_id = int(getattr(result, "order", 0) or 0) or None
                    order.broker_deal_id = int(getattr(result, "deal", 0) or 0) or None
                    order.position_ticket = int(getattr(result, "position", 0) or 0) or None
                    order.ticket = order.position_ticket or order.broker_order_id
                    order.status = OrderStatus.PARTIALLY_FILLED if error_code == partial_code else OrderStatus.FILLED
                    order.filled_price = float(getattr(result, "price", 0.0) or price)
                    order.slippage_points = round(abs(order.filled_price - price) / settings.contract.point_size, 1)
                    order.executed_at = datetime.now(timezone.utc)
                    # Persist before reconciliation so a crash cannot trigger an unsafe retry.
                    self._unreconciled_orders[order.order_id] = order
                    self.invalidate_positions_cache()
                    db.record_order(order)
                    self._reconcile_order_fill(order)
                    logger.info(
                        "MT5 order %s for configured account #%s: order=%s deal=%s position=%s volume=%.4f/%.4f price=%s stop_verified=%s",
                        order.status.value, settings.mt5.login, order.broker_order_id,
                        order.broker_deal_id, order.position_ticket, order.actual_volume,
                        requested_volume, order.filled_price, order.protective_stop_verified,
                    )

        except Exception as exc:
            # The request may have reached the terminal before an IPC timeout or exception.
            # Keep it non-retryable until a successful broker reconciliation resolves it.
            order.status = OrderStatus.EXECUTION_UNKNOWN
            order.error_message = f"MT5 order execution status unknown: {exc}; reconcile before retry"
            self._unreconciled_orders[order.order_id] = order
            self.invalidate_positions_cache()
            logger.error(order.error_message)
            db.record_system_event(
                severity="CRITICAL", component="MT5ExecutionAdapter",
                event_type="ORDER_EXECUTION_UNKNOWN", message=order.error_message,
                correlation_id=order.order_id,
            )

        db.record_order(order)
        return order

    def _reconcile_order_fill(self, order: Order) -> None:
        """Read broker positions after a fill and confirm actual volume and SL coverage."""
        positions = self.get_open_positions()
        status = self.get_position_state_status()
        candidates = [
            position for position in positions
            if position.symbol == self._symbol
            and position.magic_number == order.magic_number
            and position.side == order.side
        ]
        if order.position_ticket:
            matching = [position for position in candidates if position.ticket == order.position_ticket]
            if matching:
                candidates = matching
        if len(candidates) != 1 and order.broker_order_id:
            matching = [position for position in candidates if position.ticket == order.broker_order_id]
            if matching:
                candidates = matching
        if len(candidates) != 1 and order.signal_id:
            matching = [
                position for position in candidates
                if position.signal_id and str(position.signal_id).startswith(order.signal_id[:12])
            ]
            if matching:
                candidates = matching
        if len(candidates) > 1 and order.actual_volume:
            by_volume = [
                position for position in candidates
                if abs(position.lots - order.actual_volume) <= max(0.0001, settings.contract.lot_step / 2)
            ]
            if len(by_volume) == 1:
                candidates = by_volume
        if len(candidates) == 1 and status.get("verified"):
            position = candidates[0]
            order.position_ticket = int(position.ticket)
            order.ticket = int(position.ticket)
            covered = position.stop_loss > 0 and (
                (order.side == OrderSide.BUY and position.stop_loss < position.entry_price)
                or (order.side == OrderSide.SELL and position.stop_loss > position.entry_price)
            )
            order.protective_stop_verified = bool(covered)
            if not covered:
                self._unprotected_position_tickets.add(int(position.ticket))
                self._position_snapshot_verified = False
                order.error_message = f"Protective stop coverage not verified for filled position {position.ticket}"
                logger.critical("Filled MT5 position %s has no verified protective stop; new entries are blocked", position.ticket)
                db.record_system_event(
                    severity="CRITICAL",
                    component="MT5ExecutionAdapter",
                    event_type="FILLED_POSITION_STOP_UNVERIFIED",
                    message=order.error_message,
                    correlation_id=order.order_id,
                )
            return
        if order.position_ticket and order.protective_stop_verified is not None:
            # The accepted snapshot matched this fill; _accept_position_snapshot has
            # already recorded whether its broker-side stop covers the exposure.
            db.record_order(order)
            return

        order.protective_stop_verified = False
        order.error_message = (
            f"Fill requires reconciliation; order={order.broker_order_id}, deal={order.broker_deal_id}, "
            f"matched_positions={len(candidates)}, snapshot_verified={status.get('verified')}"
        )
        self._unreconciled_orders[order.order_id] = order
        self._position_snapshot_verified = False
        self._position_snapshot_error = order.error_message
        self._position_snapshot_error_ts = datetime.now(timezone.utc).isoformat()
        logger.critical("MT5 fill could not be reconciled to a broker position: %s", order.error_message)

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
        if (
            self._position_snapshot_verified
            and self._positions_cache is not None
            and (now - self._positions_cache_ts) < self._positions_cache_ttl
        ):
            return list(self._positions_cache)

        if not self.is_connected() or not MT5_AVAILABLE:
            self._record_position_query_error(
                self._last_error or "MT5 terminal disconnected; broker positions cannot be verified"
            )
            return list(self._positions_cache or [])

        try:
            raw_positions = run_on_mt5_thread(self._query_raw_positions, timeout=1.5)
            return self._accept_position_snapshot(raw_positions)
        except Exception as exc:
            # Preserve the last good snapshot for visibility; status remains unverified so entries fail closed.
            self._record_position_query_error(exc)
            return list(self._positions_cache or [])

    def close_position(self, ticket: int, reason: str = "MANUAL") -> Optional[TradeRecord]:
        if ticket is None or int(ticket) <= 0:
            logger.error("Refusing MT5 close request with invalid position ticket: %r", ticket)
            return None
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
            def _get_contract_size() -> float:
                symbol_info = mt5.symbol_info(p.symbol)
                return float(getattr(symbol_info, "trade_contract_size", 0.0) or 0.0) if symbol_info else 0.0

            contract_sz = run_on_mt5_thread(_get_contract_size, timeout=1.0)
            if contract_sz <= 0:
                logger.error("Cannot journal close PnL for %s: broker contract size is unavailable", p.symbol)
                return None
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

    def get_history_state_status(self) -> Dict[str, Any]:
        return {
            "verified": self._history_snapshot_verified,
            "last_success_at": self._history_snapshot_success_ts,
            "last_error": self._history_snapshot_error,
            "last_error_at": self._history_snapshot_error_ts,
        }

    def get_closed_deals(self, days: int = 14) -> Optional[List[Dict[str, Any]]]:
        """Return exit-deal events; None means retrieval failed, [] means successful empty history."""
        now_ts = time.time()
        query_days = min(max(1, days), 180) if days > 0 else 14
        effective_ttl = 0.0 if self._deals_cache_ttl <= 0 else min(3.0, self._deals_cache_ttl)
        cached_entry = self._deals_cache_by_days.get(query_days)
        if effective_ttl > 0 and cached_entry is not None and (now_ts - cached_entry[0]) < effective_ttl:
            self._history_snapshot_verified = True
            return list(cached_entry[1])

        if not self.is_connected() or not MT5_AVAILABLE:
            self._history_snapshot_verified = False
            self._history_snapshot_error = "MT5 terminal disconnected; broker history cannot be verified"
            self._history_snapshot_error_ts = datetime.now(timezone.utc).isoformat()
            return None

        def _fetch_deals():
            # MT5 history boundaries are UTC; pass naive UTC datetimes as required by its IPC API.
            now = datetime.now(timezone.utc).replace(tzinfo=None)
            date_from = now - timedelta(days=query_days)
            date_to = now + timedelta(days=1)
            return mt5.history_deals_get(date_from, date_to)

        try:
            deals = run_on_mt5_thread(_fetch_deals, timeout=1.8)
            if deals is None:
                mt5_error = run_on_mt5_thread(mt5.last_error, timeout=0.5) if hasattr(mt5, "last_error") else "unknown MT5 error"
                raise RuntimeError(f"history_deals_get returned None: {mt5_error}")

            # A successful empty tuple is a valid empty history response.
            # MT5 history responses should be unique by ticket. Ignore exact duplicate
            # rows, but fail closed if the same deal ticket carries conflicting facts.
            unique_deals: List[Any] = []
            seen_deal_rows: Dict[int, tuple[Any, ...]] = {}
            signature_fields = (
                "position_id", "entry", "type", "time_msc", "time", "volume", "price",
                "profit", "commission", "swap", "fee", "symbol", "comment",
            )
            for deal in deals:
                deal_ticket = int(getattr(deal, "ticket", 0) or 0)
                if deal_ticket <= 0:
                    unique_deals.append(deal)
                    continue
                signature = tuple(getattr(deal, field, None) for field in signature_fields)
                prior = seen_deal_rows.get(deal_ticket)
                if prior is not None:
                    if prior != signature:
                        raise ValueError(f"History contains conflicting rows for deal ticket {deal_ticket}")
                    continue
                seen_deal_rows[deal_ticket] = signature
                unique_deals.append(deal)

            positions_map: Dict[int, List[Any]] = {}
            entry_code = getattr(mt5, "DEAL_ENTRY_IN", 0)
            exit_codes = {
                getattr(mt5, "DEAL_ENTRY_OUT", 1),
                getattr(mt5, "DEAL_ENTRY_OUT_BY", 3),
                getattr(mt5, "DEAL_ENTRY_INOUT", 2),
            }
            for deal in unique_deals:
                position_id = int(getattr(deal, "position_id", 0) or 0)
                if position_id:
                    positions_map.setdefault(position_id, []).append(deal)
                elif getattr(deal, "entry", None) in exit_codes:
                    raise ValueError("History contains an exit deal without a position identifier")

            cent_account = self.is_cent_account()
            closed_events: List[Dict[str, Any]] = []

            def cost_of(deal: Any) -> float:
                return (
                    float(getattr(deal, "commission", 0.0) or 0.0)
                    + float(getattr(deal, "swap", 0.0) or 0.0)
                    + float(getattr(deal, "fee", 0.0) or 0.0)
                )

            for position_id, group in positions_map.items():
                ordered = sorted(group, key=lambda item: (int(getattr(item, "time_msc", 0) or 0), int(getattr(item, "ticket", 0) or 0)))
                entries = [item for item in ordered if getattr(item, "entry", None) == entry_code]
                exits = [item for item in ordered if getattr(item, "entry", None) in exit_codes]
                if not exits:
                    continue
                if not entries:
                    raise ValueError(f"History is missing entry deals for exited position {position_id}")

                entry_volume = sum(abs(float(getattr(item, "volume", 0.0) or 0.0)) for item in entries)
                if entry_volume <= 0:
                    raise ValueError(f"History entry volume is invalid for exited position {position_id}")
                entry_commission_total = sum(float(getattr(item, "commission", 0.0) or 0.0) for item in entries)
                entry_swap_total = sum(float(getattr(item, "swap", 0.0) or 0.0) for item in entries)
                entry_fee_total = sum(float(getattr(item, "fee", 0.0) or 0.0) for item in entries)
                entry_price = (
                    sum(float(item.price) * abs(float(item.volume)) for item in entries) / entry_volume
                    if entry_volume > 0 else float(exits[0].price)
                )
                first_entry = entries[0] if entries else None
                entry_type = getattr(first_entry, "type", None)
                remaining_entry_volume = entry_volume
                cumulative_exit_volume = 0.0
                all_position_net = sum(float(getattr(item, "profit", 0.0) or 0.0) + cost_of(item) for item in exits)
                all_position_net += sum(cost_of(item) for item in entries)
                for exit_deal in exits:
                    exit_volume = abs(float(getattr(exit_deal, "volume", 0.0) or 0.0))
                    allocated_volume = min(remaining_entry_volume, exit_volume)
                    allocation = allocated_volume / entry_volume if entry_volume > 0 else 0.0
                    remaining_entry_volume = max(0.0, remaining_entry_volume - allocated_volume)
                    entry_commission_share = entry_commission_total * allocation
                    entry_swap_share = entry_swap_total * allocation
                    entry_fee_share = entry_fee_total * allocation
                    entry_cost_share = entry_commission_share + entry_swap_share + entry_fee_share
                    exit_commission = float(getattr(exit_deal, "commission", 0.0) or 0.0)
                    exit_swap = float(getattr(exit_deal, "swap", 0.0) or 0.0)
                    exit_fee = float(getattr(exit_deal, "fee", 0.0) or 0.0)
                    raw_profit = float(getattr(exit_deal, "profit", 0.0) or 0.0)
                    raw_net = raw_profit + exit_commission + exit_swap + exit_fee + entry_cost_share
                    cumulative_exit_volume += exit_volume
                    position_closed = bool(entry_volume > 0 and cumulative_exit_volume + max(1e-8, entry_volume * 1e-6) >= entry_volume)
                    conversion = 100.0 if cent_account else 1.0
                    net_pnl = round(raw_net / conversion, 2)
                    exit_type = getattr(exit_deal, "type", None)
                    side = "BUY" if (entry_type == getattr(mt5, "DEAL_TYPE_BUY", 0) or (first_entry is None and exit_type == getattr(mt5, "DEAL_TYPE_SELL", 1))) else "SELL"
                    entry_comment = str(getattr(first_entry, "comment", "") or "")
                    exit_comment = str(getattr(exit_deal, "comment", "") or "")
                    strategy_id = entry_comment.split("|")[0] if "|" in entry_comment else "Institutional Model"
                    deal_id = int(getattr(exit_deal, "ticket", 0) or 0)
                    if deal_id <= 0:
                        raise ValueError(f"History exit deal for position {position_id} has no stable deal ticket")
                    exit_time_ts = getattr(exit_deal, "time", 0)
                    entry_time_ts = getattr(first_entry, "time", exit_time_ts)
                    closed_events.append({
                        "id": f"DEAL_{deal_id}",
                        "ticket": deal_id,
                        "deal_id": deal_id,
                        "position_id": position_id,
                        "symbol": str(getattr(exit_deal, "symbol", self._symbol)),
                        "side": side,
                        "lots": round(exit_volume, 4),
                        "entry_price": round(entry_price, 5),
                        "exit_price": round(float(getattr(exit_deal, "price", entry_price)), 5),
                        "pnl": net_pnl,
                        "raw_pnl": round(raw_net, 2),
                        "commission": round((exit_commission + entry_commission_share) / conversion, 2),
                        "swap": round((exit_swap + entry_swap_share) / conversion, 2),
                        "fee": round((exit_fee + entry_fee_share) / conversion, 2),
                        "position_closed": position_closed,
                        "position_realized_pnl": round(all_position_net / conversion, 2),
                        "entry_time": self.broker_ts_to_utc(entry_time_ts).isoformat(),
                        "exit_time": self.broker_ts_to_utc(exit_time_ts).isoformat(),
                        "strategy_id": strategy_id,
                        "exit_reason": exit_comment or "CLOSED",
                    })

            closed_events.sort(key=lambda item: (item.get("exit_time", ""), item.get("deal_id", 0)), reverse=True)
            done_ts = time.time()
            self._deals_cache_by_days[query_days] = (done_ts, closed_events)
            if query_days >= 14 or self._deals_cache is None:
                self._deals_cache = list(closed_events)
                self._deals_cache_ts = done_ts
            self._history_snapshot_verified = True
            self._history_snapshot_error = None
            self._history_snapshot_error_ts = None
            self._history_snapshot_success_ts = datetime.now(timezone.utc).isoformat()
            return list(closed_events)
        except Exception as exc:
            self._history_snapshot_verified = False
            self._history_snapshot_error = str(exc)
            self._history_snapshot_error_ts = datetime.now(timezone.utc).isoformat()
            logger.error("MT5 history snapshot unavailable at %s: %s", self._history_snapshot_error_ts, exc)
            # Keep the cache for diagnostics only; do not return it as a successful reconciliation.
            return None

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
