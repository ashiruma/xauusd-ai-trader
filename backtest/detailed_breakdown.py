"""
Detailed forensic breakdown of the profitable ATR 2.0x ($6-$14) configuration by strategy, session, and regime.
"""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backtest.run_oct19_validation import load_csv, START_BALANCE
from data.models import Candle, OrderSide
from backtest.test_structural_hypothesis import precompute_signals

def detailed_simulation(candles, events, atr_multiplier=2.0, min_stop=6.0, max_stop=14.0, rr=2.0):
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
                elif (c.high - pos["entry"]) >= pos["risk"]:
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
                elif (pos["entry"] - c.low) >= pos["risk"]:
                    pos["sl"] = min(pos["sl"], pos["entry"] - 0.45)

            if closed:
                gross = (exit_px - pos["entry"]) if pos["side"] == OrderSide.BUY else (pos["entry"] - exit_px)
                pnl = round(gross * 0.01 * 100.0 - comm, 2)
                balance = round(balance + pnl, 2)
                trades.append({
                    "strategy": pos["strategy"],
                    "session": pos["session"],
                    "regime": pos["regime"],
                    "side": pos["side"],
                    "entry_time": pos["entry_time"],
                    "exit_time": now,
                    "pnl": pnl,
                    "reason": reason,
                    "risk": pos["risk"]
                })
                pos = None

        if pos is not None:
            continue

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
                "strategy": ev["strategy_id"],
                "session": ev["session"],
                "regime": ev["regime"],
                "entry_time": now
            }

    print(f"\n=======================================================")
    print(f"Total Trades: {len(trades)} | Net PnL: ${balance - START_BALANCE:+.2f} | Final Balance: ${balance:.2f}")
    
    # 1. By Strategy
    print(f"\n--- Performance By Strategy ---")
    by_strat = {}
    for t in trades:
        by_strat.setdefault(t["strategy"], []).append(t["pnl"])
    for s, pnls in sorted(by_strat.items()):
        wins = [p for p in pnls if p > 0]
        losses = [p for p in pnls if p < 0]
        gp = sum(wins)
        gl = -sum(losses)
        pf = round(gp / gl, 2) if gl > 0 else 0.0
        wr = round(len(wins) / len(pnls) * 100.0, 1) if pnls else 0.0
        print(f"  {s:22s} | {len(pnls):3d} trades | WR: {wr:4.1f}% | Net: ${sum(pnls):+7.2f} | PF: {pf:.2f}")

    # 2. By Session
    print(f"\n--- Performance By Session ---")
    by_sess = {}
    for t in trades:
        by_sess.setdefault(t["session"], []).append(t["pnl"])
    for s, pnls in sorted(by_sess.items()):
        wins = [p for p in pnls if p > 0]
        losses = [p for p in pnls if p < 0]
        gp = sum(wins)
        gl = -sum(losses)
        pf = round(gp / gl, 2) if gl > 0 else 0.0
        wr = round(len(wins) / len(pnls) * 100.0, 1) if pnls else 0.0
        print(f"  {s:22s} | {len(pnls):3d} trades | WR: {wr:4.1f}% | Net: ${sum(pnls):+7.2f} | PF: {pf:.2f}")

    # 3. By Regime
    print(f"\n--- Performance By Regime ---")
    by_reg = {}
    for t in trades:
        by_reg.setdefault(t["regime"], []).append(t["pnl"])
    for s, pnls in sorted(by_reg.items()):
        wins = [p for p in pnls if p > 0]
        losses = [p for p in pnls if p < 0]
        gp = sum(wins)
        gl = -sum(losses)
        pf = round(gp / gl, 2) if gl > 0 else 0.0
        wr = round(len(wins) / len(pnls) * 100.0, 1) if pnls else 0.0
        print(f"  {s:22s} | {len(pnls):3d} trades | WR: {wr:4.1f}% | Net: ${sum(pnls):+7.2f} | PF: {pf:.2f}")

if __name__ == "__main__":
    candles = load_csv("data/historical/xauusd_justmarkets_m15_full.csv", broker_time=False)
    events = precompute_signals(candles)
    detailed_simulation(candles, events, atr_multiplier=2.0, min_stop=6.0, max_stop=14.0, rr=2.0)
