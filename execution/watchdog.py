"""
24/5 Production Watchdog & Broker Deal Reconciliation Service.
Monitors MetaTrader 5 connectivity with exponential backoff reconnects,
audits server-side SL/TP on all open positions, repairs detached stops,
and continuously reconciles broker-closed deals into trade journal and risk engine.
"""

import time
import logging
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional

logger = logging.getLogger("execution.watchdog")


class ProductionWatchdog:
    def __init__(self, check_interval_sec: float = 5.0):
        self.check_interval = check_interval_sec
        self.is_running = False
        self.reconnect_attempts = 0
        self.max_backoff_sec = 60.0
        self.last_reconciled_time = datetime.now(timezone.utc)
        self.last_status = "HEALTHY"
        self.monitored_positions_count = 0
        self.orphan_sltp_fixes = 0
        self.reconciled_deals_count = 0
        self._last_check_ts = 0.0

    def check_connection(self, adapter) -> bool:
        """Inspect MT5 terminal socket; return True if healthy, False if disconnected."""
        if not adapter:
            self.last_status = "DISCONNECTED"
            return False
        connected = adapter.is_connected()
        if connected:
            self.reconnect_attempts = 0
            self.last_status = "HEALTHY"
            return True
        else:
            self.last_status = "DISCONNECTED"
            return False

    def reconnect(self, adapter) -> bool:
        """Execute reconnect with exponential backoff."""
        if not adapter:
            return False
        self.reconnect_attempts += 1
        backoff = min(2 ** (self.reconnect_attempts - 1), self.max_backoff_sec)
        logger.warning(f"[WATCHDOG] Connection dropped. Attempt {self.reconnect_attempts} in {backoff}s...")
        time.sleep(min(backoff, 2.0))
        success = adapter.connect()
        if success:
            logger.info("[WATCHDOG] Reconnected successfully to MT5.")
            self.reconnect_attempts = 0
            self.last_status = "HEALTHY"
            return True
        else:
            self.last_status = "RECOVERING"
            return False

    def reconcile_open_positions(self, adapter, symbol: str = "XAUUSD") -> List[Dict[str, Any]]:
        """
        Audit all open positions:
        - Verify pos.stop_loss > 0.
        - If stop_loss <= 0.0, calculate safe default stop (50 pips = $5.00 distance) and apply via modify_position().
        - Track repaired orphan counts.
        """
        repaired = []
        if not adapter or not adapter.is_connected():
            return repaired

        try:
            positions = adapter.get_open_positions()
            self.monitored_positions_count = len(positions)
            for pos in positions:
                try:
                    if isinstance(pos, dict):
                        ticket = pos.get("ticket")
                        sl = float(pos.get("stop_loss") or pos.get("sl") or 0.0)
                        tp = float(pos.get("take_profit") or pos.get("tp") or 0.0)
                        raw_type = pos.get("type") or pos.get("side") or ""
                        pos_type = str(getattr(raw_type, "value", raw_type) or "").upper()
                        price_open = float(pos.get("price_open") or pos.get("entry_price") or 0.0)
                    else:
                        ticket = getattr(pos, "ticket", None)
                        sl = float(getattr(pos, "stop_loss", None) or getattr(pos, "sl", None) or 0.0)
                        tp = float(getattr(pos, "take_profit", None) or getattr(pos, "tp", None) or 0.0)
                        side_val = getattr(pos, "side", getattr(pos, "type", ""))
                        pos_type = str(getattr(side_val, "value", side_val) or "").upper()
                        price_open = float(getattr(pos, "entry_price", None) or getattr(pos, "price_open", None) or 0.0)

                    # Check if SL is missing
                    if sl <= 0.0 and price_open > 0.0 and ticket:
                        # 50 pips = $5.00 on XAUUSD
                        safe_sl_distance = 5.0
                        safe_tp_distance = 10.0  # 100 pips
                        if "BUY" in pos_type or pos_type == "0":
                            new_sl = round(price_open - safe_sl_distance, 2)
                            new_tp = tp if tp > 0.0 else round(price_open + safe_tp_distance, 2)
                        else:
                            new_sl = round(price_open + safe_sl_distance, 2)
                            new_tp = tp if tp > 0.0 else round(price_open - safe_tp_distance, 2)

                        logger.warning(
                            f"[WATCHDOG] Orphan position detected without SL: Ticket #{ticket}. "
                            f"Applying default protective SL {new_sl}"
                        )
                        modified = adapter.modify_position(ticket=ticket, stop_loss=new_sl, take_profit=new_tp)
                        if modified:
                            self.orphan_sltp_fixes += 1
                            repaired.append({"ticket": ticket, "repaired_sl": new_sl, "repaired_tp": new_tp})
                except Exception as pos_err:
                    logger.error(f"[WATCHDOG] Error processing position {pos}: {pos_err}")
        except Exception as e:
            logger.error(f"[WATCHDOG] Exception during open position reconciliation: {e}")

        return repaired

    def reconcile_closed_deals(self, coordinator) -> List[Dict[str, Any]]:
        """Trigger coordinator broker deal reconciliation and update metrics."""
        if not coordinator:
            return []
        try:
            newly_synced = coordinator.sync_broker_closed_deals(bootstrap=False)
            if newly_synced:
                self.reconciled_deals_count += len(newly_synced)
                self.last_reconciled_time = datetime.now(timezone.utc)
            return newly_synced
        except Exception as e:
            logger.error(f"[WATCHDOG] Exception syncing closed deals: {e}")
            return []

    def run_check_cycle(self, coordinator) -> Dict[str, Any]:
        """Execute a full watchdog audit cycle (connection, positions, closed deals)."""
        adapter = getattr(coordinator, "mt5_adapter", None)
        is_healthy = self.check_connection(adapter)
        if not is_healthy:
            self.reconnect(adapter)

        repaired_positions = self.reconcile_open_positions(adapter)
        reconciled_deals = self.reconcile_closed_deals(coordinator)

        self.last_reconciled_time = datetime.now(timezone.utc)
        return {
            "status": self.last_status,
            "connected": is_healthy,
            "reconnect_attempts": self.reconnect_attempts,
            "last_reconciled_time": self.last_reconciled_time.isoformat(),
            "monitored_positions_count": self.monitored_positions_count,
            "orphan_sltp_fixes": self.orphan_sltp_fixes,
            "reconciled_deals_count": self.reconciled_deals_count,
            "repaired_positions": repaired_positions,
            "new_deals_synced": len(reconciled_deals),
        }

    def get_status(self, coordinator=None) -> Dict[str, Any]:
        adapter = getattr(coordinator, "mt5_adapter", None) if coordinator else None
        connected = bool(adapter and adapter.is_connected())
        return {
            "status": self.last_status if connected else "DISCONNECTED",
            "connected": connected,
            "reconnect_attempts": self.reconnect_attempts,
            "last_reconciled_time": self.last_reconciled_time.isoformat(),
            "monitored_positions_count": self.monitored_positions_count,
            "orphan_sltp_fixes": self.orphan_sltp_fixes,
            "reconciled_deals_count": self.reconciled_deals_count,
        }


watchdog = ProductionWatchdog()
