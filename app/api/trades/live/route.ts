import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getServerSession } from '@/lib/auth';
import type { LivePosition, ExecutedTrade } from '@/lib/trade-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

let cachedSignalsPayload: { ts: number; apiBase: string; data: any } | null = null;
let signalsBackoffUntil = 0;
let snapshotUnsupportedUntil = 0;
const SIGNALS_CACHE_TTL_MS = 10_000;
const SIGNALS_CIRCUIT_OPEN_MS = 60_000;
const LIVE_SNAPSHOT_GRACE_MS = 60_000;

const lastLiveSnapshotByScope = new Map<string, { ts: number; payload: Record<string, any> }>();
const mergedTradesByAccount = new Map<string, { ts: number; byTicket: Map<number, ExecutedTrade> }>();

async function safeJson<T>(res: Response | null, fallback: T): Promise<T> {
  if (!res || !res.ok) return fallback;
  try {
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

async function fetchUpstreamTelemetry(apiBase: string, apiHeaders: Record<string, string>) {
  const nowMs = Date.now();

  if (nowMs >= snapshotUnsupportedUntil) {
    const snapRes = await fetch(`${apiBase}/api/terminal/snapshot?days=90&limit=500`, {
      cache: 'no-store',
      headers: apiHeaders,
      signal: AbortSignal.timeout(3500),
    }).catch(() => null);

    if (snapRes && snapRes.status === 404) {
      snapshotUnsupportedUntil = nowMs + 60_000;
    } else if (snapRes && snapRes.ok) {
      const snap = await safeJson<any>(snapRes, null);
      if (snap && typeof snap === 'object') {
        if (snap.signals) {
          cachedSignalsPayload = { ts: nowMs, apiBase, data: snap.signals };
        }
        return {
          quoteRes: snapRes,
          accRes: snapRes,
          statusRes: snapRes,
          quoteData: snap.quote ?? null,
          accData: snap.account ?? null,
          posData: snap.positions ?? null,
          journalData: Array.isArray(snap.journal) ? snap.journal : [],
          signalsData: snap.signals ?? null,
          orderflowData: snap.orderflow ?? null,
          statusData: snap.status ?? null,
        };
      }
    }
  }

  const canReuseSignals = Boolean(
    cachedSignalsPayload &&
    cachedSignalsPayload.apiBase === apiBase &&
    nowMs - cachedSignalsPayload.ts < SIGNALS_CACHE_TTL_MS
  );
  const skipSignalsForBackoff = nowMs < signalsBackoffUntil;

  const [quoteRes, accRes, posRes, journalRes, signalsRes, statusRes] = await Promise.all([
    fetch(`${apiBase}/api/market/quote`, { cache: 'no-store', headers: apiHeaders, signal: AbortSignal.timeout(4500) }).catch(() => null),
    fetch(`${apiBase}/api/account/info`, { cache: 'no-store', headers: apiHeaders, signal: AbortSignal.timeout(4500) }).catch(() => null),
    fetch(`${apiBase}/api/positions`, { cache: 'no-store', headers: apiHeaders, signal: AbortSignal.timeout(4500) }).catch(() => null),
    fetch(`${apiBase}/api/trades/history?days=90&limit=500`, { cache: 'no-store', headers: apiHeaders, signal: AbortSignal.timeout(4500) }).catch(() => null),
    canReuseSignals || skipSignalsForBackoff
      ? Promise.resolve(null)
      : fetch(`${apiBase}/api/signals/latest`, { cache: 'no-store', headers: apiHeaders, signal: AbortSignal.timeout(2000) }).catch(() => null),
    fetch(`${apiBase}/api/status`, { cache: 'no-store', headers: apiHeaders, signal: AbortSignal.timeout(4500) }).catch(() => null),
  ]);

  const [quoteData, accData, posData, journalData, freshSignalsData, statusData] = await Promise.all([
    safeJson<any>(quoteRes, null),
    safeJson<any>(accRes, null),
    safeJson<any>(posRes, null),
    safeJson<any[]>(journalRes, []),
    canReuseSignals || skipSignalsForBackoff ? Promise.resolve(null) : safeJson<any>(signalsRes, null),
    safeJson<any>(statusRes, null),
  ]);

  if (!canReuseSignals && !skipSignalsForBackoff) {
    if (freshSignalsData) {
      cachedSignalsPayload = { ts: nowMs, apiBase, data: freshSignalsData };
      signalsBackoffUntil = 0;
    } else if (!signalsRes || !signalsRes.ok) {
      signalsBackoffUntil = nowMs + SIGNALS_CIRCUIT_OPEN_MS;
    }
  }
  const signalsData = freshSignalsData ?? (cachedSignalsPayload?.apiBase === apiBase ? cachedSignalsPayload.data : null);

  return {
    quoteRes,
    accRes,
    statusRes,
    quoteData,
    accData,
    posData,
    journalData,
    signalsData,
    orderflowData: null,
    statusData,
  };
}

export async function GET(req: Request) {
  const cookieStore = await cookies();
  const session = await getServerSession();

  // 1. Check Supabase Auth (single roundtrip for user + profile)
  let hasSupabaseAuth = false;
  let supabaseUserId: string | null = null;
  let isStaffEmail = false;
  let profileIsAdmin = false;
  let profileMt5Account: string | null = null;
  try {
    const { createClient } = await import('@/lib/supabase/server');
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) {
      hasSupabaseAuth = true;
      supabaseUserId = data.user.id;
      const { getConfiguredAdminAccountId, hasAdminMasterCookie, isStaffAdmin } = await import('@/lib/admin');
      isStaffEmail = isStaffAdmin(data.user.email);
      const { data: profile } = await supabase
        .from('profiles')
        .select('is_admin, mt5_account_id')
        .eq('id', data.user.id)
        .maybeSingle();
      profileIsAdmin = Boolean(profile?.is_admin);
      const profId = profile?.mt5_account_id ? profile.mt5_account_id.replace(/^[#]/, '').trim() : null;
      profileMt5Account = (profId === 'UNLINKED') ? null : profId;
      void hasAdminMasterCookie;
      void getConfiguredAdminAccountId;
    }
  } catch {
    // Supabase fallback
  }

  const { getConfiguredAdminAccountId, hasAdminMasterCookie } = await import('@/lib/admin');
  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  const hasAdmin = Boolean(
    hasAdminMasterCookie(adminToken) ||
    session?.role === 'admin' ||
    isStaffEmail ||
    profileIsAdmin
  );

  // Server-side session verification: allow admin, Supabase authenticated user, or verified session
  if (!hasAdmin && !hasSupabaseAuth && (!session || !session.verified)) {
    return NextResponse.json(
      { error: 'Unauthorized. MT5 verified session required.' },
      { status: 401 }
    );
  }

  const verifiedSessionMt5 = session?.verified
    ? String(session.mt5Account || session.accountId || '').replace(/^[#]/, '').trim() || null
    : null;
  const rawMt5 = profileMt5Account || verifiedSessionMt5 || null;
  const cleanMt5Candidate = rawMt5 ? rawMt5.replace(/^[#]/, '').trim() : null;
  const userMt5Account = (cleanMt5Candidate === 'UNLINKED') ? null : cleanMt5Candidate;
  const defaultAdminAccount = hasAdmin ? getConfiguredAdminAccountId() : null;
  const userAccountId = userMt5Account || (hasAdmin && defaultAdminAccount ? `${defaultAdminAccount} (ADMIN)` : 'UNLINKED');
  const settingsCookie = cookieStore.get('velarion_trading_settings')?.value;
  let userSettings = null;
  if (settingsCookie) {
    try {
      userSettings = JSON.parse(decodeURIComponent(settingsCookie));
    } catch {
      userSettings = null;
    }
  }

  const { getTradingApiBase, getTradingApiHeaders } = await import('@/lib/tradingApi');
  const apiBase = getTradingApiBase(req);

  if (!apiBase) {
    return NextResponse.json({
      connected: false,
      status: 'DISCONNECTED',
      broker: 'JustMarkets',
      openPositions: [],
      closedTrades: [],
      activeSignals: [],
      metrics: null,
      message: 'Trading gateway unavailable: no active tunnel or gateway URL configured',
    });
  }

  const apiHeaders = getTradingApiHeaders();
  const cleanUserAccount = userMt5Account ? String(userMt5Account).trim() : null;
  const fallbackScopeKey = hasAdmin
    ? 'ADMIN_MASTER'
    : `MEMBER_${supabaseUserId || verifiedSessionMt5 || 'UNLINKED'}`;

  try {
    let upstream = await fetchUpstreamTelemetry(apiBase, apiHeaders);
    let resolvedAccount = upstream.accData?.login
      ? upstream.accData
      : (upstream.statusData?.account?.login ? upstream.statusData.account : upstream.accData || upstream.statusData?.account || null);
    let isConnected = Boolean(
      resolvedAccount?.is_connected ||
      Boolean(resolvedAccount?.login) ||
      upstream.statusData?.broker_connected ||
      upstream.statusData?.mt5_connected ||
      upstream.statusData?.is_connected ||
      upstream.quoteData?.isConnected ||
      upstream.quoteData?.is_connected ||
      upstream.posData?.is_connected
    );

    // One fast retry (350ms) to absorb single-packet Cloudflare / VPS blips transparently
    if (!isConnected) {
      await new Promise((r) => setTimeout(r, 350));
      upstream = await fetchUpstreamTelemetry(apiBase, apiHeaders);
      resolvedAccount = upstream.accData?.login
        ? upstream.accData
        : (upstream.statusData?.account?.login ? upstream.statusData.account : upstream.accData || upstream.statusData?.account || null);
      isConnected = Boolean(
        resolvedAccount?.is_connected ||
        Boolean(resolvedAccount?.login) ||
        upstream.statusData?.broker_connected ||
        upstream.statusData?.mt5_connected ||
        upstream.statusData?.is_connected ||
        upstream.quoteData?.isConnected ||
        upstream.quoteData?.is_connected ||
        upstream.posData?.is_connected
      );
    }

    const { quoteRes, accRes, statusRes, quoteData, accData, posData, journalData, signalsData, orderflowData, statusData } = upstream;
    const brokerServer = resolvedAccount?.server || statusData?.account?.server || quoteData?.server || accData?.server || 'JustMarkets-Demo3';
    const brokerSymbol = quoteData?.symbol || resolvedAccount?.symbol || 'XAUUSD.m';
    const currentSpotPrice = Number(quoteData?.current_price ?? (quoteData?.bid && quoteData?.ask ? (quoteData.bid + quoteData.ask) / 2 : quoteData?.bid ?? 0)) || null;
    const connectedBrokerLogin = resolvedAccount?.login ? String(resolvedAccount.login).trim() : null;
    const isMatchingConnectedAccount = Boolean(
      connectedBrokerLogin && verifiedSessionMt5 && connectedBrokerLogin === verifiedSessionMt5
    );
    const isOwnerViewingMaster = Boolean(hasAdmin || isMatchingConnectedAccount);
    const scopeKey = isOwnerViewingMaster ? `MASTER_${connectedBrokerLogin || cleanUserAccount || 'PRIMARY'}` : fallbackScopeKey;

    // Connected JustMarkets MT5 session: map real broker positions
    const rawPositions = Array.isArray(posData?.positions)
      ? posData.positions
      : Array.isArray(statusData?.open_positions)
      ? statusData.open_positions
      : [];
    const openPositions: LivePosition[] = rawPositions.map((p: any) => {
      const type = (p.side || '').toUpperCase().includes('BUY') ? 'BUY' : 'SELL';
      const entryPrice = Number(p.entry_price || p.open_price || 0);
      const currentPrice = Number(p.current_price || currentSpotPrice || entryPrice);
      const pnl = Number(p.floating_pnl || p.pnl || 0);
      const priceDelta = type === 'BUY' ? (currentPrice - entryPrice) : (entryPrice - currentPrice);
      const pips = currentSpotPrice && entryPrice ? Number((priceDelta * 10).toFixed(1)) : 0;

      return {
        id: `POS-${p.ticket}`,
        ticket: p.ticket,
        symbol: p.symbol || brokerSymbol,
        type,
        lots: Number(p.lots || p.lot_size || 0.01),
        entryPrice,
        currentPrice,
        stopLoss: Number(p.stop_loss || p.sl || 0),
        takeProfit: Number(p.take_profit || p.tp || 0),
        pnl,
        pips,
        riskExposureUsd: Number(p.risk_amount_usd || (entryPrice > 0 ? (Math.abs(entryPrice - (p.stop_loss || entryPrice)) * 100 * (p.lots || 0.01)) : 0).toFixed(2)),
        riskExposurePct: 1.5,
        openTime: p.open_time || new Date().toISOString(),
        strategy: 'SMC/ICT Confluence Engine',
        lessonReference: 'Market Liquidity & Orderblocks',
        whyThisTrade: null,
        status: 'OPEN'
      };
    });

    const rawJournal = Array.isArray(journalData) ? journalData : [];
    const mappedApiTrades: ExecutedTrade[] = rawJournal.map((t: any) => {
      const type = (t.side || '').toUpperCase().includes('BUY') ? 'BUY' : 'SELL';
      const entryPrice = Number(t.entry_price || 0);
      const exitPrice = Number(t.exit_price || entryPrice);
      const rawPips = typeof t.pips === 'number'
        ? t.pips
        : (type === 'BUY' ? (exitPrice - entryPrice) : (entryPrice - exitPrice)) * 10;
      const pips = Number(Number(rawPips).toFixed(1));
      const pnl = Number(t.pnl ?? t.net_pnl ?? 0);

      return {
        id: `TRD-HIST-${t.ticket || t.trade_id || t.id}`,
        ticket: Number(t.ticket || 0),
        symbol: t.symbol || brokerSymbol,
        type,
        lots: Number(t.lots || 0.01),
        entryPrice,
        exitPrice,
        pnl,
        pips,
        openTime: t.entry_time || new Date().toISOString(),
        closeTime: t.exit_time || new Date().toISOString(),
        strategy: t.strategy_id || 'Quantitative Model',
        lessonReference: 'Market Liquidity',
        exitReason: t.exit_reason || 'Stop loss'
      };
    });

    // Dynamic trade history mapped 100% from live MT5 broker deals (monotonically merged by ticket to prevent cache-window flicker)
    let recentTrades: ExecutedTrade[] = [];
    if (isOwnerViewingMaster) {
      const acctHistoryKey = connectedBrokerLogin || cleanUserAccount || 'PRIMARY';
      const nowHistMs = Date.now();
      let mergedEntry = mergedTradesByAccount.get(acctHistoryKey);
      if (!mergedEntry || nowHistMs - mergedEntry.ts > 300_000) {
        mergedEntry = { ts: nowHistMs, byTicket: new Map<number, ExecutedTrade>() };
      }
      for (const tr of mappedApiTrades) {
        if (tr.ticket > 0) {
          mergedEntry.byTicket.set(tr.ticket, tr);
        }
      }
      if (mappedApiTrades.length > 0) {
        mergedEntry.ts = nowHistMs;
        mergedTradesByAccount.set(acctHistoryKey, mergedEntry);
      }
      const mergedList = mergedEntry.byTicket.size > 0
        ? Array.from(mergedEntry.byTicket.values())
        : mappedApiTrades;
      recentTrades = mergedList.sort((a, b) => new Date(b.closeTime).getTime() - new Date(a.closeTime).getTime());
    }

    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const dayOfWeek = now.getUTCDay();
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const mondayDate = new Date(now);
    mondayDate.setUTCDate(now.getUTCDate() - diffToMonday);
    mondayDate.setUTCHours(0, 0, 0, 0);
    const mondayIso = mondayDate.toISOString();
    const monthStartIso = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01T00:00:00Z`;

    const dailyTrades = recentTrades.filter(t => t.closeTime && t.closeTime.slice(0, 10) === todayIso);
    const weeklyTrades = recentTrades.filter(t => t.closeTime && t.closeTime >= mondayIso);
    const monthlyTrades = recentTrades.filter(t => t.closeTime && t.closeTime >= monthStartIso);

    const dailyProfit = Number(dailyTrades.reduce((acc, t) => acc + t.pnl, 0).toFixed(2));
    const weeklyProfit = Number(weeklyTrades.reduce((acc, t) => acc + t.pnl, 0).toFixed(2));
    const monthlyProfit = Number(monthlyTrades.reduce((acc, t) => acc + t.pnl, 0).toFixed(2));

    const userPositions: LivePosition[] = isOwnerViewingMaster ? openPositions : [];
    const balance = isOwnerViewingMaster ? Number(resolvedAccount?.balance ?? statusData?.account?.balance ?? 0) : 0;
    const equity = isOwnerViewingMaster ? Number(resolvedAccount?.equity ?? statusData?.account?.equity ?? balance) : 0;
    const freeMargin = isOwnerViewingMaster
      ? (typeof resolvedAccount?.margin_free === 'number'
          ? Number(resolvedAccount.margin_free)
          : (typeof statusData?.account?.margin_free === 'number' ? Number(statusData.account.margin_free) : balance))
      : null;
    const openPnl = userPositions.length > 0 ? userPositions.reduce((acc, p) => acc + p.pnl, 0) : 0;
    const totalClosedProfit = Number(recentTrades.reduce((acc, t) => acc + t.pnl, 0).toFixed(2));
    const winningTrades = recentTrades.filter(t => t.pnl > 0).length;
    const winRate = recentTrades.length > 0 ? Number(((winningTrades / recentTrades.length) * 100).toFixed(1)) : 0;
    const totalPipsBanked = Number(recentTrades.reduce((acc, t) => acc + t.pips, 0).toFixed(1));

    const brokerCompany = isOwnerViewingMaster
      ? (resolvedAccount?.company
          ? `${resolvedAccount.company} (${brokerServer})`
          : (statusData?.account?.company ? `${statusData.account.company} (${brokerServer})` : `JustMarkets Ltd (${brokerServer})`))
      : 'JustMarkets MT5';
    const liveAccountNum = isOwnerViewingMaster
      ? (connectedBrokerLogin || cleanUserAccount || defaultAdminAccount)
      : (cleanUserAccount || 'UNLINKED');

    if (!isConnected) {
      const cachedLive = lastLiveSnapshotByScope.get(scopeKey) || (isOwnerViewingMaster ? lastLiveSnapshotByScope.get(fallbackScopeKey) : undefined);
      if (cachedLive && Date.now() - cachedLive.ts < LIVE_SNAPSHOT_GRACE_MS) {
        const staleSec = Math.max(1, Math.round((Date.now() - cachedLive.ts) / 1000));
        return NextResponse.json({
          ...cachedLive.payload,
          connectionQuality: 'BUFFERED',
          staleAgeSeconds: staleSec,
          dataFreshness: `Buffered (${staleSec}s ago - smoothing transient VPS link)`,
        });
      }

      return NextResponse.json({
        status: 'DISCONNECTED',
        environment: 'JustMarkets MT5 (Disconnected)',
        isLiveBrokerConnection: false,
        broker: brokerCompany,
        accountNumber: liveAccountNum,
        server: brokerServer,
        currentSpotPrice: null,
        dataFreshness: 'Disconnected (VPS gateway unavailable)',
        timeZone: 'UTC+3 (Nairobi / EEST)',
        userSettings,
        autoTradingEnabled: false,
        account: {
          initialDeposit: balance,
          balance: balance,
          openPnl: 0,
          equity: equity,
          freeMargin,
          totalProfit: totalClosedProfit,
          dailyProfit,
          weeklyProfit,
          monthlyProfit,
          dailyTradesCount: dailyTrades.length,
          weeklyTradesCount: weeklyTrades.length,
          monthlyTradesCount: monthlyTrades.length,
          winRate,
          totalTrades: recentTrades.length,
          totalPipsBanked,
          dailyTargetPct: 10.0
        },
        activePosition: null,
        positions: [],
        recentTrades,
        executionModelConsensus: {
          smcLiquiditySweep: { signal: 'NEUTRAL', confidence: 0, reason: 'Broker gateway offline' },
          trendPullback: { signal: 'NEUTRAL', confidence: 0, reason: 'Broker gateway offline' },
          sessionBreakout: { signal: 'NEUTRAL', confidence: 0, reason: 'Broker gateway offline' },
          meanReversion: { signal: 'NEUTRAL', confidence: 0, reason: 'Broker gateway offline' }
        }
      });
    }

    const yesterdayClosingBalance = isOwnerViewingMaster
      ? (typeof statusData?.yesterday_closing_balance === 'number' && statusData.yesterday_closing_balance > 0
          ? Number(statusData.yesterday_closing_balance)
          : Number(Math.max(0, balance - dailyProfit).toFixed(2)))
      : 0;

    const rawCandidateSetups: any[] = Array.isArray(signalsData?.candidate_setups) ? signalsData.candidate_setups : [];
    const fusedSig = signalsData?.fused_signal || null;
    const findSetupConsensus = (strategyIds: string[], idleReason: string) => {
      const match = rawCandidateSetups.find((s) => strategyIds.includes(String(s?.strategy_id || '')));
      if (match && (match.side === 'BUY' || match.side === 'SELL')) {
        const isPrimary = fusedSig && fusedSig.strategy_id === match.strategy_id && fusedSig.side === match.side;
        return {
          signal: String(match.side),
          confidence: isPrimary ? Math.round(Number(fusedSig.confidence || 0) * 100) : 65,
          reason: String(match.reason || match.strategy_id),
        };
      }
      if (fusedSig && strategyIds.includes(String(fusedSig.strategy_id || '')) && (fusedSig.side === 'BUY' || fusedSig.side === 'SELL')) {
        return {
          signal: String(fusedSig.side),
          confidence: Math.round(Number(fusedSig.confidence || 0) * 100),
          reason: String(fusedSig.strategy_id),
        };
      }
      return { signal: 'NEUTRAL', confidence: 0, reason: idleReason };
    };

    const livePayload = {
      status: 'ONLINE',
      connectionQuality: 'LIVE',
      environment: `JustMarkets MT5 (${brokerServer})`,
      isLiveBrokerConnection: true,
      broker: brokerCompany,
      accountNumber: liveAccountNum,
      server: brokerServer,
      currentSpotPrice,
      dataFreshness: '0ms (Direct MT5 Bridge)',
      timeZone: 'UTC+3 (Nairobi / EEST)',
      userSettings,
      autoTradingEnabled: Boolean(userSettings?.isAutomatedTradingAuthorized && !userSettings?.isEmergencyPaused),
      account: {
        initialDeposit: balance,
        balance,
        yesterdayClosingBalance,
        openPnl,
        equity,
        freeMargin,
        totalProfit: totalClosedProfit,
        dailyProfit,
        weeklyProfit,
        monthlyProfit,
        dailyTradesCount: dailyTrades.length,
        weeklyTradesCount: weeklyTrades.length,
        monthlyTradesCount: monthlyTrades.length,
        winRate,
        totalTrades: recentTrades.length,
        totalPipsBanked,
        dailyTargetPct: 10.0
      },
      activePosition: userPositions.length > 0 ? userPositions[0] : null,
      positions: userPositions,
      recentTrades,
      quote: {
        bid: Number(quoteData?.bid ?? currentSpotPrice ?? 0),
        ask: Number(quoteData?.ask ?? currentSpotPrice ?? 0),
        spreadPoints: Number(quoteData?.spread_points ?? 0),
        spreadPips: Number(quoteData?.spread_pips ?? 0),
        spreadUsd: Number(quoteData?.spread_usd ?? 0),
        regime: quoteData?.regime || 'RANGE',
        trendDescription: quoteData?.trend_description || 'Range-bound consolidation'
      },
      aiSignals: {
        fusedSignal: fusedSig,
        riskPreview: signalsData?.risk_preview || null,
        candidateSetups: rawCandidateSetups,
        recentSignals: Array.isArray(signalsData?.recent_signals) ? signalsData.recent_signals : []
      },
      orderFlow: orderflowData || null,
      fleetStatus: {
        tradingMode: statusData?.trading_mode || 'LIVE',
        emergencyStop: Boolean(statusData?.emergency_stop),
        algoTradingAllowed: Boolean(statusData?.mt5_algo_trading_allowed ?? true),
        greenDayLocked: Boolean(statusData?.green_day_locked),
        greenDayLockReason: statusData?.green_day_lock_reason || null,
        riskPolicy: statusData?.risk_policy || null
      },
      executionModelConsensus: {
        smcLiquiditySweep: findSetupConsensus(['XAU_LIQUIDITY_SWEEP', 'XAU_ICT_SMC_CONFLUENCE'], 'Awaiting liquidity sweep setup'),
        trendPullback: findSetupConsensus(['XAU_TREND_PULLBACK', 'XAU_TREND_CONTINUATION_V2'], 'Awaiting trend pullback setup'),
        sessionBreakout: findSetupConsensus(['XAU_SESSION_BREAKOUT'], 'Awaiting session range breakout'),
        meanReversion: findSetupConsensus(['XAU_MEAN_REVERSION'], 'Awaiting range mean-reversion trigger')
      }
    };

    const nowSnapMs = Date.now();
    lastLiveSnapshotByScope.set(scopeKey, { ts: nowSnapMs, payload: livePayload });
    if (isOwnerViewingMaster) {
      lastLiveSnapshotByScope.set(fallbackScopeKey, { ts: nowSnapMs, payload: livePayload });
    }

    return NextResponse.json(livePayload);
  } catch {
    const cachedLive = lastLiveSnapshotByScope.get(fallbackScopeKey);
    if (cachedLive && Date.now() - cachedLive.ts < LIVE_SNAPSHOT_GRACE_MS) {
      const staleSec = Math.max(1, Math.round((Date.now() - cachedLive.ts) / 1000));
      return NextResponse.json({
        ...cachedLive.payload,
        connectionQuality: 'BUFFERED',
        staleAgeSeconds: staleSec,
        dataFreshness: `Buffered (${staleSec}s ago - smoothing transient VPS link)`,
      });
    }

    return NextResponse.json({
      status: 'DISCONNECTED',
      environment: 'JustMarkets MT5 (Disconnected)',
      isLiveBrokerConnection: false,
      broker: 'JustMarkets MT5',
      accountNumber: userAccountId,
      currentSpotPrice: null,
      dataFreshness: 'Disconnected',
      timeZone: 'UTC+3 (Nairobi / EEST)',
      userSettings,
      autoTradingEnabled: false,
      account: {
        initialDeposit: 0,
        balance: 0,
        openPnl: 0,
        equity: 0,
        freeMargin: null,
        totalProfit: 0,
        dailyProfit: 0,
        weeklyProfit: 0,
        monthlyProfit: 0,
        dailyTradesCount: 0,
        weeklyTradesCount: 0,
        monthlyTradesCount: 0,
        winRate: 0,
        totalTrades: 0,
        totalPipsBanked: 0,
        dailyTargetPct: 10.0
      },
      activePosition: null,
      positions: [],
      recentTrades: [],
      executionModelConsensus: {
        smcLiquiditySweep: { signal: 'NEUTRAL', confidence: 0, reason: 'Broker gateway offline' },
        trendPullback: { signal: 'NEUTRAL', confidence: 0, reason: 'Broker gateway offline' },
        sessionBreakout: { signal: 'NEUTRAL', confidence: 0, reason: 'Broker gateway offline' },
        meanReversion: { signal: 'NEUTRAL', confidence: 0, reason: 'Broker gateway offline' }
      }
    });
  }
}
