import { NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request) {
  const apiBase = getTradingApiBase(req);

  if (!apiBase) {
    return NextResponse.json({
      trades: [],
      count: 0,
      status: 'DISCONNECTED',
    });
  }

  try {
    const res = await fetch(`${apiBase}/api/trades/history?days=90&limit=100`, {
      cache: 'no-store',
      headers: getTradingApiHeaders(),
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
