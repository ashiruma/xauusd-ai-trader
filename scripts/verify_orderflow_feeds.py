"""
CLI verification utility for Order Flow ingestion, Volume Profile, DOM persistence,
and Absorption detection using either:
  1. Historical Databento GLBX.MDP3 captures (--mode replay --file capture.dbn.zst)
  2. Live free public PAXGUSDT L2 + aggTrade stream (--mode paxg --seconds 6)

Neither source is CME live trading data; this script exists purely to verify the
real pipeline end-to-end without a paid CME live subscription.
"""

import argparse
from datetime import datetime, timezone
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from config.settings import settings  # noqa: E402
from orderflow.engine import OrderFlowEngine  # noqa: E402
from orderflow.feeds import DatabentoReplayFeed, PaxgProxySandboxFeed  # noqa: E402


def _print_snapshot(eng: OrderFlowEngine) -> None:
    snap = eng.get_snapshot()
    vp = snap.volume_profile
    dom = snap.dom
    summary = {
        "provider": snap.provider,
        "source_class": snap.data_source_class.value,
        "connected": snap.connected,
        "tradeable": snap.tradeable,
        "granularity": snap.granularity.value,
        "symbol": snap.futures_symbol,
        "data_clock": snap.data_clock.isoformat() if snap.data_clock else None,
        "replay_progress_pct": snap.replay_progress_pct,
        "best_bid": dom.best_bid if dom else None,
        "best_ask": dom.best_ask if dom else None,
        "persistent_bid_walls": len([b for b in dom.bids if b.is_persistent_wall]) if dom else 0,
        "persistent_ask_walls": len([a for a in dom.asks if a.is_persistent_wall]) if dom else 0,
        "poc_price": vp.poc_price if vp else None,
        "val_price": vp.val_price if vp else None,
        "vah_price": vp.vah_price if vp else None,
        "total_volume": vp.total_volume if vp else 0,
        "cumulative_delta": vp.cumulative_delta if vp else 0,
        "recent_absorptions": len(snap.recent_absorptions),
        "status_message": snap.status_message,
    }
    print(json.dumps(summary, indent=2))


def run_replay(file_path: str, speed: float) -> int:
    settings.orderflow.enabled = True
    settings.orderflow.provider = DatabentoReplayFeed.PROVIDER
    settings.orderflow.replay_file_path = file_path
    settings.orderflow.replay_speed = speed
    settings.orderflow.replay_loop = False

    eng = OrderFlowEngine()
    feed = DatabentoReplayFeed(eng)
    if not feed.prepare():
        print(f"Replay aborted: {eng.get_snapshot().status_message}")
        return 1
    stats = feed.run_once(paced=(speed > 0))
    print("Replay stats:", json.dumps(stats, indent=2))
    _print_snapshot(eng)
    return 0


def run_paxg(seconds: float) -> int:
    settings.orderflow.enabled = True
    settings.orderflow.provider = PaxgProxySandboxFeed.PROVIDER
    eng = OrderFlowEngine()
    feed = PaxgProxySandboxFeed(eng)
    if not feed.start():
        print("Failed to start PaxgProxySandboxFeed")
        return 1
    try:
        deadline = time.time() + max(1.0, seconds)
        while time.time() < deadline:
            time.sleep(0.5)
        snap = eng.get_snapshot(now=datetime.now(timezone.utc))
        _print_snapshot(eng)
        print(f"Frames processed: {feed.frames_received}")
        return 0 if (snap.connected and feed.frames_received > 0) else 2
    finally:
        feed.stop()


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify XAUUSD Order Flow pipeline on replay or public proxy L2.")
    parser.add_argument("--mode", choices=["paxg", "replay"], required=True)
    parser.add_argument("--file", help="Path to Databento GLBX.MDP3 .dbn or .dbn.zst file (replay mode)")
    parser.add_argument("--speed", type=float, default=0.0, help="Replay speed multiplier (0 = max speed)")
    parser.add_argument("--seconds", type=float, default=5.0, help="Seconds to sample live PAXGUSDT proxy stream")
    args = parser.parse_args()

    if args.mode == "replay":
        if not args.file:
            print("--file is required for --mode replay")
            return 2
        return run_replay(args.file, args.speed)
    return run_paxg(args.seconds)


if __name__ == "__main__":
    raise SystemExit(main())
