"""Replay a Velarion M15 profile and overlay exported MT5 bid/ask execution costs.

This is a research report, not a live-trading tool. Strategy signals and bar-based
stop management come from BacktestEngine; fills are repriced from broker ticks.
Costs do not feed back into later signals or risk decisions, and swaps are not
modeled for the simulated positions.
"""
from __future__ import annotations

import argparse
from dataclasses import asdict
from datetime import datetime, timedelta, timezone
import csv
import json
import math
from pathlib import Path
import sys
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backtest.engine import BacktestEngine
from backtest.mt5_cost_research import (
    BrokerTickTape,
    CostDataError,
    build_cost_report,
    reprice_backtest_trade,
)
from config.settings import settings
from data.models import Candle, TimeFrame
from engine_profiles import PROFILE_DEFINITIONS, normalize_profile
from risk.account_eligibility import BrokerSymbolSpecs


BAR_INTERVAL = timedelta(minutes=15)
CENT_CURRENCIES = {"USC", "CENT"}


def _parse_utc(value: Any, label: str) -> datetime:
    text = str(value or "").strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError as exc:
        raise CostDataError(f"{label} must be an ISO-8601 timestamp.") from exc
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        raise CostDataError(f"{label} must include a UTC offset.")
    return parsed.astimezone(timezone.utc)


def _positive(specs: dict[str, Any], name: str, fallback: str | None = None) -> float:
    value = specs.get(name)
    try:
        result = float(value)
    except (TypeError, ValueError):
        result = 0.0
    if not math.isfinite(result) or result <= 0:
        if fallback:
            try:
                result = float(specs.get(fallback))
            except (TypeError, ValueError):
                result = 0.0
    if not math.isfinite(result) or result <= 0:
        raise CostDataError(f"Broker specification {name} is missing or invalid.")
    return result


def _load_candles(path: Path, start: datetime, end: datetime) -> list[Candle]:
    candles: list[Candle] = []
    warmup_start = start - timedelta(minutes=15 * 400)
    with path.open("r", newline="", encoding="utf-8-sig") as stream:
        reader = csv.DictReader(stream)
        required = {"time_utc", "open", "high", "low", "close", "volume"}
        if not reader.fieldnames or not required.issubset(reader.fieldnames):
            raise CostDataError("M15 candle CSV is missing required columns.")
        for row_number, row in enumerate(reader, start=2):
            stamp = _parse_utc(row.get("time_utc"), f"candle timestamp at row {row_number}")
            if stamp < warmup_start or stamp + BAR_INTERVAL > end:
                continue
            try:
                candles.append(Candle(
                    symbol="XAUUSD",
                    timeframe=TimeFrame.M15,
                    timestamp=stamp,
                    open=float(row["open"]),
                    high=float(row["high"]),
                    low=float(row["low"]),
                    close=float(row["close"]),
                    volume=float(row["volume"]),
                ))
            except (TypeError, ValueError) as exc:
                raise CostDataError(f"Invalid M15 candle at row {row_number}.") from exc
    candles.sort(key=lambda candle: candle.timestamp)
    warmup = sum(candle.timestamp < start for candle in candles)
    if warmup < 60:
        raise CostDataError(f"Need at least 60 M15 warm-up bars before range start; found {warmup}.")
    if not any(start <= candle.timestamp and candle.timestamp + BAR_INTERVAL <= end for candle in candles):
        raise CostDataError("No fully closed M15 candles overlap the requested replay period.")
    if any(left.timestamp == right.timestamp for left, right in zip(candles, candles[1:])):
        raise CostDataError("Duplicate M15 candle timestamps were found.")
    return candles


def _trade_row(
    trade: Any,
    tape: BrokerTickTape,
    *,
    tick_size: float,
    tick_value: float,
    latency_ms: float,
    slippage_ticks: float,
    commission_side: float,
) -> dict[str, Any]:
    try:
        return reprice_backtest_trade(
            trade,
            tape,
            bar_interval=BAR_INTERVAL,
            tick_size=tick_size,
            tick_value_per_lot=tick_value,
            latency_ms=latency_ms,
            slippage_ticks=slippage_ticks,
            commission_per_lot_per_side=commission_side,
        )
    except CostDataError as exc:
        return {
            "status": "unresolved",
            "trade_id": getattr(trade, "trade_id", None),
            "reason": str(exc),
        }


def run_overlay(args: argparse.Namespace) -> dict[str, Any]:
    input_dir = args.input_dir.resolve()
    specs_path = input_dir / "specs.json"
    specs_doc = json.loads(specs_path.read_text(encoding="utf-8"))
    start = _parse_utc(specs_doc.get("range_start_utc"), "range_start_utc")
    end = _parse_utc(specs_doc.get("range_end_utc"), "range_end_utc")
    if end <= start:
        raise CostDataError("Export range end must be after its start.")

    account_currency = str(specs_doc.get("account_currency") or "").upper()
    if account_currency not in {"USD", *CENT_CURRENCIES}:
        raise CostDataError("This runner supports USD or USC/CENT accounts only; other currencies need a dated FX conversion source.")
    currency_divisor = 100.0 if account_currency in CENT_CURRENCIES else 1.0
    initial_balance_account = float(args.initial_balance)
    if not math.isfinite(initial_balance_account) or initial_balance_account <= 0:
        raise CostDataError("Initial balance must be positive and finite, in the export account currency.")
    initial_balance_usd = initial_balance_account / currency_divisor

    raw_specs = specs_doc.get("specifications") or {}
    point_size = _positive(raw_specs, "point")
    tick_size = _positive(raw_specs, "trade_tick_size")
    tick_value_account = _positive(raw_specs, "trade_tick_value_profit", "trade_tick_value")
    contract_size = _positive(raw_specs, "trade_contract_size")
    min_volume = _positive(raw_specs, "volume_min")
    max_volume = _positive(raw_specs, "volume_max")
    volume_step = _positive(raw_specs, "volume_step")
    if not math.isclose(point_size, float(settings.contract.point_size), rel_tol=0.0, abs_tol=1e-10):
        raise CostDataError(
            f"Broker point size {point_size} differs from Velarion's configured point size "
            f"{settings.contract.point_size}; reconcile point-based stop rules before replay."
        )

    tape, skipped_quotes = BrokerTickTape.from_csv(input_dir / "ticks.csv")
    spread_report = tape.spread_report(point_size)
    spread_p95_price = float(spread_report["spread_price"]["p95"])
    spread_p95_points = spread_p95_price / point_size
    commission_side_account = float(args.commission_per_lot_per_side)
    if not math.isfinite(commission_side_account) or commission_side_account < 0:
        raise CostDataError("Commission per lot per side must be finite and non-negative, in the export account currency.")
    slippage_ticks = float(args.slippage_ticks)
    latency_ms = float(args.latency_ms)
    if not math.isfinite(slippage_ticks) or slippage_ticks < 0:
        raise CostDataError("Slippage ticks must be finite and non-negative.")
    if not math.isfinite(latency_ms) or latency_ms < 0:
        raise CostDataError("Latency must be finite and non-negative.")

    profile_default = str(getattr(settings, "engine_profile", "OCT19_PROVEN"))
    profile = normalize_profile(args.profile or profile_default)
    if args.profile and profile != args.profile:
        raise CostDataError(f"Unknown engine profile: {args.profile}")

    candles = _load_candles(input_dir / "candles_m15.csv", start, end)
    engine = BacktestEngine(
        initial_balance=initial_balance_usd,
        commission_per_lot=0.0,
        spread_points=0.0,
        slippage_points=0.0,
        persist_to_db=False,
        execution_latency_ms=0.0,
        engine_profile=profile,
        trade_start_time=start,
    )
    engine._backtest_symbol_specs = BrokerSymbolSpecs(
        symbol=str(specs_doc.get("symbol") or settings.mt5.symbol),
        contract_size=contract_size,
        point_size=point_size,
        tick_size=tick_size,
        tick_value=tick_value_account / currency_divisor,
        min_volume=min_volume,
        max_volume=max_volume,
        volume_step=volume_step,
        currency="USD",
        is_cent_account=False,
        quote_timestamp=_parse_utc(specs_doc.get("exported_utc"), "exported_utc"),
        estimated_spread_points=spread_p95_points,
        commission_per_lot_usd=2.0 * commission_side_account / currency_divisor,
        slippage_allowance_points=2.0 * slippage_ticks * tick_size / point_size,
    )
    engine_result = engine.run(candles)
    repriced = [
        _trade_row(
            trade,
            tape,
            tick_size=tick_size,
            tick_value=tick_value_account,
            latency_ms=latency_ms,
            slippage_ticks=slippage_ticks,
            commission_side=commission_side_account,
        )
        for trade in engine_result["trades"]
    ]
    costed = [row for row in repriced if row.get("status") == "costed_before_swap"]
    unresolved = [row for row in repriced if row.get("status") != "costed_before_swap"]

    totals = {
        key: round(sum(float(row[key]) for row in costed), 4)
        for key in ("mid_price_pnl", "spread_cost", "slippage_cost", "commission_cost", "net_pnl_before_swap")
    }
    net_values = [float(row["net_pnl_before_swap"]) for row in costed]
    positive = sum(value > 0 for value in net_values)
    break_even = sum(value == 0 for value in net_values)
    open_positions = []
    for position in engine.active_positions:
        side_value = position.get("side")
        open_positions.append({
            "ticket": position.get("ticket"),
            "strategy_id": position.get("strategy_id"),
            "side": str(getattr(side_value, "value", side_value)),
            "lots": position.get("lots"),
            "entry_price": position.get("entry_price"),
            "stop_loss": position.get("stop_loss"),
            "take_profit": position.get("take_profit"),
            "entry_time_utc": position.get("entry_time").isoformat() if position.get("entry_time") else None,
            "status": "open_at_data_end_not_costed",
        })

    try:
        observed_costs = build_cost_report(
            ticks_csv=input_dir / "ticks.csv",
            deals_csv=input_dir / "deals.csv",
            specs_json=specs_path,
        )
    except (CostDataError, OSError):
        observed_costs = {"status": "unavailable"}

    limitations = [
        "This overlays broker quote costs on BacktestEngine's M15 OHLC trade stream; it does not replay every strategy decision and stop adjustment on every tick.",
        "Costed P&L does not feed back into subsequent account equity, signal gating, or risk sizing; later trades therefore are not a closed-loop cost-aware replay.",
        "Stop and trailing decisions come from M15 OHLC. Intrabar sequencing can differ from live execution.",
        "Swap is not modeled; net P&L is explicitly before swap. Overnight trades require a dated broker swap schedule.",
        "Historical tick value is read from current symbol specifications and may differ from historical currency conversion.",
    ]
    if profile == "CURRENT":
        limitations.append("CURRENT order-flow is not validated: the historical MT5 export contains quotes and M15 bars, not tradeable CME order-book and aggressor data.")

    return {
        "report_type": "research_only_mt5_cost_overlay",
        "engine_profile": profile,
        "profile_definition": asdict(PROFILE_DEFINITIONS[profile]),
        "account_currency": account_currency,
        "initial_balance_account_currency": initial_balance_account,
        "initial_balance_usd_normalized_for_risk_engine": round(initial_balance_usd, 4),
        "data_range_utc": {"start": start.isoformat(), "end": end.isoformat()},
        "m15_candle_count_including_warmup": len(candles),
        "warmup_candle_count": sum(c.timestamp < start for c in candles),
        "quote_count": len(tape.quotes),
        "invalid_quote_rows_skipped": skipped_quotes,
        "risk_sizing_cost_assumptions": {
            "spread_points_p95_from_export": round(spread_p95_points, 6),
            "commission_per_lot_round_turn_usd": round(2.0 * commission_side_account / currency_divisor, 6),
            "slippage_allowance_points_round_turn": round(2.0 * slippage_ticks * tick_size / point_size, 6),
        },
        "execution_cost_assumptions": {
            "entry_latency_ms": latency_ms,
            "adverse_slippage_ticks_per_entry_or_stop_exit": slippage_ticks,
            "commission_per_lot_per_side_account_currency": commission_side_account,
            "spread_method": "actual exported bid/ask at each simulated fill",
        },
        "backtest_trade_count": len(repriced),
        "costed_trade_count": len(costed),
        "unresolved_trade_count": len(unresolved),
        "open_positions_at_data_end": open_positions,
        "costed_trade_totals_account_currency_before_swap": totals,
        "costed_trade_net_pnl_usd_equivalent_before_swap": round(totals["net_pnl_before_swap"] / currency_divisor, 4),
        "costed_trade_win_rate_before_swap": round(positive / len(costed), 6) if costed else None,
        "costed_trade_break_even_count_before_swap": break_even,
        "costed_trade_expectancy_account_currency_before_swap": round(totals["net_pnl_before_swap"] / len(costed), 4) if costed else None,
        "completeness": {
            "all_backtest_trades_costed": len(costed) == len(repriced),
            "no_positions_open_at_data_end": not open_positions,
            "account_specific_swap_complete": False,
            "closed_loop_risk_replay": False,
        },
        "observed_deal_cost_reference": observed_costs,
        "trades": repriced,
        "limitations": limitations,
        "no_live_orders_or_account_changes": True,
    }


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Research replay with actual exported MT5 quotes and explicit costs.")
    parser.add_argument("--input-dir", type=Path, required=True, help="Folder created by export_mt5_cost_data.py.")
    parser.add_argument("--initial-balance", type=float, required=True, help="Balance at replay start in the exported account currency (USD/USC).")
    parser.add_argument("--latency-ms", type=float, required=True, help="Explicit one-way decision-to-entry latency assumption.")
    parser.add_argument("--slippage-ticks", type=float, required=True, help="Explicit adverse slippage per entry and stop exit.")
    parser.add_argument("--commission-per-lot-per-side", type=float, required=True, help="Explicit commission per lot per side in exported account currency.")
    parser.add_argument("--profile", choices=sorted(PROFILE_DEFINITIONS), help="Strategy profile; defaults to the configured profile without changing it.")
    parser.add_argument("--output", type=Path, help="Optional JSON report path. Without it, report is printed to stdout.")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    try:
        report = run_overlay(args)
        serialized = json.dumps(report, indent=2, allow_nan=False)
        if args.output:
            args.output.write_text(serialized + "\n", encoding="utf-8")
            print(f"Research report saved to: {args.output}")
        else:
            print(serialized)
    except (CostDataError, OSError, ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
        print(f"Costed replay failed ({type(exc).__name__}): {exc}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

