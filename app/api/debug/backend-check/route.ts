import { NextRequest, NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';
import { verifyAdminOrInternalAuth } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  if (!(await verifyAdminOrInternalAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const apiBase = getTradingApiBase(req);

  if (!apiBase) {
    return NextResponse.json({
      isReachable: false,
      errorName: 'GatewayUnavailable',
      errorMessage: 'Trading gateway unavailable: no active tunnel or gateway URL configured',
      durationMs: 0,
    }, { status: 503 });
  }

  const headers = getTradingApiHeaders();
  const startTime = Date.now();

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    const res = await fetch(`${apiBase}/api/status`, {
      cache: 'no-store',
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const durationMs = Date.now() - startTime;
    let data: Record<string, unknown> | null = null;
    try {
      const parsed = await res.json();
      if (parsed && typeof parsed === 'object') {
        data = {
          app_name: (parsed as Record<string, unknown>).app_name ?? null,
          trading_mode: (parsed as Record<string, unknown>).trading_mode ?? null,
          running: (parsed as Record<string, unknown>).running ?? null,
        };
      }
    } catch {
      data = null;
    }

    return NextResponse.json({
      isReachable: res.ok,
      httpStatus: res.status,
      durationMs,
      data,
    });
  } catch {
    const durationMs = Date.now() - startTime;
    return NextResponse.json({
      isReachable: false,
      errorName: 'GatewayProbeFailed',
      errorMessage: 'Backend status probe failed',
      durationMs,
    }, { status: 502 });
  }
}
