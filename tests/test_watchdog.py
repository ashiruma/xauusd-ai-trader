"""
Unit tests for Phase 3: 24/5 Production Watchdog & Broker Deal Reconciliation.
Verifies socket connection inspection, SL/TP orphan repair, and /api/watchdog/status.
"""

from datetime import datetime, timezone
import pytest
from unittest.mock import MagicMock
from fastapi.testclient import TestClient

from api.app import app
from data.models import Position, OrderSide
from execution.watchdog import ProductionWatchdog
from service import coordinator


@pytest.fixture
def test_client():
    return TestClient(app)


def test_watchdog_connection_check():
    watchdog = ProductionWatchdog()

    mock_adapter = MagicMock()
    mock_adapter.is_connected.return_value = True

    assert watchdog.check_connection(mock_adapter) is True
    assert watchdog.last_status == "HEALTHY"
    assert watchdog.reconnect_attempts == 0

    mock_adapter.is_connected.return_value = False
    assert watchdog.check_connection(mock_adapter) is False
    assert watchdog.last_status == "DISCONNECTED"


def test_watchdog_reconcile_orphan_stop_loss():
    watchdog = ProductionWatchdog()

    mock_adapter = MagicMock()
    mock_adapter.is_connected.return_value = True

    # 1 open BUY position with NO Stop Loss (sl = 0.0)
    mock_adapter.get_open_positions.return_value = [
        {
            "ticket": 771001,
            "type": "BUY",
            "price_open": 2650.00,
            "stop_loss": 0.0,
            "take_profit": 0.0,
            "volume": 0.01,
        }
    ]
    mock_adapter.modify_position.return_value = True

    repaired = watchdog.reconcile_open_positions(mock_adapter)
    assert len(repaired) == 1
    assert repaired[0]["ticket"] == 771001
    # 50 pips below 2650.00 is 2645.00
    assert repaired[0]["repaired_sl"] == 2645.00
    assert repaired[0]["repaired_tp"] == 2660.00
    assert watchdog.orphan_sltp_fixes == 1

    mock_adapter.modify_position.assert_called_once_with(
        ticket=771001,
        stop_loss=2645.00,
        take_profit=2660.00,
    )


def test_watchdog_reconcile_orphan_stop_loss_sell():
    watchdog = ProductionWatchdog()

    mock_adapter = MagicMock()
    mock_adapter.is_connected.return_value = True

    # 1 open SELL position with NO Stop Loss (sl = 0.0)
    mock_adapter.get_open_positions.return_value = [
        {
            "ticket": 771002,
            "type": "SELL",
            "price_open": 2660.00,
            "stop_loss": 0.0,
            "take_profit": 2640.00,
            "volume": 0.01,
        }
    ]
    mock_adapter.modify_position.return_value = True

    repaired = watchdog.reconcile_open_positions(mock_adapter)
    assert len(repaired) == 1
    # 50 pips above 2660.00 is 2665.00
    assert repaired[0]["repaired_sl"] == 2665.00
    # TP preserved
    assert repaired[0]["repaired_tp"] == 2640.00


def test_watchdog_status_endpoint(test_client):
    res = test_client.get("/api/watchdog/status")
    assert res.status_code == 200
    data = res.json()
    assert "status" in data
    assert "connected" in data
    assert "reconnect_attempts" in data
    assert "monitored_positions_count" in data
    assert "orphan_sltp_fixes" in data


def test_watchdog_reconcile_orphan_stop_loss_with_position_object():
    watchdog = ProductionWatchdog()
    mock_adapter = MagicMock()
    mock_adapter.is_connected.return_value = True

    real_pos = Position(
        ticket=991001,
        symbol="XAUUSD",
        side=OrderSide.BUY,
        lots=0.01,
        entry_price=2650.00,
        current_price=2650.00,
        stop_loss=0.0,
        take_profit=0.0,
        floating_pnl=0.0,
        magic_number=1,
        open_time=datetime.now(timezone.utc)
    )
    mock_adapter.get_open_positions.return_value = [real_pos]
    mock_adapter.modify_position.return_value = True

    repaired = watchdog.reconcile_open_positions(mock_adapter)
    assert len(repaired) == 1
    assert repaired[0]["ticket"] == 991001
    assert repaired[0]["repaired_sl"] == 2645.00
    assert repaired[0]["repaired_tp"] == 2660.00
    assert watchdog.orphan_sltp_fixes == 1

    mock_adapter.modify_position.assert_called_once_with(
        ticket=991001,
        stop_loss=2645.00,
        take_profit=2660.00,
    )
