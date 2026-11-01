import { NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request) {
  const apiBase = getTradingApiBase(req);

  if (!apiBase) {
    return NextResponse.json({
      signals: [],
      timestamp: Date.now(),
      status: 'NO_SIGNALS',
    });
  }

  try {
    const res = await fetch(`${apiBase}/api/signals/latest`, {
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
    signals: [],
    timestamp: Date.now(),
    status: 'NO_SIGNALS',
  });
}
