"""
Real-Time Order Flow Engine for CME COMEX Gold Futures (GC) mapped onto Spot XAUUSD.
Implements:
1. EFP Basis Mapper (GC Futures <-> Spot XAUUSD)
2. Tick-normalized Volume Profile Engine (POC, 70% Value Area, HVN/LVN peaks, Buy/Sell Delta)
3. DOM Resting Liquidity Tracker with Anti-Spoofing Persistence Filter
4. Three-Condition Aggressor Absorption Detector
5. Strict Feed Granularity Verification (never fabricates L2/footprint from OHLCV)
"""

from collections import deque
from datetime import datetime, timezone
import statistics
import threading
from typing import Deque, Dict, List, Optional, Tuple

from config.settings import settings
from orderflow.models import (
    AbsorptionEvent,
    AggressorSide,
    DataSourceClass,
    DomLevel,
    DomSnapshot,
    EfpBasisSnapshot,
    FeedGranularity,
    OrderFlowTelemetrySnapshot,
    OrderFlowTradePrint,
    VolumeProfileBin,
    VolumeProfileSnapshot,
)


# Provenance by provider id. Only CME_LIVE is ever allowed to influence live trading.
SOURCE_CLASS_BY_PROVIDER: Dict[str, DataSourceClass] = {
    "databento": DataSourceClass.CME_LIVE,
    "tradovate": DataSourceClass.CME_LIVE,
    "databento_replay": DataSourceClass.CME_REPLAY,
    "paxg_sandbox": DataSourceClass.PROXY_SANDBOX,
}


def source_class_for_provider(provider: Optional[str]) -> DataSourceClass:
    return SOURCE_CLASS_BY_PROVIDER.get((provider or "none").strip().lower(), DataSourceClass.NONE)


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def normalize_tick(price: float, tick_size: float = 0.10) -> float:
    if tick_size <= 0:
        return round(price, 2)
    decimals = max(0, len(str(tick_size).rstrip("0").split(".")[-1])) if "." in str(tick_size) else 2
    return round(round(price / tick_size) * tick_size, max(decimals, 2))


class EfpBasisMapper:
    """Computes live Exchange-for-Physical (EFP) basis: GC_price - Spot_XAUUSD."""

    def __init__(self, window: int = 15, max_stale_seconds: float = 15.0):
        self._offsets: Deque[float] = deque(maxlen=window)
        self._gc_price: Optional[float] = None
        self._spot_price: Optional[float] = None
        self._gc_ts: Optional[datetime] = None
        self._spot_ts: Optional[datetime] = None
        self._max_stale_seconds = max_stale_seconds

    def update_gc(self, price: float, ts: datetime) -> None:
        if price <= 0:
            return
        self._gc_price = price
        self._gc_ts = _ensure_utc(ts)
        self._record_offset()

    def update_spot(self, price: float, ts: datetime) -> None:
        if price <= 0:
            return
        self._spot_price = price
        self._spot_ts = _ensure_utc(ts)
        self._record_offset()

    def _record_offset(self) -> None:
        if self._gc_price is None or self._spot_price is None:
            return
        raw_offset = round(self._gc_price - self._spot_price, 2)
        if abs(raw_offset) <= 250.0:
            self._offsets.append(raw_offset)

    def current_basis(self, now: Optional[datetime] = None) -> EfpBasisSnapshot:
        if not self._offsets or self._gc_ts is None or self._spot_ts is None:
            return EfpBasisSnapshot(
                gc_price=self._gc_price,
                spot_price=self._spot_price,
                basis_offset=None,
                updated_at=self._gc_ts or self._spot_ts,
                is_valid=False,
            )
        ref = _ensure_utc(now or max(self._gc_ts, self._spot_ts))
        gc_age = abs((ref - self._gc_ts).total_seconds())
        spot_age = abs((ref - self._spot_ts).total_seconds())
        is_fresh = (gc_age <= self._max_stale_seconds) and (spot_age <= self._max_stale_seconds)
        median_offset = round(float(statistics.median(self._offsets)), 2)
        return EfpBasisSnapshot(
            gc_price=round(self._gc_price, 2) if self._gc_price else None,
            spot_price=round(self._spot_price, 2) if self._spot_price else None,
            basis_offset=median_offset,
            updated_at=max(self._gc_ts, self._spot_ts),
            is_valid=is_fresh,
        )

    def gc_to_spot(self, gc_level: float, now: Optional[datetime] = None) -> Optional[float]:
        snap = self.current_basis(now=now)
        if snap.basis_offset is None:
            return None
        return round(gc_level - snap.basis_offset, 2)

    def spot_to_gc(self, spot_level: float, now: Optional[datetime] = None) -> Optional[float]:
        snap = self.current_basis(now=now)
        if snap.basis_offset is None:
            return None
        return round(spot_level + snap.basis_offset, 2)


class VolumeProfileEngine:
    """Tick-normalized session Volume Profile with POC, 70% Value Area, and HVN/LVN detection."""

    def __init__(
        self,
        symbol: str = "GC.n.0",
        tick_size: float = 0.10,
        value_area_pct: float = 0.70,
        hvn_prominence_ratio: float = 1.40,
    ):
        self.symbol = symbol
        self.tick_size = tick_size
        self.value_area_pct = value_area_pct
        self.hvn_prominence_ratio = hvn_prominence_ratio
        self._bins: Dict[float, Dict[str, int]] = {}
        self._session_date = None

    def reset(self) -> None:
        self._bins.clear()

    def add_trade(self, trade: OrderFlowTradePrint) -> None:
        ts = _ensure_utc(trade.timestamp)
        if self._session_date is not None and ts.date() != self._session_date:
            self.reset()
        self._session_date = ts.date()

        px = normalize_tick(trade.price, self.tick_size)
        bucket = self._bins.setdefault(px, {"total": 0, "buy": 0, "sell": 0})
        bucket["total"] += trade.size
        if trade.aggressor_side == AggressorSide.BUY:
            bucket["buy"] += trade.size
        elif trade.aggressor_side == AggressorSide.SELL:
            bucket["sell"] += trade.size

    def snapshot(self, center_price: Optional[float] = None, max_bins: int = 80) -> VolumeProfileSnapshot:
        if not self._bins:
            return VolumeProfileSnapshot(symbol=self.symbol, tick_size=self.tick_size)

        sorted_prices = sorted(self._bins.keys())
        totals = [self._bins[p]["total"] for p in sorted_prices]
        total_vol = sum(totals)
        cum_delta = sum(self._bins[p]["buy"] - self._bins[p]["sell"] for p in sorted_prices)

        poc_idx = max(range(len(sorted_prices)), key=lambda i: totals[i])
        poc_price = sorted_prices[poc_idx]
        poc_vol = totals[poc_idx]

        # Standard two-sided Value Area expansion around POC
        va_indices = {poc_idx}
        va_vol = poc_vol
        lo = poc_idx - 1
        hi = poc_idx + 1
        target_va = total_vol * self.value_area_pct
        while va_vol < target_va and (lo >= 0 or hi < len(sorted_prices)):
            left_vol = totals[lo] if lo >= 0 else -1
            right_vol = totals[hi] if hi < len(sorted_prices) else -1
            if right_vol >= left_vol and hi < len(sorted_prices):
                va_indices.add(hi)
                va_vol += right_vol
                hi += 1
            elif lo >= 0:
                va_indices.add(lo)
                va_vol += left_vol
                lo -= 1
            else:
                break

        val_price = sorted_prices[min(va_indices)]
        vah_price = sorted_prices[max(va_indices)]

        # HVN local-maxima prominence & LVN troughs
        hvn_set = set()
        lvn_set = set()
        for i, p in enumerate(sorted_prices):
            v = totals[i]
            neighbors = [totals[j] for j in range(max(0, i - 2), min(len(sorted_prices), i + 3)) if j != i]
            local_mean = (sum(neighbors) / len(neighbors)) if neighbors else v
            left_v = totals[i - 1] if i > 0 else 0
            right_v = totals[i + 1] if i + 1 < len(sorted_prices) else 0

            if (
                v >= left_v
                and v >= right_v
                and v >= 0.15 * poc_vol
                and (v >= self.hvn_prominence_ratio * max(local_mean, 1.0) or i == poc_idx)
            ):
                hvn_set.add(p)
            elif 0 < i < len(sorted_prices) - 1 and v <= left_v and v <= right_v and v <= 0.35 * poc_vol:
                lvn_set.add(p)

        hvn_prices = sorted(hvn_set)
        lvn_prices = sorted(lvn_set)

        # Window bins around center_price/POC for clean UI rendering
        if len(sorted_prices) > max_bins:
            anchor = center_price if center_price is not None else poc_price
            nearest_idx = min(range(len(sorted_prices)), key=lambda i: abs(sorted_prices[i] - anchor))
            half = max_bins // 2
            start = max(0, min(nearest_idx - half, len(sorted_prices) - max_bins))
            visible_indices = range(start, start + max_bins)
        else:
            visible_indices = range(len(sorted_prices))

        bins = []
        for idx in visible_indices:
            p = sorted_prices[idx]
            b = self._bins[p]
            bins.append(
                VolumeProfileBin(
                    price=p,
                    total_volume=b["total"],
                    buy_volume=b["buy"],
                    sell_volume=b["sell"],
                    delta=b["buy"] - b["sell"],
                    is_poc=(idx == poc_idx),
                    is_hvn=(p in hvn_set),
                    is_lvn=(p in lvn_set),
                    in_value_area=(idx in va_indices),
                )
            )

        return VolumeProfileSnapshot(
            symbol=self.symbol,
            tick_size=self.tick_size,
            poc_price=poc_price,
            vah_price=vah_price,
            val_price=val_price,
            hvn_prices=hvn_prices,
            lvn_prices=lvn_prices,
            total_volume=total_vol,
            cumulative_delta=cum_delta,
            bins=bins,
        )


class DomTracker:
    """Tracks L2 Depth of Market levels with anti-spoofing resting liquidity persistence."""

    def __init__(self, tick_size: float = 0.10, wall_min_contracts: int = 25, min_persistence_seconds: float = 2.0):
        self.tick_size = tick_size
        self.wall_min_contracts = wall_min_contracts
        self.min_persistence_seconds = min_persistence_seconds
        self._wall_first_seen: Dict[Tuple[str, float], float] = {}
        self._latest: Optional[DomSnapshot] = None

    def update(self, snapshot: DomSnapshot) -> DomSnapshot:
        ts_sec = _ensure_utc(snapshot.timestamp).timestamp()
        active_keys = set()

        def _annotate(levels: List[DomLevel], side: str) -> List[DomLevel]:
            annotated: List[DomLevel] = []
            for lvl in levels:
                px = normalize_tick(lvl.price, self.tick_size)
                key = (side, px)
                if lvl.size >= self.wall_min_contracts:
                    active_keys.add(key)
                    first_seen = self._wall_first_seen.setdefault(key, ts_sec)
                    persistence = round(max(0.0, ts_sec - first_seen), 2)
                else:
                    if lvl.size < max(1, int(self.wall_min_contracts * 0.5)):
                        self._wall_first_seen.pop(key, None)
                        persistence = 0.0
                    elif key in self._wall_first_seen:
                        active_keys.add(key)
                        persistence = round(max(0.0, ts_sec - self._wall_first_seen[key]), 2)
                    else:
                        persistence = 0.0
                annotated.append(
                    DomLevel(
                        price=px,
                        size=lvl.size,
                        side=side,
                        persistence_seconds=persistence,
                        is_persistent_wall=(lvl.size >= self.wall_min_contracts and persistence >= self.min_persistence_seconds),
                    )
                )
            return annotated

        bids = sorted(_annotate(snapshot.bids, "BID"), key=lambda x: x.price, reverse=True)
        asks = sorted(_annotate(snapshot.asks, "ASK"), key=lambda x: x.price)

        # Prune pulled walls no longer visible on the book
        for stale_key in [k for k in self._wall_first_seen if k not in active_keys]:
            del self._wall_first_seen[stale_key]

        best_bid = snapshot.best_bid if snapshot.best_bid > 0 else (bids[0].price if bids else 0.0)
        best_ask = snapshot.best_ask if snapshot.best_ask > 0 else (asks[0].price if asks else 0.0)

        annotated_snap = DomSnapshot(
            timestamp=_ensure_utc(snapshot.timestamp),
            symbol=snapshot.symbol,
            best_bid=best_bid,
            best_ask=best_ask,
            bids=bids,
            asks=asks,
            source=snapshot.source,
        )
        self._latest = annotated_snap
        return annotated_snap

    def get_persistent_walls(self, side: str) -> List[DomLevel]:
        if self._latest is None:
            return []
        levels = self._latest.bids if side.upper() == "BID" else self._latest.asks
        return [lvl for lvl in levels if lvl.is_persistent_wall]

    @property
    def latest(self) -> Optional[DomSnapshot]:
        return self._latest


class AbsorptionDetector:
    """
    Three-condition aggressor absorption detector:
    (aggressiveVolumeAtLevel >= threshold) AND (netPriceAdvance <= maxTicks) AND (subsequentDisplacement reverses away from wall)
    """

    def __init__(
        self,
        tick_size: float = 0.10,
        min_aggressive_volume: int = 40,
        max_advance_ticks: int = 2,
        min_reversal_ticks: int = 2,
        window_seconds: float = 45.0,
    ):
        self.tick_size = tick_size
        self.min_aggressive_volume = min_aggressive_volume
        self.max_advance_ticks = max_advance_ticks
        self.min_reversal_ticks = min_reversal_ticks
        self.window_seconds = window_seconds
        self._candidates: Dict[Tuple[str, float], Dict[str, float]] = {}
        self.recent_events: Deque[AbsorptionEvent] = deque(maxlen=50)

    def process_trade(
        self,
        trade: OrderFlowTradePrint,
        dom: Optional[DomSnapshot],
        hvn_prices: List[float],
        basis_mapper: Optional[EfpBasisMapper] = None,
    ) -> Optional[AbsorptionEvent]:
        if dom is None:
            return None

        ts = _ensure_utc(trade.timestamp)
        ts_sec = ts.timestamp()
        px = normalize_tick(trade.price, self.tick_size)

        # 1. Check reversal completion on existing candidates first
        for key in list(self._candidates.keys()):
            cand = self._candidates[key]
            if (ts_sec - cand["start_ts"]) > self.window_seconds:
                del self._candidates[key]
                continue

            side, wall_px = key
            if side == "BID":
                rev_ticks = round((px - wall_px) / self.tick_size)
                if cand["agg_vol"] >= self.min_aggressive_volume and cand["advance_ticks"] <= self.max_advance_ticks and rev_ticks >= self.min_reversal_ticks:
                    ext_px = cand["extreme_px"]
                    hvn_aligned = any(abs(h - wall_px) <= (2 * self.tick_size) for h in hvn_prices)
                    evt = AbsorptionEvent(
                        timestamp=ts,
                        symbol=trade.symbol,
                        side="BULLISH_ABSORPTION",
                        level_price=ext_px,
                        spot_mapped_price=basis_mapper.gc_to_spot(ext_px, now=ts) if basis_mapper else None,
                        aggressive_volume=int(cand["agg_vol"]),
                        resting_wall_size=int(cand["wall_size"]),
                        persistence_seconds=round(float(cand["persistence"]), 2),
                        net_advance_ticks=int(cand["advance_ticks"]),
                        reversal_ticks=int(rev_ticks),
                        hvn_aligned=hvn_aligned,
                    )
                    del self._candidates[key]
                    self.recent_events.append(evt)
                    return evt
            elif side == "ASK":
                rev_ticks = round((wall_px - px) / self.tick_size)
                if cand["agg_vol"] >= self.min_aggressive_volume and cand["advance_ticks"] <= self.max_advance_ticks and rev_ticks >= self.min_reversal_ticks:
                    ext_px = cand["extreme_px"]
                    hvn_aligned = any(abs(h - wall_px) <= (2 * self.tick_size) for h in hvn_prices)
                    evt = AbsorptionEvent(
                        timestamp=ts,
                        symbol=trade.symbol,
                        side="BEARISH_ABSORPTION",
                        level_price=ext_px,
                        spot_mapped_price=basis_mapper.gc_to_spot(ext_px, now=ts) if basis_mapper else None,
                        aggressive_volume=int(cand["agg_vol"]),
                        resting_wall_size=int(cand["wall_size"]),
                        persistence_seconds=round(float(cand["persistence"]), 2),
                        net_advance_ticks=int(cand["advance_ticks"]),
                        reversal_ticks=int(rev_ticks),
                        hvn_aligned=hvn_aligned,
                    )
                    del self._candidates[key]
                    self.recent_events.append(evt)
                    return evt

        # 2. Accumulate aggressive prints sweeping into persistent resting walls
        max_adv_price = self.max_advance_ticks * self.tick_size
        if trade.aggressor_side == AggressorSide.SELL:
            for lvl in dom.bids:
                if not lvl.is_persistent_wall:
                    continue
                if (lvl.price - max_adv_price) <= px <= (lvl.price + self.tick_size):
                    key = ("BID", lvl.price)
                    cand = self._candidates.get(key)
                    if cand is None or (ts_sec - cand["start_ts"]) > self.window_seconds:
                        cand = {
                            "start_ts": ts_sec,
                            "agg_vol": 0.0,
                            "extreme_px": px,
                            "advance_ticks": 0.0,
                            "wall_size": float(lvl.size),
                            "persistence": lvl.persistence_seconds,
                        }
                        self._candidates[key] = cand
                    cand["agg_vol"] += trade.size
                    cand["extreme_px"] = min(cand["extreme_px"], px)
                    cand["advance_ticks"] = max(0, round((lvl.price - cand["extreme_px"]) / self.tick_size))
                    cand["wall_size"] = max(cand["wall_size"], float(lvl.size))
                    cand["persistence"] = max(cand["persistence"], lvl.persistence_seconds)
                elif px < (lvl.price - max_adv_price):
                    self._candidates.pop(("BID", lvl.price), None)

        elif trade.aggressor_side == AggressorSide.BUY:
            for lvl in dom.asks:
                if not lvl.is_persistent_wall:
                    continue
                if (lvl.price - self.tick_size) <= px <= (lvl.price + max_adv_price):
                    key = ("ASK", lvl.price)
                    cand = self._candidates.get(key)
                    if cand is None or (ts_sec - cand["start_ts"]) > self.window_seconds:
                        cand = {
                            "start_ts": ts_sec,
                            "agg_vol": 0.0,
                            "extreme_px": px,
                            "advance_ticks": 0.0,
                            "wall_size": float(lvl.size),
                            "persistence": lvl.persistence_seconds,
                        }
                        self._candidates[key] = cand
                    cand["agg_vol"] += trade.size
                    cand["extreme_px"] = max(cand["extreme_px"], px)
                    cand["advance_ticks"] = max(0, round((cand["extreme_px"] - lvl.price) / self.tick_size))
                    cand["wall_size"] = max(cand["wall_size"], float(lvl.size))
                    cand["persistence"] = max(cand["persistence"], lvl.persistence_seconds)
                elif px > (lvl.price + max_adv_price):
                    self._candidates.pop(("ASK", lvl.price), None)

        return None


class OrderFlowEngine:
    """Thread-safe coordinator for real-time CME GC Order Flow analytics."""

    def __init__(self):
        cfg = settings.orderflow
        self._lock = threading.RLock()
        self.provider = cfg.provider
        self.futures_symbol = cfg.futures_symbol
        self.tick_size = cfg.tick_size
        self.stale_feed_seconds = cfg.stale_feed_seconds

        self.basis_mapper = EfpBasisMapper(max_stale_seconds=max(15.0, cfg.stale_feed_seconds * 3.0))
        self.volume_profile = VolumeProfileEngine(
            symbol=cfg.futures_symbol,
            tick_size=cfg.tick_size,
            value_area_pct=cfg.value_area_pct,
            hvn_prominence_ratio=cfg.hvn_prominence_ratio,
        )
        self.dom_tracker = DomTracker(
            tick_size=cfg.tick_size,
            wall_min_contracts=cfg.dom_wall_min_contracts,
            min_persistence_seconds=cfg.dom_persistence_seconds,
        )
        self.absorption_detector = AbsorptionDetector(
            tick_size=cfg.tick_size,
            min_aggressive_volume=cfg.absorption_min_aggressive_volume,
            max_advance_ticks=cfg.absorption_max_advance_ticks,
            min_reversal_ticks=cfg.absorption_min_reversal_ticks,
        )

        self.latest_gc_price: Optional[float] = None
        self._last_dom_ts: Optional[datetime] = None
        self._last_trade_ts: Optional[datetime] = None
        self._feed_connected: bool = False
        self._status_message: str = "No L2 orderflow provider configured"
        self._source_class: DataSourceClass = source_class_for_provider(self.provider)
        self._replay_progress_pct: Optional[float] = None

    @property
    def source_class(self) -> DataSourceClass:
        return self._source_class

    @property
    def is_replay(self) -> bool:
        return self._source_class == DataSourceClass.CME_REPLAY

    def set_feed_status(self, provider: str, connected: bool, message: str, futures_symbol: Optional[str] = None) -> None:
        with self._lock:
            self.provider = provider
            self._source_class = source_class_for_provider(provider)
            self._feed_connected = connected
            self._status_message = message
            if futures_symbol:
                self.futures_symbol = futures_symbol
                self.volume_profile.symbol = futures_symbol

    def set_replay_progress(self, pct: Optional[float]) -> None:
        with self._lock:
            self._replay_progress_pct = None if pct is None else round(max(0.0, min(100.0, pct)), 1)

    def reset_state(self) -> None:
        """Clear all accumulated profile, book, absorption and basis state (used when switching sources)."""
        with self._lock:
            self.volume_profile.reset()
            self.volume_profile._session_date = None
            self.dom_tracker._latest = None
            self.dom_tracker._wall_first_seen.clear()
            self.absorption_detector._candidates.clear()
            self.absorption_detector.recent_events.clear()
            self.basis_mapper = EfpBasisMapper(max_stale_seconds=self.basis_mapper._max_stale_seconds)
            self.latest_gc_price = None
            self._last_dom_ts = None
            self._last_trade_ts = None
            self._replay_progress_pct = None

    def update_spot_price(self, spot_price: float, ts: Optional[datetime] = None) -> None:
        with self._lock:
            # Historical replay prices cannot be paired with today's broker spot quote:
            # skip basis updates so no fabricated EFP offset is ever produced.
            if self.is_replay:
                return
            self.basis_mapper.update_spot(spot_price, ts or datetime.now(timezone.utc))

    def on_dom(self, snapshot: DomSnapshot) -> DomSnapshot:
        with self._lock:
            annotated = self.dom_tracker.update(snapshot)
            self._last_dom_ts = annotated.timestamp
            if annotated.best_bid > 0 and annotated.best_ask > 0:
                mid = round((annotated.best_bid + annotated.best_ask) / 2.0, 2)
                self.latest_gc_price = mid
                self.basis_mapper.update_gc(mid, annotated.timestamp)
            return annotated

    def on_trade(self, trade: OrderFlowTradePrint) -> Optional[AbsorptionEvent]:
        with self._lock:
            ts = _ensure_utc(trade.timestamp)
            self._last_trade_ts = ts
            self.latest_gc_price = trade.price
            self.basis_mapper.update_gc(trade.price, ts)
            self.volume_profile.add_trade(trade)
            vp_snap = self.volume_profile.snapshot(center_price=trade.price, max_bins=80)
            return self.absorption_detector.process_trade(
                trade=trade,
                dom=self.dom_tracker.latest,
                hvn_prices=vp_snap.hvn_prices,
                basis_mapper=self.basis_mapper,
            )

    def _data_clock(self) -> Optional[datetime]:
        return max([t for t in (self._last_dom_ts, self._last_trade_ts) if t is not None], default=None)

    def _reference_time(self, now: Optional[datetime]) -> datetime:
        # Replay runs on the capture's own clock when no explicit time is supplied
        # (UI/telemetry). Callers that pass wall-clock time (the live trading loop)
        # correctly see replay data as stale.
        if now is not None:
            return _ensure_utc(now)
        if self.is_replay:
            clock = self._data_clock()
            if clock is not None:
                return clock
        return datetime.now(timezone.utc)

    def is_l2_live(self, now: Optional[datetime] = None) -> bool:
        with self._lock:
            if not self._feed_connected or self._last_dom_ts is None:
                return False
            ref = self._reference_time(now)
            dom_age = (ref - self._last_dom_ts).total_seconds()
            return dom_age <= self.stale_feed_seconds

    def get_snapshot(self, now: Optional[datetime] = None, max_bins: int = 80) -> OrderFlowTelemetrySnapshot:
        with self._lock:
            ref = self._reference_time(now)
            live = self.is_l2_live(now=ref)
            granularity = FeedGranularity.L2_DEPTH_AND_TRADES if live else FeedGranularity.L1_TOP_OF_BOOK

            last_ts = self._data_clock()
            age_ms = round((ref - last_ts).total_seconds() * 1000.0, 1) if last_ts else None

            vp_snap = self.volume_profile.snapshot(center_price=self.latest_gc_price, max_bins=max_bins) if self.volume_profile._bins else None
            dom_snap = self.dom_tracker.latest
            basis_snap = self.basis_mapper.current_basis(now=ref)

            hvn_ready = bool(live and vp_snap and len(vp_snap.hvn_prices) > 0 and self.latest_gc_price is not None and any(
                abs(h - self.latest_gc_price) <= (4.0 * self.tick_size) for h in vp_snap.hvn_prices
            ))
            dom_ready = bool(live and dom_snap and (
                any(b.is_persistent_wall for b in dom_snap.bids) or any(a.is_persistent_wall for a in dom_snap.asks)
            ))
            recent_abs = list(self.absorption_detector.recent_events)[-10:]
            abs_ready = bool(live and any((ref - _ensure_utc(e.timestamp)).total_seconds() <= 120.0 for e in recent_abs))

            return OrderFlowTelemetrySnapshot(
                provider=self.provider,
                connected=live,
                data_source_class=self._source_class,
                tradeable=bool(live and self._source_class == DataSourceClass.CME_LIVE),
                replay_progress_pct=self._replay_progress_pct if self.is_replay else None,
                data_clock=last_ts,
                granularity=granularity,
                futures_symbol=self.futures_symbol,
                last_update_age_ms=age_ms,
                status_message=self._status_message,
                basis=basis_snap,
                volume_profile=vp_snap,
                dom=dom_snap,
                recent_absorptions=recent_abs,
                hvn_ready=hvn_ready,
                dom_ready=dom_ready,
                absorption_ready=abs_ready,
            )


orderflow_engine = OrderFlowEngine()
