"""
Session-specialized test:
1. London Morning (07:00 - 12:00 UTC): Strictly Liquidity Sweeps (hunting the Asian range sweeps). No trend-pullback chasing.
2. London/NY Overlap & New York (12:00 - 19:00 UTC): Trend Pullbacks & Liquidity Sweeps in high-volume institutional expansion.
"""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backtest.run_oct19_validation import load_csv, START_BALANCE
from data.models import Candle, OrderSide
from backtest.test_structural_hypothesis import precompute_signals

def run_session_specialized(candles, events):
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
                elif (c.high - pos["entry"]) >= (pos["risk"] * 1.0):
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
                elif (pos["entry"] - c.low) >= (pos["risk"] * 1.0):
                    pos["sl"] = min(pos["sl"], pos["entry"] - 0.45)

            if closed:
                gross = (exit_px - pos["entry"]) if pos["side"] == OrderSide.BUY else (pos["entry"] - exit_px)
                pnl = round(gross * 0.01 * 100.0 - comm, 2)
                balance = round(balance + pnl, 2)
                trades.append({
                    "strategy": pos["strategy"],
                    "session": pos["session"],
                    "pnl": pnl,
                    "reason": reason
                })
                pos = None

        if pos is not None:
            continue

        while event_idx < n_events and events[event_idx]["bar_index"] < i:
            event_idx += 1

        if event_idx < n_events and events[event_idx]["bar_index"] == i:
            ev = events[event_idx]
            event_idx += 1

            # No Session Breakout
            if ev["strategy_id"] == "XAU_SESSION_BREAKOUT":
                continue

            # In London Morning: ONLY Liquidity Sweep is allowed (sweep of Asian high/low)
            if ev["session"] == "LONDON" and ev["strategy_id"] != "XAU_LIQUIDITY_SWEEP":
                continue

            # In Asian session or Off Hours: No trading
            if ev["session"] in ("ASIAN", "OFF_HOURS", "ROLLOVER_CAUTION"):
                continue

            # Unconfirmed chop: No trading
            if ev["regime"] == "UNCERTAIN":
                continue

            risk_dist = min(max(ev["atr"] * 1.8, 6.0), 12.0)
            rr = 2.0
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

    print(f"\n================ SESSION SPECIALIZED INSTITUTIONAL BACKTEST ================")
    print(f"Total Trades: {len(trades)} | Win Rate: {wr}% | Profit Factor: {pf}")
    print(f"Starting Capital: ${START_BALANCE:.2f} -> Final Capital: ${balance:.2f} (Net: ${balance - START_BALANCE:+.2f})")
    
    by_strat = {}
    for t in trades:
        by_strat.setdefault(t["strategy"], []).append(t["pnl"])
    for s, pnls in sorted(by_strat.items()):
        s_wins = [p for p in pnls if p > 0]
        s_wr = round(len(s_wins) / len(pnls) * 100, 1)
        print(f"  {s:22s} | {len(pnls):3d} trades | WR: {s_wr:4.1f}% | Net: ${sum(pnls):+7.2f}")

    by_sess = {}
    for t in trades:
        by_sess.setdefault(t["session"], []).append(t["pnl"])
    for s, pnls in sorted(by_sess.items()):
        s_wins = [p for p in pnls if p > 0]
        s_wr = round(len(s_wins) / len(pnls) * 100, 1)
        print(f"  {s:22s} | {len(pnls):3d} trades | WR: {s_wr:4.1f}% | Net: ${sum(pnls):+7.2f}")

if __name__ == "__main__":
    candles = load_csv("data/historical/xauusd_justmarkets_m15_full.csv", broker_time=False)
    events = precompute_signals(candles)
    run_session_specialized(candles, events)
