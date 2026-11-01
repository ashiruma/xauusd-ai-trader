import { NextRequest, NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;
  const customTarget = searchParams.get('target');
  const apiBase = customTarget && customTarget.startsWith('https://')
    ? customTarget.replace(/\/$/, '')
    : getTradingApiBase(req);

  if (!apiBase) {
    return NextResponse.json({
      configuredApiBase: null,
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
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }

    return NextResponse.json({
      configuredApiBase: apiBase,
      isReachable: true,
      httpStatus: res.status,
      durationMs,
      data,
    });
  } catch (err: any) {
    const durationMs = Date.now() - startTime;
    return NextResponse.json({
      configuredApiBase: apiBase,
      isReachable: false,
      errorName: err?.name || 'Error',
      errorMessage: err?.message || String(err),
      durationMs,
    });
  }
}
