"""Standard-library tests for the Databento historical pilot safety gates."""
from __future__ import annotations

from contextlib import redirect_stdout
from decimal import Decimal
from io import StringIO
from pathlib import Path
import tempfile
import unittest

from scripts.databento_historical_pilot import (
    HistoricalRequest,
    PilotError,
    download_pilot,
    estimate_cost,
    main,
    resolve_api_key,
    validate_request,
)


START = "2026-12-09T00:00:00Z"
END = "2026-12-10T00:00:00Z"


class FakeMetadata:
    def __init__(self, cost: str = "1.25"):
        self.cost = cost
        self.calls = []

    def get_cost(self, **kwargs):
        self.calls.append(kwargs)
        return self.cost


class FakeTimeseries:
    def __init__(self):
        self.calls = []

    def get_range(self, **kwargs):
        self.calls.append(kwargs)
        Path(kwargs["path"]).write_bytes(b"mock-dbn")


class FakeClient:
    def __init__(self, cost: str = "1.25"):
        self.metadata = FakeMetadata(cost)
        self.timeseries = FakeTimeseries()


def request() -> HistoricalRequest:
    return HistoricalRequest(
        dataset="GLBX.MDP3",
        symbol="GC.n.0",
        schema="mbp-10",
        stype_in="continuous",
        start=START,
        end=END,
    )


class DatabentoHistoricalPilotTests(unittest.TestCase):
    def test_request_requires_utc_and_ten_minute_alignment(self):
        with self.assertRaises(PilotError):
            validate_request("2026-12-09T00:00:00", END)
        with self.assertRaises(PilotError):
            validate_request("2026-12-09T00:05:00Z", END)
        with self.assertRaises(PilotError):
            validate_request(END, START)

    def test_request_is_bounded_to_one_day_by_default(self):
        with self.assertRaisesRegex(PilotError, "limited to 24 hours"):
            validate_request(START, "2026-12-10T00:10:00Z")

    def test_cost_quote_uses_one_continuous_gc_symbol_and_mbp10(self):
        client = FakeClient()
        cost = estimate_cost(client, request())
        self.assertEqual(cost, Decimal("1.25"))
        self.assertEqual(len(client.metadata.calls), 1)
        self.assertEqual(
            client.metadata.calls[0],
            {
                "dataset": "GLBX.MDP3",
                "symbols": ["GC.n.0"],
                "schema": "mbp-10",
                "start": START,
                "end": END,
                "stype_in": "continuous",
            },
        )
        self.assertEqual(client.timeseries.calls, [])

    def test_api_key_is_read_from_env_file_without_printing_it(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            env_file = Path(temp_dir) / ".env"
            env_file.write_text(
                'ORDERFLOW__DATABENTO_API_KEY="db-test-secret"\n',
                encoding="utf-8",
            )
            self.assertEqual(
                resolve_api_key(environ={}, env_file=env_file),
                "db-test-secret",
            )
        self.assertEqual(
            resolve_api_key(environ={"DATABENTO_API_KEY": "db-env-secret"}),
            "db-env-secret",
        )

    def test_download_is_blocked_when_quote_exceeds_remaining_credit_cap(self):
        client = FakeClient(cost="125.01")
        with tempfile.TemporaryDirectory() as temp_dir:
            target = Path(temp_dir) / "pilot.dbn.zst"
            with self.assertRaisesRegex(PilotError, "exceeds"):
                download_pilot(
                    client,
                    request(),
                    Decimal("125.01"),
                    Decimal("125.00"),
                    target,
                )
            self.assertFalse(target.exists())
        self.assertEqual(client.timeseries.calls, [])

    def test_download_saves_new_file_without_overwriting(self):
        client = FakeClient(cost="1.25")
        with tempfile.TemporaryDirectory() as temp_dir:
            target = Path(temp_dir) / "pilot.dbn.zst"
            saved = download_pilot(
                client,
                request(),
                Decimal("1.25"),
                Decimal("2.00"),
                target,
            )
            self.assertEqual(saved, target)
            self.assertEqual(target.read_bytes(), b"mock-dbn")
            self.assertEqual(len(client.timeseries.calls), 1)

            with self.assertRaisesRegex(PilotError, "overwrite"):
                download_pilot(
                    client,
                    request(),
                    Decimal("1.25"),
                    Decimal("2.00"),
                    target,
                )
            self.assertEqual(len(client.timeseries.calls), 1)

    def test_quote_only_cli_does_not_download_data(self):
        client = FakeClient(cost="0.50")
        output = StringIO()
        with redirect_stdout(output):
            result = main(
                ["--start", START, "--end", END],
                client_factory=lambda key: client,
                environ={"DATABENTO_API_KEY": "db-test-secret"},
            )
        self.assertEqual(result, 0)
        self.assertIn("Quote only", output.getvalue())
        self.assertNotIn("db-test-secret", output.getvalue())
        self.assertEqual(client.timeseries.calls, [])

    def test_download_cli_refuses_quote_over_budget_before_data_request(self):
        client = FakeClient(cost="2.50")
        output = StringIO()
        with tempfile.TemporaryDirectory() as temp_dir:
            target = Path(temp_dir) / "pilot.dbn.zst"
            with redirect_stdout(output):
                result = main(
                    [
                        "--start", START,
                        "--end", END,
                        "--download",
                        "--credit-budget-usd", "2.00",
                        "--output", str(target),
                    ],
                    client_factory=lambda key: client,
                    environ={"DATABENTO_API_KEY": "db-test-secret"},
                )
            self.assertEqual(result, 2)
            self.assertFalse(target.exists())
        self.assertEqual(client.timeseries.calls, [])


if __name__ == "__main__":
    unittest.main()