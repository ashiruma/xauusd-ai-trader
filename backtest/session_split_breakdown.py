"""
Breakdown by session across the 3 splits.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from backtest.fast_optimizer import load_cached_data, simulate

candles, events = load_cached_data()
n = len(candles)
idx_train = int(n * 0.6)
idx_val = int(n * 0.8)

for session_name in ["LONDON_NY_OVERLAP", "NEW_YORK", "LONDON"]:
    print(f"\n--- SESSION: {session_name} ---")
    filtered = [e for e in events if e["session"] == session_name and e["strategy_id"] in ("XAU_TREND_PULLBACK", "XAU_LIQUIDITY_SWEEP") and e["regime"] != "UNCERTAIN"]
    splits = [
        ("TRAIN", candles[:idx_train], [e for e in filtered if e["bar_index"] < idx_train], 0),
        ("VAL", candles[idx_train:idx_val], [e for e in filtered if idx_train <= e["bar_index"] < idx_val], idx_train),
        ("OOS", candles[idx_val:], [e for e in filtered if e["bar_index"] >= idx_val], idx_val),
        ("FULL", candles, filtered, 0)
    ]
    for label, c_sub, ev_sub, s_idx in splits:
        res = simulate(c_sub, ev_sub, start_bar_index=s_idx,
                       allowed_sessions=(session_name,),
                       allowed_strategies=("XAU_TREND_PULLBACK", "XAU_LIQUIDITY_SWEEP"),
                       atr_mult=1.8, min_stop=6.0, max_stop=12.0, rr=2.0,
                       be_trigger_r=1.0, profit_lock_r=0.40)
        print(f"{label:6s} | Trades: {res['trades']:3d} | WR: {res['win_rate']:4.1f}% | Net: ${res['net']:+7.2f} | PF: {res['pf']:.2f}")
