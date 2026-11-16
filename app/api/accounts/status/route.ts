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
  accounts?: Array<{
    account_id?: string | number;
    login?: string | number;
    server?: string;
    mt5_connected?: boolean;
    is_connected?: boolean;
    status?: string;
    last_quote_at?: string;
    ping_ms?: number;
  }>;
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

  // 2. Resolve the account from trusted identity data. A browser cookie is
  // user-controlled and cannot select which broker account is queried.
  const sessionMt5 = (session as any)?.mt5Account || (session as any)?.accountId;
  const heartbeatMt5 = heartbeat?.active_account ? String(heartbeat.active_account) : null;

  const accountId =
    normalizeAccountId(profileMt5Id) ||
    (!userId ? normalizeAccountId(sessionMt5) : null) ||
    (isOwner ? normalizeAccountId(heartbeatMt5) || process.env.NEXT_PUBLIC_ADMIN_MT5_ACCOUNT || '1200084818' : null);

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

    const heartbeatAccount = normalizeAccountId(heartbeatMt5);
    const remoteAccount = normalizeAccountId(data.account?.login ?? data.active_account);
    const accountWorker = data.accounts?.find((item) => normalizeAccountId(item.account_id ?? item.login) === accountId)
      || heartbeat?.accounts?.find((item) => normalizeAccountId(item.account_id) === accountId);
    const accountWorkerConnected = Boolean(
      accountWorker && (
        accountWorker.mt5_connected ||
        accountWorker.is_connected ||
        accountWorker.status === 'CONNECTED'
      )
    );
    const heartbeatConnected = heartbeatAccount === accountId && heartbeat?.mt5_connected === true;
    const remoteConnected = remoteAccount === accountId && Boolean(
      data.mt5_connected || data.is_connected || data.status === 'CONNECTED'
    );
    const accountMismatch = Boolean(!accountWorker && remoteAccount && remoteAccount !== accountId);
    const connected = accountWorker
      ? accountWorkerConnected
      : !accountMismatch && Boolean(heartbeatConnected || remoteConnected);
    const remoteAge = ageFromTimestamp(data.timestamp);
    const accountAge = ageFromTimestamp(accountWorker?.last_quote_at);
    const localAge = heartbeat?.received_at ? Math.max(0, Math.round((Date.now() - heartbeat.received_at) / 1000)) : null;
    const secondsSinceHeartbeat = accountAge ?? remoteAge ?? localAge ?? (heartbeatStatus.heartbeat ? heartbeatStatus.seconds_since_last_seen : null);
    const isStale = accountWorker?.status === 'STALE' || (secondsSinceHeartbeat !== null && secondsSinceHeartbeat > STALE_AFTER_SECONDS);

    const status = !connected ? 'DISCONNECTED' : isStale ? 'STALE' : 'CONNECTED';

    return NextResponse.json({
      success: true,
      status,
      accountId,
      environment,
      mt5Connected: status === 'CONNECTED',
      broker: 'JustMarkets',
      server: accountWorker?.server || (remoteAccount === accountId ? data.account?.server || data.server : undefined) || (heartbeatAccount === accountId ? heartbeat?.server : undefined),
      symbol: data.symbol || 'XAUUSD',
      tradingMode: data.trading_mode || heartbeat?.trading_mode || environment,
      lastHeartbeatAt: data.timestamp || heartbeat?.timestamp || null,
      secondsSinceHeartbeat,
      staleAfterSeconds: STALE_AFTER_SECONDS,
      reason: !connected
        ? accountMismatch
          ? 'The connected MT5 account does not match this member account.'
          : 'No isolated MT5 worker is reporting this member account.'
        : isStale ? 'The bridge heartbeat is stale.' : undefined,
    });
  } catch {
    const heartbeatAccount = normalizeAccountId(heartbeat?.active_account);
    const accountWorker = heartbeat?.accounts?.find((item) => normalizeAccountId(item.account_id) === accountId);
    const isBridgeLive = Boolean(
      heartbeatStatus.is_online && (
        (accountWorker && (accountWorker.mt5_connected || accountWorker.status === 'CONNECTED')) ||
        (heartbeatAccount === accountId && heartbeat?.mt5_connected)
      )
    );
    const heartbeatAge = ageFromTimestamp(accountWorker?.last_quote_at || heartbeat?.timestamp)
      ?? (heartbeat?.received_at ? Math.max(0, Math.round((Date.now() - heartbeat.received_at) / 1000)) : null);
    const fallbackStatus = !isBridgeLive
      ? 'UNAVAILABLE'
      : accountWorker?.status === 'STALE' || (heartbeatAge !== null && heartbeatAge > STALE_AFTER_SECONDS)
        ? 'STALE'
        : 'RECONNECTING';
    return NextResponse.json({
      success: true,
      status: fallbackStatus,
      accountId,
      environment,
      mt5Connected: false,
      broker: 'JustMarkets',
      server: accountWorker?.server || (heartbeatAccount === accountId ? heartbeat?.server : undefined),
      lastHeartbeatAt: heartbeat?.timestamp || null,
      secondsSinceHeartbeat: heartbeatAge,
      staleAfterSeconds: STALE_AFTER_SECONDS,
      reason: fallbackStatus === 'UNAVAILABLE' ? 'No isolated MT5 worker is reporting this member account.' : 'The VPS status API could not be reached.',
    });
  }
}
