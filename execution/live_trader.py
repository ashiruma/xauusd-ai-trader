"""
Autonomous Live Trading Engine for XAUUSD.
Connects real-time MT5 tick stream to Quantitative Strategy Engine, AI Analyst,
Deterministic Risk Guardrails, and Direct MT5 Order Execution.
"""

from datetime import datetime, timezone
import logging
import threading
import time
from typing import Optional, Dict, Any

from config.settings import settings, TradingMode, DataMode
from data.models import Tick, Candle, TimeFrame, OrderSide
from data.feed import feed
from execution.mt5_adapter import run_on_mt5_thread
from service import coordinator

logger = logging.getLogger(__name__)

try:
    import MetaTrader5 as mt5
    MT5_AVAILABLE = True
except ImportError:
    mt5 = None
    MT5_AVAILABLE = False


class LiveTrader:
    def __init__(self, poll_interval_sec: float = 0.5):
        self.poll_interval = poll_interval_sec
        self.is_running = False
        self._thread: Optional[threading.Thread] = None
        self._last_tick_time: Optional[float] = None
        self._symbol = settings.mt5.symbol
        self._trade_allowed_warned = False
        self.last_step_latency_ms: float = 0.0
        self.max_step_latency_ms: float = 0.0

    def warm_up_feed(self) -> bool:
        """Download latest 300 M15 candles from MT5 on MT5SingleThread to initialize technical indicators."""
        if not MT5_AVAILABLE:
            logger.error("MetaTrader5 library is not available.")
            return False

        logger.info(f"Warming up market feed with historical M15 candles for '{self._symbol}'...")
        rates = None
        last_err = None
        try:
            def _fetch_m15():
                tick_probe = mt5.symbol_info_tick(self._symbol) if hasattr(mt5, "symbol_info_tick") else None
                if tick_probe is not None and getattr(tick_probe, "time", 0):
                    coordinator.mt5_adapter.calibrate_broker_utc_offset(tick_probe.time)
                r_m15 = mt5.copy_rates_from_pos(self._symbol, mt5.TIMEFRAME_M15, 0, 300)
                err = mt5.last_error() if (r_m15 is None or len(r_m15) == 0) else None
                return r_m15, err

            rates, last_err = run_on_mt5_thread(_fetch_m15, timeout=4.0)
        except Exception as e:
            logger.warning(f"Could not fetch M15 rates for '{self._symbol}': {e}")
            return False

        if rates is None or len(rates) == 0:
            logger.warning(f"Could not fetch M15 rates for '{self._symbol}': {last_err}")
            return False

        candles = []
        for r in rates:
            dt = coordinator.mt5_adapter.broker_ts_to_utc(int(r['time']))
            candle = Candle(
                symbol="XAUUSD",
                timeframe=TimeFrame.M15,
                timestamp=dt,
                open=float(r['open']),
                high=float(r['high']),
                low=float(r['low']),
                close=float(r['close']),
                volume=float(r['tick_volume'])
            )
            candles.append(candle)

        coordinator.feed.load_historical_candles(TimeFrame.M15, candles)

        # Also prime D1 candles (for accurate PDH/PDL) and M1 candles (for impulse velocity)
        try:
            def _fetch_aux():
                d1_r = mt5.copy_rates_from_pos(self._symbol, mt5.TIMEFRAME_D1, 0, 30) if hasattr(mt5, "TIMEFRAME_D1") else None
                m1_r = mt5.copy_rates_from_pos(self._symbol, mt5.TIMEFRAME_M1, 0, 60) if hasattr(mt5, "TIMEFRAME_M1") else None
                return d1_r, m1_r

            d1_rates, m1_rates = run_on_mt5_thread(_fetch_aux, timeout=3.0)
            if d1_rates is not None and len(d1_rates) > 0:
                d1_candles = [
                    Candle(
                        symbol="XAUUSD",
                        timeframe=TimeFrame.D1,
                        timestamp=coordinator.mt5_adapter.broker_ts_to_utc(int(r['time'])),
                        open=float(r['open']),
                        high=float(r['high']),
                        low=float(r['low']),
                        close=float(r['close']),
                        volume=float(r['tick_volume'])
                    )
                    for r in d1_rates
                ]
                coordinator.feed.load_historical_candles(TimeFrame.D1, d1_candles)
            if m1_rates is not None and len(m1_rates) > 0:
                m1_candles = [
                    Candle(
                        symbol="XAUUSD",
                        timeframe=TimeFrame.M1,
                        timestamp=coordinator.mt5_adapter.broker_ts_to_utc(int(r['time'])),
                        open=float(r['open']),
                        high=float(r['high']),
                        low=float(r['low']),
                        close=float(r['close']),
                        volume=float(r['tick_volume'])
                    )
                    for r in m1_rates
                ]
                coordinator.feed.load_historical_candles(TimeFrame.M1, m1_candles)
        except Exception as e:
            logger.debug(f"Auxiliary D1/M1 warm-up note: {e}")

        coordinator.latest_market_state = coordinator.state_engine.build_current_state()
        logger.info(f"Loaded {len(candles)} real broker M15 candles. Indicators primed!")
        return True

    def check_algo_trading_status(self) -> bool:
        """Check if Algo Trading is enabled in MT5 and warn operator if not."""
        if not MT5_AVAILABLE:
            return False
        trade_allowed = coordinator.mt5_adapter.is_trade_allowed()
        if not trade_allowed:
            if not self._trade_allowed_warned:
                print("\n" + "=" * 70)
                print(">>> ATTENTION: MT5 ALGO TRADING IS DISABLED IN TERMINAL <<<")
                print("1. Look at the top toolbar in your MetaTrader 5 application.")
                print("2. Click the 'Algo Trading' button (or press Ctrl + E).")
                print("3. Ensure the icon turns GREEN.")
                print("Until enabled, live orders will be blocked by MT5 security policy.")
                print("=" * 70 + "\n")
                self._trade_allowed_warned = True
            return False
        else:
            if self._trade_allowed_warned:
                print("\n[OK] MetaTrader 5 Algo Trading has been ENABLED! Automated execution active.\n")
                self._trade_allowed_warned = False
            return True

    def _bootstrap_connected_session(self) -> None:
        """Initialize symbol, deal history, caches, and indicator candles after MT5 attachment."""
        self._symbol = coordinator.mt5_adapter._symbol
        settings.trading_mode = TradingMode.LIVE
        settings.data_mode = DataMode.LIVE_MT5
        coordinator.execution_adapter = coordinator.mt5_adapter
        if hasattr(coordinator.mt5_adapter, "refresh_runtime_caches"):
            coordinator.mt5_adapter.refresh_runtime_caches()
        coordinator.sync_broker_closed_deals(bootstrap=True)
        # Ensure any positions opened during engine restart are audited immediately
        if hasattr(coordinator, "watchdog") and coordinator.watchdog and coordinator.mt5_adapter:
            try:
                coordinator.watchdog.reconcile_open_positions(coordinator.mt5_adapter)
            except Exception as wd_err:
                logger.warning(f"[LIVE TRADER] Initial watchdog reconciliation note: {wd_err}")
        print(f"[LIVE TRADER] Connected to MT5 in LIVE mode. Active Symbol: '{self._symbol}'")
        self.check_algo_trading_status()
        self.warm_up_feed()
        coordinator.prime_initial_state()

    def start(self, background: bool = False) -> bool:
        """Start the live market data and execution loop."""
        if self.is_running:
            return True

        if not MT5_AVAILABLE:
            print("ERROR: MetaTrader5 Python package not available.")
            return False

        if background:
            # Non-blocking background launch so FastAPI/Uvicorn binds its HTTP port in <1s
            settings.trading_mode = TradingMode.LIVE
            settings.data_mode = DataMode.LIVE_MT5
            coordinator.execution_adapter = coordinator.mt5_adapter
            coordinator.mt5_adapter._background_managed = True
            self.is_running = True
            self._thread = threading.Thread(target=self._run_loop, name="LiveTraderLoop", daemon=True)
            self._thread.start()
            print("[LIVE TRADER] Background engine loop launched.")
            return True

        # Synchronous foreground mode (CLI / member_worker)
        connected = coordinator.mt5_adapter.connect()
        if not connected:
            print(f"[LIVE TRADER] MT5 initial connection note: {coordinator.mt5_adapter._last_error}")
            return False

        coordinator.mt5_adapter._background_managed = True
        self._bootstrap_connected_session()
        self.is_running = True
        self._run_loop()
        return True

    def stop(self):
        """Stop the live loop gracefully."""
        self.is_running = False
        if coordinator.mt5_adapter:
            coordinator.mt5_adapter._background_managed = False
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=3.0)
        print("[LIVE TRADER] Stopped.")

    def _run_loop(self):
        """Core real-time ingestion and execution loop."""
        last_logged_time = 0.0
        last_heartbeat_time = time.time()
        last_cache_refresh_time = 0.0
        last_watchdog_time = 0.0
        last_candle_sync_time = time.time()
        last_connect_attempt = 0.0
        session_bootstrapped = False
        last_bid = 0.0
        last_ask = 0.0
        last_deal_sync_time = 0.0
        self.last_step_latency_ms: float = 0.0
        self.max_step_latency_ms: float = 0.0

        print("\n" + "=" * 60)
        print("XAUUSD AUTONOMOUS LIVE TRADING LOOP ACTIVE")
        print(f"Monitoring: {self._symbol} | Polling: {self.poll_interval}s")
        print("Deterministic Risk Rules: Active | AI Decision Support: Active")
        print("=" * 60 + "\n")

        try:
            # Immediate initial attachment on background thread startup
            if coordinator.mt5_adapter.is_connected():
                self._bootstrap_connected_session()
                session_bootstrapped = True
                last_candle_sync_time = time.time()
            else:
                last_connect_attempt = time.time()
                if coordinator.mt5_adapter.connect():
                    self._bootstrap_connected_session()
                    session_bootstrapped = True
                    last_candle_sync_time = time.time()
                else:
                    print(f"[LIVE TRADER] MT5 initial connection note: {coordinator.mt5_adapter._last_error}")
                    print("[LIVE TRADER] Background watchdog active. Will attempt MT5 connection every 5s.")

            while self.is_running:
                try:
                    now_sec = time.time()

                    # 0. Ensure MT5 adapter is connected; retry automatically if offline
                    if not coordinator.mt5_adapter.is_connected():
                        session_bootstrapped = False
                        if now_sec - last_connect_attempt >= 5.0:
                            last_connect_attempt = now_sec
                            if coordinator.mt5_adapter.connect():
                                self._bootstrap_connected_session()
                                session_bootstrapped = True
                                last_candle_sync_time = time.time()
                        time.sleep(self.poll_interval)
                        continue

                    if not session_bootstrapped:
                        self._bootstrap_connected_session()
                        session_bootstrapped = True
                        last_candle_sync_time = time.time()

                    # 1. Periodically refresh adapter telemetry caches so HTTP APIs read directly from RAM
                    if (now_sec - last_cache_refresh_time) >= 1.5 and hasattr(coordinator.mt5_adapter, "refresh_runtime_caches"):
                        coordinator.mt5_adapter.refresh_runtime_caches()
                        last_cache_refresh_time = now_sec

                    # Periodic broker closed deal reconciliation on dedicated maintenance cadence (every 3.0s)
                    if (now_sec - last_deal_sync_time) >= 3.0 and coordinator.mt5_adapter.is_connected():
                        coordinator.sync_broker_closed_deals(bootstrap=False)
                        last_deal_sync_time = now_sec

                    # Audit open positions via 24/5 ProductionWatchdog (10s cadence)
                    if (now_sec - last_watchdog_time) >= 10.0:
                        last_watchdog_time = now_sec
                        if hasattr(coordinator, "watchdog") and coordinator.watchdog and coordinator.mt5_adapter:
                            try:
                                coordinator.watchdog.reconcile_open_positions(coordinator.mt5_adapter)
                            except Exception as wd_err:
                                logger.warning(f"[LIVE TRADER] Watchdog reconciliation note: {wd_err}")

                    if now_sec - last_heartbeat_time >= 5.0:
                        self.check_algo_trading_status()
                        last_heartbeat_time = now_sec

                    if now_sec - last_candle_sync_time >= 300.0:
                        self.warm_up_feed()
                        last_candle_sync_time = now_sec

                    # 2. Fetch live tick from MT5 on dedicated single thread
                    tick_info = None
                    try:
                        tick_info = run_on_mt5_thread(
                            lambda: mt5.symbol_info_tick(self._symbol),
                            timeout=0.6,
                        )
                    except Exception:
                        time.sleep(self.poll_interval)
                        continue

                    if tick_info is None or getattr(tick_info, "bid", 0) <= 0 or getattr(tick_info, "ask", 0) <= 0:
                        time.sleep(self.poll_interval)
                        continue

                    # Update adapter's quote cache immediately so web API reads it from RAM
                    if hasattr(coordinator.mt5_adapter, "update_quote_cache"):
                        coordinator.mt5_adapter.update_quote_cache(
                            bid=float(tick_info.bid),
                            ask=float(tick_info.ask),
                            time_val=int(tick_info.time)
                        )

                    # 3. Only process if quote has moved or at least 2 seconds passed
                    quote_changed = (tick_info.bid != last_bid) or (tick_info.ask != last_ask)

                    if quote_changed or (now_sec - last_logged_time >= 2.0):
                        last_bid = tick_info.bid
                        last_ask = tick_info.ask

                        tick_dt = coordinator.mt5_adapter.broker_ts_to_utc(int(tick_info.time))
                        spread_pts = round((tick_info.ask - tick_info.bid) / settings.contract.point_size, 1)

                        tick = Tick(
                            symbol="XAUUSD",
                            time=tick_dt,
                            bid=tick_info.bid,
                            ask=tick_info.ask,
                            spread=spread_pts,
                            volume=float(getattr(tick_info, "volume", 1.0))
                        )

                        # Step the entire quantitative lifecycle (tick ingested in step)
                        # Decoupled AI analysis ensures tick processing loop never blocks > 5ms
                        t_step_start = time.perf_counter()
                        step_res = coordinator.step(tick, synchronous_ai=False)
                        step_duration_ms = (time.perf_counter() - t_step_start) * 1000.0
                        self.last_step_latency_ms = step_duration_ms
                        if step_duration_ms > self.max_step_latency_ms:
                            self.max_step_latency_ms = step_duration_ms
                        if step_duration_ms > 5.0:
                            logger.warning(
                                f"[LATENCY BUDGET WARNING] Live tick processing loop exceeded 5ms: {step_duration_ms:.2f}ms"
                            )

                        mkt = step_res.get("market_state") or {}
                        sig = step_res.get("fused_signal") or {}
                        ord_res = step_res.get("order_result")
                        positions = step_res.get("open_positions") or []

                        # Periodic console progress telemetry
                        if now_sec - last_logged_time >= 2.0:
                            regime = mkt.get("regime", "UNKNOWN")
                            session = mkt.get("session", "UNKNOWN")
                            sig_side = sig.get("side", "NO_TRADE")
                            conf = sig.get("confidence", 0.0)

                            regime_str = getattr(regime, "value", str(regime))
                            session_str = getattr(session, "value", str(session))
                            side_str = getattr(sig_side, "value", str(sig_side))

                            pos_count = len(positions)
                            pos_info = f"{pos_count} pos" if pos_count > 0 else "0 pos"

                            try:
                                print(
                                    f"[{datetime.now().strftime('%H:%M:%S')}] "
                                    f"Spot: ${tick_info.bid:.2f}/{tick_info.ask:.2f} "
                                    f"(Spread: {spread_pts} pts) | "
                                    f"{session_str} [{regime_str}] | "
                                    f"Signal: {side_str} ({conf:.0%}) | {pos_info}"
                                )
                            except Exception:
                                pass
                            last_logged_time = now_sec

                        # Log actual order executions
                        if ord_res:
                            ticket = ord_res.get("ticket")
                            status = ord_res.get("status")
                            side = ord_res.get("side")
                            lots = ord_res.get("lot_size")
                            fill_px = ord_res.get("filled_price")
                            err = ord_res.get("error_message")

                            try:
                                if status == "FILLED":
                                    print(f"\n>>> [TRADE EXECUTED] #{ticket} {side} {lots} lots @ ${fill_px:.2f} <<<\n")
                                elif status == "REJECTED":
                                    print(f"\n[ORDER REJECTED] {side} {lots} lots - Reason: {err}\n")
                            except Exception:
                                pass

                    time.sleep(self.poll_interval)
                except KeyboardInterrupt:
                    raise
                except Exception as tick_err:
                    logger.warning(f"Transient error in LiveTrader cycle (auto-recovering): {tick_err}")
                    time.sleep(1.0)

        except KeyboardInterrupt:
            print("\nLive trading loop interrupted by operator.")
        except Exception as e:
            logger.error(f"Live trader unhandled error: {e}", exc_info=True)
            print(f"\n[LIVE TRADER ERROR] {e}")
        finally:
            self.is_running = False
            if coordinator.mt5_adapter:
                coordinator.mt5_adapter._background_managed = False


# Global LiveTrader singleton instance
live_trader = LiveTrader()


if __name__ == "__main__":
    live_trader.start(background=False)

