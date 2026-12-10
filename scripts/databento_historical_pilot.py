"""Quote or download a bounded Databento historical Gold-futures sample.

Research-only: this script uses Databento Historical, never Live, MT5, or execution.
A download requires an explicit credit budget and is refused if the quote exceeds it.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
import os
from pathlib import Path
import re
import sys
from typing import Callable, Mapping, Optional, Sequence, Any


PROJECT_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DATASET = "GLBX.MDP3"
DEFAULT_SYMBOL = "GC.n.0"
DEFAULT_SCHEMA = "mbp-10"
DEFAULT_STYPE_IN = "continuous"
DEFAULT_MAX_DURATION_HOURS = 24


class PilotError(ValueError):
    """A safe-to-display validation or budget error."""


@dataclass(frozen=True)
class HistoricalRequest:
    dataset: str
    symbol: str
    schema: str
    stype_in: str
    start: str
    end: str


def _parse_utc_time(value: str, label: str) -> datetime:
    text = str(value).strip()
    if not text:
        raise PilotError(f"{label} is required.")
    if text.endswith("Z"):
        text = f"{text[:-1]}+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError as exc:
        raise PilotError(f"{label} must be an ISO-8601 UTC timestamp.") from exc
    if parsed.tzinfo is None or parsed.utcoffset() != timedelta(0):
        raise PilotError(f"{label} must include a UTC offset, such as Z or +00:00.")
    if parsed.minute % 10 or parsed.second or parsed.microsecond:
        raise PilotError(f"{label} must be aligned to a 10-minute UTC boundary.")
    return parsed.astimezone(timezone.utc)


def validate_request(
    start: str,
    end: str,
    max_duration_hours: int = DEFAULT_MAX_DURATION_HOURS,
) -> tuple[datetime, datetime]:
    start_dt = _parse_utc_time(start, "start")
    end_dt = _parse_utc_time(end, "end")
    if end_dt <= start_dt:
        raise PilotError("end must be later than start.")
    if max_duration_hours <= 0:
        raise PilotError("max_duration_hours must be positive.")
    if end_dt - start_dt > timedelta(hours=max_duration_hours):
        raise PilotError(f"This pilot is limited to {max_duration_hours} hours per request.")
    return start_dt, end_dt


def _dotenv_value(raw_value: str) -> str:
    value = raw_value.strip()
    if len(value) >= 2 and value[0] in ("'", '"') and value[-1] == value[0]:
        return value[1:-1].strip()
    if " #" in value:
        value = value.split(" #", 1)[0]
    return value.strip()


def resolve_api_key(
    environ: Optional[Mapping[str, str]] = None,
    env_file: Optional[Path] = None,
) -> Optional[str]:
    """Read the API key without ever logging it."""
    env = os.environ if environ is None else environ
    names = ("ORDERFLOW__DATABENTO_API_KEY", "DATABENTO_API_KEY")
    for name in names:
        value = str(env.get(name, "")).strip()
        if value:
            return value

    path = PROJECT_ROOT / ".env" if env_file is None else Path(env_file)
    if not path.is_file():
        return None
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        candidate = line.strip()
        if not candidate or candidate.startswith("#"):
            continue
        if candidate.startswith("export "):
            candidate = candidate[len("export "):].lstrip()
        name, separator, raw_value = candidate.partition("=")
        if separator and name.strip() in names:
            value = _dotenv_value(raw_value)
            if value:
                return value
    return None


def create_historical_client(api_key: str) -> Any:
    try:
        import databento as db
    except ImportError as exc:
        raise PilotError(
            "Databento's Python package is missing. Install the project requirements."
        ) from exc
    return db.Historical(api_key)


def estimate_cost(client: Any, request: HistoricalRequest) -> Decimal:
    """Return Databento's metadata quote; no time-series records are requested."""
    value = client.metadata.get_cost(
        dataset=request.dataset,
        symbols=[request.symbol],
        schema=request.schema,
        start=request.start,
        end=request.end,
        stype_in=request.stype_in,
    )
    try:
        cost = Decimal(str(value))
    except (InvalidOperation, ValueError) as exc:
        raise PilotError("Databento returned an invalid cost estimate.") from exc
    if not cost.is_finite() or cost < 0:
        raise PilotError("Databento returned an invalid cost estimate.")
    return cost


def default_output_path(request: HistoricalRequest) -> Path:
    start = _parse_utc_time(request.start, "start")
    end = _parse_utc_time(request.end, "end")
    safe_symbol = re.sub(r"[^A-Za-z0-9._-]", "_", request.symbol)
    filename = (
        f"{safe_symbol}_{request.schema}_"
        f"{start:%Y%m%dT%H%MZ}_{end:%Y%m%dT%H%MZ}.dbn.zst"
    )
    return PROJECT_ROOT / "temp" / "databento-pilot" / filename


def download_pilot(
    client: Any,
    request: HistoricalRequest,
    quoted_cost: Decimal,
    credit_budget: Decimal,
    output_path: Path,
) -> Path:
    if not credit_budget.is_finite() or credit_budget <= 0:
        raise PilotError("credit_budget_usd must be greater than zero.")
    if quoted_cost > credit_budget:
        raise PilotError(
            f"Refusing download: quote USD {quoted_cost:.6f} exceeds the "
            f"provided remaining-credit cap USD {credit_budget:.2f}."
        )
    target = Path(output_path)
    if target.exists():
        raise PilotError(f"Refusing to overwrite existing file: {target}")
    target.parent.mkdir(parents=True, exist_ok=True)
    client.timeseries.get_range(
        dataset=request.dataset,
        symbols=[request.symbol],
        schema=request.schema,
        start=request.start,
        end=request.end,
        stype_in=request.stype_in,
        path=str(target),
    )
    if not target.is_file() or target.stat().st_size == 0:
        raise PilotError("Databento returned without creating a non-empty DBN file.")
    return target


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Quote or download one bounded Databento historical GC sample."
    )
    parser.add_argument("--start", required=True, help="Inclusive UTC ISO timestamp.")
    parser.add_argument("--end", required=True, help="Exclusive UTC ISO timestamp.")
    parser.add_argument("--dataset", default=DEFAULT_DATASET)
    parser.add_argument("--symbol", default=DEFAULT_SYMBOL)
    parser.add_argument("--schema", default=DEFAULT_SCHEMA)
    parser.add_argument("--stype-in", default=DEFAULT_STYPE_IN)
    parser.add_argument("--max-duration-hours", type=int, default=DEFAULT_MAX_DURATION_HOURS)
    parser.add_argument(
        "--download",
        action="store_true",
        help="Download only after a quote and an explicit remaining-credit cap.",
    )
    parser.add_argument(
        "--credit-budget-usd",
        type=Decimal,
        help="Current remaining Databento credit balance; required with --download.",
    )
    parser.add_argument("--output", type=Path, help="Output .dbn.zst path.")
    return parser


def main(
    argv: Optional[Sequence[str]] = None,
    *,
    client_factory: Optional[Callable[[str], Any]] = None,
    environ: Optional[Mapping[str, str]] = None,
) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)
    if args.download and args.credit_budget_usd is None:
        parser.error("--credit-budget-usd is required with --download.")
    if args.credit_budget_usd is not None and (
        not args.credit_budget_usd.is_finite() or args.credit_budget_usd < 0
    ):
        parser.error("--credit-budget-usd must be a finite, non-negative amount.")
    if args.download and args.credit_budget_usd <= 0:
        parser.error("--credit-budget-usd must be greater than zero for downloads.")
    if not re.fullmatch(r"[A-Za-z0-9._-]+", args.symbol):
        parser.error("--symbol may contain only letters, numbers, dot, underscore, and hyphen.")

    try:
        validate_request(args.start, args.end, args.max_duration_hours)
        request = HistoricalRequest(
            dataset=args.dataset,
            symbol=args.symbol,
            schema=args.schema,
            stype_in=args.stype_in,
            start=args.start,
            end=args.end,
        )
    except PilotError as exc:
        print(f"Invalid pilot request: {exc}", file=sys.stderr)
        return 2

    api_key = resolve_api_key(environ=environ)
    if not api_key:
        print(
            "Databento API key not found. Set ORDERFLOW__DATABENTO_API_KEY or "
            "DATABENTO_API_KEY, or add it to the project .env file.",
            file=sys.stderr,
        )
        return 2

    factory = create_historical_client if client_factory is None else client_factory
    try:
        client = factory(api_key)
        cost = estimate_cost(client, request)
    except Exception as exc:
        message = str(exc).replace(api_key, "[redacted]")
        print(f"Databento quote failed ({type(exc).__name__}): {message}", file=sys.stderr)
        return 2

    print(
        f"Estimate: USD {cost:.6f} | {request.dataset} "
        f"{request.symbol} {request.schema} | {request.start} to {request.end}"
    )
    if not args.download:
        print("Quote only; no historical data was downloaded.")
        return 0

    output_path = args.output or default_output_path(request)
    try:
        saved_path = download_pilot(
            client,
            request,
            cost,
            args.credit_budget_usd,
            output_path,
        )
    except Exception as exc:
        message = str(exc).replace(api_key, "[redacted]")
        print(f"Historical pilot failed ({type(exc).__name__}): {message}", file=sys.stderr)
        return 2

    print(f"Historical sample saved: {saved_path}")
    print("Research data only; this command has no order-execution code.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())