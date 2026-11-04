"""
Fast pre-cached signal evaluation for structural stop exploration.
Builds market states and signals in ONE single pass, then tests stop/target variations in milliseconds.
"""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backtest.run_oct19_validation import load_csv, START_BALANCE
from data.models import Candle, OrderSide, TimeFrame
from data.feed import MarketDataEngine
from state.market_state import MarketStateEngine
from data.storage import db
from ai.analyst import AIAnalyst
from ai.provider import DeterministicMockProvider
import legacy_oct19

def precompute_signals(candles):
    db.enabled = False
    feed = MarketDataEngine(symbol="XAUUSD", max_history_bars=1000)
    state_engine = MarketStateEngine(feed)
    strategies = legacy_oct19.build_strategies()
    fusion = legacy_oct19.build_fusion_engine()
    ai = AIAnalyst(provider=DeterministicMockProvider())

    events = []
    print(f"Precomputing states and signals over {len(candles)} bars...")
    for i, c in enumerate(candles):
        feed.add_candle(c)
        if i < 60:
            continue
        ms = state_engine.build_current_state(open_positions_count=0)
        ms = ms.model_copy(update={"spread_points": 26.0})
        setups = [s for s in (st.evaluate(ms) for st in strategies) if s]
        if not setups:
            continue
        primary = max(setups, key=lambda s: fusion.strategy_weights.get(s.strategy_id, 1.0))
        sig = fusion.fuse(ms, setups, ai.analyze_setup(ms, primary))
        if sig.is_valid and sig.side in (OrderSide.BUY, OrderSide.SELL):
            events.append({
                "bar_index": i,
                "timestamp": c.timestamp,
                "close": c.close,
                "side": sig.side,
                "strategy_id": sig.strategy_id,
                "atr": max(ms.atr_14, 4.0),
                "regime": ms.regime.value if hasattr(ms.regime, 'value') else str(ms.regime),
                "session": ms.session.value if hasattr(ms.session, 'value') else str(ms.session)
            })
    print(f"Generated {len(events)} valid candidate trade signals.")
    return events

def simulate(candles, events, atr_multiplier=1.5, min_stop=5.0, max_stop=10.0, rr=2.0, be_at_r=1.0):
    spread = 0.26
    slip = 0.02
    comm = 0.06

    balance = START_BALANCE
    pos = None
    trades = []
    event_idx = 0
    n_events = len(events)

    for i in range(60, len(candles)):
        c = candles[i]
        now = c.timestamp

        # 1. Manage active position
        if pos is not None:
            closed = False
            exit_px = None
            reason = ""
            if pos["side"] == OrderSide.BUY:
                if c.low <= pos["sl"]:
                    exit_px = pos["sl"]
                    reason = "SL"
                    closed = True
                elif c.high >= pos["tp"]:
                    exit_px = pos["tp"]
                    reason = "TP"
                    closed = True
                elif be_at_r is not None and (c.high - pos["entry"]) >= (pos["risk"] * be_at_r):
                    pos["sl"] = max(pos["sl"], pos["entry"] + 0.45)
            else:
                if c.high >= pos["sl"]:
                    exit_px = pos["sl"]
                    reason = "SL"
                    closed = True
                elif c.low <= pos["tp"]:
                    exit_px = pos["tp"]
                    reason = "TP"
                    closed = True
                elif be_at_r is not None and (pos["entry"] - c.low) >= (pos["risk"] * be_at_r):
                    pos["sl"] = min(pos["sl"], pos["entry"] - 0.45)

            if closed:
                gross = (exit_px - pos["entry"]) if pos["side"] == OrderSide.BUY else (pos["entry"] - exit_px)
                pnl = round(gross * 0.01 * 100.0 - comm, 2)
                balance = round(balance + pnl, 2)
                trades.append({
                    "strategy": pos["strategy"],
                    "pnl": pnl,
                    "reason": reason,
                    "risk": pos["risk"]
                })
                pos = None

        if pos is not None:
            continue

        # 2. Check for signal at this bar
        while event_idx < n_events and events[event_idx]["bar_index"] < i:
            event_idx += 1

        if event_idx < n_events and events[event_idx]["bar_index"] == i:
            ev = events[event_idx]
            event_idx += 1

            risk_dist = min(max(ev["atr"] * atr_multiplier, min_stop), max_stop)
            if ev["side"] == OrderSide.BUY:
                fill = round(c.close + (spread / 2.0) + slip, 2)
                sl = round(fill - risk_dist, 2)
                tp = round(fill + (risk_dist * rr), 2)
            else:
                fill = round(c.close - (spread / 2.0) - slip, 2)
                sl = round(fill + risk_dist, 2)
                tp = round(fill - (risk_dist * rr), 2)

            pos = {
                "side": ev["side"],
                "entry": fill,
                "sl": sl,
                "tp": tp,
                "risk": risk_dist,
                "strategy": ev["strategy_id"]
            }

    wins = [t["pnl"] for t in trades if t["pnl"] > 0]
    losses = [t["pnl"] for t in trades if t["pnl"] < 0]
    gp = sum(wins)
    gl = -sum(losses)
    pf = round(gp / gl, 2) if gl > 0 else 0.0
    wr = round(len(wins) / len(trades) * 100.0, 1) if trades else 0.0

    print(f"ATR {atr_multiplier}x (${min_stop}-${max_stop}) RR {rr}:1 | Trades: {len(trades)} | WinRate: {wr}% | Net: ${balance - START_BALANCE:+.2f} | PF: {pf} | EndBal: ${balance:.2f}")

if __name__ == "__main__":
    candles = load_csv("data/historical/xauusd_justmarkets_m15_full.csv", broker_time=False)
    events = precompute_signals(candles)

    print("\n--- Structural Stop Grid Search ---")
    for mult in [0.8, 1.2, 1.5, 2.0]:
        for s_min, s_max in [(3.0, 6.0), (5.0, 10.0), (6.0, 14.0)]:
            for rr in [1.5, 2.0, 2.5]:
                simulate(candles, events, atr_multiplier=mult, min_stop=s_min, max_stop=s_max, rr=rr)
