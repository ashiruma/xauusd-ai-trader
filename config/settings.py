"""
Configuration and Environment Settings for XAUUSD Trading System.
"""

import os
from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class TradingMode(str, Enum):
    BACKTEST = "BACKTEST"
    PAPER = "PAPER"
    LIVE = "LIVE"


class DataMode(str, Enum):
    LIVE_MT5 = "LIVE_MT5"
    PAPER_FEED = "PAPER_FEED"
    SIMULATED = "SIMULATED"
    MOCK = "MOCK"


class MarketRegimeType(str, Enum):
    TREND_UP = "TREND_UP"
    TREND_DOWN = "TREND_DOWN"
    RANGE = "RANGE"
    HIGH_VOLATILITY = "HIGH_VOLATILITY"
    LOW_VOLATILITY = "LOW_VOLATILITY"
    NEWS_EVENT = "NEWS_EVENT"
    UNCERTAIN = "UNCERTAIN"


class SessionName(str, Enum):
    ASIAN = "ASIAN"
    LONDON = "LONDON"
    NEW_YORK = "NEW_YORK"
    LONDON_NY_OVERLAP = "LONDON_NY_OVERLAP"
    ROLLOVER_CAUTION = "ROLLOVER_CAUTION"
    OFF_HOURS = "OFF_HOURS"


class OrderSide(str, Enum):
    BUY = "BUY"
    SELL = "SELL"
    NO_TRADE = "NO_TRADE"


class RiskConfig(BaseModel):
    max_risk_per_trade_pct: float = Field(default=2.0, description="Max risk percentage per trade for standard accounts (2.0%)")
    max_micro_risk_pct: float = Field(default=5.0, description="Absolute conservative risk ceiling for micro accounts (5.0%)")
    max_daily_loss_pct: float = Field(default=3.0, description="Max daily account loss before trading halts (3.0%)")
    daily_profit_target_pct: float = Field(default=10.0, description="Daily profit lock percentage (10.0% daily growth target)")
    daily_profit_target_usd: Optional[float] = Field(default=20.0, description="Optional fixed daily profit target in USD")
    max_daily_profitable_trades: int = Field(default=5, description="Maximum profitable trades per account per day (5 wins limit)")
    enforce_positive_daily_closing_balance: bool = Field(default=True, description="Strict rule ensuring starting balance is lower than closing balance")

    # Profit Cushion Compounding Protocol (Model 2)
    enable_profit_cushion_accelerator: bool = Field(default=True, description="Enable dynamic compounding accelerator on account milestone gains")
    cushion_trigger_growth_pct: float = Field(default=30.0, description="Growth percentage above baseline required to activate accelerator (+30%)")
    cushion_parachute_floor_pct: float = Field(default=15.0, description="Pullback floor percentage where accelerator disengages (+15%)")
    cushion_rearm_buffer_pct: float = Field(default=5.0, description="Buffer above previous trigger high required to re-arm accelerator after parachute")
    cushion_accelerated_risk_pct: float = Field(default=2.75, description="Accelerated risk percentage when profit cushion is active (2.75%)")
    max_cushion_risk_allocation_pct: float = Field(default=10.0, description="Max percentage of profit cushion allowed to be risked on any single trade (10.0%)")
    max_drawdown_pct: float = Field(default=8.0, description="Max total drawdown before trading halts (8.0%)")
    max_consecutive_losses: int = Field(default=2, description="Consecutive losses trigger cooldown (2 losses)")
    max_open_positions: int = Field(default=5, description="Max concurrent open positions (up to 5 concurrent trades)")
    max_spread_points: float = Field(default=45.0, description="Max spread in points (45 points = $0.45 on XAUUSD)")
    max_slippage_points: float = Field(default=20.0, description="Max acceptable slippage in points")
    min_risk_reward_ratio: float = Field(default=1.3, description="Minimum acceptable risk/reward ratio (1.3:1)")
    min_stop_distance_points: float = Field(default=15.0, description="Minimum stop loss distance ($0.15 on XAUUSD)")
    max_stop_distance_points: float = Field(default=3000.0, description="Maximum stop loss distance ($30.00 on XAUUSD)")
    session_restrictions_enabled: bool = Field(default=True, description="Restrict trading to high-liquidity sessions")
    allow_asian_session: bool = Field(default=False, description="Whether to permit new trades during low-liquidity Asian session (22:00-07:00 UTC)")
    news_restrictions_enabled: bool = Field(default=True, description="Halt trading during high-impact news")
    news_pre_window_minutes: int = Field(default=15, description="Minutes before news to stop trading")
    news_post_window_minutes: int = Field(default=15, description="Minutes after news before resuming")
    duplicate_signal_window_seconds: int = Field(default=120, description="Window to prevent duplicate entries")
    signal_expiry_seconds: int = Field(default=180, description="Signal validity lifespan")
    allow_min_lot_override: bool = Field(default=True, description="Permit 0.01 lot only if worst-case loss does not exceed risk ceiling")
    
    # Active Profit Protection & Trailing Ratchet
    enable_immediate_positive_lock: bool = Field(default=False, description="Do not choke winners at micro-pip moves; let trades develop")
    positive_lock_trigger_points: float = Field(default=70.0, description="Points in profit above spread to trigger positive lock (70 points = $0.70)")
    positive_lock_points: float = Field(default=25.0, description="Points above entry to lock in on positive move (25 points = $0.25)")
    enable_break_even: bool = Field(default=True, description="Move SL to Break-Even after trade reaches verified profit threshold")
    break_even_trigger_points: float = Field(default=140.0, description="Points in profit before moving SL to BE (140 points = $1.40)")
    break_even_lock_points: float = Field(default=35.0, description="Points above entry to lock in when moving to BE (35 points = $0.35)")
    enable_trailing_stop: bool = Field(default=True, description="Enable dynamic trailing stop")
    launch_trailing_at_break_even: bool = Field(default=False, description="Allow trade room to breathe toward target before trailing")
    trailing_trigger_points: float = Field(default=200.0, description="Points in profit before activating trailing stop (200 points = $2.00)")
    trailing_distance_points: float = Field(default=90.0, description="Distance behind current price to maintain trailing SL (90 points = $0.90)")

    # Broker Onboarding & Account Policy
    min_deposit_onboarding_usd: float = Field(default=10.0, description="JustMarkets broker deposit threshold where supported ($10 on Standard and Standard Cent)")
    min_guest_deposit_usd: float = Field(default=100.0, description="Legacy guest account minimum deposit threshold ($100)")

    @staticmethod
    def get_tier_parameters(equity: float) -> dict:
        """
        Dynamically adjusts risk parameters, position sizing constraints,
        and stop management based on account equity tier.
        No profit promises or fabricated return expectations.
        """
        if equity < 100.0:
            return {
                "tier": "MICRO",
                "label": "Micro Capital Preservation Tier ($10 - $100)",
                "max_concurrent_positions": 1,
                "min_rr": 1.5,
                "target_rr_range": "1.8:1 to 2.5:1",
                "target_pips": "20 - 50 pips ($2.00 - $5.00)",
                "max_risk_pct": 2.0,
                "hard_risk_cap_pct": 15.0,
                "be_trigger_points": 140.0,
                "be_lock_points": 35.0,
                "trailing_trigger_points": 200.0,
                "trailing_distance_points": 90.0,
                "runner_enabled": False,
                "expected_pnl_range": "Target 1.8:1 to 2.5:1 R:R (capital preservation, no profit guarantee)"
            }
        elif equity < 250.0:
            return {
                "tier": "GROWTH",
                "label": "Growth Tier ($100 - $250)",
                "max_concurrent_positions": 3,
                "min_rr": 1.8,
                "target_rr_range": "2.0:1 to 2.8:1",
                "target_pips": "50 - 100 pips ($5.00 - $10.00)",
                "max_risk_pct": 2.0,
                "hard_risk_cap_pct": 3.0,
                "be_trigger_points": 140.0,
                "be_lock_points": 30.0,
                "trailing_trigger_points": 200.0,
                "trailing_distance_points": 90.0,
                "runner_enabled": False,
                "expected_pnl_range": "Target 2.0:1 to 2.8:1 R:R (no profit guarantee)"
            }
        elif equity < 500.0:
            return {
                "tier": "GROWTH_EXPANDED",
                "label": "Expanded Growth Tier ($250 - $500)",
                "max_concurrent_positions": 4,
                "min_rr": 1.8,
                "target_rr_range": "2.0:1 to 2.8:1",
                "target_pips": "50 - 100 pips ($5.00 - $10.00)",
                "max_risk_pct": 2.0,
                "hard_risk_cap_pct": 3.0,
                "be_trigger_points": 140.0,
                "be_lock_points": 30.0,
                "trailing_trigger_points": 200.0,
                "trailing_distance_points": 90.0,
                "runner_enabled": False,
                "expected_pnl_range": "Target 2.0:1 to 2.8:1 R:R (no profit guarantee)"
            }
        elif equity < 1000.0:
            return {
                "tier": "STANDARD",
                "label": "Standard Swing Tier ($500 - $1,000)",
                "max_concurrent_positions": 5,
                "min_rr": 2.0,
                "target_rr_range": "2.0:1 to 3.0:1",
                "target_pips": "80 - 150 pips ($8.00 - $15.00)",
                "max_risk_pct": 2.0,
                "hard_risk_cap_pct": 2.5,
                "be_trigger_points": 160.0,
                "be_lock_points": 40.0,
                "trailing_trigger_points": 250.0,
                "trailing_distance_points": 110.0,
                "runner_enabled": True,
                "expected_pnl_range": "Target 2.0:1 to 3.0:1 R:R (no profit guarantee)"
            }
        else:
            return {
                "tier": "INSTITUTIONAL",
                "label": "Institutional Tier ($1,000+)",
                "max_concurrent_positions": 5,
                "min_rr": 2.5,
                "target_rr_range": "2.5:1 to 4.0:1",
                "target_pips": "150 - 200+ pips ($15.00 - $20.00+ expansion)",
                "max_risk_pct": 1.5,
                "hard_risk_cap_pct": 2.0,
                "be_trigger_points": 200.0,
                "be_lock_points": 50.0,
                "trailing_trigger_points": 350.0,
                "trailing_distance_points": 150.0,
                "runner_enabled": True,
                "expected_pnl_range": "Target 2.5:1 to 4.0:1 R:R (no profit guarantee)"
            }


class XAUUSDContractSpecs(BaseModel):
    symbol: str = "XAUUSD"
    alternate_symbols: list[str] = [
        "XAUUSD.c",
        "XAUUSDc",
        "GOLD_c",
        "XAUUSD.m",
        "GOLD",
        "XAUUSDm",
        "XAUUSD.a"
    ]
    contract_size: float = 100.0  # 100 troy oz per 1 standard lot
    point_size: float = 0.01      # 1 point = $0.01 per ounce
    min_lot: float = 0.01
    max_lot: float = 100.0
    lot_step: float = 0.01


class MT5Config(BaseModel):
    login: Optional[int] = None
    password: Optional[str] = None
    server: Optional[str] = None
    path: Optional[str] = None
    portable: bool = False
    magic_number: int = 108824
    timeout_ms: int = 60000
    symbol: str = "XAUUSD.m"


class AIConfig(BaseModel):
    provider: str = Field(default="mock", description="mock | openai | anthropic | gemini | openrouter")
    model: str = Field(default="gpt-4o", description="Model name or identifier")
    api_key: Optional[str] = None
    temperature: float = 0.1
    max_tokens: int = 1000
    timeout_seconds: int = 15
    max_daily_calls: int = Field(default=500, ge=0, description="Daily paid LLM API call budget cap before deterministic fallback")


class OrderFlowConfig(BaseModel):
    """Real-time CME COMEX GC Order Flow & EFP Basis Configuration."""
    enabled: bool = Field(default=False, description="Enable live L2 + aggressor orderflow feed ingestion")
    provider: str = Field(
        default="none",
        description="none | databento | tradovate | databento_replay (historical, verification only) | paxg_sandbox (public proxy, verification only)",
    )
    futures_symbol: str = Field(default="GC.n.0", description="CME COMEX Gold symbol (e.g., GC.n.0 or GCG7)")
    tick_size: float = Field(default=0.10, gt=0.0, description="COMEX GC tick increment ($0.10/oz)")
    value_area_pct: float = Field(default=0.70, ge=0.50, le=0.95, description="Volume Profile Value Area threshold")
    hvn_prominence_ratio: float = Field(default=1.40, ge=1.05, description="Minimum local maxima prominence ratio for HVN nodes")
    dom_wall_min_contracts: int = Field(default=25, ge=1, description="Minimum resting contracts on L2 book to qualify as liquidity wall")
    dom_persistence_seconds: float = Field(default=2.0, ge=0.0, description="Minimum seconds a wall must persist to pass anti-spoof filter")
    absorption_min_aggressive_volume: int = Field(default=40, ge=1, description="Minimum aggressive sweep volume at level to trigger absorption")
    absorption_max_advance_ticks: int = Field(default=2, ge=0, description="Max ticks price may advance through wall during absorption")
    absorption_min_reversal_ticks: int = Field(default=2, ge=1, description="Minimum reversal ticks away from wall to confirm absorption")
    stale_feed_seconds: float = Field(default=5.0, gt=0.0, description="Max age in seconds before L2 stream is marked stale")
    strategy_gate_mode: str = Field(default="CONFIRM_WHEN_LIVE", description="ADVISORY_ONLY | CONFIRM_WHEN_LIVE | REQUIRE_ORDERFLOW")

    # Databento GLBX.MDP3 settings
    databento_api_key: Optional[str] = None
    databento_dataset: str = "GLBX.MDP3"
    databento_schema: str = "mbp-10"
    databento_stype_in: str = "continuous"

    # Tradovate Market Data WebSocket settings
    tradovate_env: str = Field(default="demo", description="demo | live")
    tradovate_username: Optional[str] = None
    tradovate_password: Optional[str] = None
    tradovate_app_id: str = "VelarionOrderFlow"
    tradovate_app_version: str = "1.0"
    tradovate_device_id: Optional[str] = None
    tradovate_cid: Optional[int] = None
    tradovate_sec: Optional[str] = None
    tradovate_symbol: str = "GCG7"
    tradovate_handshake_timeout_seconds: float = Field(default=10.0, gt=0.0)

    # Databento historical replay (verification only - never tradeable)
    replay_file_path: Optional[str] = Field(default=None, description="Path to a Databento GLBX.MDP3 .dbn or .dbn.zst capture")
    replay_speed: float = Field(default=10.0, ge=0.0, description="Replay speed multiplier (0 = as fast as possible)")
    replay_loop: bool = Field(default=False, description="Restart replay from the beginning when the capture ends")
    replay_max_gap_seconds: float = Field(default=1.0, gt=0.0, description="Cap on wall-clock sleep between records (skips quiet periods)")

    # Public gold-token proxy sandbox (verification only - not CME data, never tradeable)
    sandbox_ws_url: str = Field(default="wss://stream.binance.com:9443/stream", description="Public combined-stream WebSocket endpoint")
    sandbox_symbol: str = Field(default="paxgusdt", description="Gold-backed token pair streamed for proxy verification")
    sandbox_size_scale: float = Field(default=100.0, gt=0.0, description="Multiplier converting fractional token quantity to integer units (100 = 0.01 oz units)")


class Settings(BaseSettings):
    app_name: str = "XAUUSD Quantitative Trading System"
    app_version: str = "1.0.0"
    environment: str = "development"
    
    # Trading operation mode
    trading_mode: TradingMode = TradingMode.PAPER
    data_mode: DataMode = DataMode.PAPER_FEED
    expected_account_mode: str = "REAL"
    execution_enabled: bool = True
    autonomous_execution: bool = Field(default=True, description="Enable autonomous unattended background trading loop on startup")
    # Decision pipeline: OCT19_PROVEN (restored live-filling core) or CURRENT
    engine_profile: str = "OCT19_PROVEN"
    
    # Emergency switch (fails closed by default until operator confirms setup)
    emergency_stop: bool = True
    emergency_stop_reason: Optional[str] = "Default startup safety stop active"
    
    # Sub-configurations
    risk: RiskConfig = Field(default_factory=RiskConfig)
    contract: XAUUSDContractSpecs = Field(default_factory=XAUUSDContractSpecs)
    mt5: MT5Config = Field(default_factory=MT5Config)
    ai: AIConfig = Field(default_factory=AIConfig)
    orderflow: OrderFlowConfig = Field(default_factory=OrderFlowConfig)
    
    # Storage
    db_path: str = "data/xauusd_trader.db"
    
    # API & Dashboard Server
    api_host: str = "127.0.0.1"
    api_port: int = 8000

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        env_nested_delimiter="__",
        extra="ignore"
    )


settings = Settings()
