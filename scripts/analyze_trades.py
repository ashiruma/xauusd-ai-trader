import csv
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from datetime import datetime, timezone
from backtest.run_oct19_validation import Oct19Sim, load_csv, START_BALANCE

def analyze(csv_path, broker_time=False):
    candles = load_csv(csv_path, broker_time=broker_time)
    print(f"Loaded {len(candles)} candles from {csv_path}")
    print(f"Date range: {candles[0].timestamp} to {candles[-1].timestamp}")

    sim = Oct19Sim(guarded=True, spread_pts=26.0, slip_pts=2.0, comm_per_lot=6.0)
    
    trades = []
    # Intercept run to capture individual trades
    original_summary = sim._summary
    def capture_summary(tr, dc, sb, eb):
        trades.extend(tr)
        return original_summary(tr, dc, sb, eb)
    sim._summary = capture_summary

    # Run simulation
    sim_res = sim.run(candles, trade_from_index=60, start_balance=START_BALANCE)

    print(f"\nTotal trades captured: {len(trades)}")
    for idx, t in enumerate(trades[:25]):
        print(f"[{idx+1}] {t['entry_time']} | {t['strategy']} | {t['side']} @ {t['entry']} -> SL: {t['sl']}, TP: {t['tp']} | Exit: {t['exit_time']} @ {t['exit']} ({t['reason']}) => PnL: ${t['pnl']:+.2f}")
    if len(trades) > 25:
        print(f"... and {len(trades)-25} more trades")
    
    print("\nSummary Result:")
    for k, v in sim_res.items():
        print(f"  {k}: {v}")

if __name__ == "__main__":
    path = sys.argv[1] if len(sys.argv) > 1 else "data/historical/xauusd_justmarkets_m15_full.csv"
    bt = sys.argv[2].lower() == "true" if len(sys.argv) > 2 else False
    analyze(path, broker_time=bt)
