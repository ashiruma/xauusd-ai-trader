"""
Model 05: Order Flow Absorption & EFP Confluence Strategy (XAU_ORDERFLOW_ABSORPTION).
Executes strictly when real CME COMEX GC L2 + aggressor-trade telemetry is live and fresh:
1. HVN Support / Resistance Context on Volume Profile (avoiding empty LVNs)
2. Persistent Resting Limit Orders on DOM (anti-spoofing persistence filter)
3. Three-Condition Aggressor Absorption -> Immediate Bracket mapped via EFP Basis to XAUUSD
"""

from datetime import timedelta
from typing import Optional

from config.settings import MarketRegimeType, OrderSide, SessionName, settings
from data.models import CandidateSetup, MarketState
from orderflow.engine import OrderFlowEngine, orderflow_engine
from orderflow.models import FeedGranularity
from strategy.base import BaseStrategy


class OrderFlowConfluenceStrategy(BaseStrategy):
    """Real L2 Order Flow + Volume Profile HVN + Aggressor Absorption strategy."""

    def __init__(self, of_engine: Optional[OrderFlowEngine] = None):
        super().__init__(
            strategy_id="XAU_ORDERFLOW_ABSORPTION",
            name="XAUUSD CME GC Order Flow Absorption Confluence",
        )
        self.of_engine = of_engine or orderflow_engine
        self.min_risk_reward = 1.8
        self.min_stop_distance = 1.00
        self.max_stop_distance = 3.00

    def evaluate(self, state: MarketState) -> Optional[CandidateSetup]:
        if state.regime == MarketRegimeType.NEWS_EVENT:
            return None
        if state.session in (SessionName.ROLLOVER_CAUTION, SessionName.OFF_HOURS):
            return None
        if state.spread_points > 35.0:
            return None

        # Fail closed when live L2 + aggressor feed or EFP basis is unavailable
        snap = self.of_engine.get_snapshot(now=state.timestamp)
        if not snap.connected or snap.granularity != FeedGranularity.L2_DEPTH_AND_TRADES:
            return None
        # Only live CME data may produce trades: replay captures and proxy sandboxes never do
        if not snap.tradeable:
            return None
        if not snap.basis.is_valid or snap.basis.basis_offset is None:
            return None
        if snap.volume_profile is None or snap.dom is None or not snap.recent_absorptions:
            return None

        vp = snap.volume_profile
        dom = snap.dom
        basis = snap.basis.basis_offset
        gc_price = snap.basis.gc_price or self.of_engine.latest_gc_price
        if gc_price is None or not vp.hvn_prices:
            return None

        # Require latest fresh absorption event (<= 120s old)
        latest_abs = snap.recent_absorptions[-1]
        abs_age_sec = abs((state.timestamp - latest_abs.timestamp).total_seconds())
        if abs_age_sec > 120.0:
            return None

        # Step 1: HVN Context — confirm absorption / current price sits on an HVN or POC (not empty LVN)
        tick = max(vp.tick_size, 0.10)
        near_hvn = latest_abs.hvn_aligned or any(abs(h - latest_abs.level_price) <= (4.0 * tick) for h in vp.hvn_prices)
        if not near_hvn:
            return None

        price = state.current_price
        atr = max(state.atr_14, 1.50)
        sl_buffer = max(0.30, round(0.20 * atr, 2))

        # Step 2 & 3: Bullish Absorption -> Persistent Bids + SL beyond invalidation extreme -> Opposing HVN/LVN TP
        if latest_abs.side == "BULLISH_ABSORPTION" and state.regime != MarketRegimeType.TREND_DOWN:
            persistent_bids = [
                b for b in dom.bids
                if b.is_persistent_wall and b.price <= (gc_price + tick) and abs(b.price - latest_abs.level_price) <= (4.0 * tick)
            ]
            if not persistent_bids:
                return None

            spot_invalid = latest_abs.spot_mapped_price if latest_abs.spot_mapped_price is not None else round(latest_abs.level_price - basis, 2)
            if spot_invalid >= price:
                return None

            stop_loss = round(min(spot_invalid - sl_buffer, price - self.min_stop_distance), 2)
            risk_dist = round(price - stop_loss, 2)
            if risk_dist < self.min_stop_distance or risk_dist > self.max_stop_distance:
                return None

            # Anchor TP to next structural opposing HVN/LVN/VAH mapped onto Spot XAUUSD
            gc_targets = [
                p for p in sorted(set(vp.hvn_prices + vp.lvn_prices + ([vp.vah_price] if vp.vah_price else [])))
                if p > gc_price
            ]
            spot_targets = [round(p - basis, 2) for p in gc_targets]
            viable_targets = [t for t in spot_targets if (t - price) >= (self.min_risk_reward * risk_dist)]
            take_profit = viable_targets[0] if viable_targets else round(price + (2.0 * risk_dist), 2)

            rr = round((take_profit - price) / risk_dist, 2)
            if rr < self.min_risk_reward:
                return None

            return CandidateSetup(
                strategy_id=self.strategy_id,
                symbol=state.symbol,
                side=OrderSide.BUY,
                entry=price,
                stop_loss=stop_loss,
                take_profit=take_profit,
                risk_reward=rr,
                reason=(
                    f"OrderFlow Bullish Absorption at GC {latest_abs.level_price:.2f} "
                    f"(Spot {spot_invalid:.2f}, EFP basis {basis:+.2f}): "
                    f"{latest_abs.aggressive_volume} agg contracts absorbed by {latest_abs.resting_wall_size}ct "
                    f"persistent bid wall ({latest_abs.persistence_seconds:.1f}s), HVN aligned. "
                    f"TP=${take_profit:.2f} (R:R={rr:.2f}:1)"
                ),
                timestamp=state.timestamp,
                expiry=state.timestamp + timedelta(minutes=45),
            )

        # Bearish Absorption -> Persistent Asks + SL beyond invalidation extreme -> Opposing HVN/LVN TP
        if latest_abs.side == "BEARISH_ABSORPTION" and state.regime != MarketRegimeType.TREND_UP:
            persistent_asks = [
                a for a in dom.asks
                if a.is_persistent_wall and a.price >= (gc_price - tick) and abs(a.price - latest_abs.level_price) <= (4.0 * tick)
            ]
            if not persistent_asks:
                return None

            spot_invalid = latest_abs.spot_mapped_price if latest_abs.spot_mapped_price is not None else round(latest_abs.level_price - basis, 2)
            if spot_invalid <= price:
                return None

            stop_loss = round(max(spot_invalid + sl_buffer, price + self.min_stop_distance), 2)
            risk_dist = round(stop_loss - price, 2)
            if risk_dist < self.min_stop_distance or risk_dist > self.max_stop_distance:
                return None

            gc_targets = [
                p for p in sorted(set(vp.hvn_prices + vp.lvn_prices + ([vp.val_price] if vp.val_price else [])), reverse=True)
                if p < gc_price
            ]
            spot_targets = [round(p - basis, 2) for p in gc_targets]
            viable_targets = [t for t in spot_targets if (price - t) >= (self.min_risk_reward * risk_dist)]
            take_profit = viable_targets[0] if viable_targets else round(price - (2.0 * risk_dist), 2)

            rr = round((price - take_profit) / risk_dist, 2)
            if rr < self.min_risk_reward:
                return None

            return CandidateSetup(
                strategy_id=self.strategy_id,
                symbol=state.symbol,
                side=OrderSide.SELL,
                entry=price,
                stop_loss=stop_loss,
                take_profit=take_profit,
                risk_reward=rr,
                reason=(
                    f"OrderFlow Bearish Absorption at GC {latest_abs.level_price:.2f} "
                    f"(Spot {spot_invalid:.2f}, EFP basis {basis:+.2f}): "
                    f"{latest_abs.aggressive_volume} agg contracts absorbed by {latest_abs.resting_wall_size}ct "
                    f"persistent ask wall ({latest_abs.persistence_seconds:.1f}s), HVN aligned. "
                    f"TP=${take_profit:.2f} (R:R={rr:.2f}:1)"
                ),
                timestamp=state.timestamp,
                expiry=state.timestamp + timedelta(minutes=45),
            )

        return None
