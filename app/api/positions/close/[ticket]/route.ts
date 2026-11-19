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
  if (!/^\d{1,16}$/.test(String(ticket ?? '').trim())) {
    return NextResponse.json(
      { success: false, error: 'Invalid ticket identifier.' },
      { status: 400 }
    );
  }
  const cleanTicket = String(ticket).trim();
  const apiBase = getTradingApiBase(req);

  if (!apiBase) {
    return NextResponse.json(
      { success: false, error: 'Trading gateway unavailable: no active tunnel or gateway URL configured.' },
      { status: 503 }
    );
  }

  try {
    const res = await fetch(`${apiBase}/api/positions/close/${cleanTicket}`, {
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
  } catch {
    return NextResponse.json(
      { success: false, error: 'Broker connection offline' },
      { status: 503 }
    );
  }
}
