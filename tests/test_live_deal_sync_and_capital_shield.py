"""
Unit and Integration Tests for Live MT5 Closed-Deal Reconciliation,
Green-Day Capital Shield, Post-Stopout Stabilization Cooldowns,
and Strategy Impulse / Sweep-Reclaim Filters.
"""

from datetime import datetime, timezone, timedelta, date
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
import pytest
from fastapi.testclient import TestClient

from config.settings import settings, SessionName, MarketRegimeType, OrderSide, TradingMode
from data.models import MarketState
from execution.mt5_adapter import MT5ExecutionAdapter
from risk.multi_account_governor import MultiAccountGovernor
from risk.risk_engine import RiskEngine
from service import TradingCoordinator
from strategy.ict_smc_confluence import IctSmcConfluenceStrategy
from strategy.liquidity_sweep import LiquiditySweepStrategy
from strategy.mean_reversion import MeanReversionStrategy


@pytest.fixture
def base_london_state() -> MarketState:
    now = datetime(2026, 10, 27, 9, 0, tzinfo=timezone.utc)
    return MarketState(
        timestamp=now,
        symbol="XAUUSD",
        current_price=4010.20,
        bid=4010.10,
        ask=4010.30,
        spread_points=20.0,
        atr_14=2.50,
        rsi_14=42.0,
        ema_9=4010.80,
        ema_21=4011.50,
        ema_50=4012.00,
        ema_200=4002.00,
        recent_swing_high=4020.00,
        recent_swing_low=4006.00,
        previous_day_high=4025.00,
        previous_day_low=4004.00,
        asian_range_high=4018.00,
        asian_range_low=4009.80,
        session=SessionName.LONDON,
        regime=MarketRegimeType.TREND_UP,
        trend_description="London Bullish Displacement",
        open_positions_count=0,
        m1_impulse_dollars=0.40,
    )


class TestGreenDayCapitalShieldAndCooldowns:
    def test_green_day_capital_shield_protects_banked_daily_profit(self):
        gov = MultiAccountGovernor()
        acc_id = "1200533810"
        today = date(2026, 10, 27)
        session = gov.get_or_register_account(acc_id, current_balance=136.23, current_date=today)

        # Before $2.00 realized profit, no extra cap beyond standard $1.50 SL cap
        gov.record_account_trade(acc_id, pnl=1.20, current_date=today)
        assert session.get_max_safe_risk_usd() is None

        # At +$2.40 realized profit, at least 40% ($0.96) is protected; max safe risk = $1.44 (< $2.40)
        gov.record_account_trade(acc_id, pnl=1.20, current_date=today)
        assert session.daily_realized_pnl == pytest.approx(2.40)
        max_safe = session.get_max_safe_risk_usd()
        assert max_safe is not None
        assert max_safe == pytest.approx(1.44)
        # Even if a max_safe loss occurs, day remains net positive
        assert (session.daily_realized_pnl - max_safe) >= 0.50

    def test_post_loss_15m_cooldown_and_90s_anti_whipsaw_breather(self):
        gov = MultiAccountGovernor()
        acc_id = "1200533810"
        t0 = datetime(2026, 10, 27, 10, 0, 0, tzinfo=timezone.utc)
        session = gov.get_or_register_account(acc_id, current_balance=136.23, current_date=t0.date())

        # Record a winning trade -> 90s anti-whipsaw breather blocks 7-second flip
        gov.record_account_trade(acc_id, pnl=1.80, current_date=t0.date(), exit_time=t0)
        allowed_7s, reason_7s = session.can_open_trade(now=t0 + timedelta(seconds=7))
        assert allowed_7s is False
        assert "anti-whipsaw breather" in reason_7s

        allowed_95s, _ = session.can_open_trade(now=t0 + timedelta(seconds=95))
        assert allowed_95s is True

        # Record a losing trade -> 15-minute (900s) post-stopout stabilization cooldown
        t_loss = t0 + timedelta(minutes=5)
        gov.record_account_trade(acc_id, pnl=-1.35, current_date=t0.date(), exit_time=t_loss)
        allowed_3m, reason_3m = session.can_open_trade(now=t_loss + timedelta(minutes=3))
        assert allowed_3m is False
        assert "Post-stopout stabilization cooldown" in reason_3m

        allowed_16m, _ = session.can_open_trade(now=t_loss + timedelta(minutes=16))
        assert allowed_16m is True

    def test_five_wins_requires_net_positive_day_before_locking(self):
        gov = MultiAccountGovernor()
        acc_id = "1200533810"
        today = date(2026, 10, 27)
        session = gov.get_or_register_account(acc_id, current_balance=136.23, current_date=today)

        # Early -$1.50 loss followed by 5 tiny +$0.25 positive locks (+$1.25 total -> net -$0.25)
        gov.record_account_trade(acc_id, pnl=-1.50, current_date=today)
        for _ in range(5):
            gov.record_account_trade(acc_id, pnl=0.25, current_date=today)

        assert session.daily_profitable_trades == 5
        assert session.current_balance < session.starting_balance
        assert session.is_daily_locked is False

        # One solid +$1.20 winner pushes current_balance > starting_balance -> locks green day!
        gov.record_account_trade(acc_id, pnl=1.20, current_date=today)
        assert session.current_balance > session.starting_balance
        assert session.is_daily_locked is True


class TestImpulseAndSweepReclaimProtection:
    def test_ict_smc_rejects_shorting_into_vertical_bullish_spike(self, base_london_state):
        strat = IctSmcConfluenceStrategy()
        spike_state = base_london_state.model_copy()
        spike_state.session = SessionName.NEW_YORK
        spike_state.regime = MarketRegimeType.TREND_DOWN
        spike_state.current_price = 4017.60
        spike_state.asian_range_high = 4018.00
        spike_state.previous_day_high = 4017.90
        spike_state.m1_impulse_dollars = 3.20  # +$3.20 vertical spike in 3m -> must NOT fade

        assert strat.evaluate(spike_state) is None

    def test_ict_smc_rejects_unreclaimed_breakdown_outside_ssl(self, base_london_state):
        strat = IctSmcConfluenceStrategy()
        breakdown_state = base_london_state.model_copy()
        # Price is still BELOW asian_range_low (dist < 0) — active breakdown, NOT a reclaimed sweep
        breakdown_state.asian_range_low = 4010.00
        breakdown_state.current_price = 4009.40
        breakdown_state.bid = 4009.30
        breakdown_state.ask = 4009.50

        assert strat.evaluate(breakdown_state) is None

    def test_liquidity_sweep_and_mean_reversion_block_high_spread_and_impulses(self, base_london_state):
        liq = LiquiditySweepStrategy()
        mr = MeanReversionStrategy()

        wide_spread = base_london_state.model_copy()
        wide_spread.spread_points = 42.0
        assert liq.evaluate(wide_spread) is None
        assert mr.evaluate(wide_spread) is None

        high_vol = base_london_state.model_copy()
        high_vol.regime = MarketRegimeType.HIGH_VOLATILITY
        high_vol.rsi_14 = 24.0
        assert mr.evaluate(high_vol) is None


class TestBrokerDealSyncAndStrategyAttribution:
    def test_coordinator_syncs_closed_deals_and_anchors_clean_post_upgrade_session(self, tmp_path):
        from risk.multi_account_governor import multi_account_governor

        prev_sess = multi_account_governor._accounts.get("1200533810")
        try:
            multi_account_governor._accounts.pop("1200533810", None)
            coord = TradingCoordinator()
            coord._governor_state_path = tmp_path / "daily_governor_state.json"
            coord.risk_engine = RiskEngine(state_path=str(tmp_path / "risk_state.json"))

            now_utc = datetime.now(timezone.utc)
            earlier_utc = now_utc - timedelta(hours=3)

            mock_mt5 = MagicMock()
            mock_mt5.is_connected.return_value = True
            mock_mt5.get_account_info.return_value = {
                "login": 1200533810,
                "balance": 136.23,
                "equity": 136.23,
            }
            # Pre-upgrade legacy deals earlier today left net -$6.61
            mock_mt5.get_closed_deals.return_value = [
                {"ticket": 1001, "pnl": 1.20, "exit_time": (earlier_utc - timedelta(minutes=20)).isoformat()},
                {"ticket": 1002, "pnl": -7.81, "exit_time": earlier_utc.isoformat()},
            ]
            coord.mt5_adapter = mock_mt5

            # Bootstrap reconstructs today's session from all broker exits, including
            # losses closed before this service instance started.
            synced = coord.sync_broker_closed_deals(bootstrap=True)
            assert len(synced) == 2
            live_sess = multi_account_governor.get_or_register_account("1200533810", current_balance=136.23)
            assert live_sess.starting_balance == pytest.approx(142.84)
            assert live_sess.daily_realized_pnl == pytest.approx(-6.61)
            assert live_sess.is_daily_locked is False
            can_trade, lock_reason = live_sess.can_open_trade(now=now_utc + timedelta(seconds=5))
            assert can_trade is False
            assert "Daily loss limit hit" in lock_reason

            # Now simulate 5 live profitable deals closing AFTER activation
            post_deals = list(mock_mt5.get_closed_deals.return_value)
            bal = 136.23
            for idx in range(5):
                bal = round(bal + 1.10, 2)
                post_deals.append({
                    "ticket": 2000 + idx,
                    "pnl": 1.10,
                    "exit_time": (now_utc + timedelta(minutes=idx + 1)).isoformat(),
                })
            mock_mt5.get_closed_deals.return_value = post_deals
            mock_mt5.get_account_info.return_value = {
                "login": 1200533810,
                "balance": bal,
                "equity": bal,
            }
            coord._last_deal_sync_ts = 0.0
            newly = coord.sync_broker_closed_deals(bootstrap=False)
            assert len(newly) == 5
            # The startup replay already counted the earlier $1.20 winning exit.
            assert live_sess.daily_profitable_trades == 6
            assert live_sess.is_daily_locked is True
            assert coord.risk_engine.daily_pnl == pytest.approx(-1.11)
            assert coord.risk_engine.is_daily_profit_locked is False
            assert live_sess.current_balance < live_sess.starting_balance
        finally:
            if prev_sess is not None:
                multi_account_governor._accounts["1200533810"] = prev_sess
            else:
                multi_account_governor._accounts.pop("1200533810", None)

    def test_mt5_get_closed_deals_preserves_entry_strategy_id_over_sl_comment(self):
        adapter = MT5ExecutionAdapter()
        adapter._connected = True

        fake_mt5 = MagicMock()
        fake_mt5.DEAL_ENTRY_IN = 0
        fake_mt5.DEAL_ENTRY_OUT = 1
        fake_mt5.DEAL_ENTRY_OUT_BY = 3
        fake_mt5.DEAL_ENTRY_INOUT = 2
        fake_mt5.DEAL_TYPE_BUY = 0
        fake_mt5.DEAL_TYPE_SELL = 1
        entry_deal = SimpleNamespace(
            ticket=99010,
            position_id=99001,
            entry=0,
            type=0,
            symbol="XAUUSD.m",
            volume=0.01,
            price=4010.00,
            profit=0.0,
            commission=0.0,
            swap=0.0,
            time=1761550000,
            comment="XAU_ICT_SM|SIG_1234",
        )
        exit_deal = SimpleNamespace(
            ticket=99011,
            position_id=99001,
            entry=1,
            type=1,
            symbol="XAUUSD.m",
            volume=0.01,
            price=4012.50,
            profit=2.50,
            commission=0.0,
            swap=0.0,
            time=1761550300,
            comment="[sl 4012.50]",
        )
        fake_mt5.history_deals_get.return_value = [entry_deal, exit_deal]

        with patch("execution.mt5_adapter.mt5", fake_mt5), patch("execution.mt5_adapter.MT5_AVAILABLE", True):
            closed = adapter.get_closed_deals(days=1)

        assert len(closed) == 1
        assert closed[0]["strategy_id"] == "XAU_ICT_SM"
        assert closed[0]["pnl"] == pytest.approx(2.50)

    def test_market_quote_endpoint_reads_connected_mt5_even_in_paper_mode(self):
        import api.app as app_module

        prev_mode = settings.trading_mode
        try:
            settings.trading_mode = TradingMode.PAPER
            with patch.object(app_module.coordinator.mt5_adapter, "is_connected", return_value=True), \
                 patch.object(app_module.coordinator.mt5_adapter, "get_account_info", return_value={"login": 1200533810, "server": "JustMarkets-Demo3"}), \
                 patch.object(app_module.coordinator.mt5_adapter, "get_quote", return_value={
                     "symbol": "XAUUSD.m",
                     "bid": 4012.35,
                     "ask": 4012.55,
                     "spread_points": 20.0,
                     "time": int(datetime.now(timezone.utc).timestamp()),
                 }):
                client = TestClient(app_module.app)
                res = client.get("/api/market/quote")
                assert res.status_code == 200
                payload = res.json()
                assert payload["is_connected"] is True
                assert payload["status"] == "CONNECTED"
                assert payload["bid"] == pytest.approx(4012.35)
                assert payload["ask"] == pytest.approx(4012.55)
        finally:
            settings.trading_mode = prev_mode
