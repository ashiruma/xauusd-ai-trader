import { NextRequest, NextResponse } from 'next/server';
import { updateActiveTunnelUrl, getTradingApiBase } from '@/lib/tradingApi';
import { recordVpsHeartbeat } from '@/lib/bridge-state';
import { verifyAdminOrInternalAuth } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const ALLOWED_GATEWAY_REGEX =
  /^https:\/\/(api\.velarion\.co\.ke|[a-z0-9-]{4,80}\.trycloudflare\.com)$/i;

function resolveBridgeInternalApiKey(): string | undefined {
  const isProdOrLive =
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL_ENV === 'production' ||
    process.env.VELARION_ENV === 'production' ||
    String(process.env.TRADING_MODE || '').toUpperCase() === 'LIVE';
  const raw = isProdOrLive
    ? (process.env.VELARION_INTERNAL_API_KEY || process.env.TRADING_API_KEY)
    : (process.env.VELARION_INTERNAL_API_KEY || process.env.TRADING_API_KEY || process.env.ADMIN_MASTER_SECRET);
  return raw?.trim() || undefined;
}

export async function POST(req: NextRequest) {
  try {
    // Authenticate caller BEFORE touching or probing any candidate tunnel URL
    const authorized = await verifyAdminOrInternalAuth(req);
    if (!authorized) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Administrator or internal key required.' },
        { status: 401 },
      );
    }

    const body = await req.json().catch(() => ({}));
    const { tunnelUrl } = body as { tunnelUrl?: unknown };

    if (!tunnelUrl || typeof tunnelUrl !== 'string' || !tunnelUrl.startsWith('https://')) {
      return NextResponse.json(
        { success: false, error: 'A valid HTTPS tunnel URL is required.' },
        { status: 400 },
      );
    }

    const cleanUrl = tunnelUrl.trim().replace(/\/$/, '');
    if (!ALLOWED_GATEWAY_REGEX.test(cleanUrl)) {
      return NextResponse.json(
        { success: false, error: 'Tunnel URL must match api.velarion.co.ke or *.trycloudflare.com' },
        { status: 400 },
      );
    }

    const parsed = new URL(cleanUrl);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return NextResponse.json({ success: false, error: 'Invalid tunnel URL format.' }, { status: 400 });
    }

    let verifiedLiveStatus: Record<string, any> | null = null;
    try {
      const pingHeaders: Record<string, string> = {};
      const internalKey = resolveBridgeInternalApiKey();
      if (internalKey) pingHeaders['x-velarion-key'] = internalKey;
      const pingRes = await fetch(`${cleanUrl}/api/live/status`, {
        cache: 'no-store',
        redirect: 'error',
        headers: pingHeaders,
        signal: AbortSignal.timeout(4000),
      });
      if (pingRes.ok) {
        verifiedLiveStatus = await pingRes.json().catch(() => null);
      } else {
        const statusPing = await fetch(`${cleanUrl}/api/status`, {
          cache: 'no-store',
          redirect: 'error',
          headers: pingHeaders,
          signal: AbortSignal.timeout(4000),
        });
        if (statusPing.ok) {
          const sData = await statusPing.json().catch(() => null);
          if (sData && sData.app_name === 'XAUUSD Quantitative Trading System') {
            verifiedLiveStatus = {
              mt5_connected: Boolean(sData.broker_connected),
              account: sData.account,
              trading_mode: sData.trading_mode || 'LIVE',
            };
          }
        }
      }
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: 'Could not reach gateway target. Ensure Caddy or cloudflared is running on VPS.',
        },
        { status: 502 },
      );
    }

    if (!verifiedLiveStatus) {
      return NextResponse.json(
        {
          success: false,
          error: 'Gateway health verification failed at target.',
        },
        { status: 502 },
      );
    }

    updateActiveTunnelUrl(cleanUrl);
    recordVpsHeartbeat({
      mt5_connected: Boolean(verifiedLiveStatus.mt5_connected),
      active_account: verifiedLiveStatus.account?.login ? String(verifiedLiveStatus.account.login) : undefined,
      server: verifiedLiveStatus.account?.server || undefined,
      trading_mode: verifiedLiveStatus.trading_mode || 'LIVE',
      tunnel_url: cleanUrl,
    });

    return NextResponse.json({
      success: true,
      message: 'Bridge connected successfully to VPS engine.',
      activeUrl: cleanUrl,
    });
  } catch {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const authorized = await verifyAdminOrInternalAuth(req);
  if (!authorized) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized: Administrator access required.' },
      { status: 403 },
    );
  }

  return NextResponse.json({
    activeUrl: getTradingApiBase(req),
  });
}
