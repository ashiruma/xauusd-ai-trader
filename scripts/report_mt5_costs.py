"""Create an offline spread/deal-cost report from an MT5 cost export."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backtest.mt5_cost_research import CostDataError, build_cost_report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Summarize observed MT5 XAUUSD spread and deal costs.")
    parser.add_argument("--input-dir", type=Path, required=True, help="Folder created by export_mt5_cost_data.py.")
    args = parser.parse_args(argv)
    try:
        report = build_cost_report(
            ticks_csv=args.input_dir / "ticks.csv",
            deals_csv=args.input_dir / "deals.csv",
            specs_json=args.input_dir / "specs.json",
        )
    except (CostDataError, OSError) as exc:
        print(f"Cost report failed ({type(exc).__name__}): {exc}", file=sys.stderr)
        return 2
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
