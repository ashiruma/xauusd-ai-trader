"""
Real-Time CME COMEX GC Feed Connectors (Databento GLBX.MDP3 & Tradovate WebSocket),
plus two verification-only sources:
- DatabentoReplayFeed: replays a real historical GLBX.MDP3 capture (.dbn / .dbn.zst).
- PaxgProxySandboxFeed: free public gold-token (PAXGUSDT) L2 book + aggressor trades.
  This is NOT CME data and is never tradeable; it exists to exercise the live pipeline.
Strictly fail-closed when credentials or packages are unavailable - never fabricates L2/footprint data.
"""

import asyncio
from datetime import datetime, timezone
import json
import logging
import math
import os
import threading
import time
from typing import Any, Callable, Dict, Iterable, List, Optional, Tuple
import uuid

import httpx

try:
    import websockets  # type: ignore
except ImportError:
    websockets = None  # type: ignore

from config.settings import settings
from orderflow.engine import OrderFlowEngine, orderflow_engine
from orderflow.models import AggressorSide, DomLevel, DomSnapshot, OrderFlowTradePrint

logger = logging.getLogger(__name__)

_DBN_UNDEF_PRICE = 9223372036854775807  # INT64_MAX in DBN fixed-point

# DBN record types (rtype) relevant to GLBX.MDP3 MBP-10 / trades streams
_DBN_RTYPE_DATA = {0x00, 0x01, 0x0A}  # MBP-0 (trades), MBP-1, MBP-10
_DBN_RTYPE_ERROR = 0x15
_DBN_RTYPE_SYMBOL_MAPPING = 0x16
_DBN_RTYPE_SYSTEM = 0x17


def classify_databento_record(record: Any) -> str:
    """
    Classify a Databento record as DATA, SYMBOL_MAPPING, SYSTEM, ERROR or UNKNOWN.
    Control records must never update order flow state or freshness timestamps.
    """
    name = type(record).__name__
    if name.startswith("ErrorMsg"):
        return "ERROR"
    if name.startswith("SymbolMappingMsg"):
        return "SYMBOL_MAPPING"
    if name.startswith("SystemMsg"):
        return "SYSTEM"
    if name in ("Mbp10Msg", "Mbp1Msg", "TradeMsg", "MBP10Msg", "MBP1Msg"):
        return "DATA"

    rtype = _get_field(record, "rtype")
    if rtype is None:
        hd = _get_field(record, "hd")
        rtype = _get_field(hd, "rtype") if hd is not None else None
    if rtype is not None:
        try:
            rtype_int = int(rtype)
        except (TypeError, ValueError):
            rtype_int = None
        if rtype_int is not None:
            if rtype_int in _DBN_RTYPE_DATA:
                return "DATA"
            if rtype_int == _DBN_RTYPE_ERROR:
                return "ERROR"
            if rtype_int == _DBN_RTYPE_SYMBOL_MAPPING:
                return "SYMBOL_MAPPING"
            if rtype_int == _DBN_RTYPE_SYSTEM:
                return "SYSTEM"
            return "UNKNOWN"

    if isinstance(record, dict) and ("levels" in record or ("price" in record and "size" in record)):
        return "DATA"
    return "UNKNOWN"


def _databento_control_text(record: Any) -> str:
    for field in ("err", "msg"):
        val = _get_field(record, field)
        if val:
            return str(val)[:160]
    return type(record).__name__


def _decode_dbn_price(raw_price: Any) -> float:
    if raw_price is None:
        return 0.0
    if isinstance(raw_price, float):
        return round(raw_price, 2) if raw_price > 0 else 0.0
    val = int(raw_price)
    if val <= 0 or val >= _DBN_UNDEF_PRICE:
        return 0.0
    if val >= 1_000_000:
        return round(val / 1_000_000_000.0, 2)
    return round(float(val), 2)


def _decode_dbn_ts(record: Any) -> datetime:
    ts_ns = getattr(record, "ts_event", None)
    if ts_ns is None and isinstance(record, dict):
        ts_ns = record.get("ts_event")
    if ts_ns is None:
        hd = getattr(record, "hd", None)
        ts_ns = getattr(hd, "ts_event", None) if hd is not None else None
    if ts_ns:
        return datetime.fromtimestamp(float(ts_ns) / 1_000_000_000.0, tz=timezone.utc)
    return datetime.now(timezone.utc)


def _get_field(obj: Any, name: str, default: Any = None) -> Any:
    if isinstance(obj, dict):
        return obj.get(name, default)
    return getattr(obj, name, default)


def parse_databento_mbp10_record(
    record: Any,
    symbol: str = "GC.n.0",
) -> Tuple[Optional[DomSnapshot], Optional[OrderFlowTradePrint]]:
    """
    Parse a Databento GLBX.MDP3 MBP-10 or Trades record into DomSnapshot and/or OrderFlowTradePrint.
    """
    ts = _decode_dbn_ts(record)
    dom_snap: Optional[DomSnapshot] = None
    trade_print: Optional[OrderFlowTradePrint] = None

    levels = _get_field(record, "levels")
    has_flat_book = False
    if levels:
        bids: List[DomLevel] = []
        asks: List[DomLevel] = []
        for lvl in levels:
            bid_px = _decode_dbn_price(_get_field(lvl, "bid_px", 0))
            bid_sz = int(_get_field(lvl, "bid_sz", 0) or 0)
            ask_px = _decode_dbn_price(_get_field(lvl, "ask_px", 0))
            ask_sz = int(_get_field(lvl, "ask_sz", 0) or 0)
            if bid_px > 0 and bid_sz > 0:
                bids.append(DomLevel(price=bid_px, size=bid_sz, side="BID"))
            if ask_px > 0 and ask_sz > 0:
                asks.append(DomLevel(price=ask_px, size=ask_sz, side="ASK"))
        if bids or asks:
            dom_snap = DomSnapshot(
                timestamp=ts,
                symbol=symbol,
                best_bid=bids[0].price if bids else 0.0,
                best_ask=asks[0].price if asks else 0.0,
                bids=bids,
                asks=asks,
                source="DATABENTO_GLBX_MDP3",
            )
    else:
        bids = []
        asks = []
        for idx in range(10):
            bid_px_raw = _get_field(record, f"bid_px_{idx:02d}")
            ask_px_raw = _get_field(record, f"ask_px_{idx:02d}")
            if bid_px_raw is not None or ask_px_raw is not None:
                has_flat_book = True
            bid_px = _decode_dbn_price(bid_px_raw)
            bid_sz = int(_get_field(record, f"bid_sz_{idx:02d}", 0) or 0)
            ask_px = _decode_dbn_price(ask_px_raw)
            ask_sz = int(_get_field(record, f"ask_sz_{idx:02d}", 0) or 0)
            if bid_px > 0 and bid_sz > 0:
                bids.append(DomLevel(price=bid_px, size=bid_sz, side="BID"))
            if ask_px > 0 and ask_sz > 0:
                asks.append(DomLevel(price=ask_px, size=ask_sz, side="ASK"))
        if bids or asks:
            dom_snap = DomSnapshot(
                timestamp=ts,
                symbol=symbol,
                best_bid=bids[0].price if bids else 0.0,
                best_ask=asks[0].price if asks else 0.0,
                bids=bids,
                asks=asks,
                source="DATABENTO_GLBX_MDP3",
            )

    action = _get_field(record, "action")
    if isinstance(action, int):
        action_str = chr(action) if 32 <= action <= 126 else str(action)
    else:
        action_str = str(action or "")

    raw_size = int(_get_field(record, "size", 0) or 0)
    raw_px = _decode_dbn_price(_get_field(record, "price", 0))
    # For pure `trades` schema records without action/book fields, accept positive price+size
    is_trade = (action_str.upper() == "T") or (levels is None and not has_flat_book and raw_px > 0 and raw_size > 0)

    if is_trade and raw_px > 0 and raw_size > 0:
        side_raw = _get_field(record, "side", "N")
        if isinstance(side_raw, int):
            side_char = chr(side_raw) if 32 <= side_raw <= 126 else "N"
        else:
            side_char = str(side_raw or "N").upper()

        if side_char == "B":
            aggressor = AggressorSide.BUY
        elif side_char == "A":
            aggressor = AggressorSide.SELL
        else:
            aggressor = AggressorSide.UNKNOWN

        trade_print = OrderFlowTradePrint(
            timestamp=ts,
            symbol=symbol,
            price=raw_px,
            size=raw_size,
            aggressor_side=aggressor,
        )

    return dom_snap, trade_print


def _parse_iso_ts(ts_val: Any) -> datetime:
    if isinstance(ts_val, str) and ts_val.strip():
        try:
            dt = datetime.fromisoformat(ts_val.replace("Z", "+00:00"))
            return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
        except Exception:
            pass
    return datetime.now(timezone.utc)


def parse_tradovate_md_message(
    raw_text: str,
    symbol: str = "GCG7",
) -> Tuple[List[DomSnapshot], List[OrderFlowTradePrint]]:
    """
    Parse Tradovate Market Data WebSocket SockJS frame(s) (`a[...]` or raw JSON)
    into DomSnapshot and OrderFlowTradePrint objects.
    """
    if not raw_text:
        return [], []

    stripped = raw_text.strip()
    if stripped in ("o", "h", "[]") or stripped.startswith("c["):
        return [], []

    payloads: List[Any] = []
    if stripped.startswith("a["):
        try:
            outer = json.loads(stripped[1:])
            if isinstance(outer, list):
                for item in outer:
                    if isinstance(item, str):
                        try:
                            payloads.append(json.loads(item))
                        except Exception:
                            continue
                    elif isinstance(item, dict):
                        payloads.append(item)
        except Exception:
            return [], []
    else:
        try:
            parsed = json.loads(stripped)
            if isinstance(parsed, list):
                payloads.extend(parsed)
            elif isinstance(parsed, dict):
                payloads.append(parsed)
        except Exception:
            return [], []

    doms: List[DomSnapshot] = []
    trades: List[OrderFlowTradePrint] = []

    for msg in payloads:
        if not isinstance(msg, dict):
            continue
        if msg.get("e") != "md":
            continue
        data = msg.get("d")
        if not isinstance(data, dict):
            continue

        for dom_item in data.get("doms") or []:
            if not isinstance(dom_item, dict):
                continue
            ts = _parse_iso_ts(dom_item.get("timestamp"))
            bids = [
                DomLevel(price=float(b["price"]), size=int(b["size"]), side="BID")
                for b in (dom_item.get("bids") or [])
                if float(b.get("price", 0) or 0) > 0 and int(b.get("size", 0) or 0) > 0
            ]
            asks = [
                DomLevel(price=float(a["price"]), size=int(a["size"]), side="ASK")
                for a in (dom_item.get("offers") or [])
                if float(a.get("price", 0) or 0) > 0 and int(a.get("size", 0) or 0) > 0
            ]
            if bids or asks:
                doms.append(
                    DomSnapshot(
                        timestamp=ts,
                        symbol=symbol,
                        best_bid=bids[0].price if bids else 0.0,
                        best_ask=asks[0].price if asks else 0.0,
                        bids=bids,
                        asks=asks,
                        source="TRADOVATE_MD_WS",
                    )
                )

        for quote_item in data.get("quotes") or []:
            if not isinstance(quote_item, dict):
                continue
            entries = quote_item.get("entries") or {}
            trade_entry = entries.get("Trade")
            if not isinstance(trade_entry, dict):
                continue
            px = float(trade_entry.get("price", 0) or 0)
            sz = int(trade_entry.get("size", 0) or 0)
            if px <= 0 or sz <= 0:
                continue
            bid_px = float((entries.get("Bid") or {}).get("price", 0) or 0)
            ask_px = float((entries.get("Offer") or {}).get("price", 0) or 0)
            if ask_px > 0 and px >= ask_px:
                aggressor = AggressorSide.BUY
            elif bid_px > 0 and px <= bid_px:
                aggressor = AggressorSide.SELL
            else:
                aggressor = AggressorSide.UNKNOWN
            trades.append(
                OrderFlowTradePrint(
                    timestamp=_parse_iso_ts(quote_item.get("timestamp")),
                    symbol=symbol,
                    price=px,
                    size=sz,
                    aggressor_side=aggressor,
                )
            )

    return doms, trades


# ---------------------------------------------------------------------------
# Tradovate SockJS wire protocol + strict handshake
# ---------------------------------------------------------------------------

class TradovateHandshakeError(RuntimeError):
    """Raised when the Tradovate MD socket rejects auth/subscription or closes during handshake."""


def parse_sockjs_frame(raw: Any) -> Tuple[str, List[Any]]:
    """Return (kind, payloads) where kind is open | heartbeat | close | array | unknown."""
    text = str(raw or "").strip()
    if text == "o":
        return "open", []
    if text == "h":
        return "heartbeat", []
    if text.startswith("c["):
        try:
            return "close", [json.loads(text[1:])]
        except Exception:
            return "close", [text[1:]]
    if text.startswith("a["):
        try:
            outer = json.loads(text[1:])
        except Exception:
            return "unknown", []
        payloads: List[Any] = []
        for item in outer if isinstance(outer, list) else []:
            if isinstance(item, str):
                try:
                    payloads.append(json.loads(item))
                except Exception:
                    continue
            else:
                payloads.append(item)
        return "array", payloads
    return "unknown", []


def _find_response(payloads: List[Any], request_id: int) -> Optional[Dict[str, Any]]:
    for p in payloads:
        if isinstance(p, dict) and p.get("i") == request_id:
            return p
    return None


async def perform_tradovate_md_handshake(
    ws: Any,
    md_token: str,
    symbol: str,
    timeout: float = 10.0,
) -> Dict[str, Any]:
    """
    Strict Tradovate MD handshake:
      1. wait for SockJS open frame `o`
      2. `authorize` (i=0) must return s=200
      3. `md/subscribeDOM` (i=1) and `md/subscribeQuote` (i=2) must both return s=200
    Any rejection or close frame raises TradovateHandshakeError, so the feed is never
    marked connected on a socket that is not actually entitled to CME depth.
    Market data frames that arrive before the acks are buffered and returned.
    """
    loop = asyncio.get_running_loop()
    deadline = loop.time() + timeout
    buffered: List[str] = []

    async def _recv() -> str:
        remaining = deadline - loop.time()
        if remaining <= 0:
            raise TradovateHandshakeError("Tradovate MD handshake timed out")
        try:
            return str(await asyncio.wait_for(ws.recv(), timeout=remaining))
        except asyncio.TimeoutError as exc:
            raise TradovateHandshakeError("Tradovate MD handshake timed out") from exc

    def _check_close(kind: str, payloads: List[Any]) -> None:
        if kind == "close":
            raise TradovateHandshakeError(f"Tradovate MD socket closed during handshake: {str(payloads[:1])[:160]}")

    # 1. SockJS open frame
    while True:
        kind, payloads = parse_sockjs_frame(await _recv())
        _check_close(kind, payloads)
        if kind == "open":
            break

    # 2. Authorize
    await ws.send(f"authorize\n0\n\n{md_token}")
    auth_resp: Optional[Dict[str, Any]] = None
    while auth_resp is None:
        raw = await _recv()
        kind, payloads = parse_sockjs_frame(raw)
        _check_close(kind, payloads)
        auth_resp = _find_response(payloads, 0)
    if int(auth_resp.get("s", 0) or 0) != 200:
        raise TradovateHandshakeError(
            f"Tradovate authorize rejected (s={auth_resp.get('s')}): {str(auth_resp.get('d'))[:160]}"
        )

    # 3. Subscriptions
    body = json.dumps({"symbol": symbol})
    await ws.send(f"md/subscribeDOM\n1\n\n{body}")
    await ws.send(f"md/subscribeQuote\n2\n\n{body}")
    acks: Dict[int, Dict[str, Any]] = {}
    while len(acks) < 2:
        raw = await _recv()
        kind, payloads = parse_sockjs_frame(raw)
        _check_close(kind, payloads)
        for rid in (1, 2):
            resp = _find_response(payloads, rid)
            if resp is not None:
                acks[rid] = resp
        if any(isinstance(p, dict) and p.get("e") == "md" for p in payloads):
            buffered.append(raw)

    for rid, label in ((1, "md/subscribeDOM"), (2, "md/subscribeQuote")):
        resp = acks[rid]
        if int(resp.get("s", 0) or 0) != 200:
            raise TradovateHandshakeError(
                f"Tradovate {label} rejected for {symbol} (s={resp.get('s')}): {str(resp.get('d'))[:160]} "
                "- verify CME market data entitlement and API access on this account."
            )

    return {"auth": auth_resp.get("d"), "acks": acks, "buffered_frames": buffered}


# ---------------------------------------------------------------------------
# Public gold-token proxy (PAXGUSDT) parsers - verification only, NOT CME data
# ---------------------------------------------------------------------------

PROXY_SANDBOX_SOURCE = "BINANCE_PAXG_PROXY"


def _floor_tick(px: float, tick: float) -> float:
    return round(math.floor(round(px / tick, 6)) * tick, 2)


def _ceil_tick(px: float, tick: float) -> float:
    return round(math.ceil(round(px / tick, 6)) * tick, 2)


def parse_binance_depth_payload(
    payload: Dict[str, Any],
    symbol_label: str = "PAXGUSDT",
    tick_size: float = 0.10,
    size_scale: float = 100.0,
    ts: Optional[datetime] = None,
) -> Optional[DomSnapshot]:
    """
    Parse a Binance partial depth (`<sym>@depth10@100ms`) payload into a DomSnapshot.
    Levels are re-binned to the engine tick (bids floored, asks ceiled so the binned
    book can never cross) and fractional quantities are scaled to integer units.
    """
    data = payload.get("data", payload) if isinstance(payload, dict) else None
    if not isinstance(data, dict) or "bids" not in data or "asks" not in data:
        return None

    def _bin(levels: Any, side: str) -> List[DomLevel]:
        buckets: Dict[float, float] = {}
        for lvl in levels or []:
            try:
                px = float(lvl[0])
                qty = float(lvl[1])
            except (TypeError, ValueError, IndexError):
                continue
            if px <= 0 or qty <= 0:
                continue
            key = _floor_tick(px, tick_size) if side == "BID" else _ceil_tick(px, tick_size)
            buckets[key] = buckets.get(key, 0.0) + qty
        out = []
        for px, qty in buckets.items():
            units = int(round(qty * size_scale))
            if units >= 1:
                out.append(DomLevel(price=px, size=units, side=side))
        return sorted(out, key=lambda l: l.price, reverse=(side == "BID"))

    bids = _bin(data.get("bids"), "BID")
    asks = _bin(data.get("asks"), "ASK")
    if not bids and not asks:
        return None

    try:
        best_bid = float(data["bids"][0][0]) if data.get("bids") else 0.0
        best_ask = float(data["asks"][0][0]) if data.get("asks") else 0.0
    except (TypeError, ValueError, IndexError):
        best_bid, best_ask = 0.0, 0.0

    return DomSnapshot(
        timestamp=ts or datetime.now(timezone.utc),
        symbol=symbol_label,
        best_bid=round(best_bid, 2),
        best_ask=round(best_ask, 2),
        bids=bids,
        asks=asks,
        source=PROXY_SANDBOX_SOURCE,
    )


def parse_binance_agg_trade(
    payload: Dict[str, Any],
    symbol_label: str = "PAXGUSDT",
    size_scale: float = 100.0,
    ts: Optional[datetime] = None,
) -> Optional[OrderFlowTradePrint]:
    """
    Parse a Binance `aggTrade` payload. `m` = buyer is maker, so m=true means the
    seller lifted the bid (SELL aggressor) and m=false means a BUY aggressor.
    """
    data = payload.get("data", payload) if isinstance(payload, dict) else None
    if not isinstance(data, dict) or data.get("e") != "aggTrade":
        return None
    try:
        px = float(data.get("p", 0) or 0)
        qty = float(data.get("q", 0) or 0)
    except (TypeError, ValueError):
        return None
    if px <= 0 or qty <= 0:
        return None
    if ts is None:
        trade_ms = data.get("T")
        ts = datetime.fromtimestamp(float(trade_ms) / 1000.0, tz=timezone.utc) if trade_ms else datetime.now(timezone.utc)
    return OrderFlowTradePrint(
        timestamp=ts,
        symbol=symbol_label,
        price=round(px, 2),
        size=max(1, int(round(qty * size_scale))),
        aggressor_side=AggressorSide.SELL if bool(data.get("m")) else AggressorSide.BUY,
    )


class BaseOrderFlowFeed:
    def __init__(self, engine: OrderFlowEngine):
        self.engine = engine
        self._running = False
        self._thread: Optional[threading.Thread] = None

    def start(self) -> bool:
        raise NotImplementedError

    def stop(self) -> None:
        self._running = False
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=3.0)

    def is_running(self) -> bool:
        return self._running


class DatabentoGCFeed(BaseOrderFlowFeed):
    """Live CME Globex (GLBX.MDP3) MBP-10 + Trades feed via official databento client."""

    def start(self) -> bool:
        cfg = settings.orderflow
        api_key = cfg.databento_api_key or os.getenv("DATABENTO_API_KEY")
        if not api_key:
            self.engine.set_feed_status(
                "databento",
                False,
                "Databento API key not configured (set ORDERFLOW__DATABENTO_API_KEY or DATABENTO_API_KEY).",
                futures_symbol=cfg.futures_symbol,
            )
            return False

        try:
            import databento as db  # type: ignore
        except ImportError:
            self.engine.set_feed_status(
                "databento",
                False,
                "Python package 'databento' is not installed (run: pip install databento).",
                futures_symbol=cfg.futures_symbol,
            )
            return False

        if self._running:
            return True

        self._running = True
        self._db_mod = db
        self._api_key = api_key
        self._thread = threading.Thread(target=self._run_loop, name="DatabentoGCFeed", daemon=True)
        self._thread.start()
        return True

    def _run_loop(self) -> None:
        cfg = settings.orderflow
        backoff = 2.0
        while self._running:
            client = None
            try:
                self.engine.set_feed_status(
                    "databento",
                    False,
                    f"Connecting to Databento {cfg.databento_dataset} ({cfg.futures_symbol})...",
                    futures_symbol=cfg.futures_symbol,
                )
                client = self._db_mod.Live(key=self._api_key)
                client.subscribe(
                    dataset=cfg.databento_dataset,
                    schema=cfg.databento_schema,
                    stype_in=cfg.databento_stype_in,
                    symbols=cfg.futures_symbol,
                )

                def _on_record(record: Any) -> None:
                    if not self._running:
                        return
                    kind = classify_databento_record(record)
                    if kind == "ERROR":
                        logger.warning("Databento gateway error: %s", _databento_control_text(record))
                        self.engine.set_feed_status(
                            "databento",
                            False,
                            f"Databento gateway error: {_databento_control_text(record)}",
                            futures_symbol=cfg.futures_symbol,
                        )
                        return
                    if kind != "DATA":
                        # Symbol mappings, system heartbeats/notices: never touch order flow state
                        return
                    dom_snap, trade_print = parse_databento_mbp10_record(record, symbol=cfg.futures_symbol)
                    if dom_snap is not None:
                        self.engine.on_dom(dom_snap)
                    if trade_print is not None:
                        self.engine.on_trade(trade_print)
                    if not state["data_seen"] and (dom_snap is not None or trade_print is not None):
                        state["data_seen"] = True
                        self.engine.set_feed_status(
                            "databento",
                            True,
                            f"Streaming Databento {cfg.databento_dataset} ({cfg.databento_schema}) {cfg.futures_symbol}",
                            futures_symbol=cfg.futures_symbol,
                        )

                state = {"data_seen": False}
                client.add_callback(_on_record)
                # Connected is only asserted once the first real book/trade record arrives
                self.engine.set_feed_status(
                    "databento",
                    False,
                    f"Subscribed to Databento {cfg.databento_dataset} ({cfg.databento_schema}); awaiting first record...",
                    futures_symbol=cfg.futures_symbol,
                )
                backoff = 2.0
                client.start()
                client.block_for_close()
            except Exception as exc:
                logger.warning("DatabentoGCFeed stream error: %s", exc)
                self.engine.set_feed_status(
                    "databento",
                    False,
                    f"Databento stream disconnected: {str(exc)[:140]}",
                    futures_symbol=cfg.futures_symbol,
                )
            finally:
                if client is not None:
                    try:
                        client.stop()
                    except Exception:
                        pass
            if self._running:
                time.sleep(backoff)
                backoff = min(30.0, backoff * 1.5)


class DatabentoReplayFeed(BaseOrderFlowFeed):
    """
    Replays a real historical Databento GLBX.MDP3 capture (.dbn / .dbn.zst) through the
    exact same parser and OrderFlowEngine used for live streaming.

    Verification only: replay data is classified CME_REPLAY, its EFP basis is never
    computed against today's broker quote, and it is never tradeable.
    """

    PROVIDER = "databento_replay"

    def __init__(
        self,
        engine: OrderFlowEngine,
        records_factory: Optional[Callable[[], Iterable[Any]]] = None,
        sleep_fn: Callable[[float], None] = time.sleep,
        label: Optional[str] = None,
    ):
        super().__init__(engine)
        self._records_factory = records_factory
        self._sleep = sleep_fn
        self._label = label or "in-memory capture"
        self.last_stats: Optional[Dict[str, Any]] = None

    def _fail(self, message: str) -> bool:
        self.engine.set_feed_status(self.PROVIDER, False, message, futures_symbol=settings.orderflow.futures_symbol)
        return False

    def prepare(self) -> bool:
        """Resolve the record source without starting a thread. Returns False (fail closed) on any problem."""
        if self._records_factory is not None:
            return True
        cfg = settings.orderflow
        path = (cfg.replay_file_path or "").strip()
        if not path:
            return self._fail("Replay file not configured (set ORDERFLOW__REPLAY_FILE_PATH to a .dbn or .dbn.zst capture).")
        if not os.path.isfile(path):
            return self._fail(f"Replay file not found: {path}")
        try:
            import databento as db  # type: ignore
        except ImportError:
            return self._fail("Python package 'databento' is not installed (run: pip install databento).")

        def _factory() -> Iterable[Any]:
            return db.DBNStore.from_file(path)

        self._records_factory = _factory
        self._label = os.path.basename(path)
        return True

    def start(self) -> bool:
        if not self.prepare():
            return False
        if self._running:
            return True
        self._running = True
        self._thread = threading.Thread(target=self._run_thread, name="DatabentoReplayFeed", daemon=True)
        self._thread.start()
        return True

    @staticmethod
    def _time_bounds(source: Any) -> Tuple[Optional[int], Optional[int]]:
        meta = getattr(source, "metadata", None)
        start = getattr(meta, "start", None) if meta is not None else None
        end = getattr(meta, "end", None) if meta is not None else None
        try:
            return (int(start) if start is not None else None, int(end) if end is not None else None)
        except (TypeError, ValueError):
            return None, None

    def run_once(self, paced: bool = True) -> Dict[str, Any]:
        """Replay the capture once (synchronously). Returns pipeline statistics."""
        cfg = settings.orderflow
        if self._records_factory is None and not self.prepare():
            raise RuntimeError("Replay source unavailable")
        source = self._records_factory()  # type: ignore[misc]
        start_ns, end_ns = self._time_bounds(source)
        total_len = len(source) if hasattr(source, "__len__") else None  # type: ignore[arg-type]

        stats: Dict[str, Any] = {
            "records_total": 0,
            "data_records": 0,
            "dom_updates": 0,
            "trades": 0,
            "symbol_mappings": 0,
            "system_msgs": 0,
            "errors": 0,
            "unknown": 0,
            "absorption_events": 0,
            "first_ts": None,
            "last_ts": None,
        }
        data_seen = False
        prev_ts: Optional[datetime] = None
        speed = float(cfg.replay_speed)
        max_gap = float(cfg.replay_max_gap_seconds)

        self.engine.set_feed_status(
            self.PROVIDER, False, f"Loading replay {self._label}...", futures_symbol=cfg.futures_symbol
        )

        for idx, record in enumerate(source):
            if paced and not self._running:
                break
            stats["records_total"] += 1
            kind = classify_databento_record(record)
            if kind == "SYMBOL_MAPPING":
                stats["symbol_mappings"] += 1
                continue
            if kind == "SYSTEM":
                stats["system_msgs"] += 1
                continue
            if kind == "ERROR":
                stats["errors"] += 1
                logger.warning("Replay error record: %s", _databento_control_text(record))
                continue
            if kind != "DATA":
                stats["unknown"] += 1
                continue

            dom_snap, trade_print = parse_databento_mbp10_record(record, symbol=cfg.futures_symbol)
            if dom_snap is None and trade_print is None:
                continue
            stats["data_records"] += 1
            rec_ts = (dom_snap or trade_print).timestamp  # type: ignore[union-attr]

            if paced and speed > 0 and prev_ts is not None:
                gap = (rec_ts - prev_ts).total_seconds()
                if gap > 0:
                    self._sleep(min(gap / speed, max_gap))
            prev_ts = rec_ts

            if dom_snap is not None:
                self.engine.on_dom(dom_snap)
                stats["dom_updates"] += 1
            if trade_print is not None:
                if self.engine.on_trade(trade_print) is not None:
                    stats["absorption_events"] += 1
                stats["trades"] += 1

            if stats["first_ts"] is None:
                stats["first_ts"] = rec_ts.isoformat()
            stats["last_ts"] = rec_ts.isoformat()

            if not data_seen:
                data_seen = True
                self.engine.set_feed_status(
                    self.PROVIDER,
                    True,
                    f"Replaying {self._label} at {'max' if speed <= 0 else f'{speed:g}x'} speed "
                    "(historical CME GC - verification only, not tradeable)",
                    futures_symbol=cfg.futures_symbol,
                )

            if start_ns and end_ns and end_ns > start_ns:
                ts_ns = rec_ts.timestamp() * 1_000_000_000.0
                self.engine.set_replay_progress((ts_ns - start_ns) / (end_ns - start_ns) * 100.0)
            elif total_len:
                self.engine.set_replay_progress((idx + 1) / total_len * 100.0)

        if not data_seen:
            self.engine.set_feed_status(
                self.PROVIDER,
                False,
                f"Replay {self._label} contained no MBP-10/trade records",
                futures_symbol=cfg.futures_symbol,
            )
        else:
            self.engine.set_replay_progress(100.0)
        self.last_stats = stats
        return stats

    def _run_thread(self) -> None:
        cfg = settings.orderflow
        while self._running:
            try:
                stats = self.run_once(paced=True)
            except Exception as exc:
                logger.warning("DatabentoReplayFeed error: %s", exc)
                self.engine.set_feed_status(
                    self.PROVIDER, False, f"Replay failed: {str(exc)[:140]}", futures_symbol=cfg.futures_symbol
                )
                self._running = False
                return
            if not self._running:
                return
            if cfg.replay_loop and stats.get("data_records"):
                self.engine.reset_state()
                continue
            if stats.get("data_records"):
                # Keep the final state visible for inspection (still classified CME_REPLAY, never tradeable)
                self.engine.set_feed_status(
                    self.PROVIDER,
                    True,
                    f"Replay complete: {stats['data_records']} records, {stats['trades']} trades, "
                    f"{stats['absorption_events']} absorption events (final state frozen, not tradeable)",
                    futures_symbol=cfg.futures_symbol,
                )
            self._running = False
            return


class TradovateGCFeed(BaseOrderFlowFeed):
    """Live CME COMEX GC feed via Tradovate REST auth + Market Data WebSocket (md/subscribeDOM + md/subscribeQuote)."""

    def start(self) -> bool:
        cfg = settings.orderflow
        if not (cfg.tradovate_username and cfg.tradovate_password and cfg.tradovate_cid and cfg.tradovate_sec):
            self.engine.set_feed_status(
                "tradovate",
                False,
                "Tradovate credentials incomplete (username, password, cid, and sec required).",
                futures_symbol=cfg.tradovate_symbol,
            )
            return False

        if self._running:
            return True

        self._running = True
        self._thread = threading.Thread(target=self._run_thread, name="TradovateGCFeed", daemon=True)
        self._thread.start()
        return True

    def _run_thread(self) -> None:
        asyncio.run(self._async_loop())

    async def _fetch_md_token(self) -> str:
        cfg = settings.orderflow
        is_live = cfg.tradovate_env.lower() == "live"
        base_url = "https://live.tradovateapi.com/v1" if is_live else "https://demo.tradovateapi.com/v1"
        payload = {
            "name": cfg.tradovate_username,
            "password": cfg.tradovate_password,
            "appId": cfg.tradovate_app_id,
            "appVersion": cfg.tradovate_app_version,
            "deviceId": cfg.tradovate_device_id or str(uuid.uuid4()),
            "cid": cfg.tradovate_cid,
            "sec": cfg.tradovate_sec,
        }
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(f"{base_url}/auth/accessTokenRequest", json=payload)
            resp.raise_for_status()
            data = resp.json()
            if data.get("p-ticket"):
                # Tradovate penalty/throttle response. Never attempt to bypass (including any captcha);
                # surface it and let the reconnect backoff wait.
                wait_s = data.get("p-time")
                captcha_note = " A captcha is required: sign in once via the official Tradovate app." if data.get("p-captcha") else ""
                raise TradovateHandshakeError(f"Tradovate auth throttled (retry after {wait_s}s).{captcha_note}")
            md_token = data.get("mdAccessToken")
            if not md_token:
                raise TradovateHandshakeError(data.get("errorText") or "Tradovate auth did not return mdAccessToken")
            return str(md_token)

    async def _async_loop(self) -> None:
        cfg = settings.orderflow
        if websockets is None:
            self.engine.set_feed_status(
                "tradovate",
                False,
                "websockets package not installed (install websockets>=12.0).",
                futures_symbol=cfg.tradovate_symbol,
            )
            return
        is_live = cfg.tradovate_env.lower() == "live"
        ws_url = "wss://md.tradovateapi.com/v1/websocket" if is_live else "wss://md-demo.tradovateapi.com/v1/websocket"
        backoff = 2.0

        while self._running:
            try:
                self.engine.set_feed_status(
                    "tradovate",
                    False,
                    f"Authenticating Tradovate ({cfg.tradovate_env}) for {cfg.tradovate_symbol}...",
                    futures_symbol=cfg.tradovate_symbol,
                )
                md_token = await self._fetch_md_token()
                async with websockets.connect(ws_url, ping_interval=None) as ws:
                    handshake = await perform_tradovate_md_handshake(
                        ws,
                        md_token,
                        cfg.tradovate_symbol,
                        timeout=float(cfg.tradovate_handshake_timeout_seconds),
                    )

                    self.engine.set_feed_status(
                        "tradovate",
                        True,
                        f"Tradovate MD authorized and subscribed (DOM + Quote) for {cfg.tradovate_symbol}",
                        futures_symbol=cfg.tradovate_symbol,
                    )
                    backoff = 2.0

                    def _ingest(raw_frame: str) -> None:
                        doms, trades = parse_tradovate_md_message(raw_frame, symbol=cfg.tradovate_symbol)
                        for d in doms:
                            self.engine.on_dom(d)
                        for t in trades:
                            self.engine.on_trade(t)

                    for raw_frame in handshake["buffered_frames"]:
                        _ingest(raw_frame)

                    async def _heartbeat() -> None:
                        while self._running:
                            await asyncio.sleep(2.5)
                            await ws.send("[]")

                    hb_task = asyncio.create_task(_heartbeat())
                    try:
                        async for raw_msg in ws:
                            if not self._running:
                                break
                            kind, payloads = parse_sockjs_frame(raw_msg)
                            if kind == "close":
                                raise TradovateHandshakeError(f"Tradovate MD socket closed by server: {str(payloads[:1])[:140]}")
                            if kind != "array":
                                continue
                            _ingest(str(raw_msg))
                    finally:
                        hb_task.cancel()
            except Exception as exc:
                logger.warning("TradovateGCFeed stream error: %s", exc)
                self.engine.set_feed_status(
                    "tradovate",
                    False,
                    f"Tradovate MD disconnected: {str(exc)[:140]}",
                    futures_symbol=cfg.tradovate_symbol,
                )
            if self._running:
                await asyncio.sleep(backoff)
                backoff = min(30.0, backoff * 1.5)


class PaxgProxySandboxFeed(BaseOrderFlowFeed):
    """
    Free public gold-token order book (default Binance PAXGUSDT depth10@100ms + aggTrade).
    Exercises the full live pipeline (socket loop, DOM persistence, volume profile,
    absorption, UI throttling) at zero cost. This is NOT CME COMEX GC data: it is
    classified PROXY_SANDBOX and can never influence live trading decisions.
    """

    PROVIDER = "paxg_sandbox"

    def __init__(self, engine: OrderFlowEngine):
        super().__init__(engine)
        self.frames_received = 0

    @staticmethod
    def stream_url() -> str:
        cfg = settings.orderflow
        sym = cfg.sandbox_symbol.strip().lower()
        return f"{cfg.sandbox_ws_url.rstrip('/')}?streams={sym}@depth10@100ms/{sym}@aggTrade"

    @staticmethod
    def symbol_label() -> str:
        return settings.orderflow.sandbox_symbol.strip().upper()

    def start(self) -> bool:
        if self._running:
            return True
        self._running = True
        self._thread = threading.Thread(target=self._run_thread, name="PaxgProxySandboxFeed", daemon=True)
        self._thread.start()
        return True

    def _run_thread(self) -> None:
        asyncio.run(self._async_loop())

    def ingest_frame(self, raw: Any, data_state: Dict[str, bool]) -> None:
        """Route one combined-stream frame into the engine (shared by live loop, probes and tests)."""
        cfg = settings.orderflow
        label = self.symbol_label()
        try:
            msg = json.loads(raw) if isinstance(raw, (str, bytes)) else raw
        except Exception:
            return
        if not isinstance(msg, dict):
            return
        self.frames_received += 1
        now = datetime.now(timezone.utc)
        data = msg.get("data", msg)
        if not isinstance(data, dict):
            return
        if "bids" in data and "asks" in data:
            dom = parse_binance_depth_payload(msg, symbol_label=label, tick_size=self.engine.tick_size, size_scale=cfg.sandbox_size_scale, ts=now)
            if dom is not None:
                self.engine.on_dom(dom)
                if not data_state.get("seen"):
                    data_state["seen"] = True
                    self.engine.set_feed_status(
                        self.PROVIDER,
                        True,
                        f"Streaming public {label} proxy book (NOT CME GC - pipeline verification only, never tradeable)",
                        futures_symbol=label,
                    )
            return
        trade = parse_binance_agg_trade(msg, symbol_label=label, size_scale=cfg.sandbox_size_scale, ts=now)
        if trade is not None:
            self.engine.on_trade(trade)

    async def _async_loop(self) -> None:
        label = self.symbol_label()
        if websockets is None:
            self.engine.set_feed_status(
                self.PROVIDER,
                False,
                "websockets package not installed (install websockets>=12.0).",
                futures_symbol=label,
            )
            return
        backoff = 2.0
        while self._running:
            data_state = {"seen": False}
            try:
                self.engine.set_feed_status(self.PROVIDER, False, f"Connecting to public {label} proxy stream...", futures_symbol=label)
                async with websockets.connect(self.stream_url(), open_timeout=10, ping_interval=20) as ws:
                    backoff = 2.0
                    async for raw_msg in ws:
                        if not self._running:
                            break
                        self.ingest_frame(raw_msg, data_state)
            except Exception as exc:
                logger.warning("PaxgProxySandboxFeed stream error: %s", exc)
                self.engine.set_feed_status(
                    self.PROVIDER, False, f"{label} proxy stream disconnected: {str(exc)[:140]}", futures_symbol=label
                )
            if self._running:
                await asyncio.sleep(backoff)
                backoff = min(30.0, backoff * 1.5)


class OrderFlowFeedManager:
    """Lifecycle manager selecting the configured order flow source according to settings.orderflow."""

    def __init__(self, engine: OrderFlowEngine = orderflow_engine):
        self.engine = engine
        self._active_feed: Optional[BaseOrderFlowFeed] = None

    def start_configured_feed(self) -> bool:
        cfg = settings.orderflow
        provider = (cfg.provider or "none").strip().lower()
        if not cfg.enabled or provider == "none":
            self.engine.set_feed_status(
                provider,
                False,
                "CME GC Order Flow feed disabled (L1 broker feed only).",
                futures_symbol=cfg.futures_symbol,
            )
            return False

        self.stop()
        self.engine.reset_state()
        if provider == "databento":
            self._active_feed = DatabentoGCFeed(self.engine)
            return self._active_feed.start()
        if provider == "tradovate":
            self._active_feed = TradovateGCFeed(self.engine)
            return self._active_feed.start()
        if provider == DatabentoReplayFeed.PROVIDER:
            self._active_feed = DatabentoReplayFeed(self.engine)
            return self._active_feed.start()
        if provider == PaxgProxySandboxFeed.PROVIDER:
            self._active_feed = PaxgProxySandboxFeed(self.engine)
            return self._active_feed.start()

        self.engine.set_feed_status(
            provider,
            False,
            f"Unsupported orderflow provider '{provider}' (expected databento, tradovate, databento_replay or paxg_sandbox).",
            futures_symbol=cfg.futures_symbol,
        )
        return False

    def stop(self) -> None:
        if self._active_feed is not None:
            self._active_feed.stop()
            self._active_feed = None


orderflow_feed_manager = OrderFlowFeedManager()
