"""
Broker server clock -> true UTC conversion.

MT5 brokers (JustMarkets included) stamp bars, ticks and deals in server
local time but expose them as if they were UTC epochs. JustMarkets servers
follow Europe/Athens rules: UTC+3 in summer (EEST), UTC+2 in winter (EET).
Converting per timestamp keeps history correct across DST changes, which a
single fixed offset cannot do.
"""

from datetime import datetime, timezone
import os
from typing import Optional

try:
    from zoneinfo import ZoneInfo
except ImportError:  # pragma: no cover
    ZoneInfo = None  # type: ignore

DEFAULT_BROKER_TZ = os.environ.get("BROKER_SERVER_TZ", "Europe/Athens")


def _zone(tz_name: Optional[str] = None):
    if ZoneInfo is None:
        return None
    try:
        return ZoneInfo(tz_name or DEFAULT_BROKER_TZ)
    except Exception:
        return None


def broker_offset_seconds(broker_epoch: float, tz_name: Optional[str] = None) -> Optional[int]:
    """UTC offset (seconds) the broker server applied when it stamped broker_epoch."""
    zone = _zone(tz_name)
    if zone is None:
        return None
    naive_local = datetime.fromtimestamp(float(broker_epoch), tz=timezone.utc).replace(tzinfo=None)
    off = naive_local.replace(tzinfo=zone).utcoffset()
    return int(off.total_seconds()) if off is not None else None


def broker_epoch_to_utc(broker_epoch: float, tz_name: Optional[str] = None) -> datetime:
    """Convert a broker-server epoch to an aware true-UTC datetime (DST aware)."""
    off = broker_offset_seconds(broker_epoch, tz_name) or 0
    return datetime.fromtimestamp(float(broker_epoch) - off, tz=timezone.utc)


def broker_naive_to_utc(dt: datetime, tz_name: Optional[str] = None) -> datetime:
    """Convert a broker-local wall-clock datetime (naive or mislabelled UTC) to true UTC."""
    naive = dt.replace(tzinfo=None)
    zone = _zone(tz_name)
    if zone is None:
        return naive.replace(tzinfo=timezone.utc)
    return naive.replace(tzinfo=zone).astimezone(timezone.utc)
