import { NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const apiBase = getTradingApiBase();

  try {
    const res = await fetch(`${apiBase}/api/admin/fleet/status`, {
      cache: 'no-store',
      headers: getTradingApiHeaders(),
    });

    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(data);
    }
  } catch {
    // Backend fallback
  }

  return NextResponse.json({
    success: false,
    fleet_size: 0,
    trading_mode: 'OFFLINE',
    accounts: [],
    daily_profit_cap_wins: 5,
    max_drawdown_limit_pct: 3.0,
  });
}
