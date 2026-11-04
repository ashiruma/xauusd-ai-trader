"""
Fine-tune parameters for Golden Windows.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from backtest.fast_optimizer import load_cached_data, simulate

candles, events = load_cached_data()
n = len(candles)
idx_train = int(n * 0.6)
idx_val = int(n * 0.8)

def is_golden_window(ts):
    minute_of_day = ts.hour * 60 + ts.minute
    return (750 <= minute_of_day <= 885) or (960 <= minute_of_day <= 1110)

filtered = [e for e in events if e["bar_index"] < len(candles) and is_golden_window(candles[e["bar_index"]].timestamp) and e["strategy_id"] in ("XAU_TREND_PULLBACK", "XAU_LIQUIDITY_SWEEP") and e["regime"] != "UNCERTAIN"]

c_train, ev_train = candles[:idx_train], [e for e in filtered if e["bar_index"] < idx_train]
c_val, ev_val = candles[idx_train:idx_val], [e for e in filtered if idx_train <= e["bar_index"] < idx_val]
c_oos, ev_oos = candles[idx_val:], [e for e in filtered if e["bar_index"] >= idx_val]

print(f"{'ATR':>4s} | {'LockR':>5s} | {'Train Net':>10s} (PF) | {'Val Net':>10s} (PF) | {'OOS Net':>10s} (PF) | {'Full Net':>10s} (PF)")
for atr_m in [1.6, 1.75, 1.8, 2.0]:
    for lock_r in [0.35, 0.40, 0.45, 0.50]:
        r_tr = simulate(c_train, ev_train, start_bar_index=0, atr_mult=atr_m, profit_lock_r=lock_r)
        r_va = simulate(c_val, ev_val, start_bar_index=idx_train, atr_mult=atr_m, profit_lock_r=lock_r)
        r_oo = simulate(c_oos, ev_oos, start_bar_index=idx_val, atr_mult=atr_m, profit_lock_r=lock_r)
        r_fu = simulate(candles, filtered, start_bar_index=0, atr_mult=atr_m, profit_lock_r=lock_r)
        print(f"{atr_m:4.2f} | {lock_r:5.2f} | ${r_tr['net']:+7.2f} ({r_tr['pf']:.2f}) | ${r_va['net']:+7.2f} ({r_va['pf']:.2f}) | ${r_oo['net']:+7.2f} ({r_oo['pf']:.2f}) | ${r_fu['net']:+7.2f} ({r_fu['pf']:.2f})")
