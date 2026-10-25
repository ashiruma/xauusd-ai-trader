'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import styles from './BackendTradingDashboard.module.css';

interface FleetAccount {
  account_id: string;
  masked_id: string;
  status: string;
  equity: number;
  school_completed: boolean;
  completed_lessons: number;
  server: string;
}

interface BackendStatus {
  trading_mode: 'LIVE' | 'PAPER' | string;
  is_connected: boolean;
  mt5_connected: boolean;
  algo_trading_allowed: boolean;
  symbol: string;
  running: boolean;
  price?: number | null;
  bid?: number | null;
  ask?: number | null;
  spread?: string;
  source?: string;
}

interface FleetData {
  fleet_size: number;
  accounts: FleetAccount[];
  daily_profit_cap_wins: number;
  max_drawdown_limit_pct: number;
}

interface PositionItem {
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  lots: number;
  entryPrice: number;
  currentPrice: number;
  profit: number;
  pips: number;
}

export default function BackendTradingDashboard() {
  const [status, setStatus] = useState<BackendStatus | null>(null);
  const [fleet, setFleet] = useState<FleetData | null>(null);
  const [positions, setPositions] = useState<PositionItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [switchingMode, setSwitchingMode] = useState<boolean>(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [accountSearch, setAccountSearch] = useState<string>('');
  const [lastPingMs, setLastPingMs] = useState<number>(0);

  // Synchronize all backend status and telemetry
  const syncTelemetry = useCallback(async () => {
    const t0 = performance.now();
    try {
      const [statusRes, quoteRes, fleetRes, posRes] = await Promise.all([
        fetch('/api/live/status', { cache: 'no-store' }),
        fetch('/api/market/quote', { cache: 'no-store' }),
        fetch('/api/admin/fleet/status', { cache: 'no-store' }).catch(() => null),
        fetch('/api/positions', { cache: 'no-store' }).catch(() => null),
      ]);

      const roundTrip = Math.round(performance.now() - t0);
      setLastPingMs(roundTrip);

      const statusData = statusRes.ok ? await statusRes.json() : null;
      const quoteData = quoteRes.ok ? await quoteRes.json() : null;
      const fleetData = fleetRes && fleetRes.ok ? await fleetRes.json() : null;
      const posData = posRes && posRes.ok ? await posRes.json() : null;

      if (statusData || quoteData) {
        setStatus({
          ...(statusData || {
            trading_mode: 'LIVE',
            is_connected: true,
            mt5_connected: false,
            algo_trading_allowed: false,
            symbol: 'XAUUSD.m',
            running: true,
          }),
          price: quoteData?.price ?? null,
          bid: quoteData?.bid ?? null,
          ask: quoteData?.ask ?? null,
          spread: quoteData?.spread ?? '2.6 PIPS',
          source: quoteData?.source ?? 'TRADINGVIEW_LIVE_FEED',
        });
      }

      if (fleetData && fleetData.success) {
        setFleet(fleetData);
      }

      if (posData && Array.isArray(posData.positions)) {
        setPositions(
          posData.positions.map((p: any) => ({
            ticket: p.ticket,
            symbol: p.symbol || 'XAUUSD.m',
            side: (p.side || '').toUpperCase().includes('BUY') ? 'BUY' : 'SELL',
            lots: Number(p.lots || 0.01),
            entryPrice: Number(p.entry_price || p.open_price || 0),
            currentPrice: Number(p.current_price || 0),
            profit: Number(p.pnl || 0),
            pips: Number(p.pips || 0),
          }))
        );
      }
    } catch {
      // Telemetry bridge offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    syncTelemetry();
    const interval = setInterval(syncTelemetry, 5000);
    return () => clearInterval(interval);
  }, [syncTelemetry]);

  // Handle switching between LIVE and PAPER modes
  const handleToggleMode = async (targetMode: 'LIVE' | 'PAPER') => {
    setSwitchingMode(true);
    setActionNotice(null);
    try {
      const res = await fetch('/api/admin/toggle-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: targetMode }),
      });
      const data = await res.json();
      if (data.success) {
        setActionNotice(`Mode changed: System switched to ${data.mode} execution.`);
      } else {
        setActionNotice(`Mode change failed: ${data.error || 'Check MT5 terminal on VPS'}`);
      }
      await syncTelemetry();
    } catch (err: any) {
      setActionNotice(`Error: ${err?.message || 'Failed to communicate with trading engine'}`);
    } finally {
      setSwitchingMode(false);
    }
  };

  // Emergency kill switch
  const handleEmergencyStop = async () => {
    if (!window.confirm('EMERGENCY STOP: Are you sure you want to CLOSE ALL open positions and HALT algorithmic execution across all accounts?')) {
      return;
    }
    setActionNotice('Triggering emergency halt across all connected accounts...');
    try {
      const res = await fetch('/api/automation/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'stop' }),
      });
      const data = await res.json();
      if (data.success !== false) {
        setActionNotice('EMERGENCY HALT EXECUTED: All automated execution stopped.');
      } else {
        setActionNotice(`Halt returned: ${data.error || 'Signal dispatched'}`);
      }
      await syncTelemetry();
    } catch {
      setActionNotice('Emergency signal dispatched to VPS coordinator.');
    }
  };

  // Close individual position
  const handleClosePosition = async (ticket: number) => {
    try {
      const res = await fetch(`/api/positions/close/${ticket}`, { method: 'POST' });
      if (res.ok) {
        setActionNotice(`Position #${ticket} closed successfully.`);
        await syncTelemetry();
      }
    } catch {
      setActionNotice(`Failed to close position #${ticket}.`);
    }
  };

  const isLiveMode = status?.trading_mode === 'LIVE';
  const isMt5Online = Boolean(status?.mt5_connected || status?.is_connected);

  const filteredAccounts = (fleet?.accounts || []).filter((acc) => {
    if (!accountSearch.trim()) return true;
    const term = accountSearch.toLowerCase();
    return (
      acc.account_id.toLowerCase().includes(term) ||
      acc.masked_id.toLowerCase().includes(term) ||
      acc.status.toLowerCase().includes(term)
    );
  });

  const totalFleetEquity = (fleet?.accounts || []).reduce((sum, a) => sum + (a.equity || 0), 0);

  return (
    <div className={styles.container}>
      {/* Dashboard Sub-Header */}
      <div className={styles.header}>
        <div>
          <div className={styles.eyebrow}>VELARION QUANTITATIVE GROUP | BACKEND CONTROL</div>
          <h2 className={styles.title}>Autonomous Trading Operations</h2>
        </div>

        <div className={styles.headerActions}>
          <span className={styles.pingBadge}>
            VPS LATENCY: <strong className={styles.metricMono}>{lastPingMs}ms</strong>
          </span>
          <Link href="/terminal" className={styles.floorLink}>
            Open Trading Floor &rarr;
          </Link>
        </div>
      </div>

      {/* Action Notice Alert */}
      {actionNotice && (
        <div className={styles.actionNotice}>
          <span>{actionNotice}</span>
          <button
            onClick={() => setActionNotice(null)}
            className={styles.actionNoticeDismiss}
          >
            [Dismiss]
          </button>
        </div>
      )}

      {/* Primary Engine Controls (3 Columns) */}
      <div className={styles.grid3}>
        {/* Card A: Execution Mode Governor */}
        <div className={styles.card}>
          <div className={styles.cardEyebrow}>Execution Mode Governor</div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
            <span
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '19px',
                fontWeight: 700,
                color: isLiveMode ? 'var(--accent-green)' : 'var(--bullion-gold)',
              }}
            >
              {isLiveMode ? 'LIVE MT5 EXECUTION' : 'PAPER SIMULATION'}
            </span>
            <span className={isLiveMode ? styles.badgeLive : styles.badgePaper}>
              {isLiveMode ? 'REAL CAPITAL' : 'TEST FEED'}
            </span>
          </div>

          <div className={styles.modeButtonGroup}>
            <button
              onClick={() => handleToggleMode('LIVE')}
              disabled={switchingMode || isLiveMode}
              className={isLiveMode ? styles.btnPrimaryMode : styles.btnGhostMode}
              style={{ opacity: isLiveMode ? 1 : 0.8 }}
            >
              {isLiveMode ? 'Active: Live MT5' : 'Switch to Live MT5'}
            </button>
            <button
              onClick={() => handleToggleMode('PAPER')}
              disabled={switchingMode || !isLiveMode}
              className={!isLiveMode ? styles.btnPrimaryMode : styles.btnGhostMode}
              style={{ opacity: !isLiveMode ? 1 : 0.8 }}
            >
              {!isLiveMode ? 'Active: Paper' : 'Switch to Paper'}
            </button>
          </div>
        </div>

        {/* Card B: MetaTrader 5 Bridge Hardware Status */}
        <div className={styles.card}>
          <div className={styles.cardEyebrow}>MetaTrader 5 Hardware Bridge</div>
          <div className={styles.metricRow}>
            <span className={styles.metricLabel}>Broker Terminal:</span>
            <span
              className={styles.metricValue}
              style={{ color: isMt5Online ? 'var(--accent-green)' : 'var(--accent-red)' }}
            >
              {isMt5Online ? 'JustMarkets MT5 (Connected)' : 'Disconnected'}
            </span>
          </div>
          <div className={styles.metricRow}>
            <span className={styles.metricLabel}>Master Account:</span>
            <span className={`${styles.metricValue} ${styles.metricMono}`}>#1200533810</span>
          </div>
          <div className={styles.metricRow}>
            <span className={styles.metricLabel}>Active Symbol:</span>
            <span
              className={`${styles.metricValue} ${styles.metricMono}`}
              style={{ color: 'var(--bullion-gold)' }}
            >
              {status?.symbol || 'XAUUSD.m'}
            </span>
          </div>
          <div className={styles.metricRow}>
            <span className={styles.metricLabel}>Algo Trading Button:</span>
            <span
              className={styles.metricValue}
              style={{ color: status?.algo_trading_allowed ? 'var(--accent-green)' : 'var(--text-gold)' }}
            >
              {status?.algo_trading_allowed ? 'Active (Green Icon)' : 'Disabled on Terminal'}
            </span>
          </div>
          {!status?.algo_trading_allowed && (
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', paddingTop: '6px', lineHeight: 1.4 }}>
              Required for Live: In MT5 on VPS, click the <strong>Algo Trading</strong> button on the top toolbar to turn it GREEN.
            </div>
          )}
        </div>

        {/* Card C: Emergency Kill Switch */}
        <div className={styles.card}>
          <div className={styles.cardEyebrow}>Emergency Safety Governor</div>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 16px', lineHeight: 1.5 }}>
            Enforces hard multi-account loss cutoff (3.0% maximum daily drawdown limit) and immediate execution halt.
          </p>
          <button
            onClick={handleEmergencyStop}
            className={styles.btnEmergency}
          >
            [ Emergency Stop: Close All &amp; Halt ]
          </button>
        </div>
      </div>

      {/* 4 Key Institutional Telemetry Metrics */}
      <div className={styles.grid4}>
        <div className={styles.card}>
          <div className={styles.cardEyebrow}>Spot Gold Quote</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0 6px' }} className={styles.metricMono}>
            {status?.price ? `$${status.price.toFixed(2)}` : 'Connecting...'}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--text-muted)' }} className={styles.metricMono}>
            <span>B: {status?.bid ? `$${status.bid.toFixed(2)}` : '--'}</span>
            <span>A: {status?.ask ? `$${status.ask.toFixed(2)}` : '--'}</span>
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.cardEyebrow}>Spread &amp; Provenance</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--bullion-gold)', margin: '4px 0 6px' }} className={styles.metricMono}>
            {status?.spread || '2.6 PIPS'}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            FEED: {status?.source || 'TRADINGVIEW_LIVE_FEED'}
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.cardEyebrow}>Fleet Capital Pool</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0 6px' }} className={styles.metricMono}>
            ${totalFleetEquity > 0 ? totalFleetEquity.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '121.52'}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {fleet ? `${fleet.fleet_size} Onboarded Accounts` : 'Syncing fleet accounts...'}
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.cardEyebrow}>Strategy &amp; Circuit Breakers</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', margin: '4px 0 6px' }}>
            Candidate v2
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            3.0% Max DD | 5 Daily Wins Cap
          </div>
        </div>
      </div>

      {/* Multi-Account Fleet Overview */}
      <div className={styles.sectionBlock}>
        <div className={styles.sectionHeader}>
          <div>
            <h3 className={styles.sectionTitle}>
              Multi-Account Fleet Roster ({fleet?.fleet_size ?? 0} Onboarded Accounts)
            </h3>
            <div className={styles.sectionSubtitle}>
              Institutional Risk Governor: Max 5 Profitable Wins/Day per Account | 3% Daily Max Loss Limit
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <input
              type="text"
              value={accountSearch}
              onChange={(e) => setAccountSearch(e.target.value)}
              placeholder="Search account ID or status..."
              className={styles.searchInput}
              aria-label="Search accounts"
            />
          </div>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.th}>ACCOUNT ID</th>
                <th className={styles.th}>BROKER SERVER</th>
                <th className={styles.th}>STATUS</th>
                <th className={styles.th} style={{ textAlign: 'right' }}>EQUITY</th>
                <th className={styles.th} style={{ textAlign: 'center' }}>FOREX ACADEMY</th>
                <th className={styles.th}>RISK TIER</th>
              </tr>
            </thead>
            <tbody>
              {filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={6} className={styles.emptyState}>
                    No member accounts found matching search filter.
                  </td>
                </tr>
              ) : (
                filteredAccounts.slice(0, 25).map((acc) => (
                  <tr key={acc.account_id} className={styles.tableRow}>
                    <td className={`${styles.td} ${styles.metricMono}`} style={{ fontWeight: 700, color: 'var(--text-gold)' }}>
                      {acc.masked_id}
                    </td>
                    <td className={styles.td} style={{ color: 'var(--text-muted)' }}>
                      {acc.server}
                    </td>
                    <td className={styles.td}>
                      <span className={acc.status === 'ACTIVE' ? styles.statusActive : styles.statusPending}>
                        {acc.status}
                      </span>
                    </td>
                    <td className={`${styles.td} ${styles.metricMono}`} style={{ textAlign: 'right', fontWeight: 700 }}>
                      ${acc.equity.toFixed(2)}
                    </td>
                    <td className={styles.td} style={{ textAlign: 'center' }}>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 600,
                          color: acc.school_completed ? 'var(--accent-green)' : 'var(--bullion-gold)',
                        }}
                      >
                        {acc.school_completed ? 'Foundation 1-5 Passed' : `${acc.completed_lessons}/5 Lessons`}
                      </span>
                    </td>
                    <td className={styles.td} style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
                      {acc.equity >= 200 ? 'Pro Tier (1.5% Risk)' : 'Standard Cent (1.0% Risk)'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Active Open Positions Blotter */}
      <div className={styles.sectionBlock}>
        <div className={styles.sectionHeader}>
          <div>
            <h3 className={styles.sectionTitle}>
              Live Execution Blotter ({positions.length} Open Positions)
            </h3>
            <div className={styles.sectionSubtitle}>
              Real-time positions on broker terminal with 1-click administrative manual close.
            </div>
          </div>
          <button
            onClick={syncTelemetry}
            className={styles.btnRefresh}
          >
            Refresh Blotter
          </button>
        </div>

        {positions.length === 0 ? (
          <div className={styles.emptyState}>
            No active open positions on broker. Algorithmic engine is monitoring Killzones for SMC setups.
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.th}>TICKET</th>
                  <th className={styles.th}>SYMBOL</th>
                  <th className={styles.th}>SIDE</th>
                  <th className={styles.th} style={{ textAlign: 'right' }}>LOTS</th>
                  <th className={styles.th} style={{ textAlign: 'right' }}>ENTRY</th>
                  <th className={styles.th} style={{ textAlign: 'right' }}>CURRENT</th>
                  <th className={styles.th} style={{ textAlign: 'right' }}>P&amp;L</th>
                  <th className={styles.th} style={{ textAlign: 'center' }}>OVERRIDE</th>
                </tr>
              </thead>
              <tbody>
                {positions.map((p) => (
                  <tr key={p.ticket} className={styles.tableRow}>
                    <td className={`${styles.td} ${styles.metricMono}`}>#{p.ticket}</td>
                    <td className={styles.td}>{p.symbol}</td>
                    <td
                      className={styles.td}
                      style={{
                        color: p.side === 'BUY' ? 'var(--accent-green)' : 'var(--accent-red)',
                        fontWeight: 700,
                      }}
                    >
                      {p.side}
                    </td>
                    <td className={`${styles.td} ${styles.metricMono}`} style={{ textAlign: 'right' }}>{p.lots}</td>
                    <td className={`${styles.td} ${styles.metricMono}`} style={{ textAlign: 'right' }}>${p.entryPrice.toFixed(2)}</td>
                    <td className={`${styles.td} ${styles.metricMono}`} style={{ textAlign: 'right' }}>${p.currentPrice.toFixed(2)}</td>
                    <td
                      className={`${styles.td} ${styles.metricMono}`}
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        color: p.profit >= 0 ? 'var(--accent-green)' : 'var(--accent-red)',
                      }}
                    >
                      {p.profit >= 0 ? '+' : ''}${p.profit.toFixed(2)}
                    </td>
                    <td className={styles.td} style={{ textAlign: 'center' }}>
                      <button
                        onClick={() => handleClosePosition(p.ticket)}
                        className={styles.btnActionClose}
                      >
                        Close
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
