import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { recordVpsHeartbeat, getVpsHeartbeatStatus } from '@/lib/bridge-state';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const INTERNAL_KEY = process.env.VELARION_INTERNAL_API_KEY || process.env.TRADING_API_KEY || process.env.ADMIN_MASTER_SECRET;

function isAuthorizedInternal(req: NextRequest): boolean {
  if (!INTERNAL_KEY) return false;
  const rawAuth = req.headers.get('authorization');
  const bearerToken = rawAuth ? rawAuth.replace(/^Bearer\s+/i, '').trim() : null;
  const keyHeader = (req.headers.get('x-velarion-key') || bearerToken)?.trim();
  if (!keyHeader) return false;

  const providedBuf = Buffer.from(keyHeader);
  const expectedBuf = Buffer.from(INTERNAL_KEY);
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export async function POST(req: NextRequest) {
  try {
    if (!isAuthorizedInternal(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Internal API key required.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const {
      timestamp,
      mt5_connected,
      active_account,
      server,
      trading_mode,
      uptime_seconds,
      ping_ms,
      tunnel_url,
    } = body;

    const recorded = recordVpsHeartbeat({
      timestamp,
      mt5_connected,
      active_account,
      server,
      trading_mode,
      uptime_seconds,
      ping_ms,
      tunnel_url,
    });

    return NextResponse.json({
      success: true,
      message: 'Heartbeat registered successfully.',
      status: recorded.status,
      received_at: recorded.received_at,
    });
  } catch (err: any) {
    return NextResponse.json({
      success: false,
      error: err?.message || 'Failed to record heartbeat',
    }, { status: 500 });
  }
}

export async function GET() {
  const currentStatus = getVpsHeartbeatStatus();
  return NextResponse.json({
    success: true,
    is_online: currentStatus.is_online,
    status: currentStatus.status,
    seconds_since_last_seen: currentStatus.seconds_since_last_seen,
    heartbeat: currentStatus.heartbeat,
  });
}
