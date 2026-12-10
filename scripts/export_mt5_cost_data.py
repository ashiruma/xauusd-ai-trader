"""Read-only export of bounded MT5 XAUUSD cost inputs for offline research.

The script reads symbol/account currency specifications, bid/ask ticks, and
historical deals. It contains no order placement or account modification calls.
"""
from __future__ import annotations

import argparse
import csv
from datetime import datetime, timedelta, timezone
import json
import math
from pathlib import Path
import re
import sys
from typing import Any


PROJECT_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MAX_DAYS = 31
M15_WARMUP_BARS = 400


class ExportError(ValueError):
    """Safe-to-display export error."""


def parse_utc(value: str, label: str) -> datetime:
    text = str(value).strip()
    if text.endswith("Z"):
        text = f"{text[:-1]}+00:00"
    try:
        result = datetime.fromisoformat(text)
    except ValueError as exc:
        raise ExportError(f"{label} must be an ISO-8601 UTC timestamp.") from exc
    if result.tzinfo is None or result.utcoffset() is None or result.utcoffset().total_seconds() != 0:
        raise ExportError(f"{label} must include UTC timezone information (Z or +00:00).")
    return result.astimezone(timezone.utc)


def _safe_value(value: Any) -> Any:
    if hasattr(value, "item"):
        try:
            value = value.item()
        except (TypeError, ValueError):
            pass
    if value is None or isinstance(value, (str, bool, int)):
        return value
    if isinstance(value, float):
        return value if math.isfinite(value) else None
    try:
        converted = float(value)
        if math.isfinite(converted):
            return converted
    except (TypeError, ValueError, OverflowError):
        pass
    return str(value)


def _record_value(record: Any, name: str, default: Any = None) -> Any:
    try:
        return getattr(record, name)
    except (AttributeError, TypeError):
        return default


def _utc_from_msc(time_msc: int) -> str:
    return datetime.fromtimestamp(int(time_msc) / 1000.0, timezone.utc).isoformat().replace("+00:00", "Z")


def _deal_label(mt5: Any, deal_type: Any) -> str:
    if deal_type == getattr(mt5, "DEAL_TYPE_BUY", object()):
        return "BUY"
    if deal_type == getattr(mt5, "DEAL_TYPE_SELL", object()):
        return "SELL"
    return "OTHER"


def _entry_label(mt5: Any, entry: Any) -> str:
    for label, constant in (
        ("IN", "DEAL_ENTRY_IN"),
        ("OUT", "DEAL_ENTRY_OUT"),
        ("INOUT", "DEAL_ENTRY_INOUT"),
        ("OUT_BY", "DEAL_ENTRY_OUT_BY"),
    ):
        if entry == getattr(mt5, constant, object()):
            return label
    return "OTHER"


def _spec_fields(info: Any) -> dict[str, Any]:
    names = (
        "point", "digits", "trade_contract_size", "trade_tick_size", "trade_tick_value",
        "trade_tick_value_profit", "trade_tick_value_loss", "volume_min", "volume_max",
        "volume_step", "currency_base", "currency_profit", "currency_margin", "swap_mode",
        "swap_long", "swap_short", "swap_rollover3days", "spread", "spread_float",
        "trade_stops_level", "trade_freeze_level",
    )
    return {name: _safe_value(_record_value(info, name)) for name in names}


def _write_ticks(path: Path, records: Any) -> int:
    fields = ("time_msc", "time_utc", "bid", "ask", "last", "volume", "volume_real", "flags")
    count = 0
    with path.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        for record in records:
            time_msc = int(_record_value(record, "time_msc", 0) or 0)
            if time_msc <= 0:
                time_msc = int(_record_value(record, "time", 0) or 0) * 1000
            if time_msc <= 0:
                continue
            writer.writerow({
                "time_msc": time_msc,
                "time_utc": _utc_from_msc(time_msc),
                "bid": _safe_value(_record_value(record, "bid", 0.0)),
                "ask": _safe_value(_record_value(record, "ask", 0.0)),
                "last": _safe_value(_record_value(record, "last", 0.0)),
                "volume": _safe_value(_record_value(record, "volume", 0.0)),
                "volume_real": _safe_value(_record_value(record, "volume_real", 0.0)),
                "flags": _safe_value(_record_value(record, "flags", 0)),
            })
            count += 1
    return count


def _write_deals(path: Path, records: Any, symbol: str, mt5: Any) -> int:
    fields = (
        "time_msc", "time_utc", "symbol", "type", "type_label", "entry",
        "entry_label", "volume", "price",
        "profit", "commission", "swap", "fee",
    )
    count = 0
    with path.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        for record in records:
            if str(_record_value(record, "symbol", "")) != symbol:
                continue
            time_msc = int(_record_value(record, "time_msc", 0) or 0)
            if time_msc <= 0:
                time_msc = int(_record_value(record, "time", 0) or 0) * 1000
            if time_msc <= 0:
                continue
            deal_type = _record_value(record, "type", "")
            entry = _record_value(record, "entry", "")
            writer.writerow({
                "time_msc": time_msc,
                "time_utc": _utc_from_msc(time_msc),
                "symbol": symbol,
                "type": _safe_value(deal_type),
                "type_label": _deal_label(mt5, deal_type),
                "entry": _safe_value(entry),
                "entry_label": _entry_label(mt5, entry),
                "volume": _safe_value(_record_value(record, "volume", 0.0)),
                "price": _safe_value(_record_value(record, "price", 0.0)),
                "profit": _safe_value(_record_value(record, "profit", 0.0)),
                "commission": _safe_value(_record_value(record, "commission", 0.0)),
                "swap": _safe_value(_record_value(record, "swap", 0.0)),
                "fee": _safe_value(_record_value(record, "fee", 0.0)),
            })
            count += 1
    return count


def _write_m15_candles(path: Path, records: Any) -> int:
    fields = ("time_utc", "open", "high", "low", "close", "volume")
    count = 0
    with path.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        for record in records:
            timestamp = int(_record_value(record, "time", 0) or 0)
            if timestamp <= 0:
                continue
            writer.writerow({
                "time_utc": datetime.fromtimestamp(timestamp, timezone.utc).isoformat().replace("+00:00", "Z"),
                "open": _safe_value(_record_value(record, "open", 0.0)),
                "high": _safe_value(_record_value(record, "high", 0.0)),
                "low": _safe_value(_record_value(record, "low", 0.0)),
                "close": _safe_value(_record_value(record, "close", 0.0)),
                "volume": _safe_value(_record_value(record, "tick_volume", 0.0)),
            })
            count += 1
    return count


def export_cost_inputs(
    *, symbol: str, start: datetime, end: datetime, output_dir: Path, mt5: Any
) -> tuple[Path, int, int, int]:
    start = parse_utc(start.isoformat(), "start")
    end = parse_utc(end.isoformat(), "end")
    if end <= start:
        raise ExportError("end must be after start.")
    if (end - start).total_seconds() > DEFAULT_MAX_DAYS * 86400:
        raise ExportError(f"This bounded export supports at most {DEFAULT_MAX_DAYS} days at a time.")
    if not re.fullmatch(r"[A-Za-z0-9._-]+", symbol):
        raise ExportError("symbol may contain only letters, numbers, dot, underscore, and hyphen.")

    output_dir = Path(output_dir)
    if output_dir.exists():
        if not output_dir.is_dir() or any(output_dir.iterdir()):
            raise ExportError(f"Refusing to overwrite existing output: {output_dir}")
    else:
        output_dir.mkdir(parents=True, exist_ok=False)

    if not mt5.initialize():
        raise ExportError(f"MT5 initialization failed: {mt5.last_error()}")
    try:
        account = mt5.account_info()
        if account is None:
            raise ExportError(f"MT5 account metadata unavailable: {mt5.last_error()}")
        info = mt5.symbol_info(symbol)
        if info is None:
            lookup_error = mt5.last_error()
            # Some terminals do not return full metadata for a symbol hidden from
            # Market Watch. Try selecting the exact requested name, then retry.
            if mt5.symbol_select(symbol, True):
                info = mt5.symbol_info(symbol)
            if info is None:
                available = mt5.symbols_get()
                candidates = sorted({
                    str(_record_value(item, "name", "")).strip()
                    for item in (available or ())
                    if "XAU" in str(_record_value(item, "name", "")).upper()
                    or "GOLD" in str(_record_value(item, "name", "")).upper()
                })
                candidate_hint = ", ".join(candidates[:20]) if candidates else "none returned"
                raise ExportError(
                    f"MT5 could not find metadata for exact symbol {symbol!r}. "
                    f"Initial lookup error: {lookup_error}. "
                    f"Gold symbols available in this terminal: {candidate_hint}. "
                    "Use the exact Market Watch name (including any suffix)."
                )

        # INFO returns broker quote changes (bid/ask), the input required for
        # spread calibration and executable-price simulation. Trade-only events
        # would repeat stale quotes and bias an event-weighted spread report.
        ticks = mt5.copy_ticks_range(symbol, start, end, mt5.COPY_TICKS_INFO)
        if ticks is None:
            raise ExportError(f"MT5 tick query failed: {mt5.last_error()}")
        warmup_start = start - timedelta(minutes=15 * M15_WARMUP_BARS)
        candles = mt5.copy_rates_range(symbol, mt5.TIMEFRAME_M15, warmup_start, end)
        if candles is None:
            raise ExportError(f"MT5 M15 warm-up candle query failed: {mt5.last_error()}")
        deals = mt5.history_deals_get(start, end)
        if deals is None:
            raise ExportError(f"MT5 deal history query failed: {mt5.last_error()}")

        tick_count = _write_ticks(output_dir / "ticks.csv", ticks)
        candle_count = _write_m15_candles(output_dir / "candles_m15.csv", candles)
        deal_count = _write_deals(output_dir / "deals.csv", deals, symbol, mt5)
        metadata = {
            "schema_version": 1,
            "exported_utc": datetime.now(timezone.utc).isoformat(),
            "range_start_utc": start.isoformat(),
            "range_end_utc": end.isoformat(),
            "m15_warmup_start_utc": warmup_start.isoformat(),
            "symbol": symbol,
            "account_currency": str(account.currency),
            "specifications": _spec_fields(info),
            "data_counts": {
                "tick_rows": tick_count,
                "m15_candle_rows_including_warmup": candle_count,
                "symbol_deal_rows": deal_count,
            },
            "read_only_export": True,
        }
        (output_dir / "specs.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
        return output_dir, tick_count, candle_count, deal_count
    finally:
        mt5.shutdown()


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Read-only bounded MT5 cost-data export.")
    parser.add_argument("--symbol", required=True, help="Exact MT5 symbol name, including any suffix.")
    parser.add_argument("--start", required=True, help="Inclusive UTC ISO timestamp, e.g. 2026-12-08T00:00:00Z.")
    parser.add_argument("--end", required=True, help="UTC ISO timestamp after start, e.g. 2026-12-09T00:00:00Z.")
    parser.add_argument("--output-dir", type=Path, help="New or empty output folder; defaults under temp/mt5-cost-pilot.")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    try:
        start = parse_utc(args.start, "start")
        end = parse_utc(args.end, "end")
        safe_symbol = re.sub(r"[^A-Za-z0-9._-]", "_", args.symbol)
        stamp = f"{start:%Y%m%dT%H%MZ}_{end:%Y%m%dT%H%MZ}"
        output_dir = args.output_dir or (PROJECT_ROOT / "temp" / "mt5-cost-pilot" / f"{safe_symbol}_{stamp}")
        try:
            import MetaTrader5 as mt5
        except ImportError as exc:
            raise ExportError("MetaTrader5 Python package is missing; install project Windows requirements.") from exc
        folder, tick_count, candle_count, deal_count = export_cost_inputs(
            symbol=args.symbol, start=start, end=end, output_dir=output_dir, mt5=mt5
        )
    except Exception as exc:
        print(f"Cost data export failed ({type(exc).__name__}): {exc}", file=sys.stderr)
        return 2

    print(f"Read-only export saved under: {folder}")
    print(f"Tick rows: {tick_count}; M15 bars including warm-up: {candle_count}; deal rows: {deal_count}")
    print("No orders were submitted and no account settings were changed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
