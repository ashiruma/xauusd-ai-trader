import { NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request) {
  const apiBase = getTradingApiBase(req);

  if (!apiBase) {
    return NextResponse.json({
      count: 0,
      positions: [],
      is_connected: false,
      status: 'MT5_DISCONNECTED',
    });
  }

  try {
    const res = await fetch(`${apiBase}/api/positions`, {
      cache: 'no-store',
      headers: getTradingApiHeaders(),
      signal: AbortSignal.timeout(4000),
    });

    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(data);
    }

    const statusRes = await fetch(`${apiBase}/api/status`, {
      cache: 'no-store',
      headers: getTradingApiHeaders(),
      signal: AbortSignal.timeout(4000),
    });
    if (statusRes.ok) {
      const sData = await statusRes.json();
      const rawPositions = Array.isArray(sData?.open_positions) ? sData.open_positions : [];
      const connected = Boolean(sData?.broker_connected);
      return NextResponse.json({
        count: rawPositions.length,
        positions: rawPositions,
        is_connected: connected,
        status: connected ? 'CONNECTED' : 'MT5_DISCONNECTED',
      });
    }
  } catch {
    // Backend unreachable
  }

  return NextResponse.json({
    count: 0,
    positions: [],
    is_connected: false,
    status: 'MT5_DISCONNECTED',
  });
}
