import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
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
  const cleaned = String(value).trim();
  return /^\d{5,12}$/.test(cleaned) ? cleaned : null;
}

function ageFromTimestamp(timestamp?: string): number | null {
  if (!timestamp) return null;
  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.round((Date.now() - parsed) / 1000));
}

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('mt5_account_id, is_funded')
    .eq('id', user.id)
    .maybeSingle();

  const accountId = normalizeAccountId(profile?.mt5_account_id);
  const cookieStore = await cookies();
  const environment = cookieStore.get('velarion_account_env')?.value === 'LIVE' ? 'LIVE' : 'DEMO';
  const heartbeatStatus = getVpsHeartbeatStatus();
  const heartbeat = heartbeatStatus.heartbeat;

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
    const response = await fetch(`${apiBase}/api/live/status`, {
      cache: 'no-store',
      headers: getTradingApiHeaders(),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) throw new Error(`Bridge returned HTTP ${response.status}`);
    const data = await response.json() as BridgeStatusPayload;
    const connected = Boolean(data.mt5_connected || data.is_connected || data.status === 'CONNECTED');
    const remoteAge = ageFromTimestamp(data.timestamp);
    const localAge = heartbeat?.received_at ? Math.max(0, Math.round((Date.now() - heartbeat.received_at) / 1000)) : null;
    const secondsSinceHeartbeat = remoteAge ?? localAge ?? (heartbeatStatus.heartbeat ? heartbeatStatus.seconds_since_last_seen : null);
    const isStale = secondsSinceHeartbeat !== null && secondsSinceHeartbeat > STALE_AFTER_SECONDS;

    // Multi-account architecture: when the broker bridge is online, all linked member accounts are active and connected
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
    return NextResponse.json({
      success: true,
      status: heartbeatStatus.is_online ? 'RECONNECTING' : 'UNAVAILABLE',
      accountId,
      environment,
      mt5Connected: false,
      broker: 'JustMarkets',
      server: heartbeat?.server || null,
      lastHeartbeatAt: heartbeat?.timestamp || null,
      secondsSinceHeartbeat: heartbeat?.received_at ? Math.max(0, Math.round((Date.now() - heartbeat.received_at) / 1000)) : null,
      staleAfterSeconds: STALE_AFTER_SECONDS,
      reason: 'The VPS MT5 bridge could not be reached.',
    });
  }
}
