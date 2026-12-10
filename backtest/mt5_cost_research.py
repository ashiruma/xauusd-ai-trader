"""Research-only MT5 cost calibration and bid/ask tick execution.

This module is deliberately separate from BacktestEngine and contains no order
submission code. It consumes exported broker quotes and explicit cost inputs.
"""
from __future__ import annotations

from bisect import bisect_left, bisect_right
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import csv
import json
import math
from pathlib import Path
from typing import Any, Iterable, Optional


UTC = timezone.utc
MAX_DEAL_QUOTE_AGE_MS = 1000


class CostDataError(ValueError):
    """Invalid or insufficient broker cost data."""


def _utc(value: datetime, label: str) -> datetime:
    if not isinstance(value, datetime) or value.tzinfo is None or value.utcoffset() is None:
        raise CostDataError(f"{label} must be timezone-aware.")
    return value.astimezone(UTC)


def _number(value: Any, label: str) -> float:
    try:
        result = float(value)
    except (TypeError, ValueError) as exc:
        raise CostDataError(f"{label} must be numeric.") from exc
    if not math.isfinite(result):
        raise CostDataError(f"{label} must be finite.")
    return result


@dataclass(frozen=True)
class QuoteTick:
    time: datetime
    bid: float
    ask: float

    def __post_init__(self) -> None:
        object.__setattr__(self, "time", _utc(self.time, "quote time"))
        bid = _number(self.bid, "bid")
        ask = _number(self.ask, "ask")
        if bid <= 0 or ask <= 0 or ask < bid:
            raise CostDataError("Quote must have positive prices with ask >= bid.")
        object.__setattr__(self, "bid", bid)
        object.__setattr__(self, "ask", ask)

    @property
    def mid(self) -> float:
        return (self.bid + self.ask) / 2.0


@dataclass(frozen=True)
class SimulatedBracketResult:
    side: str
    lots: float
    account_currency: str
    entry_time: datetime
    exit_time: datetime
    entry_price: float
    exit_price: float
    exit_reason: str
    mid_price_pnl: float
    spread_cost: float
    slippage_cost: float
    commission_cost: float
    swap_cashflow: float
    other_fee_cashflow: float
    net_pnl: float

    def as_dict(self) -> dict[str, Any]:
        return {
            "side": self.side,
            "lots": self.lots,
            "account_currency": self.account_currency,
            "entry_time_utc": self.entry_time.isoformat(),
            "exit_time_utc": self.exit_time.isoformat(),
            "entry_price": round(self.entry_price, 8),
            "exit_price": round(self.exit_price, 8),
            "exit_reason": self.exit_reason,
            "mid_price_pnl": round(self.mid_price_pnl, 4),
            "spread_cost": round(self.spread_cost, 4),
            "slippage_cost": round(self.slippage_cost, 4),
            "commission_cost": round(self.commission_cost, 4),
            "swap_cashflow": round(self.swap_cashflow, 4),
            "other_fee_cashflow": round(self.other_fee_cashflow, 4),
            "net_pnl": round(self.net_pnl, 4),
        }


class BrokerTickTape:
    """Chronological bid/ask tape loaded from an MT5 tick export."""

    def __init__(self, quotes: Iterable[QuoteTick]):
        self.quotes = tuple(quotes)
        if not self.quotes:
            raise CostDataError("No valid bid/ask quotes were supplied.")
        for previous, current in zip(self.quotes, self.quotes[1:]):
            if current.time < previous.time:
                raise CostDataError("Quote timestamps must be in chronological order.")
        self.times = tuple(quote.time for quote in self.quotes)

    @classmethod
    def from_csv(cls, path: str | Path) -> tuple["BrokerTickTape", int]:
        quotes: list[QuoteTick] = []
        skipped = 0
        with Path(path).open("r", newline="", encoding="utf-8-sig") as stream:
            reader = csv.DictReader(stream)
            if not reader.fieldnames or "time_msc" not in reader.fieldnames:
                raise CostDataError("Tick CSV must include time_msc, bid, and ask columns.")
            for row in reader:
                try:
                    bid = _number(row.get("bid"), "bid")
                    ask = _number(row.get("ask"), "ask")
                    time_msc = int(row.get("time_msc", ""))
                except (CostDataError, TypeError, ValueError):
                    skipped += 1
                    continue
                if bid <= 0 or ask <= 0:
                    skipped += 1
                    continue
                if ask < bid:
                    raise CostDataError(f"Inverted broker quote at time_msc={time_msc}.")
                quotes.append(QuoteTick(
                    time=datetime.fromtimestamp(time_msc / 1000.0, tz=UTC),
                    bid=bid,
                    ask=ask,
                ))
        return cls(quotes), skipped

    def quote_at_or_after(self, when: datetime) -> tuple[int, QuoteTick]:
        timestamp = _utc(when, "lookup time")
        index = bisect_left(self.times, timestamp)
        if index >= len(self.quotes):
            raise CostDataError("No broker quote exists at or after the requested time.")
        return index, self.quotes[index]

    def quote_at_or_before(self, when: datetime) -> tuple[int, QuoteTick]:
        timestamp = _utc(when, "lookup time")
        index = bisect_right(self.times, timestamp) - 1
        if index < 0:
            raise CostDataError("No broker quote exists at or before the requested time.")
        return index, self.quotes[index]

    def spread_report(self, point_size: float) -> dict[str, Any]:
        point = _number(point_size, "point_size")
        if point <= 0:
            raise CostDataError("point_size must be greater than zero.")
        spreads = [quote.ask - quote.bid for quote in self.quotes]
        overall = _distribution(spreads)
        by_hour: dict[str, list[float]] = {}
        for quote, spread in zip(self.quotes, spreads):
            by_hour.setdefault(f"{quote.time.hour:02d}", []).append(spread)
        spread_points = {
            key: (value if key == "count" else round(value / point, 6))
            for key, value in overall.items()
        }
        return {
            "quote_count": len(self.quotes),
            "spread_price": overall,
            "spread_points": spread_points,
            "by_utc_hour_spread_price": {
                hour: _distribution(values) for hour, values in sorted(by_hour.items())
            },
        }

    def simulate_bracket(
        self,
        *,
        decision_time: datetime,
        valid_until: datetime,
        side: str,
        lots: float,
        stop_loss: float,
        take_profit: float,
        tick_size: float,
        tick_value_per_lot: float,
        min_volume: float,
        max_volume: float,
        volume_step: float,
        account_currency: str,
        latency_ms: float,
        slippage_ticks: float,
        commission_per_lot_per_side: float,
        swap_cashflow: float,
        other_fee_cashflow: float = 0.0,
    ) -> SimulatedBracketResult:
        """Simulate one market entry and bracket/timeout exit using executable quotes.

        `swap_cashflow` and `other_fee_cashflow` are signed account-currency cash
        flows (negative values are charges). They are required/explicit so the
        model cannot silently assume historical overnight costs were zero.
        """
        direction = str(side).strip().upper()
        if direction not in {"BUY", "SELL"}:
            raise CostDataError("side must be BUY or SELL.")
        signal_time = _utc(decision_time, "decision_time")
        expiry = _utc(valid_until, "valid_until")
        if expiry <= signal_time:
            raise CostDataError("valid_until must be after decision_time.")
        lots = _number(lots, "lots")
        tick_size = _number(tick_size, "tick_size")
        tick_value = _number(tick_value_per_lot, "tick_value_per_lot")
        latency_ms = _number(latency_ms, "latency_ms")
        slippage_ticks = _number(slippage_ticks, "slippage_ticks")
        commission_side = _number(commission_per_lot_per_side, "commission_per_lot_per_side")
        swap_cashflow = _number(swap_cashflow, "swap_cashflow")
        other_fee_cashflow = _number(other_fee_cashflow, "other_fee_cashflow")
        stop = _number(stop_loss, "stop_loss")
        target = _number(take_profit, "take_profit")
        min_volume = _number(min_volume, "min_volume")
        max_volume = _number(max_volume, "max_volume")
        volume_step = _number(volume_step, "volume_step")
        if lots <= 0 or tick_size <= 0 or tick_value <= 0 or volume_step <= 0:
            raise CostDataError("lots, tick_size, tick_value_per_lot, and volume_step must be positive.")
        if min_volume <= 0 or max_volume < min_volume or lots < min_volume or lots > max_volume:
            raise CostDataError("lots are outside the exported broker volume limits.")
        volume_steps = (lots - min_volume) / volume_step
        if not math.isclose(volume_steps, round(volume_steps), rel_tol=0.0, abs_tol=1e-8):
            raise CostDataError("lots do not match the exported broker volume step.")
        if latency_ms < 0 or slippage_ticks < 0 or commission_side < 0:
            raise CostDataError("latency, slippage, and per-side commission cannot be negative.")
        currency = str(account_currency).strip().upper()
        if not currency:
            raise CostDataError("account_currency is required.")

        sign = 1.0 if direction == "BUY" else -1.0
        fill_time = signal_time + timedelta(milliseconds=latency_ms)
        entry_index, entry_quote = self.quote_at_or_after(fill_time)
        if entry_quote.time > expiry:
            raise CostDataError("No entry quote occurs before valid_until.")
        entry_raw = entry_quote.ask if direction == "BUY" else entry_quote.bid
        entry_price = entry_raw + sign * slippage_ticks * tick_size
        if direction == "BUY" and not (stop < entry_price < target):
            raise CostDataError("BUY bracket must satisfy stop_loss < entry fill < take_profit.")
        if direction == "SELL" and not (target < entry_price < stop):
            raise CostDataError("SELL bracket must satisfy take_profit < entry fill < stop_loss.")

        exit_quote: Optional[QuoteTick] = None
        exit_reason: Optional[str] = None
        exit_slippage = 0.0
        for quote in self.quotes[entry_index + 1:]:
            if quote.time > expiry:
                break
            if direction == "BUY":
                executable = quote.bid
                if executable <= stop:
                    exit_quote, exit_reason = quote, "SL"
                    exit_slippage = slippage_ticks
                    break
                if executable >= target:
                    exit_quote, exit_reason = quote, "TP"
                    break
            else:
                executable = quote.ask
                if executable >= stop:
                    exit_quote, exit_reason = quote, "SL"
                    exit_slippage = slippage_ticks
                    break
                if executable <= target:
                    exit_quote, exit_reason = quote, "TP"
                    break

        if exit_quote is None:
            exit_index = bisect_right(self.times, expiry) - 1
            if exit_index <= entry_index:
                raise CostDataError("No later broker quote is available to close the position.")
            exit_quote = self.quotes[exit_index]
            exit_reason = "TIME"
            exit_slippage = slippage_ticks

        exit_raw = exit_quote.bid if direction == "BUY" else exit_quote.ask
        exit_price = exit_raw - sign * exit_slippage * tick_size
        value_per_price_unit = tick_value / tick_size
        mid_pnl = sign * (exit_quote.mid - entry_quote.mid) * value_per_price_unit * lots
        spread_cost = (
            ((entry_quote.ask - entry_quote.bid) / 2.0)
            + ((exit_quote.ask - exit_quote.bid) / 2.0)
        ) * value_per_price_unit * lots
        slippage_cost = (slippage_ticks + exit_slippage) * tick_value * lots
        commission_cost = 2.0 * commission_side * lots
        net = (
            mid_pnl - spread_cost - slippage_cost - commission_cost
            + swap_cashflow + other_fee_cashflow
        )
        realized_price_pnl = sign * (exit_price - entry_price) * value_per_price_unit * lots
        if not math.isclose(realized_price_pnl, mid_pnl - spread_cost - slippage_cost, rel_tol=1e-7, abs_tol=1e-5):
            raise CostDataError("Internal price-cost reconciliation failed; inspect quote precision.")

        return SimulatedBracketResult(
            side=direction,
            lots=lots,
            account_currency=currency,
            entry_time=entry_quote.time,
            exit_time=exit_quote.time,
            entry_price=entry_price,
            exit_price=exit_price,
            exit_reason=str(exit_reason),
            mid_price_pnl=mid_pnl,
            spread_cost=spread_cost,
            slippage_cost=slippage_cost,
            commission_cost=commission_cost,
            swap_cashflow=swap_cashflow,
            other_fee_cashflow=other_fee_cashflow,
            net_pnl=net,
        )


def _distribution(values: Iterable[float]) -> dict[str, float]:
    ordered = sorted(_number(value, "distribution value") for value in values)
    if not ordered:
        return {"count": 0, "mean": 0.0, "p50": 0.0, "p90": 0.0, "p95": 0.0, "p99": 0.0, "max": 0.0}

    def percentile(q: float) -> float:
        position = (len(ordered) - 1) * q
        lower = math.floor(position)
        upper = math.ceil(position)
        if lower == upper:
            return ordered[lower]
        return ordered[lower] + (ordered[upper] - ordered[lower]) * (position - lower)

    return {
        "count": len(ordered),
        "mean": round(sum(ordered) / len(ordered), 8),
        "p50": round(percentile(0.50), 8),
        "p90": round(percentile(0.90), 8),
        "p95": round(percentile(0.95), 8),
        "p99": round(percentile(0.99), 8),
        "max": round(ordered[-1], 8),
    }


def build_cost_report(
    *,
    ticks_csv: str | Path,
    deals_csv: str | Path,
    specs_json: str | Path,
    max_quote_age_ms: int = MAX_DEAL_QUOTE_AGE_MS,
) -> dict[str, Any]:
    """Summarize observed spreads/deal charges and indicative quote-to-deal deltas."""
    try:
        specs = json.loads(Path(specs_json).read_text(encoding="utf-8-sig"))
        specification = specs["specifications"]
        point_size = _number(specification["point"], "symbol point")
        account_currency = str(specs["account_currency"]).upper()
    except (OSError, KeyError, TypeError, json.JSONDecodeError) as exc:
        raise CostDataError("Could not read required MT5 symbol specifications.") from exc
    tape, skipped_quotes = BrokerTickTape.from_csv(ticks_csv)
    spread = tape.spread_report(point_size)

    totals = {"profit": 0.0, "commission": 0.0, "swap": 0.0, "fee": 0.0}
    deal_count = 0
    deltas: dict[str, list[float]] = {"BUY": [], "SELL": []}
    commission_per_lot: dict[str, dict[str, list[float]]] = {"BUY": {}, "SELL": {}}
    unmatched = 0
    with Path(deals_csv).open("r", newline="", encoding="utf-8-sig") as stream:
        reader = csv.DictReader(stream)
        required = {"time_msc", "type_label", "price", "profit", "commission", "swap", "fee"}
        if not reader.fieldnames or not required.issubset(reader.fieldnames):
            raise CostDataError("Deals CSV is missing required execution/cost columns.")
        for row in reader:
            deal_count += 1
            for field in totals:
                totals[field] += _number(row.get(field, 0) or 0, f"deal {field}")
            side = str(row.get("type_label", "")).upper()
            try:
                volume = _number(row.get("volume", 0) or 0, "deal volume")
                commission_value = _number(row.get("commission", 0) or 0, "deal commission")
            except CostDataError:
                volume, commission_value = 0.0, 0.0
            if side in commission_per_lot and volume > 0:
                entry_label = str(row.get("entry_label", "OTHER")).upper()
                commission_per_lot[side].setdefault(entry_label, []).append(commission_value / volume)
            if side not in deltas:
                continue
            try:
                deal_msc = int(row["time_msc"])
                fill_price = _number(row["price"], "deal price")
                quote_index = bisect_right(tape.times, datetime.fromtimestamp(deal_msc / 1000.0, tz=UTC)) - 1
            except (ValueError, TypeError, CostDataError):
                unmatched += 1
                continue
            if quote_index < 0:
                unmatched += 1
                continue
            quote = tape.quotes[quote_index]
            age = deal_msc - int(quote.time.timestamp() * 1000)
            if age < 0 or age > max_quote_age_ms:
                unmatched += 1
                continue
            # Positive delta means the execution price was adverse relative to the last quote.
            deltas[side].append(fill_price - quote.ask if side == "BUY" else quote.bid - fill_price)

    totals["net_reported"] = totals["profit"] + totals["commission"] + totals["swap"] + totals["fee"]
    return {
        "account_currency": account_currency,
        "symbol": specs.get("symbol"),
        "range_start_utc": specs.get("range_start_utc"),
        "range_end_utc": specs.get("range_end_utc"),
        "quotes": spread,
        "invalid_or_non_quote_rows_skipped": skipped_quotes,
        "deal_count": deal_count,
        "deal_cashflows_signed": {key: round(value, 4) for key, value in totals.items()},
        "commission_per_lot_by_deal_side_and_entry": {
            side: {entry: _distribution(values) for entry, values in entries.items()}
            for side, entries in commission_per_lot.items()
        },
        "quote_to_deal_price_delta": {
            "method": f"last broker quote at/before deal time; max age {max_quote_age_ms} ms",
            "warning": "Indicative execution delta, not pure order slippage; request-send timestamps are not exported.",
            "matched_deals": sum(len(values) for values in deltas.values()),
            "unmatched_buy_sell_deals": unmatched,
            "by_deal_side": {side: _distribution(values) for side, values in deltas.items()},
        },
    }


def reprice_backtest_trade(
    trade: Any,
    tape: BrokerTickTape,
    *,
    bar_interval: timedelta,
    tick_size: float,
    tick_value_per_lot: float,
    latency_ms: float,
    slippage_ticks: float,
    commission_per_lot_per_side: float,
) -> dict[str, Any]:
    """Reprice one existing M15 OHLC backtest trade against broker ticks.

    BacktestEngine timestamps candles at their open and only has completed OHLC
    when it creates a signal. Entry is therefore delayed until the next quote
    after candle open + interval + latency. Exit is searched only in the candle
    where the original OHLC engine reported its terminal stop/target. This is
    an execution-cost overlay: it does not recompute signal selection, sizing,
    or later risk decisions after costs.
    """
    interval_seconds = _number(bar_interval.total_seconds(), "bar_interval_seconds")
    if interval_seconds <= 0:
        raise CostDataError("bar_interval must be positive.")
    signal_time = _utc(getattr(trade, "entry_time"), "trade entry_time") + bar_interval
    exit_bar_start = _utc(getattr(trade, "exit_time"), "trade exit_time")
    exit_bar_end = exit_bar_start + bar_interval
    side_value = getattr(trade, "side", "")
    side = str(getattr(side_value, "value", side_value)).strip().upper()
    if side not in {"BUY", "SELL"}:
        raise CostDataError("Backtest trade side must be BUY or SELL.")
    direction = 1.0 if side == "BUY" else -1.0
    lots = _number(getattr(trade, "lots", None), "trade lots")
    tick_size = _number(tick_size, "tick_size")
    tick_value = _number(tick_value_per_lot, "tick_value_per_lot")
    latency_ms = _number(latency_ms, "latency_ms")
    slippage_ticks = _number(slippage_ticks, "slippage_ticks")
    commission_side = _number(commission_per_lot_per_side, "commission_per_lot_per_side")
    if lots <= 0 or tick_size <= 0 or tick_value <= 0:
        raise CostDataError("Trade lots, tick_size, and tick_value_per_lot must be positive.")
    if latency_ms < 0 or slippage_ticks < 0 or commission_side < 0:
        raise CostDataError("Latency, slippage, and commission cannot be negative.")

    entry_lookup = signal_time + timedelta(milliseconds=latency_ms)
    try:
        entry_index, entry_quote = tape.quote_at_or_after(entry_lookup)
    except CostDataError:
        return {
            "status": "unresolved",
            "reason": "No broker quote exists at or after the decision time plus latency.",
            "trade_id": getattr(trade, "trade_id", None),
        }
    if entry_quote.time >= exit_bar_end:
        return {"status": "unresolved", "reason": "No entry quote before original exit-bar window."}

    reason_value = getattr(trade, "exit_reason", "")
    reason = str(getattr(reason_value, "value", reason_value)).strip().upper()
    threshold = _number(getattr(trade, "exit_price", None), "trade exit_price")
    exit_first = max(entry_index + 1, bisect_left(tape.times, exit_bar_start))
    exit_limit = bisect_left(tape.times, exit_bar_end)
    exit_quote: Optional[QuoteTick] = None
    exit_slippage = 0.0

    for quote in tape.quotes[exit_first:exit_limit]:
        executable = quote.bid if side == "BUY" else quote.ask
        if reason == "TP":
            reached = executable >= threshold if side == "BUY" else executable <= threshold
        elif reason in {"SL", "BE", "STOP", "STOP_LOSS"}:
            reached = executable <= threshold if side == "BUY" else executable >= threshold
            if reached:
                exit_slippage = slippage_ticks
        else:
            reached = False
        if reached:
            exit_quote = quote
            break

    if exit_quote is None and reason not in {"TP", "SL", "BE", "STOP", "STOP_LOSS"}:
        if exit_limit > exit_first:
            exit_quote = tape.quotes[exit_limit - 1]
            exit_slippage = slippage_ticks
    if exit_quote is None:
        return {
            "status": "unresolved",
            "reason": "Original OHLC exit threshold was not reached on broker executable quotes.",
            "trade_id": getattr(trade, "trade_id", None),
        }
    if exit_quote.time <= entry_quote.time:
        return {"status": "unresolved", "reason": "Exit quote is not after entry quote."}

    entry_raw = entry_quote.ask if side == "BUY" else entry_quote.bid
    entry_price = entry_raw + direction * slippage_ticks * tick_size
    exit_raw = exit_quote.bid if side == "BUY" else exit_quote.ask
    exit_price = exit_raw - direction * exit_slippage * tick_size
    value_per_price_unit = tick_value / tick_size
    mid_pnl = direction * (exit_quote.mid - entry_quote.mid) * value_per_price_unit * lots
    spread_cost = (
        (entry_quote.ask - entry_quote.bid) / 2.0
        + (exit_quote.ask - exit_quote.bid) / 2.0
    ) * value_per_price_unit * lots
    slippage_cost = (slippage_ticks + exit_slippage) * tick_value * lots
    commission_cost = 2.0 * commission_side * lots
    net_before_swap = mid_pnl - spread_cost - slippage_cost - commission_cost
    realized_price_pnl = direction * (exit_price - entry_price) * value_per_price_unit * lots
    if not math.isclose(realized_price_pnl, mid_pnl - spread_cost - slippage_cost, rel_tol=1e-7, abs_tol=1e-5):
        raise CostDataError("Internal price-cost reconciliation failed for repriced trade.")

    return {
        "status": "costed_before_swap",
        "trade_id": getattr(trade, "trade_id", None),
        "strategy_id": getattr(trade, "strategy_id", None),
        "side": side,
        "lots": lots,
        "exit_reason": reason,
        "decision_time_utc": signal_time.isoformat(),
        "entry_quote_time_utc": entry_quote.time.isoformat(),
        "exit_quote_time_utc": exit_quote.time.isoformat(),
        "entry_price": entry_price,
        "exit_price": exit_price,
        "mid_price_pnl": mid_pnl,
        "spread_cost": spread_cost,
        "slippage_cost": slippage_cost,
        "commission_cost": commission_cost,
        "swap_cashflow": None,
        "net_pnl_before_swap": net_before_swap,
        "swap_status": "not modeled by this overlay",
    }
