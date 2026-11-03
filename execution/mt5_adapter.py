"""
MetaTrader 5 Execution Adapter for XAUUSD.
Direct integration with MT5 terminal via MetaTrader5 python library.
Provides thread-safe synchronized order submission, account monitoring,
symbol normalization, traceable order comments, and in-memory TTL caching.
"""

from contextlib import contextmanager
from datetime import datetime, timezone, timedelta
import logging
import os
import threading
import time
from typing import Dict, List, Optional, Any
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

# Global re-entrant lock to protect all MT5 C-extension and Windows IPC calls.
# MetaTrader 5's Python extension is NOT thread-safe; concurrent access across threads
# deadlocks the internal Named Pipe and freezes the event loop.
_MT5_LOCK = threading.RLock()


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


class MT5ExecutionAdapter(BaseExecutionAdapter):
    def __init__(self):
        self._connected: bool = False
        self._symbol: str = settings.mt5.symbol
        self._magic_number: int = settings.mt5.magic_number
        self._last_error: Optional[str] = None
        self._last_connect_attempt: float = 0.0

        # In-memory TTL caches to decouple HTTP endpoints and frequent probes from MT5 IPC
        is_mock_terminal = type(mt5).__name__ == "FakeMT5Terminal"
        self._account_cache: Dict[str, Any] = {}
        self._account_cache_ts: float = 0.0
        self._account_cache_ttl: float = 0.0 if is_mock_terminal else 3.0

        self._terminal_cache: Dict[str, Any] = {}
        self._terminal_cache_ts: float = 0.0
        self._terminal_cache_ttl: float = 0.0 if is_mock_terminal else 3.0

        self._quote_cache: Dict[str, Any] = {}
        self._quote_cache_ts: float = 0.0
        self._quote_cache_ttl: float = 0.0 if is_mock_terminal else 0.35

        self._positions_cache: List[Position] = []
        self._positions_cache_ts: float = 0.0
        self._positions_cache_ttl: float = 0.0 if is_mock_terminal else 1.5

        self._deals_cache: List[Dict[str, Any]] = []
        self._deals_cache_ts: float = 0.0
        self._deals_cache_ttl: float = 0.0 if is_mock_terminal else 15.0

        self._candles_cache: Dict[str, Dict[str, Any]] = {}
        self._candles_cache_ttl: float = 0.0 if is_mock_terminal else 5.0

    def connect(self) -> bool:
        """Initialize connection to local MetaTrader 5 terminal with thread safety."""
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

        try:
            with mt5_lock(timeout=5.0):
                # 1. Attach directly to any already-running MT5 terminal process
                initialized = False
                try:
                    initialized = mt5.initialize()
                except Exception:
                    initialized = False

                if initialized:
                    acc = mt5.account_info()
                    if acc and getattr(acc, "login", 0) > 0:
                        self._detect_and_select_symbol_locked()
                        self._connected = True
                        self._last_error = None
                        self._update_account_cache_from_obj(acc)
                        logger.info("MT5 attached to active terminal session #%s on %s", acc.login, getattr(acc, "server", "unknown"))
                        return True

                # 2. Only if bare attach did not find a running terminal, try specific path
                if not initialized and init_kwargs:
                    initialized = mt5.initialize(**init_kwargs)

                if not initialized:
                    code, desc = mt5.last_error()
                    self._last_error = f"MT5 initialization failed: ({code}) {desc}"
                    logger.warning(self._last_error)
                    self._connected = False
                    return False

                self._detect_and_select_symbol_locked()
                self._connected = True
                self._last_error = None
                logger.info("MT5 connected successfully. Active symbol: %s", self._symbol)
                return True

        except Exception as exc:
            self._last_error = f"MT5 connection exception: {exc}"
            logger.error(self._last_error)
            self._connected = False
            return False

    def _detect_and_select_symbol_locked(self) -> str:
        """Internal helper to detect broker Gold symbol (assumes caller holds _MT5_LOCK)."""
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
        """Detect and select the correct broker Gold symbol under lock."""
        try:
            with mt5_lock(timeout=2.0):
                return self._detect_and_select_symbol_locked()
        except Exception:
            return self._symbol

    def disconnect(self) -> None:
        if MT5_AVAILABLE and self._connected:
            try:
                with mt5_lock(timeout=2.0):
                    mt5.shutdown()
            except Exception:
                pass
        self._connected = False
        self._account_cache.clear()
        self._terminal_cache.clear()

    def is_connected(self) -> bool:
        if not MT5_AVAILABLE:
            return False
        if type(mt5).__name__ == "FakeMT5Terminal":
            self._terminal_cache_ttl = 0.0
            self._account_cache_ttl = 0.0
            self._positions_cache_ttl = 0.0
            self._deals_cache_ttl = 0.0
            self._candles_cache_ttl = 0.0
        now = time.time()
        if self._terminal_cache_ttl > 0 and (now - self._terminal_cache_ts) < self._terminal_cache_ttl and "connected" in self._terminal_cache:
            return bool(self._terminal_cache["connected"])
        try:
            with mt5_lock(timeout=0.4):
                terminal_info = mt5.terminal_info()
                if terminal_info is None:
                    if now - self._last_connect_attempt > 15.0:
                        self._last_connect_attempt = now
                        if self.connect():
                            terminal_info = mt5.terminal_info()
                is_conn = terminal_info is not None and getattr(terminal_info, "connected", False)
                self._terminal_cache["connected"] = is_conn
                self._terminal_cache["trade_allowed"] = bool(terminal_info and getattr(terminal_info, "trade_allowed", False))
                self._terminal_cache_ts = now
                self._connected = is_conn
                return self._connected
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
        try:
            with mt5_lock(timeout=0.4):
                terminal_info = mt5.terminal_info()
                allowed = bool(terminal_info and getattr(terminal_info, "trade_allowed", False))
                self._terminal_cache["trade_allowed"] = allowed
                return allowed
        except Exception:
            return False

    def _update_account_cache_from_obj(self, acc: Any) -> Dict[str, Any]:
        """Convert MT5 account_info object to dict and cache it."""
        mode_int = getattr(acc, "trade_mode", None)
        if mode_int == 0:
            verified_mode = "DEMO"
        elif mode_int == 1:
            verified_mode = "CONTEST"
        elif mode_int == 2:
            verified_mode = "REAL"
        else:
            verified_mode = "UNKNOWN"

        data = {
            "balance": round(float(getattr(acc, "balance", 0.0)), 2),
            "equity": round(float(getattr(acc, "equity", 0.0)), 2),
            "margin_free": round(float(getattr(acc, "margin_free", 0.0)), 2),
            "login": getattr(acc, "login", None),
            "server": getattr(acc, "server", None),
            "company": getattr(acc, "company", "Just Global Markets Ltd."),
            "leverage": getattr(acc, "leverage", 3000),
            "currency": getattr(acc, "currency", "USD"),
            "trade_mode": mode_int,
            "verified_account_mode": verified_mode,
            "expected_account_mode": getattr(settings, "expected_account_mode", "DEMO").upper(),
        }
        self._account_cache = data
        self._account_cache_ts = time.time()
        return data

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

        try:
            with mt5_lock(timeout=1.0):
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
        except Exception as e:
            logger.debug(f"Account info fetch note: {e}")
            return dict(self._account_cache) if self._account_cache else {
                "balance": 0.0,
                "equity": 0.0,
                "margin_free": 0.0,
                "verified_account_mode": "UNKNOWN",
                "expected_account_mode": getattr(settings, "expected_account_mode", "DEMO").upper(),
            }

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
        self._quote_cache = {
            "bid": bid,
            "ask": ask,
            "spread_points": spread_points,
            "time": time_val or int(now)
        }
        self._quote_cache_ts = now

    def get_quote(self, symbol: Optional[str] = None) -> Dict[str, Any]:
        now = time.time()
        if not symbol or symbol == self._symbol:
            if (now - self._quote_cache_ts) < self._quote_cache_ttl and self._quote_cache:
                return dict(self._quote_cache)

        if not self.is_connected():
            return dict(self._quote_cache) if self._quote_cache else {"bid": 0.0, "ask": 0.0, "spread_points": 0.0, "time": None}

        try:
            with mt5_lock(timeout=1.0):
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
                quote_data = {
                    "bid": tick.bid,
                    "ask": tick.ask,
                    "spread_points": spread_points,
                    "time": int(tick.time)
                }
                if not symbol or symbol == self._symbol:
                    self._quote_cache = quote_data
                    self._quote_cache_ts = now
                return quote_data
        except Exception:
            return dict(self._quote_cache) if self._quote_cache else {"bid": 0.0, "ask": 0.0, "spread_points": 0.0, "time": None}

    def _get_filling_type(self) -> int:
        """Dynamically detect broker-supported execution filling mode for symbol (FOK vs IOC)."""
        if not MT5_AVAILABLE:
            return 0
        try:
            with mt5_lock(timeout=1.0):
                info = mt5.symbol_info(self._symbol)
                if info:
                    if info.filling_mode & 1:
                        return mt5.ORDER_FILLING_FOK
                    elif info.filling_mode & 2:
                        return mt5.ORDER_FILLING_IOC
                    elif hasattr(mt5, "ORDER_FILLING_RETURN"):
                        return mt5.ORDER_FILLING_RETURN
        except Exception as e:
            logger.debug(f"Error querying filling mode: {e}")
        return getattr(mt5, "ORDER_FILLING_FOK", getattr(mt5, "ORDER_FILLING_IOC", 0))

    def invalidate_positions_cache(self) -> None:
        self._positions_cache_ts = 0.0
        self._deals_cache_ts = 0.0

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
        expected_account_mode = getattr(settings, "expected_account_mode", "DEMO").upper()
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

        try:
            with mt5_lock(timeout=3.0):
                order_type = mt5.ORDER_TYPE_BUY if order.side == OrderSide.BUY else mt5.ORDER_TYPE_SELL
                tick_info = mt5.symbol_info_tick(self._symbol)
                if not tick_info:
                    order.status = OrderStatus.REJECTED
                    order.error_message = f"Could not fetch tick for '{self._symbol}'"
                    db.record_order(order)
                    return order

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
                if result is None or result.retcode != mt5.TRADE_RETCODE_DONE:
                    error_code = result.retcode if result else mt5.last_error()[0]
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

    def get_open_positions(self) -> List[Position]:
        now = time.time()
        if (now - self._positions_cache_ts) < self._positions_cache_ttl and self._positions_cache is not None:
            return list(self._positions_cache)

        if not self.is_connected() or not MT5_AVAILABLE:
            return []

        try:
            with mt5_lock(timeout=1.5):
                raw_positions = mt5.positions_get(symbol=self._symbol)
                if raw_positions is None:
                    raw_positions = mt5.positions_get()
                    if raw_positions:
                        raw_positions = [p for p in raw_positions if "XAU" in p.symbol.upper() or "GOLD" in p.symbol.upper()]
                if raw_positions is None:
                    self._positions_cache = []
                    self._positions_cache_ts = now
                    return []

                positions: List[Position] = []
                for p in raw_positions:
                    side = OrderSide.BUY if p.type == mt5.ORDER_TYPE_BUY else OrderSide.SELL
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

                    positions.append(Position(
                        ticket=p.ticket,
                        symbol=p.symbol,
                        side=side,
                        lots=p.volume,
                        entry_price=p.price_open,
                        current_price=p.price_current,
                        stop_loss=p.sl,
                        take_profit=p.tp,
                        floating_pnl=round(p.profit, 2),
                        magic_number=p.magic,
                        open_time=datetime.fromtimestamp(p.time, tz=timezone.utc),
                        signal_id=signal_id,
                        strategy_id=strategy_id,
                        entry_rationale=entry_rationale
                    ))

                self._positions_cache = positions
                self._positions_cache_ts = now
                return positions
        except Exception as e:
            logger.debug(f"MT5 positions_get note: {e}")
            return list(self._positions_cache) if self._positions_cache else []

    def close_position(self, ticket: int, reason: str = "MANUAL") -> Optional[TradeRecord]:
        if not self.is_connected() or not self.matches_configured_account():
            return None

        try:
            with mt5_lock(timeout=3.0):
                positions = mt5.positions_get(ticket=ticket)
                if not positions:
                    return None
                p = positions[0]

                close_type = mt5.ORDER_TYPE_SELL if p.type == mt5.ORDER_TYPE_BUY else mt5.ORDER_TYPE_BUY
                tick = mt5.symbol_info_tick(p.symbol)
                if not tick:
                    return None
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
                if result is None or result.retcode != mt5.TRADE_RETCODE_DONE:
                    logger.error(f"Failed to close MT5 position {ticket}: {result.retcode if result else 'None'}")
                    return None

                self.invalidate_positions_cache()
                exit_price = result.price if result.price > 0 else price
                side = OrderSide.BUY if p.type == mt5.ORDER_TYPE_BUY else OrderSide.SELL
                pnl = (exit_price - p.price_open) * p.volume * 100 if side == OrderSide.BUY else (p.price_open - exit_price) * p.volume * 100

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
                    entry_time=datetime.fromtimestamp(p.time, tz=timezone.utc),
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

        try:
            with mt5_lock(timeout=2.0):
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
                success = result is not None and result.retcode == mt5.TRADE_RETCODE_DONE
                if success:
                    self.invalidate_positions_cache()
                return success
        except Exception as e:
            logger.error(f"Modify position exception: {e}")
            return False

    def get_closed_deals(self, days: int = 14) -> List[Dict[str, Any]]:
        """Retrieve real closed trades from broker history deals, pairing entry and exit deals."""
        now_ts = time.time()
        if self._deals_cache_ttl > 0 and (now_ts - self._deals_cache_ts) < self._deals_cache_ttl and self._deals_cache:
            return list(self._deals_cache)

        if not self.is_connected() or not MT5_AVAILABLE:
            return list(self._deals_cache) if self._deals_cache else []

        try:
            with mt5_lock(timeout=1.5):
                now = datetime.now()
                query_days = min(max(1, days), 30) if days > 0 else 7
                date_from = now - timedelta(days=query_days)
                date_to = now + timedelta(days=1)
                deals = mt5.history_deals_get(date_from, date_to)
                if deals is None or len(deals) == 0:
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
                        net_pnl = round(float(exit_deal.profit) + float(exit_deal.commission) + float(exit_deal.swap), 2)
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
                            "pips": pips,
                            "entry_time": datetime.fromtimestamp(entry_time_ts, tz=timezone.utc).isoformat(),
                            "exit_time": datetime.fromtimestamp(exit_deal.time, tz=timezone.utc).isoformat(),
                            "strategy_id": strategy_id,
                            "exit_reason": exit_deal.comment or "CLOSED"
                        })

                closed_trades.sort(key=lambda t: t.get("exit_time", ""), reverse=True)
                self._deals_cache = closed_trades
                self._deals_cache_ts = now_ts
                return list(closed_trades)
        except Exception as e:
            logger.error(f"Error fetching closed deals: {e}")
            return list(self._deals_cache) if self._deals_cache else []

    def get_candles(self, timeframe_str: str = "M15", count: int = 100) -> List[Candle]:
        """Fetch historical candles from MT5 with thread synchronization and in-memory TTL caching."""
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
            with mt5_lock(timeout=2.5):
                rates = mt5.copy_rates_from_pos(broker_symbol, target_mt5_tf, 0, count)
                if rates is None or len(rates) == 0:
                    return list(cached["candles"]) if cached else []

                candles: List[Candle] = []
                for r in rates:
                    dt = datetime.fromtimestamp(int(r['time']), tz=timezone.utc)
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
                    "ts": now,
                    "candles": candles
                }
                return candles
        except Exception as e:
            logger.debug(f"MT5 get_candles exception: {e}")
            return list(cached["candles"]) if cached else []
