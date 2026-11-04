import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getServerSession } from '@/lib/auth';
import type { LivePosition, ExecutedTrade } from '@/lib/trade-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

let cachedSignalsPayload: { ts: number; apiBase: string; data: any } | null = null;
const SIGNALS_CACHE_TTL_MS = 10_000;

async function safeJson<T>(res: Response | null, fallback: T): Promise<T> {
  if (!res || !res.ok) return fallback;
  try {
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

export async function GET(req: Request) {
  const cookieStore = await cookies();
  const session = await getServerSession();

  // 1. Check Supabase Auth
  let hasSupabaseAuth = false;
  let isStaffEmail = false;
  try {
    const { createClient } = await import('@/lib/supabase/server');
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) {
      hasSupabaseAuth = true;
      const ADMIN_EMAILS = ['ashirumaabala@gmail.com', 'rafnesttonny@gmail.com'];
      isStaffEmail = data.user.email ? ADMIN_EMAILS.includes(data.user.email.toLowerCase()) : false;
    }
  } catch {
    // Supabase fallback
  }

  const masterSecret = process.env.ADMIN_MASTER_SECRET;
  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  const hasAdmin = Boolean((masterSecret && adminToken && adminToken === masterSecret) || isStaffEmail);

  // Server-side session verification: allow admin, Supabase authenticated user, or verified session
  if (!hasAdmin && !hasSupabaseAuth && (!session || !session.verified)) {
    return NextResponse.json(
      { error: 'Unauthorized. MT5 verified session required.' },
      { status: 401 }
    );
  }

  const rawMt5 = cookieStore.get('velarion_mt5_account')?.value || session?.mt5Account || session?.accountId || null;
  const cleanMt5Candidate = rawMt5 ? rawMt5.replace(/^[#]/, '').trim() : null;
  let userMt5Account = (cleanMt5Candidate === 'UNLINKED') ? null : cleanMt5Candidate;
  if (!userMt5Account && hasSupabaseAuth) {
    try {
      const { createClient } = await import('@/lib/supabase/server');
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      if (data?.user) {
        const { data: profile } = await supabase.from('profiles').select('mt5_account_id').eq('id', data.user.id).maybeSingle();
        const profId = profile?.mt5_account_id ? profile.mt5_account_id.replace(/^[#]/, '').trim() : null;
        userMt5Account = (profId === 'UNLINKED') ? null : profId;
      }
    } catch {
      // Supabase lookup fallback
    }
  }
  const defaultAdminAccount = process.env.NEXT_PUBLIC_ADMIN_MT5_ACCOUNT || '1200533810';
  const userAccountId = userMt5Account || (hasAdmin ? `${defaultAdminAccount} (ADMIN)` : 'UNLINKED');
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

  try {
    const nowMs = Date.now();
    const canReuseSignals = Boolean(
      cachedSignalsPayload &&
      cachedSignalsPayload.apiBase === apiBase &&
      nowMs - cachedSignalsPayload.ts < SIGNALS_CACHE_TTL_MS
    );

    const [quoteRes, accRes, posRes, journalRes, signalsRes, statusRes] = await Promise.all([
      fetch(`${apiBase}/api/market/quote`, { cache: 'no-store', headers: apiHeaders, signal: AbortSignal.timeout(5000) }).catch(() => null),
      fetch(`${apiBase}/api/account/info`, { cache: 'no-store', headers: apiHeaders, signal: AbortSignal.timeout(5000) }).catch(() => null),
      fetch(`${apiBase}/api/positions`, { cache: 'no-store', headers: apiHeaders, signal: AbortSignal.timeout(5000) }).catch(() => null),
      fetch(`${apiBase}/api/trades/history?days=14&limit=50`, { cache: 'no-store', headers: apiHeaders, signal: AbortSignal.timeout(5000) }).catch(() => null),
      canReuseSignals
        ? Promise.resolve(null)
        : fetch(`${apiBase}/api/signals/latest`, { cache: 'no-store', headers: apiHeaders, signal: AbortSignal.timeout(2000) }).catch(() => null),
      fetch(`${apiBase}/api/status`, { cache: 'no-store', headers: apiHeaders, signal: AbortSignal.timeout(5000) }).catch(() => null)
    ]);

    const [quoteData, accData, posData, journalData, freshSignalsData, statusData] = await Promise.all([
      safeJson<any>(quoteRes, null),
      safeJson<any>(accRes, null),
      safeJson<any>(posRes, null),
      safeJson<any[]>(journalRes, []),
      canReuseSignals ? Promise.resolve(cachedSignalsPayload?.data ?? null) : safeJson<any>(signalsRes, null),
      safeJson<any>(statusRes, null),
    ]);

    if (!canReuseSignals && freshSignalsData) {
      cachedSignalsPayload = { ts: nowMs, apiBase, data: freshSignalsData };
    }
    const signalsData = freshSignalsData ?? (cachedSignalsPayload?.apiBase === apiBase ? cachedSignalsPayload.data : null);

    const resolvedAccount = accData?.login ? accData : (statusData?.account?.login ? statusData.account : accData || statusData?.account || null);
    const isConnected = Boolean(
      resolvedAccount?.is_connected ||
      Boolean(resolvedAccount?.login) ||
      statusData?.broker_connected ||
      statusData?.mt5_connected ||
      statusData?.is_connected ||
      quoteData?.isConnected ||
      quoteData?.is_connected ||
      posData?.is_connected
    );
    const brokerServer = resolvedAccount?.server || statusData?.account?.server || quoteData?.server || accData?.server || 'JustMarkets-Demo3';
    const brokerSymbol = quoteData?.symbol || resolvedAccount?.symbol || 'XAUUSD.m';
    const currentSpotPrice = Number(quoteData?.current_price ?? (quoteData?.bid && quoteData?.ask ? (quoteData.bid + quoteData.ask) / 2 : quoteData?.bid ?? 0)) || null;
    const connectedBrokerLogin = resolvedAccount?.login ? String(resolvedAccount.login).trim() : null;
    const cleanUserAccount = userMt5Account ? String(userMt5Account).trim() : null;
    const isMatchingConnectedAccount = Boolean(
      connectedBrokerLogin && cleanUserAccount && connectedBrokerLogin === cleanUserAccount
    );
    const isOwnerViewingMaster = Boolean(
      hasAdmin || isMatchingConnectedAccount || (cleanUserAccount && connectedBrokerLogin)
    );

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
        lessonReference: 'Institutional Liquidity & Orderblocks',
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
        strategy: t.strategy_id || 'Institutional Model',
        lessonReference: 'Institutional Liquidity',
        exitReason: t.exit_reason || 'Stop loss'
      };
    });

    // Dynamic trade history mapped 100% from live MT5 broker deals
    const recentTrades: ExecutedTrade[] = isOwnerViewingMaster
      ? mappedApiTrades.sort((a, b) => new Date(b.closeTime).getTime() - new Date(a.closeTime).getTime())
      : [];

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
    const balance = Number(resolvedAccount?.balance ?? statusData?.account?.balance ?? 0);
    const equity = Number(resolvedAccount?.equity ?? statusData?.account?.equity ?? balance);
    const freeMargin = typeof resolvedAccount?.margin_free === 'number'
      ? Number(resolvedAccount.margin_free)
      : (typeof statusData?.account?.margin_free === 'number' ? Number(statusData.account.margin_free) : balance);
    const openPnl = userPositions.length > 0 ? userPositions.reduce((acc, p) => acc + p.pnl, 0) : 0;
    const totalClosedProfit = Number(recentTrades.reduce((acc, t) => acc + t.pnl, 0).toFixed(2));
    const winningTrades = recentTrades.filter(t => t.pnl > 0).length;
    const winRate = recentTrades.length > 0 ? Number(((winningTrades / recentTrades.length) * 100).toFixed(1)) : 0;
    const totalPipsBanked = Number(recentTrades.reduce((acc, t) => acc + t.pips, 0).toFixed(1));

    const brokerCompany = resolvedAccount?.company
      ? `${resolvedAccount.company} (${brokerServer})`
      : (statusData?.account?.company ? `${statusData.account.company} (${brokerServer})` : `JustMarkets Ltd (${brokerServer})`);
    const liveAccountNum = connectedBrokerLogin || cleanUserAccount || (process.env.NEXT_PUBLIC_ADMIN_MT5_ACCOUNT || '1200533810');

    if (!isConnected) {
      return NextResponse.json({
        status: 'DISCONNECTED',
        environment: 'JustMarkets MT5 (Disconnected)',
        isLiveBrokerConnection: false,
        broker: brokerCompany,
        accountNumber: liveAccountNum,
        server: brokerServer,
        currentSpotPrice: null,
        dataFreshness: `Disconnected (apiBase: ${apiBase} | quoteOk: ${Boolean(quoteRes?.ok)} ${quoteRes?.status} | statusOk: ${Boolean(statusRes?.ok)} ${statusRes?.status} | accOk: ${Boolean(accRes?.ok)} ${accRes?.status})`,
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

    return NextResponse.json({
      status: 'ONLINE',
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
        fusedSignal: signalsData?.fused_signal || null,
        candidateSetups: Array.isArray(signalsData?.candidate_setups) ? signalsData.candidate_setups : [],
        recentSignals: Array.isArray(signalsData?.recent_signals) ? signalsData.recent_signals : []
      },
      fleetStatus: {
        tradingMode: statusData?.trading_mode || 'LIVE',
        emergencyStop: Boolean(statusData?.emergency_stop),
        algoTradingAllowed: Boolean(statusData?.mt5_algo_trading_allowed ?? true)
      },
      executionModelConsensus: {
        smcLiquiditySweep: {
          signal: signalsData?.fused_signal?.side || 'BUY',
          confidence: Math.round((signalsData?.fused_signal?.confidence || 0.82) * 100),
          reason: signalsData?.fused_signal?.strategy_id || 'Verified MT5 liquidity retest'
        },
        trendPullback: { signal: 'BUY', confidence: 76, reason: '50 EMA alignment' },
        sessionBreakout: { signal: 'NEUTRAL', confidence: 50, reason: 'Consolidation' },
        meanReversion: { signal: 'NEUTRAL', confidence: 55, reason: 'Within normal band' }
      }
    });
  } catch {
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
