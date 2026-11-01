import { NextRequest, NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';
import { verifyAdminOrInternalAuth } from '@/lib/admin';
import { RELEASE_POLICY } from '@/lib/release-policy';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  const isAuthorized = await verifyAdminOrInternalAuth(req);
  if (!isAuthorized) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Admin or internal authorization required.' }, { status: 401 });
  }

  const apiBase = getTradingApiBase(req);
  if (!apiBase) {
    return NextResponse.json(
      { success: false, error: 'Trading gateway unavailable: no active tunnel or gateway URL configured.' },
      { status: 503 }
    );
  }
  const body = await req.json().catch(() => ({}));
  const action = body.action === 'stop' ? 'stop' : 'start';
  if (action === 'start' && !RELEASE_POLICY.tradingEnabled) {
    return NextResponse.json(
      { success: false, error: 'Trading is not available in the current release.' },
      { status: 503 }
    );
  }

  try {
    const res = await fetch(`${apiBase}/api/live/${action}`, {
      method: 'POST',
      headers: {
        ...getTradingApiHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(data);
    }
    return NextResponse.json(
      { success: false, error: `Failed to ${action} live trading` },
      { status: res.status }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Broker connection offline' },
      { status: 503 }
    );
  }
}
