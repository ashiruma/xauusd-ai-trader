import { NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';
import { canViewMasterBrokerAccount, resolveBrokerTelemetryAccess } from '@/lib/server/tenant-guard';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request) {
  const access = await resolveBrokerTelemetryAccess(req);
  if (!access.authenticated) {
    return NextResponse.json({ error: 'Unauthorized', trades: [], count: 0 }, { status: 401 });
  }
  const apiBase = getTradingApiBase(req);

  if (!apiBase) {
    return NextResponse.json({
      trades: [],
      count: 0,
      status: 'DISCONNECTED',
    });
  }

  try {
    const headers = getTradingApiHeaders();
    const statusRes = await fetch(`${apiBase}/api/status`, {
      cache: 'no-store',
      headers,
      signal: AbortSignal.timeout(4000),
    }).catch(() => null);
    const statusData = statusRes && statusRes.ok ? await statusRes.json().catch(() => null) : null;
    const connectedLogin = statusData?.account?.login ?? statusData?.active_account ?? null;

    if (!canViewMasterBrokerAccount(access, connectedLogin)) {
      return NextResponse.json({
        trades: [],
        count: 0,
        status: 'NO_ISOLATED_WORKER',
        message: 'No isolated MT5 worker is reporting this member account.',
      });
    }

    const res = await fetch(`${apiBase}/api/trades/history?days=90&limit=100`, {
      cache: 'no-store',
      headers,
    });

    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(data);
    }
  } catch {
    // Backend unreachable
  }

  return NextResponse.json({
    trades: [],
    count: 0,
    status: 'DISCONNECTED',
  });
}
