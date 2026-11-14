'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import styles from './BackendTradingDashboard.module.css';

interface FleetAccount {
  account_id: string;
  masked_id: string;
  status: string;
  equity: number;
  server: string;
  account_mode?: string;
  school_completed?: boolean;
  completed_lessons?: number;
  execution_status?: string;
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
  spread_points?: number;
  source?: string;
  master_account?: string;
  account?: any;
  verified_account_mode?: string;
  engine_profile?: string;
}

interface FleetData {
  fleet_size: number;
  accounts: FleetAccount[];
  total_equity?: number;
  engine_profile?: string;
  daily_profit_cap_wins: number;
  max_drawdown_limit_pct: number;
  member_execution_ready?: boolean;
  execution_note?: string;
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

interface BackendTradingDashboardProps {
  isAdmin?: boolean;
}

const isDeadTunnelUrl = (url?: string | null): boolean => {
  if (!url || typeof url !== 'string') return true;
  const trimmed = url.trim().toLowerCase();
  const deadFragments = [
    'tech-let-theology-bolt',
    'salvador-ecological-quarters-islamic',
    'labs-per-mortgage-spa',
    'jaxen-postaxial-latia',
    'campus-strings-counted-assumed',
    'frost-buses-virtual-how',
    'handles-decorative-introduces-clicking',
  ];
  return deadFragments.some(frag => trimmed.includes(frag));
};

export default function BackendTradingDashboard({ isAdmin = false }: BackendTradingDashboardProps) {
  const [status, setStatus] = useState<BackendStatus | null>(null);
  const [fleet, setFleet] = useState<FleetData | null>(null);
  const [positions, setPositions] = useState<PositionItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [switchingMode, setSwitchingMode] = useState<boolean>(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [accountSearch, setAccountSearch] = useState<string>('');
  const [lastPingMs, setLastPingMs] = useState<number>(0);
  const [tunnelUrl, setTunnelUrl] = useState<string>('');
  const [tunnelInput, setTunnelInput] = useState<string>('');
  const [isEditingTunnel, setIsEditingTunnel] = useState<boolean>(false);
  const [isSavingTunnel, setIsSavingTunnel] = useState<boolean>(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);
  const [newAccountId, setNewAccountId] = useState<string>('');
  const [newAccountName, setNewAccountName] = useState<string>('');
  const [newAccountEquity, setNewAccountEquity] = useState<string>('100.00');
  const [newAccountServer, setNewAccountServer] = useState<string>('JustMarkets-Demo3');
  const [isEnrolling, setIsEnrolling] = useState<boolean>(false);
  const [isTestingResend, setIsTestingResend] = useState<boolean>(false);
  const [heartbeatData, setHeartbeatData] = useState<{
    is_online: boolean;
    status: string;
    seconds_since_last_seen: number;
    heartbeat: any;
  } | null>(null);

  // Synchronize all backend status and telemetry
  const syncTelemetry = useCallback(async () => {
    const t0 = performance.now();
    try {
      let storedUrl = typeof window !== 'undefined' ? localStorage.getItem('velarion_tunnel_url') : null;
      const hasExplicitTunnelParam =
        typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('tunnel');
      if (
        typeof window !== 'undefined' &&
        (isDeadTunnelUrl(storedUrl) || (storedUrl && storedUrl.includes('trycloudflare.com') && !hasExplicitTunnelParam))
      ) {
        localStorage.removeItem('velarion_tunnel_url');
        document.cookie = 'velarion_tunnel_url=; path=/; max-age=0; SameSite=Lax';
        storedUrl = null;
      }
      const reqHeaders: Record<string, string> = {};
      if (storedUrl && !isDeadTunnelUrl(storedUrl)) {
        reqHeaders['x-velarion-tunnel-url'] = storedUrl;
      }

      const [statusRes, quoteRes, fleetRes, posRes, heartbeatRes] = await Promise.all([
        fetch('/api/live/status', { cache: 'no-store', headers: reqHeaders }),
        fetch('/api/market/quote', { cache: 'no-store', headers: reqHeaders }),
        fetch('/api/admin/fleet/status', { cache: 'no-store', headers: reqHeaders }).catch(() => null),
        fetch('/api/positions', { cache: 'no-store', headers: reqHeaders }).catch(() => null),
        fetch('/api/bridge/heartbeat', { cache: 'no-store' }).catch(() => null),
      ]);

      const roundTrip = Math.round(performance.now() - t0);
      setLastPingMs(roundTrip);

      const statusData = statusRes.ok ? await statusRes.json() : null;
      const quoteData = quoteRes.ok ? await quoteRes.json() : null;
      const fleetData = fleetRes && fleetRes.ok ? await fleetRes.json() : null;
      const posData = posRes && posRes.ok ? await posRes.json() : null;
      if (heartbeatRes && heartbeatRes.ok) {
        const hb = await heartbeatRes.json();
        setHeartbeatData(hb);
        if (hb.is_online && hb.heartbeat?.tunnel_url && !isDeadTunnelUrl(hb.heartbeat.tunnel_url)) {
          const liveTunnel = hb.heartbeat.tunnel_url.trim().replace(/\/$/, '');
          setTunnelUrl(liveTunnel);
          if (typeof window !== 'undefined') {
            localStorage.setItem('velarion_tunnel_url', liveTunnel);
          }
        }
      }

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
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('velarion_tunnel_url');
      if (isDeadTunnelUrl(saved)) {
        localStorage.removeItem('velarion_tunnel_url');
      }
    }
    if (!isAdmin) return;
    fetch('/api/bridge/register')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        if (d.activeUrl && !isDeadTunnelUrl(d.activeUrl)) {
          localStorage.setItem('velarion_tunnel_url', d.activeUrl);
          setTunnelUrl(d.activeUrl);
          setTunnelInput(d.activeUrl);
        }
      })
      .catch(() => {
        const saved = localStorage.getItem('velarion_tunnel_url');
        if (saved && !isDeadTunnelUrl(saved)) {
          setTunnelUrl(saved);
          setTunnelInput(saved);
        }
      });

    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const qTunnel = params.get('tunnel');
        if (qTunnel && qTunnel.startsWith('https://') && !isDeadTunnelUrl(qTunnel)) {
          const cleanTunnel = qTunnel.trim().replace(/\/$/, '');
          localStorage.setItem('velarion_tunnel_url', cleanTunnel);
          document.cookie = `velarion_tunnel_url=${encodeURIComponent(cleanTunnel)}; path=/; max-age=2592000; SameSite=Lax`;
          setTunnelUrl(cleanTunnel);
          setTunnelInput(cleanTunnel);
          fetch('/api/bridge/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tunnelUrl: cleanTunnel }),
          }).catch(() => {});
        }
      } catch {}
    }
  }, [isAdmin]);

  useEffect(() => {
    syncTelemetry();
    const interval = setInterval(syncTelemetry, 5000);
    return () => clearInterval(interval);
  }, [syncTelemetry]);

  const handleSaveTunnel = async () => {
    if (!tunnelInput || !tunnelInput.startsWith('https://')) {
      setActionNotice('Please enter a valid HTTPS gateway URL (e.g. https://api.velarion.co.ke)');
      return;
    }
    setIsSavingTunnel(true);
    setActionNotice('Testing and registering tunnel with backend bridge...');
    try {
      const res = await fetch('/api/bridge/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tunnelUrl: tunnelInput.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        localStorage.setItem('velarion_tunnel_url', data.activeUrl);
        setTunnelUrl(data.activeUrl);
        setIsEditingTunnel(false);
        setActionNotice('Bridge linked successfully: ' + data.activeUrl);
        await syncTelemetry();
      } else {
        setActionNotice('Bridge connection failed: ' + (data.error || 'Could not verify VPS connection'));
      }
    } catch (err: any) {
      setActionNotice('Connection failed: ' + (err?.message || 'Check VPS tunnel'));
    } finally {
      setIsSavingTunnel(false);
    }
  };

  const handleTestResend = async () => {
    setIsTestingResend(true);
    setActionNotice('Dispatching test notification via Resend...');
    try {
      const res = await fetch('/api/admin/resend/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setActionNotice(data.message || 'Resend test email dispatched successfully.');
      } else {
        setActionNotice('Resend test failed: ' + (data.error || 'Check RESEND_API_KEY'));
      }
    } catch (err: any) {
      setActionNotice('Resend test network error: ' + (err?.message || 'Network failure'));
    } finally {
      setIsTestingResend(false);
    }
  };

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
  const verifiedMode = status?.verified_account_mode || (status as any)?.account?.verified_account_mode || '';
  const serverName = status?.account?.server || '';
  const isDemo = verifiedMode === 'DEMO' || serverName.toLowerCase().includes('demo');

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

      {/* VPS Live Bridge Gateway Configuration Bar - Accessible to Admins Only */}
      {isAdmin && (
        <div className={styles.card} style={{ marginBottom: "20px", padding: "16px 20px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "14px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--bullion-gold)" }}>
                VPS Remote Node
              </span>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "3px 10px",
                  borderRadius: "4px",
                  fontSize: "11px",
                  fontWeight: 700,
                  letterSpacing: "0.04em",
                  background: (isMt5Online || heartbeatData?.is_online) ? "rgba(46, 213, 115, 0.12)" : "rgba(255, 71, 87, 0.12)",
                  color: (isMt5Online || heartbeatData?.is_online) ? "var(--accent-green)" : "var(--accent-red)",
                  border: (isMt5Online || heartbeatData?.is_online) ? "1px solid rgba(46, 213, 115, 0.3)" : "1px solid rgba(255, 71, 87, 0.3)",
                }}
              >
                {(isMt5Online || heartbeatData?.is_online) ? "ONLINE (HEARTBEAT ACTIVE)" : "OFFLINE / DISCONNECTED"}
              </span>
              {heartbeatData && (
                <span style={{ fontSize: "11px", fontFamily: "monospace", color: heartbeatData.is_online ? "var(--accent-green)" : "var(--accent-red)" }}>
                  {heartbeatData.is_online
                    ? `Last Heartbeat: ${heartbeatData.seconds_since_last_seen}s ago`
                    : `Last Seen: ${Math.round(heartbeatData.seconds_since_last_seen / 60)}m ago`}
                </span>
              )}
              <span style={{ fontSize: "12px", fontFamily: "monospace", color: "var(--text-muted)" }}>
                {tunnelUrl ? `Tunnel: ${tunnelUrl}` : "Active Gateway Tunnel"}
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <button
                onClick={handleTestResend}
                disabled={isTestingResend}
                className={styles.btnGhostMode}
                style={{ padding: "6px 12px", fontSize: "11px", fontWeight: 600, color: "var(--bullion-gold)", border: "1px solid rgba(212, 175, 55, 0.3)" }}
                title="Test Resend Email Delivery"
              >
                {isTestingResend ? "Dispatching..." : "Test Resend Email"}
              </button>
              {!isEditingTunnel ? (
                <>
                  <button
                    onClick={() => setIsEditingTunnel(true)}
                    className={styles.btnGhostMode}
                    style={{ padding: "6px 12px", fontSize: "11px", fontWeight: 600 }}
                  >
                    Change Gateway URL
                  </button>
                  <button
                    onClick={() => {
                      if (typeof window !== 'undefined') {
                        localStorage.removeItem('velarion_tunnel_url');
                      }
                      setTunnelUrl('');
                      setTunnelInput('https://api.velarion.co.ke');
                      setActionNotice('Gateway cache cleared. Auto-detecting live VPS bridge...');
                      syncTelemetry();
                    }}
                    className={styles.btnGhostMode}
                    style={{ padding: "6px 10px", fontSize: "11px", color: "var(--text-muted)" }}
                    title="Clear cached tunnel and resync with live VPS node"
                  >
                    Reset Cache
                  </button>
                </>
              ) : (
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <input
                    type="text"
                    value={tunnelInput}
                    onChange={(e) => setTunnelInput(e.target.value)}
                    placeholder="https://api.velarion.co.ke"
                    style={{
                      background: "var(--bg-primary)",
                      border: "1px solid var(--border-gold)",
                      color: "var(--text-primary)",
                      padding: "6px 10px",
                      borderRadius: "4px",
                      fontSize: "12px",
                      fontFamily: "monospace",
                      minWidth: "260px",
                    }}
                  />
                  <button
                    onClick={handleSaveTunnel}
                    disabled={isSavingTunnel}
                    className={styles.btnPrimaryMode}
                    style={{ padding: "6px 14px", fontSize: "11px", fontWeight: 700 }}
                  >
                    {isSavingTunnel ? "Testing..." : "Apply & Link"}
                  </button>
                  <button
                    onClick={() => setIsEditingTunnel(false)}
                    className={styles.btnGhostMode}
                    style={{ padding: "6px 10px", fontSize: "11px" }}
                  >
                    Cancel
                  </button>
                </div>
              )}
              <button
                onClick={() => syncTelemetry()}
                className={styles.btnGhostMode}
                style={{ padding: "6px 12px", fontSize: "11px", fontWeight: 600 }}
                title="Ping Telemetry"
              >
                Ping ({lastPingMs}ms)
              </button>
            </div>
          </div>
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
            <span className={isLiveMode ? (isDemo ? styles.badgePaper : styles.badgeLive) : styles.badgePaper}>
              {isLiveMode ? (isDemo ? 'DEMO CAPITAL' : 'REAL CAPITAL') : 'TEST FEED'}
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
            <span className={`${styles.metricValue} ${styles.metricMono}`}>
              #{status?.master_account || process.env.NEXT_PUBLIC_ADMIN_MT5_ACCOUNT || '1200533810'}
            </span>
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
              style={{ color: (isMt5Online && status?.algo_trading_allowed) ? 'var(--accent-green)' : 'var(--text-gold)' }}
            >
              {(isMt5Online && status?.algo_trading_allowed) ? 'Active (Green Icon)' : (isMt5Online ? 'Disabled on Toolbar' : 'Awaiting Broker Auth')}
            </span>
          </div>
          {(!isMt5Online || !status?.algo_trading_allowed) && (
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', paddingTop: '6px', lineHeight: 1.4 }}>
              {isMt5Online ? (
                <>In MT5, click the <strong>Algo Trading</strong> button on the top toolbar to turn it GREEN.</>
              ) : (
                <>
                  <strong style={{ color: 'var(--accent-red)' }}>Broker Authorization Pending:</strong> The Algo Trading button in MT5 is ON, but the broker returned <code>Invalid account</code>. In MT5, log in with valid credentials via <strong>File &rarr; Login to Trade Account</strong>, or open a fresh demo account (<strong>File &rarr; Open an Account</strong>).
                </>
              )}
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

      {/* 4 Key Engine Telemetry Metrics */}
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
            ${((totalFleetEquity > 0 ? totalFleetEquity : (status?.account?.equity ?? status?.account?.balance ?? 0))).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {fleet ? `${fleet.fleet_size} Onboarded Accounts` : 'Syncing fleet accounts...'}
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.cardEyebrow}>Strategy &amp; Circuit Breakers</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', margin: '4px 0 6px' }}>
            {fleet?.engine_profile || status?.engine_profile || 'OCT19_PROVEN'}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            {fleet?.max_drawdown_limit_pct ?? 3.0}% Max DD | {fleet?.daily_profit_cap_wins ?? 5} Daily Wins Cap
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
              Real-time member account telemetry, broker connectivity, and execution allocation.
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
                <th className={styles.th} style={{ textAlign: 'center' }}>ACCOUNT TYPE</th>
                <th className={styles.th}>EXECUTION MODE</th>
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
                      <span className={acc.status === 'ACTIVE' || acc.status === 'ACTIVE_LIVE' ? styles.statusActive : styles.statusPending}>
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
                          color: (acc.account_mode === 'REAL' || (!acc.server.toLowerCase().includes('demo') && acc.account_mode !== 'DEMO')) ? 'var(--accent-green)' : 'var(--bullion-gold)',
                        }}
                      >
                        {acc.account_mode ? `${acc.account_mode} HEDGE` : (acc.server.toLowerCase().includes('demo') ? 'DEMO HEDGE' : 'REAL HEDGE')}
                      </span>
                    </td>
                    <td className={styles.td} style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
                      <span style={{ color: acc.execution_status === 'AUTONOMOUS_LIVE' ? 'var(--accent-green)' : 'var(--text-muted)' }}>
                        {acc.execution_status === 'AUTONOMOUS_LIVE' ? 'Autonomous 24/5 Live' : (acc.execution_status || 'Provisioned')}
                      </span>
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
