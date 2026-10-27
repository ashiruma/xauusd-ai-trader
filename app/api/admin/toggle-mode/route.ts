import { NextRequest, NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  const apiBase = getTradingApiBase(req);
  const body = await req.json().catch(() => ({ mode: 'LIVE' }));

  try {
    const res = await fetch(`${apiBase}/api/admin/toggle-mode`, {
      method: 'POST',
      headers: {
        ...getTradingApiHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });

    if (res.status === 404 || res.status === 405) {
      return NextResponse.json({
        success: false,
        error: 'VPS server update required: An older Python process is still running on the VPS. On the VPS PowerShell: stop old python process, run "git pull", then restart uvicorn.',
      });
    }

    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: err?.message || 'Trading engine on VPS unreachable. Check Cloudflare tunnel and uvicorn on VPS.',
      },
      { status: 503 }
    );
  }
}
