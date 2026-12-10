"""Simulate one research-only bracket using exported MT5 bid/ask ticks."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backtest.mt5_cost_research import BrokerTickTape, CostDataError
from scripts.export_mt5_cost_data import parse_utc


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Simulate a bracket against exported broker quotes; no orders are sent.")
    parser.add_argument("--input-dir", type=Path, required=True)
    parser.add_argument("--decision-time", required=True, help="UTC time when the signal became available.")
    parser.add_argument("--valid-until", required=True, help="UTC cutoff for simulated exit.")
    parser.add_argument("--side", required=True, choices=("BUY", "SELL"))
    parser.add_argument("--lots", type=float, required=True)
    parser.add_argument("--stop-loss", type=float, required=True)
    parser.add_argument("--take-profit", type=float, required=True)
    parser.add_argument("--latency-ms", type=float, required=True, help="Measured/assumed order delay; no hidden default.")
    parser.add_argument("--slippage-ticks", type=float, required=True, help="Adverse slippage per market fill in broker ticks.")
    parser.add_argument("--commission-per-lot-per-side", type=float, required=True)
    parser.add_argument("--swap-cashflow", type=float, required=True, help="Signed account-currency swap for this trade; enter 0 only when none applies.")
    parser.add_argument("--other-fee-cashflow", type=float, default=0.0, help="Signed account-currency fees, if any.")
    args = parser.parse_args(argv)
    try:
        metadata = json.loads((args.input_dir / "specs.json").read_text(encoding="utf-8-sig"))
        specifications = metadata["specifications"]
        tape, skipped = BrokerTickTape.from_csv(args.input_dir / "ticks.csv")
        result = tape.simulate_bracket(
            decision_time=parse_utc(args.decision_time, "decision-time"),
            valid_until=parse_utc(args.valid_until, "valid-until"),
            side=args.side,
            lots=args.lots,
            stop_loss=args.stop_loss,
            take_profit=args.take_profit,
            tick_size=float(specifications["trade_tick_size"]),
            tick_value_per_lot=float(specifications["trade_tick_value"]),
            min_volume=float(specifications["volume_min"]),
            max_volume=float(specifications["volume_max"]),
            volume_step=float(specifications["volume_step"]),
            account_currency=str(metadata["account_currency"]),
            latency_ms=args.latency_ms,
            slippage_ticks=args.slippage_ticks,
            commission_per_lot_per_side=args.commission_per_lot_per_side,
            swap_cashflow=args.swap_cashflow,
            other_fee_cashflow=args.other_fee_cashflow,
        )
        output = result.as_dict()
        output["tick_rows_without_valid_bid_ask_skipped"] = skipped
    except (CostDataError, OSError, KeyError, TypeError, ValueError, json.JSONDecodeError) as exc:
        print(f"Tick simulation failed ({type(exc).__name__}): {exc}", file=sys.stderr)
        return 2
    print(json.dumps(output, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
