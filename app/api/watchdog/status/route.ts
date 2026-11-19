import { NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';
import { verifyAdminOrInternalAuth } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request) {
  if (!(await verifyAdminOrInternalAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized', status: 'UNAUTHORIZED', connected: false }, { status: 401 });
  }
  const apiBase = getTradingApiBase(req);

  if (!apiBase) {
    return NextResponse.json({
      status: 'DISCONNECTED',
      connected: false,
      reconnect_attempts: 0,
      last_reconciled_time: new Date().toISOString(),
      monitored_positions_count: 0,
      orphan_sltp_fixes: 0,
      reconciled_deals_count: 0,
    });
  }

  try {
    const res = await fetch(`${apiBase}/api/watchdog/status`, {
      cache: 'no-store',
      headers: getTradingApiHeaders(),
    });

    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(data);
    }
  } catch {
    // Upstream fallback
  }

  return NextResponse.json({
    status: 'DISCONNECTED',
    connected: false,
    reconnect_attempts: 0,
    last_reconciled_time: new Date().toISOString(),
    monitored_positions_count: 0,
    orphan_sltp_fixes: 0,
    reconciled_deals_count: 0,
  });
}
