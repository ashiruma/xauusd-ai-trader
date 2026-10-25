import { NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const apiBase = getTradingApiBase();

  try {
    const res = await fetch(`${apiBase}/api/live/status`, {
      cache: 'no-store',
      headers: getTradingApiHeaders(),
    });

    if (res.ok) {
      const data = await res.json();
      return NextResponse.json({
        ...data,
        is_connected: Boolean(data.mt5_connected || data.is_connected),
      });
    }

    // Fallback: check /api/status if /api/live/status is unavailable
    const fallbackRes = await fetch(`${apiBase}/api/status`, {
      cache: 'no-store',
      headers: getTradingApiHeaders(),
    });

    if (fallbackRes.ok) {
      const fbData = await fallbackRes.json();
      return NextResponse.json({
        running: true,
        trading_mode: 'LIVE',
        mt5_connected: Boolean(fbData.is_connected || fbData.mt5_connected),
        is_connected: Boolean(fbData.is_connected || fbData.mt5_connected),
        status: fbData.is_connected ? 'CONNECTED' : 'ONLINE_IDLE',
        symbol: fbData.symbol || 'XAUUSD.m',
      });
    }
  } catch {
    // Gateway bridge unreachable
  }

  return NextResponse.json({
    running: false,
    trading_mode: 'LIVE',
    mt5_connected: false,
    is_connected: false,
    status: 'DISCONNECTED',
    message: 'MT5 gateway bridge offline. Live execution data unavailable.',
  });
}
