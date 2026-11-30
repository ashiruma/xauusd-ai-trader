import { NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';
import { verifyMemberOrAdminAuth } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request) {
  if (!(await verifyMemberOrAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const apiBase = getTradingApiBase(req);
  if (!apiBase) {
    return NextResponse.json({
      provider: 'none',
      connected: false,
      data_source_class: 'NONE',
      tradeable: false,
      replay_progress_pct: null,
      data_clock: null,
      granularity: 'L1_TOP_OF_BOOK',
      futures_symbol: 'GC.n.0',
      last_update_age_ms: null,
      status_message: 'Trading engine gateway unavailable',
      basis: { gc_price: null, spot_price: null, basis_offset: null, updated_at: null, is_valid: false },
      volume_profile: null,
      dom: null,
      recent_absorptions: [],
      hvn_ready: false,
      dom_ready: false,
      absorption_ready: false,
    });
  }

  try {
    const res = await fetch(`${apiBase}/api/orderflow/snapshot`, {
      cache: 'no-store',
      headers: getTradingApiHeaders(),
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(data);
    }
  } catch {
    // Backend orderflow snapshot unavailable
  }

  return NextResponse.json({
    provider: 'none',
    connected: false,
    data_source_class: 'NONE',
    tradeable: false,
    replay_progress_pct: null,
    data_clock: null,
    granularity: 'L1_TOP_OF_BOOK',
    futures_symbol: 'GC.n.0',
    last_update_age_ms: null,
    status_message: 'CME GC orderflow snapshot unavailable',
    basis: { gc_price: null, spot_price: null, basis_offset: null, updated_at: null, is_valid: false },
    volume_profile: null,
    dom: null,
    recent_absorptions: [],
    hvn_ready: false,
    dom_ready: false,
    absorption_ready: false,
  });
}
