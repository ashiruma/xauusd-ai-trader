"""
Walk-forward simulation with session specialization.
"""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backtest.fast_optimizer import load_cached_data, simulate

def main():
    candles, events = load_cached_data()
    n = len(candles)
    idx_train = int(n * 0.6)
    idx_val = int(n * 0.8)

    # Filter according to institutional rules:
    filtered = []
    for ev in events:
        # Drop session breakout
        if ev["strategy_id"] == "XAU_SESSION_BREAKOUT":
            continue
        # Drop illiquid sessions
        if ev["session"] in ("ASIAN", "OFF_HOURS", "ROLLOVER_CAUTION"):
            continue
        # In London morning: ONLY liquidity sweeps (no trend pullback chasing)
        if ev["session"] == "LONDON" and ev["strategy_id"] != "XAU_LIQUIDITY_SWEEP":
            continue
        # Drop uncertain regime
        if ev["regime"] == "UNCERTAIN":
            continue
        filtered.append(ev)

    splits = [
        ("TRAIN (60%)", candles[:idx_train], [e for e in filtered if e["bar_index"] < idx_train], 0),
        ("VAL (20%)", candles[idx_train:idx_val], [e for e in filtered if idx_train <= e["bar_index"] < idx_val], idx_train),
        ("STRICT OOS (20%)", candles[idx_val:], [e for e in filtered if e["bar_index"] >= idx_val], idx_val),
        ("FULL YEAR (100%)", candles, filtered, 0)
    ]

    print("=== SESSION SPECIALIZED WALK-FORWARD RESULTS ===")
    for label, c_sub, ev_sub, s_idx in splits:
        res = simulate(
            c_sub, ev_sub, start_bar_index=s_idx,
            allowed_sessions=("LONDON", "LONDON_NY_OVERLAP", "NEW_YORK"),
            allowed_strategies=("XAU_TREND_PULLBACK", "XAU_LIQUIDITY_SWEEP"),
            atr_mult=1.8, min_stop=6.0, max_stop=12.0, rr=2.0,
            be_trigger_r=1.0, profit_lock_r=0.40
        )
        print(f"{label:18s} | Trades: {res['trades']:3d} | WR: {res['win_rate']:4.1f}% | Net: ${res['net']:+7.2f} | PF: {res['pf']:.2f} | MaxDD: ${res['max_dd']:5.2f}")

if __name__ == "__main__":
    main()
