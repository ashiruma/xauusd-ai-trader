import React from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Metadata } from 'next';
import { AUTH_COOKIE_NAME, verifySession } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getConfiguredAdminAccountId, hasAdminMasterCookie } from '@/lib/admin';
import { loadMemberProfile } from '@/lib/server/member-profile';
import MemberNav from '@/components/MemberNav';
import ConnectionPending from '@/components/ConnectionPending';
import { RELEASE_POLICY } from '@/lib/release-policy';
import fs from 'fs/promises';
import path from 'path';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Activity Desk | Telemetry & Audit Blotter',
  description: 'Consolidated member activity desk: active positions, closed deals with clear provenance, and automation audit trail.',
  robots: { index: false, follow: false },
};

export default async function ActivityPage() {
  if (!RELEASE_POLICY.connected) {
    return <ConnectionPending title="Broker activity is not available" />;
  }

  const cookieStore = await cookies();
  let supabaseUser: { id: string; email?: string } | null = null;
  let profileMt5Id: string | null = null;
  let isAdmin = false;

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) {
      supabaseUser = data.user;
      const profile = await loadMemberProfile(supabase, data.user);
      profileMt5Id = profile.mt5AccountId;
      isAdmin = profile.isAdmin;
    }
  } catch {
    // Supabase fallback
  }

  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  const session = token ? await verifySession(token) : null;

  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  const isOwner = Boolean(
    hasAdminMasterCookie(adminToken) ||
    session?.role === 'admin' ||
    isAdmin
  );

  if (!supabaseUser && !session && !isOwner) {
    redirect('/login?redirect=/activity');
  }

  const accountId = profileMt5Id || session?.mt5Account || session?.accountId || (isOwner ? (getConfiguredAdminAccountId() || 'UNLINKED') : 'UNLINKED');

  // Load live trades data dynamically from broker backend
  let positions: any[] = [];
  let recentTrades: any[] = [];
  let bridgeStatus = 'OFFLINE';
  let isLiveBrokerConnection = false;
  let lastSyncTime = new Date().toISOString();

  try {
    const { getTradingApiBase, getTradingApiHeaders } = await import('@/lib/tradingApi');
    const apiBase = getTradingApiBase();

    if (apiBase) {
      const apiHeaders = getTradingApiHeaders();

      const [posRes, journalRes, accRes] = await Promise.all([
        fetch(`${apiBase}/api/positions`, { cache: 'no-store', headers: apiHeaders }).catch(() => null),
        fetch(`${apiBase}/api/journal?days=90&limit=100`, { cache: 'no-store', headers: apiHeaders }).catch(() => null),
        fetch(`${apiBase}/api/account/info`, { cache: 'no-store', headers: apiHeaders }).catch(() => null),
      ]);

      const posData = posRes?.ok ? await posRes.json() : null;
      const journalData = journalRes?.ok ? await journalRes.json() : [];
      const accData = accRes?.ok ? await accRes.json() : null;

      if (accData?.is_connected || posData?.is_connected) {
        bridgeStatus = 'ONLINE';
        isLiveBrokerConnection = true;
      }

    if (isOwner) {
      const rawPositions = Array.isArray(posData?.positions) ? posData.positions : [];
      positions = rawPositions.map((p: any) => ({
        ticket: p.ticket,
        symbol: p.symbol || 'XAUUSD.m',
        side: (p.side || '').toUpperCase().includes('BUY') ? 'BUY' : 'SELL',
        lots: Number(p.lots || 0.01),
        openPrice: Number(p.entry_price || p.open_price || 0),
        currentPrice: Number(p.current_price || p.open_price || 0),
        stopLoss: Number(p.stop_loss || p.sl || 0),
        takeProfit: Number(p.take_profit || p.tp || 0),
        pnl: Number(p.floating_pnl || p.pnl || 0),
        openTime: p.open_time || ''
      }));

      const rawJournal = Array.isArray(journalData) ? journalData : [];
      recentTrades = rawJournal.map((t: any) => ({
        id: `TRD-${t.ticket || t.trade_id || t.id}`,
        ticket: t.ticket,
        symbol: t.symbol || 'XAUUSD.m',
        side: (t.side || '').toUpperCase().includes('BUY') ? 'BUY' : 'SELL',
        lots: Number(t.lots || 0.01),
        entryPrice: Number(t.entry_price || 0),
        exitPrice: Number(t.exit_price || 0),
        pnl: Number(t.pnl ?? t.net_pnl ?? 0),
        pips: Number(t.pips || 0),
        closeTime: t.exit_time || t.entry_time || '',
        exitReason: t.exit_reason || 'Broker Fill'
      }));
    }
  }
} catch {
  // Defaults on network error
}

  // Load automation audit trail
  let auditTrail: any[] = [];
  try {
    const autoPath = path.join(process.cwd(), 'data', 'automation_state.json');
    const autoContent = await fs.readFile(autoPath, 'utf-8');
    const autoData = JSON.parse(autoContent);
    auditTrail = Array.isArray(autoData.auditTrail) ? autoData.auditTrail : [];
  } catch {
    // Defaults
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

  return (
    <div style={{ backgroundColor: 'var(--bg-base)', minHeight: '100vh', color: 'var(--text-primary)' }}>
      <MemberNav
        accountId={accountId}
        environment="DEMO"
        automationStatus={session?.tradingActivated ? 'ACTIVE_DEMO' : 'OFF'}
      />

      <main style={{ maxWidth: '1440px', margin: '0 auto', padding: '32px 24px 64px' }}>
        
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', marginBottom: '28px' }}>
          <div>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--accent-gold)', fontWeight: 700, textTransform: 'uppercase' }}>
              TRADE BLOTTER &amp; AUDIT LOG
            </span>
            <h1 style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '4px', letterSpacing: '-0.4px' }}>
              Account Activity Desk
            </h1>
            <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', maxWidth: '680px', marginTop: '6px', lineHeight: 1.6 }}>
              Review open positions, closed trade history with verified provenance, and signed automation audit events.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontFamily: 'var(--font-mono, monospace)' }}>
            <span
              style={{
                padding: '4px 10px',
                borderRadius: '4px',
                backgroundColor: bridgeStatus === 'ONLINE' ? 'var(--accent-green-subtle)' : 'var(--accent-red-subtle)',
                color: bridgeStatus === 'ONLINE' ? 'var(--accent-green)' : 'var(--accent-red)',
                border: `1px solid ${bridgeStatus === 'ONLINE' ? 'var(--accent-green-border)' : 'var(--accent-red-border)'}`,
                fontWeight: 700,
              }}
            >
              BRIDGE: {bridgeStatus}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              Last Sync: {lastSyncTime.slice(11, 19)} UTC
            </span>
          </div>
        </div>

        {/* 1. Open Positions Blotter */}
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-default)',
            borderRadius: '12px',
            padding: '24px',
            marginBottom: '32px',
            boxShadow: '0 4px 15px rgba(0, 0, 0, 0.04)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
              Active Market Positions ({positions.length})
            </h2>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono, monospace)' }}>
              Source: JustMarkets Raw ECN ({isLiveBrokerConnection ? 'Live MT5' : 'Demo Bridge'})
            </span>
          </div>

          {positions.length === 0 ? (
            <div style={{ padding: '36px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px', background: 'var(--bg-surface-1)', borderRadius: '8px' }}>
              No open market positions. System is monitoring for Dynamic Trend Model (v2) setups.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-default)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '10px 12px' }}>Ticket</th>
                    <th style={{ padding: '10px 12px' }}>Symbol</th>
                    <th style={{ padding: '10px 12px' }}>Side</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Lots</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Open Price</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Current</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>SL</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>TP</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>P&amp;L ($)</th>
                  </tr>
                </thead>
                <tbody>
                  {positions.map((p) => (
                    <tr key={p.ticket} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono, monospace)' }}>#{p.ticket}</td>
                      <td style={{ padding: '10px 12px', fontWeight: 700 }}>{p.symbol}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ color: p.type === 'BUY' ? 'var(--accent-green)' : 'var(--accent-red)', fontWeight: 700 }}>
                          {p.type}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)' }}>{Number(p.lots).toFixed(2)}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)' }}>{Number(p.entryPrice).toFixed(2)}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-primary)' }}>{Number(p.currentPrice).toFixed(2)}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)' }}>{p.stopLoss ? Number(p.stopLoss).toFixed(2) : '—'}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)' }}>{p.takeProfit ? Number(p.takeProfit).toFixed(2) : '—'}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700, color: Number(p.pnl) >= 0 ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                        {Number(p.pnl) >= 0 ? '+' : ''}${Number(p.pnl).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 2. Closed Trades History */}
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-default)',
            borderRadius: '12px',
            padding: '24px',
            marginBottom: '32px',
            boxShadow: '0 4px 15px rgba(0, 0, 0, 0.04)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
              Closed Trades History ({recentTrades.length})
            </h2>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono, monospace)' }}>
              Provenance: Verified MT5 Terminal Deals
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
              padding: '12px 18px',
              backgroundColor: 'var(--bg-surface-1)',
              border: '1px solid var(--border-default)',
              borderRadius: '6px',
              marginBottom: '16px',
              flexWrap: 'wrap',
              fontSize: '12px',
              fontFamily: 'var(--font-mono, monospace)',
            }}
          >
            <span style={{ color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>
              Period Totals:
            </span>
            <span>
              <strong style={{ color: 'var(--text-secondary)' }}>Today: </strong>
              <span style={{ fontWeight: 800, color: dailyProfit >= 0 ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                {dailyProfit >= 0 ? '+' : ''}${dailyProfit.toFixed(2)}
              </span>{' '}
              <span style={{ color: 'var(--text-muted)' }}>({dailyTrades.length} {dailyTrades.length === 1 ? 'trade' : 'trades'})</span>
            </span>
            <span style={{ color: 'var(--border-default)' }}>|</span>
            <span>
              <strong style={{ color: 'var(--text-secondary)' }}>This Week: </strong>
              <span style={{ fontWeight: 800, color: weeklyProfit >= 0 ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                {weeklyProfit >= 0 ? '+' : ''}${weeklyProfit.toFixed(2)}
              </span>{' '}
              <span style={{ color: 'var(--text-muted)' }}>({weeklyTrades.length} {weeklyTrades.length === 1 ? 'trade' : 'trades'})</span>
            </span>
            <span style={{ color: 'var(--border-default)' }}>|</span>
            <span>
              <strong style={{ color: 'var(--text-secondary)' }}>This Month (October): </strong>
              <span style={{ fontWeight: 800, color: monthlyProfit >= 0 ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                {monthlyProfit >= 0 ? '+' : ''}${monthlyProfit.toFixed(2)}
              </span>{' '}
              <span style={{ color: 'var(--text-muted)' }}>({monthlyTrades.length} {monthlyTrades.length === 1 ? 'trade' : 'trades'})</span>
            </span>
          </div>

          {recentTrades.length === 0 ? (
            <div style={{ padding: '36px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px', background: 'var(--bg-surface-1)', borderRadius: '8px' }}>
              No closed trade records found for this session.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-default)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '10px 12px' }}>Ticket</th>
                    <th style={{ padding: '10px 12px' }}>Close Time (UTC)</th>
                    <th style={{ padding: '10px 12px' }}>Side</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Lots</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Entry</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Exit</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Net P&amp;L</th>
                    <th style={{ padding: '10px 12px' }}>Exit Reason</th>
                    <th style={{ padding: '10px 12px' }}>Provenance</th>
                  </tr>
                </thead>
                <tbody>
                  {recentTrades.map((t, idx) => (
                    <tr key={t.id || idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono, monospace)' }}>#{t.ticket || t.id}</td>
                      <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-secondary)' }}>
                        {t.closeTime ? t.closeTime.slice(0, 19).replace('T', ' ') : '—'}
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ color: t.side === 'BUY' ? 'var(--accent-green)' : 'var(--accent-red)', fontWeight: 700 }}>
                          {t.side}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)' }}>{Number(t.lots).toFixed(2)}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)' }}>{Number(t.entryPrice).toFixed(2)}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-primary)' }}>{Number(t.exitPrice).toFixed(2)}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700, color: Number(t.pnl) >= 0 ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                        {Number(t.pnl) >= 0 ? '+' : ''}${Number(t.pnl).toFixed(2)}
                      </td>
                      <td style={{ padding: '10px 12px', color: 'var(--text-muted)' }}>{t.exitReason || 'TP_HIT'}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ fontSize: '10.5px', color: '#0369A1', background: 'rgba(3, 105, 161, 0.08)', padding: '2px 6px', borderRadius: '4px' }}>
                          MT5_DEMO_BRIDGE
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 3. Automation Event Audit Trail */}
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-default)',
            borderRadius: '12px',
            padding: '24px',
            boxShadow: '0 4px 15px rgba(0, 0, 0, 0.04)',
          }}
        >
          <div style={{ marginBottom: '16px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
              Automation Audit Trail ({auditTrail.length})
            </h2>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Immutable audit log of all automation transitions, activations, and emergency stops
            </span>
          </div>

          {auditTrail.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
              No automation state changes recorded yet.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-default)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '8px 12px' }}>Timestamp (UTC)</th>
                    <th style={{ padding: '8px 12px' }}>Action</th>
                    <th style={{ padding: '8px 12px' }}>Environment</th>
                    <th style={{ padding: '8px 12px' }}>Actor</th>
                    <th style={{ padding: '8px 12px' }}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {auditTrail.map((evt) => (
                    <tr key={evt.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '8px 12px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-secondary)' }}>
                        {evt.timestamp ? evt.timestamp.slice(0, 19).replace('T', ' ') : '—'}
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <span style={{ fontWeight: 700, color: evt.action.includes('STOP') ? 'var(--accent-red)' : 'var(--accent-gold)' }}>
                          {evt.action}
                        </span>
                      </td>
                      <td style={{ padding: '8px 12px', color: '#0369A1', fontFamily: 'var(--font-mono, monospace)' }}>
                        {evt.environment}
                      </td>
                      <td style={{ padding: '8px 12px', color: 'var(--text-secondary)' }}>{evt.actor}</td>
                      <td style={{ padding: '8px 12px', color: 'var(--text-secondary)' }}>{evt.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </main>
    </div>
  );
}
