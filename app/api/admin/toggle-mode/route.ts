import { NextRequest, NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  const apiBase = getTradingApiBase();
  const body = await req.json().catch(() => ({ mode: 'LIVE' }));

  try {
    const res = await fetch(`${apiBase}/api/admin/toggle-mode`, {
      method: 'POST',
      headers: {
        ...getTradingApiHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Trading engine unreachable' },
      { status: 503 }
    );
  }
}
