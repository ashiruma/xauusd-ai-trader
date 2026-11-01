import { NextRequest, NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';
import { verifyAdminOrInternalAuth } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ ticket: string }> }
) {
  const isAuthorized = await verifyAdminOrInternalAuth(req);
  if (!isAuthorized) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Admin or internal authorization required.' }, { status: 401 });
  }

  const { ticket } = await params;
  const apiBase = getTradingApiBase(req);

  if (!apiBase) {
    return NextResponse.json(
      { success: false, error: 'Trading gateway unavailable: no active tunnel or gateway URL configured.' },
      { status: 503 }
    );
  }

  try {
    const res = await fetch(`${apiBase}/api/positions/close/${ticket}`, {
      method: 'POST',
      headers: getTradingApiHeaders(),
    });

    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(data);
    }
    return NextResponse.json(
      { success: false, error: 'Failed to close position on broker' },
      { status: res.status }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Broker connection offline' },
      { status: 503 }
    );
  }
}
