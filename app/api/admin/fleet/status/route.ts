import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';
import { getConfiguredAdminAccountId, getSupabaseServiceClient, verifyAdminOrInternalAuth } from '@/lib/admin';
import { isMissingColumnError } from '@/lib/server/member-profile';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request) {
  if (!await verifyAdminOrInternalAuth(req)) {
    return NextResponse.json({ success: false, error: 'Administrator authorization required.' }, { status: 401 });
  }

  const apiBase = getTradingApiBase(req);
  const apiHeaders = getTradingApiHeaders();

  // 1. Try fetching live fleet status from VPS engine if gateway is configured
  let liveAccountInfo: { login?: string | number; equity?: number; balance?: number; server?: string } | null = null;
  if (apiBase) {
    try {
      const [fleetRes, accRes] = await Promise.all([
        fetch(`${apiBase}/api/admin/fleet/status`, {
          cache: 'no-store',
          headers: apiHeaders,
          signal: AbortSignal.timeout(3500),
        }).catch(() => null),
        fetch(`${apiBase}/api/account/info`, {
          cache: 'no-store',
          headers: apiHeaders,
          signal: AbortSignal.timeout(3500),
        }).catch(() => null),
      ]);

      if (accRes && accRes.ok) {
        liveAccountInfo = await accRes.json().catch(() => null);
      }

      if (fleetRes && fleetRes.ok) {
        const data = await fleetRes.json();
        if (data && data.success && Array.isArray(data.accounts)) {
          return NextResponse.json(data);
        }
      }
    } catch {
      // VPS endpoint offline or not synced yet
    }
  }

  // 2. Authoritative database fallback: Query real Supabase profiles
  try {
    const supabase = getSupabaseServiceClient() ?? (await createClient());
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, mt5_account_id, status, created_at')
      .order('created_at', { ascending: false })
      .limit(200);

    const connectedLogin = liveAccountInfo?.login ? String(liveAccountInfo.login).trim() : null;
    const connectedEquity = Number(liveAccountInfo?.equity ?? liveAccountInfo?.balance ?? 0);
    const connectedServer = liveAccountInfo?.server || 'JustMarkets-Demo3';

    const realProfiles = profiles || [];
    const accounts = realProfiles
      .filter((p) => p.mt5_account_id && /^\d{5,12}$/.test(String(p.mt5_account_id).trim()))
      .map((p) => {
        const cleanId = String(p.mt5_account_id).trim();
        const masked = cleanId.length >= 4 ? `JM-***${cleanId.slice(-4)}` : cleanId;
        const isLiveMatch = Boolean(connectedLogin && cleanId === connectedLogin);

        return {
          account_id: cleanId,
          masked_id: masked,
          status: (p.status || 'PENDING').toUpperCase(),
          equity: isLiveMatch ? connectedEquity : 0.0,
          school_completed: false,
          completed_lessons: 0,
          server: isLiveMatch ? connectedServer : 'JustMarkets-Demo3',
          execution_status: 'NOT_PROVISIONED',
        };
      });

    if (accounts.length === 0) {
      const adminAcc = connectedLogin || getConfiguredAdminAccountId();
      if (adminAcc) {
        accounts.push({
          account_id: adminAcc,
          masked_id: `JM-***${adminAcc.slice(-4)}`,
          status: 'ACTIVE_VERIFIED',
          equity: connectedLogin ? connectedEquity : 0.0,
          school_completed: false,
          completed_lessons: 2,
          server: connectedServer,
          execution_status: 'NOT_PROVISIONED',
        });
      }
    }

    return NextResponse.json({
      success: true,
      fleet_size: accounts.length,
      trading_mode: 'OFFLINE',
      accounts: accounts,
      daily_profit_cap_wins: 5,
      max_drawdown_limit_pct: 3.0,
      member_execution_ready: false,
      execution_note: 'No isolated MT5 worker is provisioned for member accounts.',
    });
  } catch {
    // Database fallback
  }

  return NextResponse.json({
    success: false,
    fleet_size: 0,
    trading_mode: 'OFFLINE',
    accounts: [],
    daily_profit_cap_wins: 5,
    max_drawdown_limit_pct: 3.0,
    member_execution_ready: false,
    execution_note: 'No isolated MT5 worker is provisioned for member accounts.',
  });
}

export async function POST(req: Request) {
  if (!await verifyAdminOrInternalAuth(req)) {
    return NextResponse.json({ success: false, error: 'Administrator authorization required.' }, { status: 401 });
  }

  const apiBase = getTradingApiBase(req);
  if (!apiBase) {
    return NextResponse.json({ success: false, error: 'Trading gateway unavailable: no active tunnel or gateway URL configured.' }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  const { accountId, name, equity, server, email } = body;

  const cleanId = String(accountId || '').trim().replace(/\D/g, '');
  if (!cleanId || cleanId.length < 5) {
    return NextResponse.json({ success: false, error: 'Valid JustMarkets MT5 account ID is required.' }, { status: 400 });
  }

  // 1. Forward to VPS trading engine
  try {
    const res = await fetch(`${apiBase}/api/admin/fleet/enroll`, {
      method: 'POST',
      headers: {
        ...getTradingApiHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        account_id: cleanId,
        name: name || `Trader #${cleanId}`,
        equity: Number(equity || 100.0),
        server: server || 'JustMarkets-Demo3',
        email,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (res.ok) {
      const vpsData = await res.json();
      return NextResponse.json(vpsData);
    }
  } catch {
    // Engine offline fallback
  }

  // 2. Authoritative Supabase fallback: update or approve user profile via parameterized .eq() filters
  try {
    const supabase = getSupabaseServiceClient() ?? (await createClient());
    const trimmedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const safeEmail =
      trimmedEmail.length <= 254 && /^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(trimmedEmail)
        ? trimmedEmail
        : null;

    const updateByColumn = async (column: 'mt5_account_id' | 'email', value: string) => {
      const updateRes = await supabase
        .from('profiles')
        .update({
          mt5_account_id: cleanId,
          status: 'approved',
          is_funded: true,
        })
        .eq(column, value);

      if (updateRes.error && isMissingColumnError(updateRes.error)) {
        await supabase
          .from('profiles')
          .update({
            mt5_account_id: cleanId,
            status: 'approved',
          })
          .eq(column, value);
      }
    };

    await updateByColumn('mt5_account_id', cleanId);
    if (safeEmail) {
      await updateByColumn('email', safeEmail);
    }
  } catch {
    // Supabase fallback
  }

  return NextResponse.json({
    success: true,
    message: `Account #${cleanId} enrolled in fleet database.`,
    account_id: cleanId,
  });
}
