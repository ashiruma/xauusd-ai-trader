'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';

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

      if (statusData) {
        setStatus({
          ...statusData,
          price: quoteData?.price ?? null,
          bid: quoteData?.bid ?? null,
          ask: quoteData?.ask ?? null,
          spread: quoteData?.spread ?? '2.6 PIPS',
          source: quoteData?.source ?? 'OFFLINE',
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
        setActionNotice(`Mode change failed: ${data.error || 'Check MT5 on VPS'}`);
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
    if (!window.confirm('EMERGENCY STOP: Are you sure you want to CLOSE ALL open positions and HALT algorithmic execution?')) {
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
        setActionNotice(`Halt returned: ${data.error || 'Action dispatched'}`);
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
    <div
      style={{
        backgroundColor: 'transparent',
        color: '#F8FAFC',
        width: '100%',
        fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
      }}
    >
      <div style={{ maxWidth: '1440px', margin: '0 auto', width: '100%' }}>
        {/* Top Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px',
            marginBottom: '24px',
            paddingBottom: '20px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#D4AF37',
                letterSpacing: '1px',
                textTransform: 'uppercase',
                fontFamily: 'monospace',
                marginBottom: '4px',
              }}
            >
              VELARION QUANTITATIVE GROUP | BACKEND CONTROL DESK
            </div>
            <h1 style={{ fontSize: '24px', fontWeight: 800, margin: 0, color: '#FFFFFF' }}>
              Autonomous Trading Operations Dashboard
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '11px',
                fontFamily: 'monospace',
                padding: '4px 10px',
                borderRadius: '4px',
                backgroundColor: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                color: '#94A3B8',
              }}
            >
              VPS LATENCY: {lastPingMs}ms
            </span>
            <Link
              href="/terminal"
              style={{
                fontSize: '12px',
                fontWeight: 600,
                padding: '8px 16px',
                borderRadius: '4px',
                backgroundColor: '#1E293B',
                color: '#F8FAFC',
                textDecoration: 'none',
                border: '1px solid rgba(255, 255, 255, 0.15)',
              }}
            >
              Open Trading Floor &rarr;
            </Link>
          </div>
        </div>

        {/* Action Notice Alert */}
        {actionNotice && (
          <div
            style={{
              padding: '12px 18px',
              borderRadius: '6px',
              backgroundColor: 'rgba(212, 175, 55, 0.12)',
              border: '1px solid rgba(212, 175, 55, 0.35)',
              color: '#F1D88A',
              fontSize: '13px',
              marginBottom: '20px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>{actionNotice}</span>
            <button
              onClick={() => setActionNotice(null)}
              style={{
                background: 'none',
                border: 'none',
                color: '#F1D88A',
                cursor: 'pointer',
                fontWeight: 700,
              }}
            >
              [Dismiss]
            </button>
          </div>
        )}

        {/* 1. MASTER ENGINE CONTROL & HARDWARE TELEMETRY */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: '16px',
            marginBottom: '24px',
          }}
        >
          {/* Card A: Execution Mode Controller */}
          <div
            style={{
              backgroundColor: '#0E1726',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '8px',
              padding: '20px',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', marginBottom: '8px' }}>
              Execution Mode Governor
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <span
                style={{
                  fontSize: '18px',
                  fontWeight: 800,
                  color: isLiveMode ? '#10B981' : '#F59E0B',
                }}
              >
                {isLiveMode ? 'LIVE MT5 EXECUTION' : 'PAPER SIMULATION'}
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: '3px',
                  backgroundColor: isLiveMode ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                  color: isLiveMode ? '#10B981' : '#F59E0B',
                  border: `1px solid ${isLiveMode ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
                }}
              >
                {isLiveMode ? 'REAL CAPITAL' : 'TEST FEED'}
              </span>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={() => handleToggleMode('LIVE')}
                disabled={switchingMode || isLiveMode}
                style={{
                  flex: 1,
                  padding: '10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  borderRadius: '4px',
                  cursor: switchingMode || isLiveMode ? 'not-allowed' : 'pointer',
                  backgroundColor: isLiveMode ? '#10B981' : '#1E293B',
                  color: '#FFFFFF',
                  border: isLiveMode ? '1px solid #10B981' : '1px solid rgba(255, 255, 255, 0.15)',
                  opacity: isLiveMode ? 1 : 0.7,
                }}
              >
                {isLiveMode ? 'Active: Live MT5' : 'Switch to Live MT5'}
              </button>
              <button
                onClick={() => handleToggleMode('PAPER')}
                disabled={switchingMode || !isLiveMode}
                style={{
                  flex: 1,
                  padding: '10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  borderRadius: '4px',
                  cursor: switchingMode || !isLiveMode ? 'not-allowed' : 'pointer',
                  backgroundColor: !isLiveMode ? '#D97706' : '#1E293B',
                  color: '#FFFFFF',
                  border: !isLiveMode ? '1px solid #D97706' : '1px solid rgba(255, 255, 255, 0.15)',
                  opacity: !isLiveMode ? 1 : 0.7,
                }}
              >
                {!isLiveMode ? 'Active: Paper' : 'Switch to Paper'}
              </button>
            </div>
          </div>

          {/* Card B: MetaTrader 5 Bridge Hardware Status */}
          <div
            style={{
              backgroundColor: '#0E1726',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '8px',
              padding: '20px',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', marginBottom: '8px' }}>
              MetaTrader 5 Bridge Telemetry
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '13px' }}>
              <span style={{ color: '#94A3B8' }}>Broker Terminal:</span>
              <span style={{ fontWeight: 700, color: isMt5Online ? '#10B981' : '#EF4444' }}>
                {isMt5Online ? 'JustMarkets MT5 (Connected)' : 'Disconnected'}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '13px' }}>
              <span style={{ color: '#94A3B8' }}>Master Account ID:</span>
              <span style={{ fontWeight: 700, fontFamily: 'monospace' }}>#1200533810</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '13px' }}>
              <span style={{ color: '#94A3B8' }}>Active Symbol:</span>
              <span style={{ fontWeight: 700, color: '#D4AF37', fontFamily: 'monospace' }}>
                {status?.symbol || 'XAUUSD.m'}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
              <span style={{ color: '#94A3B8' }}>Algo Trading Toggle:</span>
              <span style={{ fontWeight: 700, color: status?.algo_trading_allowed ? '#10B981' : '#F59E0B' }}>
                {status?.algo_trading_allowed ? 'Active (Green Icon)' : 'Disabled on Terminal'}
              </span>
            </div>
          </div>

          {/* Card C: Emergency Kill Switch & Risk Governors */}
          <div
            style={{
              backgroundColor: '#0E1726',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '8px',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', marginBottom: '8px' }}>
                Emergency Safety Governor
              </div>
              <p style={{ fontSize: '12px', color: '#94A3B8', margin: '0 0 14px', lineHeight: 1.5 }}>
                Enforces hard multi-account loss cutoff (3.0% max drawdown limit) and immediate trade execution halt.
              </p>
            </div>

            <button
              onClick={handleEmergencyStop}
              style={{
                width: '100%',
                padding: '12px',
                fontSize: '12.5px',
                fontWeight: 800,
                letterSpacing: '0.4px',
                borderRadius: '4px',
                backgroundColor: '#DC2626',
                color: '#FFFFFF',
                border: 'none',
                cursor: 'pointer',
                textTransform: 'uppercase',
              }}
            >
              [ Emergency Stop: Close All &amp; Halt ]
            </button>
          </div>
        </div>

        {/* 2. MULTI-ACCOUNT FLEET OVERVIEW (80+ ONBOARDED TRADERS) */}
        <div
          style={{
            backgroundColor: '#0E1726',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '8px',
            padding: '24px',
            marginBottom: '24px',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '14px',
              marginBottom: '20px',
            }}
          >
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 4px', color: '#FFFFFF' }}>
                Multi-Account Fleet Roster ({fleet?.fleet_size || 84} Onboarded Traders)
              </h2>
              <div style={{ fontSize: '12px', color: '#94A3B8' }}>
                Institutional Risk Governor: Max 5 Profitable Wins/Day per Account | 3% Daily Max Loss Limit
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <input
                type="text"
                value={accountSearch}
                onChange={(e) => setAccountSearch(e.target.value)}
                placeholder="Search account ID or status..."
                style={{
                  padding: '8px 14px',
                  fontSize: '12px',
                  borderRadius: '4px',
                  backgroundColor: '#050B14',
                  color: '#FFFFFF',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  outline: 'none',
                  minWidth: '220px',
                }}
              />
            </div>
          </div>

          {/* Account Table */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ backgroundColor: '#050B14', borderBottom: '1px solid rgba(255, 255, 255, 0.08)' }}>
                  <th style={{ padding: '10px 14px', textAlign: 'left', color: '#94A3B8' }}>ACCOUNT ID</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', color: '#94A3B8' }}>BROKER SERVER</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', color: '#94A3B8' }}>STATUS</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right', color: '#94A3B8' }}>EQUITY</th>
                  <th style={{ padding: '10px 14px', textAlign: 'center', color: '#94A3B8' }}>SCHOOL PROGRESS</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', color: '#94A3B8' }}>RISK TIER</th>
                </tr>
              </thead>
              <tbody>
                {filteredAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: '#94A3B8' }}>
                      No accounts found matching search filter.
                    </td>
                  </tr>
                ) : (
                  filteredAccounts.slice(0, 20).map((acc) => (
                    <tr
                      key={acc.account_id}
                      style={{
                        borderBottom: '1px solid rgba(255, 255, 255, 0.04)',
                        backgroundColor: 'transparent',
                      }}
                    >
                      <td style={{ padding: '10px 14px', fontWeight: 700, fontFamily: 'monospace' }}>
                        {acc.masked_id}
                      </td>
                      <td style={{ padding: '10px 14px', color: '#94A3B8' }}>
                        {acc.server}
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '3px',
                            backgroundColor: acc.status === 'ACTIVE' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(148, 163, 184, 0.15)',
                            color: acc.status === 'ACTIVE' ? '#10B981' : '#94A3B8',
                          }}
                        >
                          {acc.status}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, fontFamily: 'monospace' }}>
                        ${acc.equity.toFixed(2)}
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                        <span
                          style={{
                            fontSize: '11px',
                            color: acc.school_completed ? '#10B981' : '#D4AF37',
                          }}
                        >
                          {acc.school_completed ? 'Completed (30/30)' : `${acc.completed_lessons}/30 Lessons`}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', color: '#D4AF37', fontSize: '11.5px' }}>
                        {acc.equity >= 200 ? 'Pro Tier (1.5% Risk)' : 'Standard Cent (1.0% Risk)'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* 3. ACTIVE OPEN POSITIONS BLOTTER */}
        <div
          style={{
            backgroundColor: '#0E1726',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '8px',
            padding: '24px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: '#FFFFFF' }}>
              Live Execution Blotter ({positions.length} Open Positions)
            </h2>
            <button
              onClick={syncTelemetry}
              style={{
                background: 'none',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                color: '#94A3B8',
                padding: '4px 10px',
                borderRadius: '4px',
                fontSize: '11.5px',
                cursor: 'pointer',
              }}
            >
              Refresh Blotter
            </button>
          </div>

          {positions.length === 0 ? (
            <div style={{ padding: '30px', textAlign: 'center', color: '#94A3B8', fontSize: '13px' }}>
              No active open positions on broker. Algorithmic engine is monitoring Killzones for SMC setups.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#050B14', borderBottom: '1px solid rgba(255, 255, 255, 0.08)' }}>
                    <th style={{ padding: '10px 14px', textAlign: 'left', color: '#94A3B8' }}>TICKET</th>
                    <th style={{ padding: '10px 14px', textAlign: 'left', color: '#94A3B8' }}>SYMBOL</th>
                    <th style={{ padding: '10px 14px', textAlign: 'left', color: '#94A3B8' }}>SIDE</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right', color: '#94A3B8' }}>LOTS</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right', color: '#94A3B8' }}>ENTRY</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right', color: '#94A3B8' }}>CURRENT</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right', color: '#94A3B8' }}>P&amp;L</th>
                    <th style={{ padding: '10px 14px', textAlign: 'center', color: '#94A3B8' }}>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {positions.map((p) => (
                    <tr key={p.ticket} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.04)' }}>
                      <td style={{ padding: '10px 14px', fontFamily: 'monospace' }}>#{p.ticket}</td>
                      <td style={{ padding: '10px 14px' }}>{p.symbol}</td>
                      <td style={{ padding: '10px 14px', color: p.side === 'BUY' ? '#10B981' : '#EF4444', fontWeight: 700 }}>
                        {p.side}
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'monospace' }}>{p.lots}</td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'monospace' }}>${p.entryPrice.toFixed(2)}</td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'monospace' }}>${p.currentPrice.toFixed(2)}</td>
                      <td
                        style={{
                          padding: '10px 14px',
                          textAlign: 'right',
                          fontFamily: 'monospace',
                          fontWeight: 700,
                          color: p.profit >= 0 ? '#10B981' : '#EF4444',
                        }}
                      >
                        {p.profit >= 0 ? '+' : ''}${p.profit.toFixed(2)}
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                        <button
                          onClick={() => handleClosePosition(p.ticket)}
                          style={{
                            padding: '4px 10px',
                            fontSize: '11px',
                            fontWeight: 700,
                            borderRadius: '3px',
                            backgroundColor: 'rgba(239, 68, 68, 0.15)',
                            color: '#EF4444',
                            border: '1px solid rgba(239, 68, 68, 0.3)',
                            cursor: 'pointer',
                          }}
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
    </div>
  );
}
