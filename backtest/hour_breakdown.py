"""
Hour-by-hour breakdown of performance across splits.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from backtest.fast_optimizer import load_cached_data, simulate

candles, events = load_cached_data()
n = len(candles)
idx_train = int(n * 0.6)
idx_val = int(n * 0.8)

print("=== PROFITABILITY BY UTC HOUR ===")
print("Hour | All Net  | Train   | Val     | OOS     | Full PF")
for h in range(7, 21):
    filtered = [e for e in events if e["bar_index"] < len(candles) and candles[e["bar_index"]].timestamp.hour == h and e["strategy_id"] in ("XAU_TREND_PULLBACK", "XAU_LIQUIDITY_SWEEP") and e["regime"] != "UNCERTAIN"]
    if not filtered:
        continue
    splits = [
        ("TRAIN", candles[:idx_train], [e for e in filtered if e["bar_index"] < idx_train], 0),
        ("VAL", candles[idx_train:idx_val], [e for e in filtered if idx_train <= e["bar_index"] < idx_val], idx_train),
        ("OOS", candles[idx_val:], [e for e in filtered if e["bar_index"] >= idx_val], idx_val),
        ("FULL", candles, filtered, 0)
    ]
    r_splits = {}
    for label, c_sub, ev_sub, s_idx in splits:
        res = simulate(c_sub, ev_sub, start_bar_index=s_idx,
                       allowed_sessions=("LONDON", "LONDON_NY_OVERLAP", "NEW_YORK"),
                       allowed_strategies=("XAU_TREND_PULLBACK", "XAU_LIQUIDITY_SWEEP"),
                       atr_mult=1.8, min_stop=6.0, max_stop=12.0, rr=2.0,
                       be_trigger_r=1.0, profit_lock_r=0.40)
        r_splits[label] = res
    print(f"{h:02d}:00 | ${r_splits['FULL']['net']:+7.2f} | ${r_splits['TRAIN']['net']:+7.2f} | ${r_splits['VAL']['net']:+7.2f} | ${r_splits['OOS']['net']:+7.2f} | {r_splits['FULL']['pf']:.2f}")
