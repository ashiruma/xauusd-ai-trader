import { NextRequest, NextResponse } from 'next/server';
import { recordVpsHeartbeat, getVpsHeartbeatStatus } from '@/lib/bridge-state';
import { updateActiveTunnelUrl } from '@/lib/tradingApi';
import { verifyAdminOrInternalAuth } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const CLOUDFLARE_TUNNEL_REGEX =
  /^https:\/\/(api\.velarion\.co\.ke|[a-z0-9-]{4,80}\.trycloudflare\.com)$/i;

export async function POST(req: NextRequest) {
  try {
    const authorized = await verifyAdminOrInternalAuth(req);
    if (!authorized) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Internal API key or admin session required.' },
        { status: 401 },
      );
    }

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
    } = body;

    const cleanTunnel =
      typeof tunnel_url === 'string' &&
      CLOUDFLARE_TUNNEL_REGEX.test(tunnel_url.trim().replace(/\/$/, ''))
        ? tunnel_url.trim().replace(/\/$/, '')
        : undefined;

    if (cleanTunnel) {
      updateActiveTunnelUrl(cleanTunnel);
    }

    const cleanAccounts = Array.isArray(accounts)
      ? accounts.slice(0, 500).flatMap((entry: unknown) => {
          if (!entry || typeof entry !== 'object') return [];
          const item = entry as Record<string, unknown>;
          const accountId =
            typeof item.account_id === 'string' || typeof item.account_id === 'number'
              ? String(item.account_id).trim()
              : '';
          if (!/^\d{5,12}$/.test(accountId)) return [];

          const lastQuoteAt =
            typeof item.last_quote_at === 'string' && Number.isFinite(Date.parse(item.last_quote_at))
              ? new Date(Date.parse(item.last_quote_at)).toISOString()
              : undefined;
          const connected = Boolean(item.mt5_connected ?? item.is_connected);
          const allowedStatuses = ['CONNECTED', 'STALE', 'DISCONNECTED', 'RECONNECTING', 'UNAVAILABLE'];
          const status =
            typeof item.status === 'string' && allowedStatuses.includes(item.status.toUpperCase())
              ? item.status.toUpperCase()
              : connected
                ? 'CONNECTED'
                : 'DISCONNECTED';
          const ping = Number(item.ping_ms);

          return [
            {
              account_id: accountId,
              server: typeof item.server === 'string' ? item.server.trim().slice(0, 120) || undefined : undefined,
              mt5_connected: connected,
              status,
              last_quote_at: lastQuoteAt,
              ping_ms: Number.isFinite(ping) ? Math.min(600_000, Math.max(0, ping)) : undefined,
            },
          ];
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
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to record heartbeat',
      },
      { status: 500 },
    );
  }
}

export async function GET(req: NextRequest) {
  const currentStatus = getVpsHeartbeatStatus();
  const isAdmin = await verifyAdminOrInternalAuth(req);

  if (isAdmin) {
    return NextResponse.json({
      success: true,
      is_online: currentStatus.is_online,
      status: currentStatus.status,
      seconds_since_last_seen: currentStatus.seconds_since_last_seen,
      heartbeat: currentStatus.heartbeat,
    });
  }

  return NextResponse.json({
    success: true,
    is_online: currentStatus.is_online,
    status: currentStatus.status,
    seconds_since_last_seen: currentStatus.seconds_since_last_seen,
    heartbeat: currentStatus.heartbeat
      ? {
          mt5_connected: currentStatus.heartbeat.mt5_connected,
          trading_mode: currentStatus.heartbeat.trading_mode,
          received_at: currentStatus.heartbeat.received_at,
        }
      : null,
  });
}
