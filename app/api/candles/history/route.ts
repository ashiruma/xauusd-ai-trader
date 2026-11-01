import { NextRequest, NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;
  const timeframe = searchParams.get('timeframe') || 'M15';
  const count = searchParams.get('count') || '300';
  const apiBase = getTradingApiBase(req);

  if (!apiBase) {
    return NextResponse.json({
      symbol: 'XAUUSD.m',
      timeframe,
      candles: [],
      count: 0,
      status: 'DISCONNECTED',
    });
  }

  try {
    const res = await fetch(
      `${apiBase}/api/candles/history?timeframe=${encodeURIComponent(timeframe)}&count=${encodeURIComponent(count)}`,
      {
        cache: 'no-store',
        headers: getTradingApiHeaders(),
      }
    );

    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(data);
    }
  } catch {
    // Backend unreachable
  }

  return NextResponse.json({
    symbol: 'XAUUSD.m',
    timeframe,
    candles: [],
    count: 0,
    status: 'DISCONNECTED',
  });
}
