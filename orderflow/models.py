"""
Domain models for real-time CME COMEX GC Order Flow, EFP basis mapping,
Volume Profile, DOM persistence tracking, and aggressor absorption detection.
"""

from datetime import datetime
from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field


class FeedGranularity(str, Enum):
    L1_TOP_OF_BOOK = "L1_TOP_OF_BOOK"
    L2_DEPTH_AND_TRADES = "L2_DEPTH_AND_TRADES"


class AggressorSide(str, Enum):
    BUY = "BUY"
    SELL = "SELL"
    UNKNOWN = "UNKNOWN"


class OrderFlowTradePrint(BaseModel):
    timestamp: datetime
    symbol: str
    price: float
    size: int = Field(ge=1)
    aggressor_side: AggressorSide


class DomLevel(BaseModel):
    price: float
    size: int = Field(ge=0)
    side: str  # "BID" or "ASK"
    persistence_seconds: float = 0.0
    is_persistent_wall: bool = False


class DomSnapshot(BaseModel):
    timestamp: datetime
    symbol: str
    best_bid: float = 0.0
    best_ask: float = 0.0
    bids: List[DomLevel] = Field(default_factory=list)
    asks: List[DomLevel] = Field(default_factory=list)
    source: str = "NONE"


class VolumeProfileBin(BaseModel):
    price: float
    total_volume: int = 0
    buy_volume: int = 0
    sell_volume: int = 0
    delta: int = 0
    is_poc: bool = False
    is_hvn: bool = False
    is_lvn: bool = False
    in_value_area: bool = False


class VolumeProfileSnapshot(BaseModel):
    symbol: str
    tick_size: float = 0.10
    poc_price: Optional[float] = None
    vah_price: Optional[float] = None
    val_price: Optional[float] = None
    hvn_prices: List[float] = Field(default_factory=list)
    lvn_prices: List[float] = Field(default_factory=list)
    total_volume: int = 0
    cumulative_delta: int = 0
    bins: List[VolumeProfileBin] = Field(default_factory=list)


class AbsorptionEvent(BaseModel):
    timestamp: datetime
    symbol: str
    side: str  # "BULLISH_ABSORPTION" or "BEARISH_ABSORPTION"
    level_price: float
    spot_mapped_price: Optional[float] = None
    aggressive_volume: int
    resting_wall_size: int
    persistence_seconds: float
    net_advance_ticks: int
    reversal_ticks: int
    hvn_aligned: bool = False


class EfpBasisSnapshot(BaseModel):
    gc_price: Optional[float] = None
    spot_price: Optional[float] = None
    basis_offset: Optional[float] = None
    updated_at: Optional[datetime] = None
    is_valid: bool = False


class DataSourceClass(str, Enum):
    """
    Provenance of the order flow stream. Only CME_LIVE may influence live trading.
    CME_REPLAY (historical Databento capture) and PROXY_SANDBOX (public gold-token
    order book, not CME) exist strictly for verification and are never tradeable.
    """
    NONE = "NONE"
    CME_LIVE = "CME_LIVE"
    CME_REPLAY = "CME_REPLAY"
    PROXY_SANDBOX = "PROXY_SANDBOX"


class OrderFlowTelemetrySnapshot(BaseModel):
    provider: str = "none"
    connected: bool = False
    data_source_class: DataSourceClass = DataSourceClass.NONE
    tradeable: bool = False
    replay_progress_pct: Optional[float] = None
    data_clock: Optional[datetime] = None
    granularity: FeedGranularity = FeedGranularity.L1_TOP_OF_BOOK
    futures_symbol: str = "GC.n.0"
    last_update_age_ms: Optional[float] = None
    status_message: str = "No L2 orderflow provider configured"
    basis: EfpBasisSnapshot = Field(default_factory=EfpBasisSnapshot)
    volume_profile: Optional[VolumeProfileSnapshot] = None
    dom: Optional[DomSnapshot] = None
    recent_absorptions: List[AbsorptionEvent] = Field(default_factory=list)
    hvn_ready: bool = False
    dom_ready: bool = False
    absorption_ready: bool = False
