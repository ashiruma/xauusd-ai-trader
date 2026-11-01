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
  const body = await req.json().catch(() => null);
  if (!body || typeof body.mode !== 'string') {
    return NextResponse.json({ success: false, error: 'A trading mode is required.' }, { status: 400 });
  }
  if (body.mode.toUpperCase() === 'LIVE' && !RELEASE_POLICY.tradingEnabled) {
    return NextResponse.json(
      { success: false, error: 'Live trading is not available in the current release.' },
      { status: 503 }
    );
  }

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
