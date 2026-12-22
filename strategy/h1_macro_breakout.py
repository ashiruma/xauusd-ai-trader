"""
XAU_H1_MACRO_BREAKOUT Strategy.
Validated higher-timeframe XAUUSD breakout strategy:
- Requires strictly closed H1 (EMA20 vs EMA50) and H4 (EMA10 vs EMA25) macro trend alignment.
- Triggers on fresh breakout above the 20-bar closed H1 high (BUY) or below the 20-bar closed H1 low (SELL).
- Active during London and New York liquidity hours (07:00 - 18:59 UTC), max 1 breakout per UTC day.
- Uses uncapped H1 ATR-proportional stop-loss (1.5x H1 ATR) and 2.5:1 reward-to-risk target so
  stops sit outside normal M15 noise and transaction costs stay <2% of risk.
"""

from datetime import date, timedelta
from typing import Optional
from config.settings import MarketRegimeType, OrderSide, SessionName
from data.models import MarketState, CandidateSetup
from strategy.base import BaseStrategy


class H1MacroBreakoutStrategy(BaseStrategy):
    def __init__(
        self,
        sl_atr_mult: float = 1.5,
        tp_rr_multiple: float = 2.5,
        min_h1_atr: float = 3.0,
        max_spread_points: float = 40.0,
    ):
        super().__init__(
            strategy_id="XAU_H1_MACRO_BREAKOUT",
            name="XAUUSD H1/H4 Macro Donchian Breakout",
        )
        self.sl_atr_mult = sl_atr_mult
        self.tp_rr_multiple = tp_rr_multiple
        self.min_h1_atr = min_h1_atr
        self.max_spread_points = max_spread_points
        self._last_signal_day: Optional[date] = None

    def reset(self) -> None:
        self._last_signal_day = None

    def release_daily_lock(self, day: Optional[date] = None) -> None:
        """Roll back the once-per-day lock when an emitted setup did not execute."""
        if day is None or self._last_signal_day == day:
            self._last_signal_day = None

    def evaluate(self, state: MarketState) -> Optional[CandidateSetup]:
        if state.regime == MarketRegimeType.NEWS_EVENT:
            return None
        if state.session in (SessionName.ROLLOVER_CAUTION, SessionName.OFF_HOURS, SessionName.ASIAN):
            return None
        if state.spread_points > self.max_spread_points:
            return None

        hr = state.timestamp.hour
        if not (7 <= hr <= 18):
            return None

        # Require strictly closed H1 and H4 macro context (fail closed if not warmed up)
        if (
            state.h1_ema_20 is None
            or state.h1_ema_50 is None
            or state.h1_atr_14 is None
            or state.h1_high_20 is None
            or state.h1_low_20 is None
            or state.h4_ema_10 is None
            or state.h4_ema_25 is None
        ):
            return None

        hatr = float(state.h1_atr_14)
        if hatr < self.min_h1_atr:
            return None

        today = state.timestamp.date()
        if self._last_signal_day == today:
            return None

        price = state.current_price
        eval_price = state.last_candle_close if state.last_candle_close is not None else price
        prev_close = state.prev_m15_close if state.prev_m15_close is not None else state.last_candle_open
        if prev_close is None:
            return None

        bull_macro = (state.h1_ema_20 > state.h1_ema_50) and (state.h4_ema_10 > state.h4_ema_25)
        bear_macro = (state.h1_ema_20 < state.h1_ema_50) and (state.h4_ema_10 < state.h4_ema_25)

        sl_dist = round(self.sl_atr_mult * hatr, 2)
        if sl_dist < 1.50:
            return None

        # Bullish breakout above 20-bar H1 high with fresh crossing confirmed by bar close
        if bull_macro and eval_price > state.h1_high_20 and prev_close <= state.h1_high_20:
            sl = round(price - sl_dist, 2)
            tp = round(price + (self.tp_rr_multiple * sl_dist), 2)
            rr = round((tp - price) / sl_dist, 2)
            self._last_signal_day = today
            return CandidateSetup(
                strategy_id=self.strategy_id,
                symbol=state.symbol,
                side=OrderSide.BUY,
                entry=price,
                stop_loss=sl,
                take_profit=tp,
                risk_reward=rr,
                reason=(
                    f"Bullish H1/H4 macro breakout above 20-bar H1 high ({state.h1_high_20:.2f}). "
                    f"H1 EMA20/50={state.h1_ema_20:.1f}/{state.h1_ema_50:.1f}, "
                    f"H4 EMA10/25={state.h4_ema_10:.1f}/{state.h4_ema_25:.1f}, "
                    f"H1 ATR=${hatr:.2f}, SL=${sl_dist:.2f}, R:R={rr:.2f}:1"
                ),
                timestamp=state.timestamp,
                expiry=state.timestamp + timedelta(hours=2),
            )

        # Bearish breakdown below 20-bar H1 low with fresh crossing confirmed by bar close
        if bear_macro and eval_price < state.h1_low_20 and prev_close >= state.h1_low_20:
            sl = round(price + sl_dist, 2)
            tp = round(price - (self.tp_rr_multiple * sl_dist), 2)
            rr = round((price - tp) / sl_dist, 2)
            self._last_signal_day = today
            return CandidateSetup(
                strategy_id=self.strategy_id,
                symbol=state.symbol,
                side=OrderSide.SELL,
                entry=price,
                stop_loss=sl,
                take_profit=tp,
                risk_reward=rr,
                reason=(
                    f"Bearish H1/H4 macro breakdown below 20-bar H1 low ({state.h1_low_20:.2f}). "
                    f"H1 EMA20/50={state.h1_ema_20:.1f}/{state.h1_ema_50:.1f}, "
                    f"H4 EMA10/25={state.h4_ema_10:.1f}/{state.h4_ema_25:.1f}, "
                    f"H1 ATR=${hatr:.2f}, SL=${sl_dist:.2f}, R:R={rr:.2f}:1"
                ),
                timestamp=state.timestamp,
                expiry=state.timestamp + timedelta(hours=2),
            )

        return None
