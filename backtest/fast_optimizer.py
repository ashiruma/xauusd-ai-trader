"""
Instantaneous strategy simulation and walk-forward validator over cached 25k bar events.
Runs full simulations in ~50ms.
"""

import sys
import os
import json
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backtest.run_oct19_validation import load_csv, START_BALANCE
from data.models import OrderSide

def load_cached_data():
    candles = load_csv("data/historical/xauusd_justmarkets_m15_full.csv", broker_time=False)
    with open("data/historical/cached_events_25k.json") as f:
        events = json.load(f)
    for ev in events:
        ev["side"] = OrderSide.BUY if ev["side"] in ("BUY", "OrderSide.BUY") else OrderSide.SELL
    return candles, events

def simulate(candles, events, start_bar_index=0,
             allowed_sessions=("LONDON_NY_OVERLAP", "NEW_YORK"),
             allowed_strategies=("XAU_TREND_PULLBACK", "XAU_LIQUIDITY_SWEEP"),
             atr_mult=1.8, min_stop=6.0, max_stop=12.0, rr=2.0, be_trigger_r=1.0,
             profit_lock_r=0.45,
             cooldown_loss_sec=900, start_balance=START_BALANCE):
    spread = 0.26
    slip = 0.02
    comm = 0.06

    balance = start_balance
    pos = None
    trades = []
    event_idx = 0
    n_events = len(events)
    last_loss_exit = None

    for i in range(60, len(candles)):
        global_i = start_bar_index + i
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
                elif be_trigger_r is not None and (c.high - pos["entry"]) >= (pos["risk"] * be_trigger_r):
                    locked_dist = pos["risk"] * profit_lock_r if profit_lock_r is not None else 0.45
                    pos["sl"] = max(pos["sl"], round(pos["entry"] + locked_dist, 2))
            else:
                if c.high >= pos["sl"]:
                    exit_px = pos["sl"]
                    reason = "SL"
                    closed = True
                elif c.low <= pos["tp"]:
                    exit_px = pos["tp"]
                    reason = "TP"
                    closed = True
                elif be_trigger_r is not None and (pos["entry"] - c.low) >= (pos["risk"] * be_trigger_r):
                    locked_dist = pos["risk"] * profit_lock_r if profit_lock_r is not None else 0.45
                    pos["sl"] = min(pos["sl"], round(pos["entry"] - locked_dist, 2))

            if closed:
                gross = (exit_px - pos["entry"]) if pos["side"] == OrderSide.BUY else (pos["entry"] - exit_px)
                pnl = round(gross * 0.01 * 100.0 - comm, 2)
                balance = round(balance + pnl, 2)
                if pnl < 0:
                    last_loss_exit = now
                trades.append({
                    "strategy": pos["strategy"],
                    "session": pos["session"],
                    "side": pos["side"].value if hasattr(pos["side"], 'value') else str(pos["side"]),
                    "pnl": pnl,
                    "reason": reason,
                    "entry_time": pos["entry_time"],
                    "exit_time": now
                })
                pos = None

        if pos is not None:
            continue

        while event_idx < n_events and events[event_idx]["bar_index"] < global_i:
            event_idx += 1

        if event_idx < n_events and events[event_idx]["bar_index"] == global_i:
            ev = events[event_idx]
            event_idx += 1

            if ev["strategy_id"] not in allowed_strategies:
                continue
            if ev["session"] not in allowed_sessions:
                continue
            if ev["regime"] == "UNCERTAIN":
                continue

            if last_loss_exit and 0 <= (now - last_loss_exit).total_seconds() < cooldown_loss_sec:
                continue

            risk_dist = min(max(ev["atr"] * atr_mult, min_stop), max_stop)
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

    wins = [t["pnl"] for t in trades if t["pnl"] > 0]
    losses = [t["pnl"] for t in trades if t["pnl"] < 0]
    gp = sum(wins)
    gl = -sum(losses)
    pf = round(gp / gl, 2) if gl > 0 else 0.0
    wr = round(len(wins) / len(trades) * 100.0, 1) if trades else 0.0
    net = round(balance - start_balance, 2)
    
    # Calculate Max Drawdown
    peak = start_balance
    mdd = 0.0
    b = start_balance
    for t in trades:
        b += t["pnl"]
        peak = max(peak, b)
        mdd = max(mdd, peak - b)

    return {
        "trades": len(trades),
        "win_rate": wr,
        "net": net,
        "pf": pf,
        "max_dd": round(mdd, 2),
        "end_bal": round(balance, 2),
        "trades_list": trades
    }

if __name__ == "__main__":
    candles, events = load_cached_data()
    n = len(candles)
    
    # Split into 60% Train, 20% Validation, 20% Strict Out-of-Sample
    idx_train = int(n * 0.6)
    idx_val = int(n * 0.8)

    print("=== CHRONOLOGICAL DATA SPLIT ===")
    print(f"Train (60%):       {candles[0].timestamp.date()} to {candles[idx_train-1].timestamp.date()} ({idx_train} bars)")
    print(f"Validation (20%):  {candles[idx_train].timestamp.date()} to {candles[idx_val-1].timestamp.date()} ({idx_val - idx_train} bars)")
    print(f"Out-of-Sample (20%): {candles[idx_val].timestamp.date()} to {candles[-1].timestamp.date()} ({n - idx_val} bars)")

    print("\n--- Testing Institutional Overlap + New York Strategy Set ---")
    splits = [
        ("IN-SAMPLE TRAIN (60%)", candles[:idx_train], [e for e in events if e["bar_index"] < idx_train], 0),
        ("VALIDATION (20%)", candles[idx_train:idx_val], [e for e in events if idx_train <= e["bar_index"] < idx_val], idx_train),
        ("STRICT OUT-OF-SAMPLE (20%)", candles[idx_val:], [e for e in events if e["bar_index"] >= idx_val], idx_val),
        ("FULL YEAR (100%)", candles, events, 0)
    ]

    for label, c_sub, ev_sub, s_idx in splits:
        res = simulate(c_sub, ev_sub, start_bar_index=s_idx,
                       allowed_sessions=("LONDON_NY_OVERLAP", "NEW_YORK"),
                       allowed_strategies=("XAU_TREND_PULLBACK", "XAU_LIQUIDITY_SWEEP"),
                       atr_mult=1.8, min_stop=6.0, max_stop=12.0, rr=2.0)
        print(f"{label:28s} | Trades: {res['trades']:3d} | WR: {res['win_rate']:4.1f}% | Net: ${res['net']:+7.2f} | PF: {res['pf']:.2f} | MaxDD: ${res['max_dd']:5.2f} | EndBal: ${res['end_bal']:6.2f}")
