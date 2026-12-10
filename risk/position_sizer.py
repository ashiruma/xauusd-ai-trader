"""Strict XAUUSD position sizing using broker volume and contract specifications."""

import math
from typing import Tuple, Optional, Any


class PositionSizer:
    @staticmethod
    def calculate_lot_size(
        account_equity: float,
        entry_price: float,
        stop_loss: float,
        risk_pct: float = 2.0,
        risk_ceiling_pct: Optional[float] = None,
        max_risk_usd: Optional[float] = None,
        contract_size: float = 100.0,
        point_size: float = 0.01,
        min_lot: float = 0.01,
        max_lot: float = 100.0,
        lot_step: float = 0.01,
        spread_points: float = 0.0,
        commission_per_lot: float = 0.0,
        slippage_points: float = 0.0,
        account_currency_to_usd: float = 1.0,
        allow_min_lot_override: bool = False,
    ) -> Tuple[float, float, float]:
        """Return (lots, estimated worst-case USD loss, stop distance points).

        The deprecated minimum-lot override argument is accepted for compatibility
        but never permits risk above the nominal budget.
        """
        values = (
            account_equity, entry_price, stop_loss, risk_pct, contract_size, point_size,
            min_lot, max_lot, lot_step, spread_points, commission_per_lot, slippage_points,
            account_currency_to_usd,
        )
        if not all(math.isfinite(float(value)) for value in values):
            return 0.0, 0.0, 0.0
        if account_equity <= 0 or entry_price <= 0 or stop_loss <= 0 or risk_pct <= 0:
            return 0.0, 0.0, 0.0
        if contract_size <= 0 or point_size <= 0 or min_lot <= 0 or max_lot < min_lot or lot_step <= 0:
            return 0.0, 0.0, 0.0
        if spread_points < 0 or commission_per_lot < 0 or slippage_points < 0 or account_currency_to_usd <= 0:
            return 0.0, 0.0, 0.0

        stop_distance = abs(entry_price - stop_loss)
        if stop_distance <= 0:
            return 0.0, 0.0, 0.0
        stop_points = round(stop_distance / point_size, 1)

        permitted_pct = float(risk_pct)
        if risk_ceiling_pct is not None:
            if not math.isfinite(float(risk_ceiling_pct)) or risk_ceiling_pct <= 0:
                return 0.0, 0.0, stop_points
            permitted_pct = min(permitted_pct, float(risk_ceiling_pct))
        budget = account_equity * permitted_pct / 100.0
        if max_risk_usd is not None:
            if not math.isfinite(float(max_risk_usd)) or max_risk_usd <= 0:
                return 0.0, 0.0, stop_points
            budget = min(budget, float(max_risk_usd))

        # For XAUUSD, price distance × actual broker contract size is USD PnL.
        # Account equity is normalized to USD before sizing, so USC accounts must
        # not apply the balance conversion factor a second time here.
        price_loss_per_lot = stop_distance * contract_size * account_currency_to_usd
        spread_cost_per_lot = spread_points * point_size * contract_size * account_currency_to_usd
        slippage_cost_per_lot = slippage_points * point_size * contract_size * account_currency_to_usd
        total_loss_per_lot = price_loss_per_lot + spread_cost_per_lot + slippage_cost_per_lot + commission_per_lot
        if not math.isfinite(total_loss_per_lot) or total_loss_per_lot <= 0:
            return 0.0, 0.0, stop_points

        raw_lots = budget / total_loss_per_lot
        lots = math.floor((raw_lots + 1e-12) / lot_step) * lot_step
        lots = round(lots, 8)
        if lots < min_lot:
            minimum_loss = min_lot * total_loss_per_lot
            if minimum_loss > budget + 1e-9:
                return 0.0, round(minimum_loss, 2), stop_points
            lots = min_lot
        lots = min(max_lot, lots)
        actual_loss = lots * total_loss_per_lot
        if actual_loss > budget + 1e-8:
            return 0.0, round(actual_loss, 2), stop_points
        return round(lots, 4), round(actual_loss, 2), stop_points

    @classmethod
    def calculate_worst_case_lot_size(
        cls,
        account_equity: float,
        entry_price: float,
        stop_loss: float,
        symbol_specs: Any,
        risk_pct: float = 2.0,
        risk_ceiling_pct: float = 5.0,
        allow_min_lot_override: bool = False,
    ) -> Tuple[float, float, float]:
        if symbol_specs is None:
            return 0.0, 0.0, 0.0
        currency = str(getattr(symbol_specs, "currency", "USD")).upper()
        if currency not in {"USD", "USC", "CENT"} or getattr(symbol_specs, "quote_timestamp", None) is None:
            return 0.0, 0.0, 0.0
        return cls.calculate_lot_size(
            account_equity=account_equity,
            entry_price=entry_price,
            stop_loss=stop_loss,
            risk_pct=risk_pct,
            risk_ceiling_pct=risk_ceiling_pct,
            contract_size=getattr(symbol_specs, "contract_size", 0.0),
            point_size=getattr(symbol_specs, "point_size", 0.0),
            min_lot=getattr(symbol_specs, "min_volume", 0.0),
            max_lot=getattr(symbol_specs, "max_volume", 0.0),
            lot_step=getattr(symbol_specs, "volume_step", 0.0),
            spread_points=getattr(symbol_specs, "estimated_spread_points", 0.0),
            commission_per_lot=getattr(symbol_specs, "commission_per_lot_usd", 0.0),
            slippage_points=getattr(symbol_specs, "slippage_allowance_points", 0.0),
            account_currency_to_usd=1.0,
            allow_min_lot_override=allow_min_lot_override,
        )
