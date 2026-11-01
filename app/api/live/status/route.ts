import { NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request) {
  const apiBase = getTradingApiBase(req);

  if (!apiBase) {
    return NextResponse.json({
      running: false,
      trading_mode: 'PAPER',
      mt5_connected: false,
      is_connected: false,
      status: 'DISCONNECTED',
      message: 'Trading gateway unavailable: no active tunnel or gateway URL configured',
      apiBase: null,
    });
  }

  try {
    const res = await fetch(`${apiBase}/api/live/status`, {
      cache: 'no-store',
      headers: getTradingApiHeaders(),
      signal: AbortSignal.timeout(4000),
    });

    if (res.ok) {
      const data = await res.json();
      const isOnline = Boolean(
        data.is_connected ||
        data.mt5_connected ||
        data.broker_connected ||
        data.status === 'CONNECTED' ||
        data.trading_mode === 'LIVE' ||
        data.trading_mode === 'PAPER'
      );
      return NextResponse.json({
        ...data,
        is_connected: isOnline,
        mt5_connected: isOnline,
        status: isOnline ? 'CONNECTED' : 'DISCONNECTED',
      });
    }

    let fallbackError: string | null = null;
    let fallbackStatus: number | null = null;
    let fallbackBody: string | null = null;

    try {
      const fallbackRes = await fetch(`${apiBase}/api/status`, {
        cache: 'no-store',
        headers: getTradingApiHeaders(),
        signal: AbortSignal.timeout(4000),
      });
      fallbackStatus = fallbackRes.status;

      if (fallbackRes.ok) {
        const fbData = await fallbackRes.json();
        const isOnline = Boolean(fbData.broker_connected || fbData.is_connected || fbData.mt5_connected);
        return NextResponse.json({
          running: true,
          trading_mode: fbData.trading_mode || 'LIVE',
          mt5_connected: isOnline,
          is_connected: isOnline,
          status: isOnline ? 'CONNECTED' : 'DISCONNECTED',
          symbol: fbData.symbol || 'XAUUSD.m',
          account: fbData.account || {},
          algo_trading_allowed: Boolean(fbData.mt5_algo_trading_allowed),
          apiBase,
        });
      } else {
        fallbackBody = await fallbackRes.text().catch(() => '');
      }
    } catch (fbErr: any) {
      fallbackError = fbErr?.message || String(fbErr);
    }

    return NextResponse.json({
      running: false,
      trading_mode: 'LIVE',
      mt5_connected: false,
      is_connected: false,
      status: 'DISCONNECTED',
      message: `apiBase: ${apiBase} | liveStatus: ${res.status} | fbStatus: ${fallbackStatus} | fbErr: ${fallbackError} | fbBody: ${fallbackBody?.slice(0, 100)}`,
      apiBase,
    });
  } catch (err: any) {
    return NextResponse.json({
      running: false,
      trading_mode: 'LIVE',
      mt5_connected: false,
      is_connected: false,
      status: 'DISCONNECTED',
      message: `TopLevelErr: ${err?.message || String(err)} | apiBase: ${apiBase}`,
      apiBase,
    });
  }
}
