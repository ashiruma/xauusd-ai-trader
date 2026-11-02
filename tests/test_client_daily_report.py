"""
Unit tests for Phase 5: Client Daily Performance Statement & Pip Compounding Telemetry.
Verifies /api/reports/client-daily endpoint, JSON & CSV formats, and pip math on XAUUSD.
"""

import csv
import io
import pytest
from datetime import datetime, timezone
from fastapi.testclient import TestClient

from api.app import app
from data.storage import db
from data.models import TradeRecord, OrderSide


@pytest.fixture
def test_client():
    return TestClient(app)


def test_client_daily_report_json(test_client):
    target_date = "2026-10-05"
    now_utc = datetime.fromisoformat(f"{target_date}T10:00:00+00:00")

    # Record sample trades in db
    t1 = TradeRecord(
        trade_id="TRD_TEST_DAILY_1",
        ticket=998811,
        symbol="XAUUSD.m",
        side=OrderSide.BUY,
        lots=0.01,
        entry_price=2650.00,
        exit_price=2657.00,
        pnl=7.00,
        return_pct=14.0,
        commission=0.0,
        swap=0.0,
        entry_time=datetime.fromisoformat(f"{target_date}T08:15:00+00:00"),
        exit_time=datetime.fromisoformat(f"{target_date}T09:30:00+00:00"),
        exit_reason="TP",
        strategy_id="XAU_TREND_PULLBACK",
        session="LONDON",
    )

    t2 = TradeRecord(
        trade_id="TRD_TEST_DAILY_2",
        ticket=998812,
        symbol="XAUUSD.m",
        side=OrderSide.SELL,
        lots=0.01,
        entry_price=2660.00,
        exit_price=2655.00,
        pnl=5.00,
        return_pct=10.0,
        commission=0.0,
        swap=0.0,
        entry_time=datetime.fromisoformat(f"{target_date}T13:00:00+00:00"),
        exit_time=datetime.fromisoformat(f"{target_date}T14:15:00+00:00"),
        exit_reason="TP",
        strategy_id="SESSION_BREAKOUT",
        session="NEW_YORK",
    )

    db.record_trade(t1)
    db.record_trade(t2)

    res = test_client.get(f"/api/reports/client-daily?date={target_date}&format=json")
    assert res.status_code == 200
    data = res.json()

    assert data["report_date"] == target_date
    assert "account_info" in data
    assert data["account_info"]["starting_equity"] > 0

    summary = data["summary"]
    assert summary["total_trades"] == 2
    assert summary["winning_trades"] == 2
    assert summary["losing_trades"] == 0
    assert summary["win_rate_pct"] == 100.0

    # Pips: Buy (2657-2650)/0.10 = 70.0 pips. Sell (2660-2655)/0.10 = 50.0 pips. Total = 120.0 pips
    assert summary["total_pips"] == 120.0
    assert summary["gross_profit_usd"] == 12.00
    assert summary["net_pnl_usd"] == 12.00
    assert summary["daily_profit_target_pips"] == 200.0

    assert len(data["trades"]) == 2
    assert data["trades"][0]["pips"] == 70.0
    assert data["trades"][1]["pips"] == 50.0


def test_client_daily_report_csv(test_client):
    target_date = "2026-10-05"
    res = test_client.get(f"/api/reports/client-daily?date={target_date}&format=csv")
    assert res.status_code == 200
    assert "text/csv" in res.headers.get("content-type", "")

    csv_reader = csv.reader(io.StringIO(res.text))
    rows = list(csv_reader)
    assert len(rows) >= 3  # Header + 2 trades
    header = rows[0]
    assert "Date" in header
    assert "Ticket" in header
    assert "Pips" in header
    assert "PnL_USD" in header


def test_client_daily_report_empty_day(test_client):
    empty_date = "1999-01-01"
    res = test_client.get(f"/api/reports/client-daily?date={empty_date}&format=json")
    assert res.status_code == 200
    data = res.json()
    assert data["report_date"] == empty_date
    assert data["summary"]["total_trades"] == 0
    assert data["summary"]["total_pips"] == 0.0
    assert data["summary"]["net_pnl_usd"] == 0.0
    assert len(data["trades"]) == 0
