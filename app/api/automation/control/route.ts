import { NextRequest, NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  const apiBase = getTradingApiBase(req);
  const body = await req.json().catch(() => ({}));
  const action = body.action === 'stop' ? 'stop' : 'start';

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
