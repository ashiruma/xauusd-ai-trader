"""
OCT19_PROVEN out-of-sample validation with the live risk layer.

Replays M15 bars one at a time (no look-ahead) through the production
OCT19 strategy stack, legacy signal fusion and LegacyRiskEngine, then applies
the same Yesterday-Balance Guard used live (TradingCoordinator method called
directly), 15m post-loss cooldown, 90s breather, $3.00 / 90m mitigated-zone
lockout, $2.30 stop cap and the BE / ratchet / trailing stop schedule.

Each dataset is run twice:
  NEW      - live risk layer enabled (current code)
  NO_GUARD - same strategies, guard/cooldowns/zone lockout/stop cap off,
             legacy .env BE 80/25 and trailing 150/80

Limitations (reported, not hidden):
  - Strategy and regime code is the CURRENT version in both modes; the
    pre-fix strategies are not replayed.
  - One position at a time.
  - Intrabar order is unknown: if a bar touches both SL and TP, SL is assumed.
    Stop adjustments made from a bar's extreme only take effect on the next bar.

Usage:
  python backtest/run_oct19_validation.py
  python backtest/run_oct19_validation.py --live-csv path/to/live_m15.csv
"""

import argparse
import csv
import os
import sys
from collections import OrderedDict
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any, Dict, List, Optional

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from config.settings import settings, TradingMode  # noqa: E402
from data.models import Candle, OrderSide, TimeFrame  # noqa: E402
from data.feed import MarketDataEngine  # noqa: E402
from data.storage import db  # noqa: E402
from state.market_state import MarketStateEngine  # noqa: E402
from ai.analyst import AIAnalyst  # noqa: E402
from ai.provider import DeterministicMockProvider  # noqa: E402
from risk.risk_engine import RiskEngine  # noqa: E402
import legacy_oct19  # noqa: E402
from service import TradingCoordinator  # noqa: E402

START_BALANCE = 133.84
POINT = settings.contract.point_size
CONTRACT = settings.contract.contract_size


def load_csv(path: str, broker_time: bool = True) -> List[Candle]:
    """Load M15 bars. broker_time=True converts broker-server wall clock (EET/EEST) to true UTC."""
    from data.broker_time import broker_naive_to_utc
    out: List[Candle] = []
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            ts = datetime.fromisoformat(row["time"].replace("Z", "+00:00"))
            if broker_time:
                ts = broker_naive_to_utc(ts)
            elif ts.tzinfo is None:
                ts = ts.replace(tzinfo=timezone.utc)
            out.append(Candle(
                timestamp=ts, open=float(row["open"]), high=float(row["high"]),
                low=float(row["low"]), close=float(row["close"]),
                volume=float(row.get("volume") or 0.0), timeframe=TimeFrame.M15,
            ))
    out.sort(key=lambda c: c.timestamp)
    return out


class Oct19Sim:
    def __init__(self, guarded: bool, spread_pts: float, slip_pts: float, comm_per_lot: float):
        self.guarded = guarded
        self.spread = spread_pts * POINT
        self.slip = slip_pts * POINT
        self.spread_pts = spread_pts
        self.comm = comm_per_lot
        self.strategies = legacy_oct19.build_strategies()
        self.fusion = legacy_oct19.build_fusion_engine()
        self.ai = AIAnalyst(provider=DeterministicMockProvider(), enable_background_worker=False)
        self.risk = RiskEngine()
        self.risk.set_emergency_stop(False, "backtest") if hasattr(self.risk, "set_emergency_stop") else None
        self.risk._emergency_stop = False
        if guarded:
            self.be, self.be_lock, self.s2, self.s2_lock, self.tr, self.tr_dist = 125.0, 45.0, 190.0, 105.0, 240.0, 95.0
        else:
            self.be, self.be_lock, self.s2, self.s2_lock, self.tr, self.tr_dist = 80.0, 25.0, None, None, 150.0, 80.0
        # Lightweight stand-in carrying exactly the fields the production guard reads/writes
        self.guard_ctx = SimpleNamespace(
            yesterday_closing_balance=None, _green_day_locked_date=None, _green_day_lock_reason=None,
        )

    def run(self, candles: List[Candle], trade_from_index: int, start_balance: float) -> Dict[str, Any]:
        feed = MarketDataEngine(symbol="XAUUSD", max_history_bars=1000)
        state_engine = MarketStateEngine(feed)
        balance = start_balance
        pos: Optional[Dict[str, Any]] = None
        trades: List[Dict[str, Any]] = []
        last_exit: Optional[datetime] = None
        last_loss_exit: Optional[datetime] = None
        zones: List[tuple] = []
        day = None
        day_start_bal = balance
        day_wins = 0
        day_closes: "OrderedDict[Any, Dict[str, float]]" = OrderedDict()
        self.risk.initial_equity = self.risk.peak_equity = self.risk.daily_starting_equity = balance
        self.risk._recent_signals.clear()

        for i, c in enumerate(candles):
            feed.add_candle(c)
            if i < max(60, trade_from_index):
                continue
            now = c.timestamp
            if now.date() != day:
                if day is not None:
                    day_closes[day]["close"] = balance
                day = now.date()
                day_start_bal = balance
                day_wins = 0
                self.guard_ctx.yesterday_closing_balance = balance
                day_closes[day] = {"open": balance, "close": balance}

            # 1. Manage open position against this bar (gap-capped fills, causal bar-close ratchets, stop slippage)
            if pos is not None:
                exit_px, reason = None, ""
                if pos["side"] == OrderSide.BUY:
                    if c.low <= pos["sl"]:
                        exit_px = round(min(c.open, pos["sl"]) - self.slip, 2)
                        reason = "SL" if pos["sl"] < pos["entry"] else "LOCK"
                    elif c.high >= pos["tp"]:
                        exit_px = pos["tp"]
                        reason = "TP"
                    else:
                        prof = (c.close - pos["entry"]) / POINT
                        pos["sl"] = self._ratchet(pos, prof, c.close, up=True)
                else:
                    ask_open = c.open + self.spread
                    ask_high = c.high + self.spread
                    ask_low = c.low + self.spread
                    ask_close = c.close + self.spread
                    if ask_high >= pos["sl"]:
                        exit_px = round(max(ask_open, pos["sl"]) + self.slip, 2)
                        reason = "SL" if pos["sl"] > pos["entry"] else "LOCK"
                    elif ask_low <= pos["tp"]:
                        exit_px = pos["tp"]
                        reason = "TP"
                    else:
                        prof = (pos["entry"] - ask_close) / POINT
                        pos["sl"] = self._ratchet(pos, prof, ask_close, up=False)
                if exit_px is not None:
                    gross = (exit_px - pos["entry"]) if pos["side"] == OrderSide.BUY else (pos["entry"] - exit_px)
                    pnl = round(gross * pos["lots"] * CONTRACT - pos["lots"] * self.comm, 2)
                    balance = round(balance + pnl, 2)
                    self.risk.update_account_metrics(balance, trade_pnl=pnl, current_time=now)
                    trades.append({**pos, "exit": exit_px, "exit_time": now, "pnl": pnl, "reason": reason})
                    last_exit = now
                    if pnl < 0:
                        last_loss_exit = now
                    else:
                        day_wins += 1
                    day_closes[day]["close"] = balance
                    pos = None

            if pos is not None:
                continue

            # 2. Evaluate new setups on the closed bar
            ms = state_engine.build_current_state(open_positions_count=0)
            ms = ms.model_copy(update={"spread_points": self.spread_pts})
            setups = [s for s in (st.evaluate(ms) for st in self.strategies) if s]
            if not setups:
                continue
            primary = max(setups, key=lambda s: self.fusion.strategy_weights.get(s.strategy_id, 1.0))
            sig = self.fusion.fuse(ms, setups, self.ai.analyze_setup(ms, primary))
            if not (sig.is_valid and sig.side in (OrderSide.BUY, OrderSide.SELL)):
                continue

            max_pts = 230.0
            if self.guarded:
                if last_loss_exit and 0 <= (now - last_loss_exit).total_seconds() < 900:
                    continue
                if last_exit and 0 <= (now - last_exit).total_seconds() < 90:
                    continue
                ok, max_pts, _ = TradingCoordinator.evaluate_yesterday_balance_guard(
                    self.guard_ctx, current_balance=balance, current_equity=balance,
                    open_positions_count=0, spread_points=self.spread_pts, now=now,
                    daily_profitable_trades=day_wins,
                )
                if not ok:
                    continue
                zones = [z for z in zones if 0 <= (now - z[0]).total_seconds() <= 5400]
                if any(z[1] == sig.side and abs(z[2] - sig.entry) <= 3.0 for z in zones):
                    continue

            dec = legacy_oct19.legacy_evaluate(
                self.risk, signal=sig, market_state=ms, account_equity=balance,
                open_positions_count=0, is_broker_connected=True,
            )
            if not (dec.approved and dec.lot_size > 0):
                continue

            if sig.side == OrderSide.BUY:
                fill = round(c.close + self.spread / 2 + self.slip, 2)
                sl, tp = sig.stop_loss, sig.take_profit
                if self.guarded:
                    sl = min(max(sl, round(fill - max_pts * POINT, 2)), round(fill - 0.20, 2))
                    tp = max(tp, round(fill + 2.0 * (fill - sl), 2))
            else:
                fill = round(c.close - self.spread / 2 - self.slip, 2)
                sl, tp = sig.stop_loss, sig.take_profit
                if self.guarded:
                    sl = max(min(sl, round(fill + max_pts * POINT, 2)), round(fill + 0.20, 2))
                    tp = min(tp, round(fill - 2.0 * (sl - fill), 2))
            if (sig.side == OrderSide.BUY and not (sl < fill < tp)) or (sig.side == OrderSide.SELL and not (tp < fill < sl)):
                continue
            pos = {"side": sig.side, "entry": fill, "sl": sl, "tp": tp, "lots": dec.lot_size,
                   "strategy": sig.strategy_id, "entry_time": now}
            zones.append((now, sig.side, fill))

        if day is not None:
            day_closes[day]["close"] = balance
        return self._summary(trades, day_closes, start_balance, balance)

    def _ratchet(self, pos, prof, px, up: bool) -> float:
        sl = pos["sl"]
        sgn = 1 if up else -1
        better = (lambda a, b: a > b) if up else (lambda a, b: a < b)
        if prof >= self.be:
            t = round(pos["entry"] + sgn * self.be_lock * POINT, 2)
            sl = t if better(t, sl) else sl
        if self.s2 is not None and prof >= self.s2:
            t = round(pos["entry"] + sgn * self.s2_lock * POINT, 2)
            sl = t if better(t, sl) else sl
        if prof >= self.tr:
            t = round(px - sgn * self.tr_dist * POINT, 2)
            sl = t if better(t, sl) else sl
        return sl

    @staticmethod
    def _summary(trades, day_closes, start_bal, end_bal) -> Dict[str, Any]:
        wins = [t["pnl"] for t in trades if t["pnl"] > 0]
        losses = [t["pnl"] for t in trades if t["pnl"] < 0]
        gp, gl = sum(wins), -sum(losses)
        traded_days = {t["exit_time"].date() for t in trades}
        days = list(day_closes.items())
        up = sum(1 for d, v in days if v["close"] > v["open"])
        down = sum(1 for d, v in days if v["close"] < v["open"])
        traded_down = sum(1 for d, v in days if d in traded_days and v["close"] < v["open"])
        peak, mdd, bal = start_bal, 0.0, start_bal
        for t in trades:
            bal += t["pnl"]
            peak = max(peak, bal)
            mdd = max(mdd, peak - bal)
        return {
            "trades": len(trades),
            "win_rate": round(100.0 * len(wins) / len(trades), 1) if trades else 0.0,
            "net": round(end_bal - start_bal, 2),
            "profit_factor": round(gp / gl, 2) if gl > 0 else (float("inf") if gp > 0 else 0.0),
            "avg_win": round(gp / len(wins), 2) if wins else 0.0,
            "avg_loss": round(-gl / len(losses), 2) if losses else 0.0,
            "worst_trade": round(min([t["pnl"] for t in trades], default=0.0), 2),
            "max_dd": round(mdd, 2),
            "days": len(days),
            "days_traded": len(traded_days),
            "days_up": up,
            "days_down": down,
            "days_down_traded": traded_down,
            "end_balance": round(end_bal, 2),
            "by_strategy": _by_strategy(trades),
        }


def _by_strategy(trades) -> Dict[str, str]:
    agg: Dict[str, List[float]] = {}
    for t in trades:
        agg.setdefault(t["strategy"], []).append(t["pnl"])
    return {k: f"{len(v)} trades, net {sum(v):+.2f}" for k, v in sorted(agg.items())}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", default="data/historical/xauusd_broker_real.csv")
    ap.add_argument("--live-csv", default=None)
    ap.add_argument("--already-utc", action="store_true", help="CSV times are already true UTC")
    args = ap.parse_args()

    settings.trading_mode = TradingMode.PAPER
    db.enabled = False

    hist = load_csv(args.csv, broker_time=not args.already_utc)
    n = len(hist)
    a, b = int(n * 0.6), int(n * 0.8)
    warm = 200
    datasets = [
        ("TRAIN 60%", hist[:a], 0),
        ("VALIDATION 20%", hist[a - warm:b], warm),
        ("OUT-OF-SAMPLE 20%", hist[b - warm:], warm),
    ]
    if args.live_csv:
        live = load_csv(args.live_csv, broker_time=not args.already_utc)
        datasets.append(("LIVE JUSTMARKETS", live, 60))

    for name, bars, trade_from in datasets:
        span = f"{bars[trade_from].timestamp:%Y-%m-%d} .. {bars[-1].timestamp:%Y-%m-%d}"
        spread = 26.0 if name.startswith("LIVE") else 25.0
        print(f"\n=== {name}  ({len(bars) - trade_from} bars, {span}, spread {spread:.0f} pts, slip 2 pts, $6/lot) ===")
        for label, guarded in (("NEW", True), ("NO_GUARD", False)):
            res = Oct19Sim(guarded, spread, 2.0, 6.0).run(bars, trade_from, START_BALANCE)
            strat = res.pop("by_strategy")
            print(f"  {label:9s} " + "  ".join(f"{k}={v}" for k, v in res.items()))
            for k, v in strat.items():
                print(f"            {k}: {v}")


if __name__ == "__main__":
    main()
