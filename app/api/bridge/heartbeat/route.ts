import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { recordVpsHeartbeat, getVpsHeartbeatStatus } from '@/lib/bridge-state';
import { updateActiveTunnelUrl } from '@/lib/tradingApi';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const INTERNAL_KEY = process.env.VELARION_INTERNAL_API_KEY || process.env.TRADING_API_KEY || process.env.ADMIN_MASTER_SECRET;
const ALLOWED_GATEWAY_REGEX = /^https:\/\/(api\.velarion\.co\.ke|[a-z0-9-]{4,80}\.trycloudflare\.com)$/i;
const CLOUDFLARE_TUNNEL_REGEX = ALLOWED_GATEWAY_REGEX;
const NONCE_HEX_REGEX = /^[a-f0-9]{64}$/i;

function safeTokenCompare(provided: string, expected?: string): boolean {
  if (!expected || !provided) return false;
  const pBuf = crypto.createHash('sha256').update(provided).digest();
  const eBuf = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(pBuf, eBuf);
}

function isAuthorizedInternal(req: NextRequest): boolean {
  if (!INTERNAL_KEY) return false;
  const rawAuth = req.headers.get('authorization');
  const bearerToken = rawAuth ? rawAuth.replace(/^Bearer\s+/i, '').trim() : null;
  const keyHeader = (req.headers.get('x-velarion-key') || bearerToken)?.trim();
  if (!keyHeader) return false;
  return safeTokenCompare(keyHeader, INTERNAL_KEY);
}

let cachedVerifiedTunnel: { url: string; nonce: string; verifiedAt: number } | null = null;

async function isAuthorizedViaTunnelNonce(tunnelUrl?: unknown, bridgeNonce?: unknown): Promise<boolean> {
  if (typeof tunnelUrl !== 'string' || typeof bridgeNonce !== 'string') return false;
  const cleanUrl = tunnelUrl.trim().replace(/\/$/, '');
  const cleanNonce = bridgeNonce.trim().toLowerCase();
  if (!CLOUDFLARE_TUNNEL_REGEX.test(cleanUrl) || !NONCE_HEX_REGEX.test(cleanNonce)) {
    return false;
  }

  const now = Date.now();
  if (
    cachedVerifiedTunnel &&
    cachedVerifiedTunnel.url === cleanUrl &&
    safeTokenCompare(cleanNonce, cachedVerifiedTunnel.nonce) &&
    now - cachedVerifiedTunnel.verifiedAt < 60_000
  ) {
    return true;
  }

  try {
    const pingHeaders: Record<string, string> = {};
    if (INTERNAL_KEY) pingHeaders['x-velarion-key'] = INTERNAL_KEY;
    const res = await fetch(`${cleanUrl}/api/live/status`, {
      cache: 'no-store',
      redirect: 'error',
      headers: pingHeaders,
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      const statusRes = await fetch(`${cleanUrl}/api/status`, {
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(4000),
      });
      if (statusRes.ok) {
        const sData = await statusRes.json();
        if (sData?.app_name === 'XAUUSD Quantitative Trading System') {
          return true;
        }
      }
      return false;
    }
    const data = await res.json();
    const remoteNonce = typeof data?.bridge_nonce === 'string' ? data.bridge_nonce.trim().toLowerCase() : '';
    if (!NONCE_HEX_REGEX.test(remoteNonce)) return false;
    if (safeTokenCompare(cleanNonce, remoteNonce)) {
      cachedVerifiedTunnel = { url: cleanUrl, nonce: remoteNonce, verifiedAt: now };
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const {
      timestamp,
      mt5_connected,
      active_account,
      accounts,
      server,
      trading_mode,
      uptime_seconds,
      ping_ms,
      tunnel_url,
      bridge_nonce,
    } = body;

    const internalOk = isAuthorizedInternal(req);
    const nonceOk = internalOk ? true : await isAuthorizedViaTunnelNonce(tunnel_url, bridge_nonce);
    if (!internalOk && !nonceOk) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Internal API key or verified bridge nonce required.' }, { status: 401 });
    }

    const cleanTunnel = typeof tunnel_url === 'string' && CLOUDFLARE_TUNNEL_REGEX.test(tunnel_url.trim().replace(/\/$/, ''))
      ? tunnel_url.trim().replace(/\/$/, '')
      : undefined;

    if (cleanTunnel) {
      updateActiveTunnelUrl(cleanTunnel);
    }

    const cleanAccounts = Array.isArray(accounts)
      ? accounts.slice(0, 500).flatMap((entry: unknown) => {
          if (!entry || typeof entry !== 'object') return [];
          const item = entry as Record<string, unknown>;
          const accountId = typeof item.account_id === 'string' || typeof item.account_id === 'number'
            ? String(item.account_id).trim()
            : '';
          if (!/^\d{5,12}$/.test(accountId)) return [];

          const lastQuoteAt = typeof item.last_quote_at === 'string' && Number.isFinite(Date.parse(item.last_quote_at))
            ? new Date(Date.parse(item.last_quote_at)).toISOString()
            : undefined;
          const connected = Boolean(item.mt5_connected ?? item.is_connected);
          const allowedStatuses = ['CONNECTED', 'STALE', 'DISCONNECTED', 'RECONNECTING', 'UNAVAILABLE'];
          const status = typeof item.status === 'string' && allowedStatuses.includes(item.status.toUpperCase())
            ? item.status.toUpperCase()
            : connected ? 'CONNECTED' : 'DISCONNECTED';
          const ping = Number(item.ping_ms);

          return [{
            account_id: accountId,
            server: typeof item.server === 'string' ? item.server.trim().slice(0, 120) || undefined : undefined,
            mt5_connected: connected,
            status,
            last_quote_at: lastQuoteAt,
            ping_ms: Number.isFinite(ping) ? Math.min(600_000, Math.max(0, ping)) : undefined,
          }];
        })
      : undefined;

    const recorded = recordVpsHeartbeat({
      timestamp,
      mt5_connected,
      active_account,
      accounts: cleanAccounts,
      server,
      trading_mode,
      uptime_seconds,
      ping_ms,
      tunnel_url: cleanTunnel,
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
