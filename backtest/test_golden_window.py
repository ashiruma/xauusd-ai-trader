"""
Test institutional time filter:
Golden Window 1: 12:30 to 14:45 UTC
Golden Window 2: 16:00 to 18:30 UTC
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
    # Window 1: 12:30 to 14:45 UTC (750 to 885)
    # Window 2: 16:00 to 18:30 UTC (960 to 1110)
    w1 = (750 <= minute_of_day <= 885)
    w2 = (960 <= minute_of_day <= 1110)
    return w1 or w2

filtered = []
for e in events:
    if e["bar_index"] >= len(candles):
        continue
    c = candles[e["bar_index"]]
    if not is_golden_window(c.timestamp):
        continue
    if e["strategy_id"] not in ("XAU_TREND_PULLBACK", "XAU_LIQUIDITY_SWEEP"):
        continue
    if e["regime"] == "UNCERTAIN":
        continue
    filtered.append(e)

splits = [
    ("TRAIN (60%)", candles[:idx_train], [e for e in filtered if e["bar_index"] < idx_train], 0),
    ("VAL (20%)", candles[idx_train:idx_val], [e for e in filtered if idx_train <= e["bar_index"] < idx_val], idx_train),
    ("STRICT OOS (20%)", candles[idx_val:], [e for e in filtered if e["bar_index"] >= idx_val], idx_val),
    ("FULL YEAR (100%)", candles, filtered, 0)
]

print("=== INSTITUTIONAL GOLDEN WINDOWS (12:30-14:45 & 16:00-18:30 UTC) ===")
for label, c_sub, ev_sub, s_idx in splits:
    res = simulate(
        c_sub, ev_sub, start_bar_index=s_idx,
        allowed_sessions=("LONDON_NY_OVERLAP", "NEW_YORK", "LONDON"),
        allowed_strategies=("XAU_TREND_PULLBACK", "XAU_LIQUIDITY_SWEEP"),
        atr_mult=1.8, min_stop=6.0, max_stop=12.0, rr=2.0,
        be_trigger_r=1.0, profit_lock_r=0.40
    )
    print(f"{label:18s} | Trades: {res['trades']:3d} | WR: {res['win_rate']:4.1f}% | Net: ${res['net']:+7.2f} | PF: {res['pf']:.2f} | MaxDD: ${res['max_dd']:5.2f} | EndBal: ${res['end_bal']:6.2f}")
