import { NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';
import { canViewMasterBrokerAccount, resolveBrokerTelemetryAccess } from '@/lib/server/tenant-guard';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request) {
  const access = await resolveBrokerTelemetryAccess(req);
  if (!access.authenticated) {
    return NextResponse.json({ error: 'Unauthorized', positions: [], count: 0 }, { status: 401 });
  }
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
    const headers = getTradingApiHeaders();
    const [posRes, statusRes] = await Promise.all([
      fetch(`${apiBase}/api/positions`, {
        cache: 'no-store',
        headers,
        signal: AbortSignal.timeout(4000),
      }).catch(() => null),
      fetch(`${apiBase}/api/status`, {
        cache: 'no-store',
        headers,
        signal: AbortSignal.timeout(4000),
      }).catch(() => null),
    ]);

    const statusData = statusRes && statusRes.ok ? await statusRes.json().catch(() => null) : null;
    const connectedLogin = statusData?.account?.login ?? statusData?.active_account ?? null;

    if (!canViewMasterBrokerAccount(access, connectedLogin)) {
      return NextResponse.json({
        count: 0,
        positions: [],
        is_connected: false,
        status: 'NO_ISOLATED_WORKER',
        message: 'No isolated MT5 worker is reporting this member account.',
      });
    }

    if (posRes && posRes.ok) {
      const data = await posRes.json();
      return NextResponse.json(data);
    }

    if (statusData) {
      const rawPositions = Array.isArray(statusData?.open_positions) ? statusData.open_positions : [];
      const connected = Boolean(statusData?.broker_connected);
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
