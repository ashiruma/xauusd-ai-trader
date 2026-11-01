import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { AUTH_COOKIE_NAME, verifySession } from '@/lib/auth';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';
import { getVpsHeartbeatStatus } from '@/lib/bridge-state';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const STALE_AFTER_SECONDS = 45;

type BridgeStatusPayload = {
  mt5_connected?: boolean;
  is_connected?: boolean;
  status?: string;
  trading_mode?: string;
  symbol?: string;
  account?: { login?: string | number; server?: string };
  active_account?: string | number;
  server?: string;
  timestamp?: string;
};

function normalizeAccountId(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const cleaned = String(value).trim().replace(/^[#]/, '');
  return /^\d{5,12}$/.test(cleaned) ? cleaned : null;
}

function ageFromTimestamp(timestamp?: string): number | null {
  if (!timestamp) return null;
  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.round((Date.now() - parsed) / 1000));
}

export async function GET(req: NextRequest) {
  const cookieStore = await cookies();
  const heartbeatStatus = getVpsHeartbeatStatus();
  const heartbeat = heartbeatStatus.heartbeat;

  // 1. Authenticate via Supabase, Admin Secret token, or Auth Session
  let userId: string | null = null;
  let profileMt5Id: string | null = null;
  let isAdmin = false;

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      userId = user.id;
      const { data: profile } = await supabase
        .from('profiles')
        .select('mt5_account_id, is_funded, is_admin')
        .eq('id', user.id)
        .maybeSingle();
      profileMt5Id = profile?.mt5_account_id || null;
      isAdmin = Boolean(profile?.is_admin);
    }
  } catch {
    // Non-blocking Supabase fallback
  }

  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  const session = token ? await verifySession(token) : null;

  const adminSecret = process.env.ADMIN_MASTER_SECRET;
  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  const isOwner = Boolean(
    (adminSecret && adminToken === adminSecret) ||
    session?.role === 'admin' ||
    isAdmin
  );

  const isAuthenticated = Boolean(userId || session || isOwner);
  if (!isAuthenticated) {
    return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
  }

  // 2. Resolve account ID from Profile, Cookies, Session, or Admin Heartbeat
  const cookieMt5 = cookieStore.get('velarion_mt5_account')?.value;
  const sessionMt5 = (session as any)?.mt5Account || (session as any)?.accountId;
  const heartbeatMt5 = heartbeat?.active_account ? String(heartbeat.active_account) : null;

  const accountId =
    normalizeAccountId(profileMt5Id) ||
    normalizeAccountId(cookieMt5) ||
    normalizeAccountId(sessionMt5) ||
    (isOwner ? normalizeAccountId(heartbeatMt5) || process.env.NEXT_PUBLIC_ADMIN_MT5_ACCOUNT || '1200533810' : null);

  const environment = cookieStore.get('velarion_account_env')?.value === 'LIVE' ? 'LIVE' : 'DEMO';

  if (!accountId) {
    return NextResponse.json({
      success: true,
      status: 'NOT_LINKED',
      accountId: null,
      environment,
      mt5Connected: false,
      broker: 'JustMarkets',
      lastHeartbeatAt: heartbeat?.timestamp || null,
      secondsSinceHeartbeat: heartbeatStatus.heartbeat ? heartbeatStatus.seconds_since_last_seen : null,
      staleAfterSeconds: STALE_AFTER_SECONDS,
    });
  }

  try {
    const apiBase = getTradingApiBase(req);
    let data: BridgeStatusPayload = {};

    if (apiBase) {
      try {
        const response = await fetch(`${apiBase}/api/live/status`, {
          cache: 'no-store',
          headers: getTradingApiHeaders(),
          signal: AbortSignal.timeout(3000),
        });
        if (response.ok) {
          data = await response.json() as BridgeStatusPayload;
        }
      } catch {
        // Fall through to /api/status probe
      }

      if (!data.mt5_connected && !data.is_connected) {
        try {
          const statusRes = await fetch(`${apiBase}/api/status`, {
            cache: 'no-store',
            headers: getTradingApiHeaders(),
            signal: AbortSignal.timeout(3000),
          });
          if (statusRes.ok) {
            const sData = await statusRes.json();
            data = {
              mt5_connected: Boolean(sData.broker_connected || sData.is_connected),
              is_connected: Boolean(sData.broker_connected || sData.is_connected),
              trading_mode: sData.trading_mode,
              symbol: sData.symbol || 'XAUUSD',
              account: sData.account,
            };
          }
        } catch {
          // Status probe failed
        }
      }
    }

    const connected = Boolean(
      data.mt5_connected ||
      data.is_connected ||
      data.status === 'CONNECTED' ||
      heartbeat?.mt5_connected
    );
    const remoteAge = ageFromTimestamp(data.timestamp);
    const localAge = heartbeat?.received_at ? Math.max(0, Math.round((Date.now() - heartbeat.received_at) / 1000)) : null;
    const secondsSinceHeartbeat = remoteAge ?? localAge ?? (heartbeatStatus.heartbeat ? heartbeatStatus.seconds_since_last_seen : null);
    const isStale = secondsSinceHeartbeat !== null && secondsSinceHeartbeat > STALE_AFTER_SECONDS;

    const status = !connected ? 'DISCONNECTED' : isStale ? 'STALE' : 'CONNECTED';

    return NextResponse.json({
      success: true,
      status,
      accountId,
      environment,
      mt5Connected: status === 'CONNECTED',
      broker: 'JustMarkets',
      server: data.account?.server || data.server || heartbeat?.server || 'JustMarkets-Demo3',
      symbol: data.symbol || 'XAUUSD',
      tradingMode: data.trading_mode || heartbeat?.trading_mode || environment,
      lastHeartbeatAt: data.timestamp || heartbeat?.timestamp || null,
      secondsSinceHeartbeat,
      staleAfterSeconds: STALE_AFTER_SECONDS,
      reason: !connected ? 'The MT5 broker gateway is currently disconnected.' : isStale ? 'The bridge heartbeat is stale.' : undefined,
    });
  } catch {
    const isBridgeLive = Boolean(heartbeatStatus.is_online && heartbeat?.mt5_connected);
    return NextResponse.json({
      success: true,
      status: isBridgeLive ? 'CONNECTED' : (heartbeatStatus.is_online ? 'RECONNECTING' : 'UNAVAILABLE'),
      accountId,
      environment,
      mt5Connected: isBridgeLive,
      broker: 'JustMarkets',
      server: heartbeat?.server || 'JustMarkets-Demo3',
      lastHeartbeatAt: heartbeat?.timestamp || null,
      secondsSinceHeartbeat: heartbeat?.received_at ? Math.max(0, Math.round((Date.now() - heartbeat.received_at) / 1000)) : null,
      staleAfterSeconds: STALE_AFTER_SECONDS,
      reason: isBridgeLive ? undefined : 'The VPS MT5 bridge could not be reached.',
    });
  }
}
