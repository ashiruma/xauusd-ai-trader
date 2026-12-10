import { NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';
import { canViewMasterBrokerAccount, resolveBrokerTelemetryAccess } from '@/lib/server/tenant-guard';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request) {
  const access = await resolveBrokerTelemetryAccess(req);
  if (!access.authenticated) {
    return NextResponse.json({ error: 'Unauthorized', is_connected: false, mt5_connected: false }, { status: 401 });
  }
  const apiBase = getTradingApiBase(req);

  if (!apiBase) {
    return NextResponse.json({
      running: false,
      trading_mode: 'PAPER',
      mt5_connected: false,
      is_connected: false,
      status: 'DISCONNECTED',
      message: 'Trading gateway unavailable',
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
      const connectedLogin = data.account?.login ?? data.active_account ?? null;
      if (!canViewMasterBrokerAccount(access, connectedLogin)) {
        return NextResponse.json({
          running: Boolean(data.running),
          trading_mode: data.trading_mode || 'PAPER',
          symbol: data.symbol || 'XAUUSD.m',
          mt5_connected: false,
          is_connected: false,
          status: 'NO_ISOLATED_WORKER',
          account: {},
          active_account: null,
          message: 'No isolated MT5 worker is reporting this member account.',
        });
      }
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

    try {
      const fallbackRes = await fetch(`${apiBase}/api/status`, {
        cache: 'no-store',
        headers: getTradingApiHeaders(),
        signal: AbortSignal.timeout(4000),
      });

      if (fallbackRes.ok) {
        const fbData = await fallbackRes.json();
        const connectedLogin = fbData.account?.login ?? fbData.active_account ?? null;
        if (!canViewMasterBrokerAccount(access, connectedLogin)) {
          return NextResponse.json({
            running: Boolean(fbData.running),
            trading_mode: fbData.trading_mode || 'PAPER',
            symbol: fbData.symbol || 'XAUUSD.m',
            mt5_connected: false,
            is_connected: false,
            status: 'NO_ISOLATED_WORKER',
            account: {},
            active_account: null,
            message: 'No isolated MT5 worker is reporting this member account.',
          });
        }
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
        });
      }
    } catch {
      // Fallback probe unavailable
    }

    return NextResponse.json({
      running: false,
      trading_mode: 'LIVE',
      mt5_connected: false,
      is_connected: false,
      status: 'DISCONNECTED',
      message: 'Trading gateway unreachable',
    });
  } catch {
    return NextResponse.json({
      running: false,
      trading_mode: 'LIVE',
      mt5_connected: false,
      is_connected: false,
      status: 'DISCONNECTED',
      message: 'Trading gateway offline',
    });
  }
}
