'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';

interface PositionItem {
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  lots: number;
  openPrice: number;
  currentPrice: number;
  stopLoss?: number;
  takeProfit?: number;
  profit: number;
  pips: number;
  openTime?: string;
}

interface ClosedTradeItem {
  id: string;
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  lots: number;
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  pips: number;
  closeTime: string;
  exitReason: string;
}

interface CandidateSetup {
  strategy_id: string;
  symbol: string;
  side: string;
  entry: number;
  stop_loss: number;
  take_profit: number;
  risk_reward: number;
  reason: string;
  timestamp: string;
}

interface FusedSignal {
  signal_id: string;
  timestamp: string;
  symbol: string;
  side: string;
  entry: number;
  stop_loss: number;
  take_profit: number;
  risk_reward: number;
  confidence: number;
  strategy_id: string;
  market_regime: string;
  reasons: string[];
}

export default function TradingViewTerminal({ accountId = '15295453' }: { accountId?: string }) {
  const [activeTab, setActiveTab] = useState<'positions' | 'history' | 'signals' | 'governor'>('positions');
  const [activeSymbol, setActiveSymbol] = useState<string>('OANDA:XAUUSD');
  const [activeInterval, setActiveInterval] = useState<string>('15');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [closingTickets, setClosingTickets] = useState<Set<number>>(new Set());
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Live Telemetry & Bridge
  const [isBridgeConnected, setIsBridgeConnected] = useState<boolean>(false);
  const [balance, setBalance] = useState<number>(0);
  const [equity, setEquity] = useState<number>(0);
  const [floatingPnl, setFloatingPnl] = useState<number>(0);
  const [realizedPnl, setRealizedPnl] = useState<number>(0);
  const [dailyPnl, setDailyPnl] = useState<number>(0);
  const [weeklyPnl, setWeeklyPnl] = useState<number>(0);
  const [monthlyPnl, setMonthlyPnl] = useState<number>(0);
  const [dailyTradesCount, setDailyTradesCount] = useState<number>(0);
  const [weeklyTradesCount, setWeeklyTradesCount] = useState<number>(0);
  const [monthlyTradesCount, setMonthlyTradesCount] = useState<number>(0);
  const [positions, setPositions] = useState<PositionItem[]>([]);
  const [closedTrades, setClosedTrades] = useState<ClosedTradeItem[]>([]);
  const [lastSyncTime, setLastSyncTime] = useState<string>('');
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const defaultAdmin = process.env.NEXT_PUBLIC_ADMIN_MT5_ACCOUNT || '15295453';
  const initialAccount = (!accountId || accountId === '1200533810') ? defaultAdmin : accountId;
  const [liveAccountNumber, setLiveAccountNumber] = useState<string>(initialAccount);
  const [brokerGatewayName, setBrokerGatewayName] = useState<string>('JustMarkets Ltd (Raw ECN)');
  const [brokerServer, setBrokerServer] = useState<string | null>(null);

  // Quote & Microstructure
  const [bidPrice, setBidPrice] = useState<number>(0);
  const [askPrice, setAskPrice] = useState<number>(0);
  const [spreadPips, setSpreadPips] = useState<number>(0);
  const [spreadPoints, setSpreadPoints] = useState<number>(0);
  const [marketRegime, setMarketRegime] = useState<string>('RANGE');
  const [trendDescription, setTrendDescription] = useState<string>('Range-bound consolidation');

  // AI Quant Signals & Autonomous Execution
  const [fusedSignal, setFusedSignal] = useState<FusedSignal | null>(null);
  const [candidateSetups, setCandidateSetups] = useState<CandidateSetup[]>([]);
  const [isAutoTradingActive, setIsAutoTradingActive] = useState<boolean>(true);
  const [isTogglingAuto, setIsTogglingAuto] = useState<boolean>(false);
  const [isMt5AlgoAllowed, setIsMt5AlgoAllowed] = useState<boolean>(true);

  const displayAccount = (!liveAccountNumber || liveAccountNumber === '1200533810') ? defaultAdmin : liveAccountNumber;
  const totalTradesCount = closedTrades.length;
  const winCount = closedTrades.filter((t) => t.pnl > 0).length;
  const computedWinRate = totalTradesCount > 0 ? ((winCount / totalTradesCount) * 100).toFixed(1) : '0.0';
  const computedTotalPips = Number(closedTrades.reduce((acc, t) => acc + (t.pips || 0), 0).toFixed(1));
  const computedTotalPnl = closedTrades.length > 0
    ? Number(closedTrades.reduce((acc, t) => acc + (t.pnl || 0), 0).toFixed(2))
    : realizedPnl;

  // Chart Container Ref
  const chartBoxRef = useRef<HTMLDivElement>(null);

  // Track global theme
  useEffect(() => {
    const updateTheme = () => {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      setTheme(isDark ? 'dark' : 'light');
    };
    updateTheme();
    const observer = new MutationObserver(updateTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  // Handle Fullscreen in-page & ESC key listener
  const toggleFullscreen = () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      if (chartBoxRef.current?.requestFullscreen) {
        chartBoxRef.current.requestFullscreen().catch(() => {});
      }
    } else {
      setIsFullscreen(false);
      if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    const onFsChange = () => {
      if (typeof document !== 'undefined' && !document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [isFullscreen]);

  // Lock body scroll when fullscreen is engaged
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.style.overflow = isFullscreen ? 'hidden' : 'auto';
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.overflow = 'auto';
      }
    };
  }, [isFullscreen]);

  // Synchronize Live Broker State & AI Quant Intelligence
  const syncLiveState = useCallback(async () => {
    try {
      const storedTunnel = typeof window !== 'undefined' ? localStorage.getItem('velarion_tunnel_url') : null;
      const headers: Record<string, string> = {};
      if (storedTunnel) {
        headers['x-velarion-tunnel-url'] = storedTunnel;
      }
      const res = await fetch('/api/trades/live', { cache: 'no-store', headers });
      if (res.ok) {
        const data = await res.json();
        const connected = Boolean(
          (data.isLiveBrokerConnection && data.status === 'ONLINE') ||
          data.is_connected ||
          data.status === 'CONNECTED'
        );
        setIsBridgeConnected(connected);

        if (data.accountNumber) {
          if (data.accountNumber && data.accountNumber !== '1200533810') {
            setLiveAccountNumber(data.accountNumber);
          } else {
            setLiveAccountNumber(defaultAdmin);
          }
        }
        if (data.broker) {
          setBrokerGatewayName(data.broker);
        }
        if (data.server) {
          setBrokerServer(data.server);
        }

        if (data.account) {
          setBalance(Number(data.account.balance || 0));
          setEquity(Number(data.account.equity || data.account.balance || 0));
          setFloatingPnl(Number(data.account.openPnl || 0));
          setRealizedPnl(Number(data.account.totalProfit || 0));
          setDailyPnl(Number(data.account.dailyProfit || 0));
          setWeeklyPnl(Number(data.account.weeklyProfit || 0));
          setMonthlyPnl(Number(data.account.monthlyProfit || 0));
          setDailyTradesCount(Number(data.account.dailyTradesCount || 0));
          setWeeklyTradesCount(Number(data.account.weeklyTradesCount || 0));
          setMonthlyTradesCount(Number(data.account.monthlyTradesCount || 0));
        }

        if (data.quote) {
          setBidPrice(Number(data.quote.bid || 0));
          setAskPrice(Number(data.quote.ask || 0));
          setSpreadPips(Number(data.quote.spreadPips || 0));
          setSpreadPoints(Number(data.quote.spreadPoints || 0));
          setMarketRegime(data.quote.regime || 'RANGE');
          setTrendDescription(data.quote.trendDescription || 'Range-bound consolidation');
        }

        if (data.aiSignals) {
          if (data.aiSignals.fusedSignal) {
            setFusedSignal(data.aiSignals.fusedSignal);
          }
          if (Array.isArray(data.aiSignals.candidateSetups)) {
            setCandidateSetups(data.aiSignals.candidateSetups);
          }
        }

        if (data.fleetStatus) {
          setIsAutoTradingActive(!data.fleetStatus.emergencyStop);
          if (typeof data.fleetStatus.algoTradingAllowed === 'boolean') {
            setIsMt5AlgoAllowed(data.fleetStatus.algoTradingAllowed);
          }
        }

        if (Array.isArray(data.positions)) {
          const mapped: PositionItem[] = data.positions.map((p: any) => ({
            ticket: p.ticket,
            symbol: p.symbol || 'XAUUSD.m',
            side: p.type === 'BUY' ? 'BUY' : 'SELL',
            lots: Number(p.lots || 0.01),
            openPrice: Number(p.entryPrice || 0),
            currentPrice: Number(p.currentPrice || 0),
            stopLoss: Number(p.stopLoss || 0),
            takeProfit: Number(p.takeProfit || 0),
            profit: Number(p.pnl || 0),
            pips: Number(p.pips || 0),
            openTime: p.openTime || '',
          }));
          setPositions(mapped);
        }

        if (Array.isArray(data.recentTrades) && data.recentTrades.length > 0) {
          const mappedTrades: ClosedTradeItem[] = data.recentTrades.map((t: any) => ({
            id: t.id || `TRD-${t.ticket}`,
            ticket: t.ticket || 0,
            symbol: t.symbol || 'XAUUSD.m',
            side: (t.type || 'BUY').toUpperCase() === 'BUY' ? 'BUY' : 'SELL',
            lots: Number(t.lots || 0.01),
            entryPrice: Number(t.entryPrice || 0),
            exitPrice: Number(t.exitPrice || 0),
            pnl: Number(t.pnl || 0),
            pips: Number(t.pips || 0),
            closeTime: t.closeTime || t.openTime || '',
            exitReason: t.exitReason || 'TAKE_PROFIT',
          }));
          setClosedTrades(mappedTrades);
        }

        setLastSyncTime(new Date().toTimeString().slice(0, 8));
      }
    } catch {
      // Bridge disconnected
    }
  }, []);

  useEffect(() => {
    syncLiveState();
    const interval = setInterval(syncLiveState, 2500);
    return () => clearInterval(interval);
  }, [syncLiveState]);

  // Toggle Autonomous Trading Status
  const handleToggleAutoTrading = async () => {
    setIsTogglingAuto(true);
    setActionNotice(null);
    const nextAction = isAutoTradingActive ? 'stop' : 'start';

    try {
      const res = await fetch('/api/automation/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: nextAction }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setIsAutoTradingActive(!isAutoTradingActive);
        setActionNotice(`Autonomous fleet execution ${nextAction === 'start' ? 'ARMED & ACTIVE' : 'PAUSED'}.`);
      } else {
        setActionNotice(`Failed to toggle automation: ${data.error || 'Server error'}`);
      }
    } catch {
      setActionNotice('Network error updating automation status.');
    } finally {
      setIsTogglingAuto(false);
      syncLiveState();
    }
  };

  // Handle Immediate Position Close
  const handleClosePosition = async (ticket: number) => {
    setClosingTickets((prev) => new Set(prev).add(ticket));
    setActionNotice(null);

    const closingPos = positions.find((p) => p.ticket === ticket);
    setPositions((prev) => prev.filter((p) => p.ticket !== ticket));

    try {
      const res = await fetch(`/api/positions/close/${ticket}`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setActionNotice(`Position #${ticket} closed successfully at market.`);
        if (data.trade) {
          const newClosed: ClosedTradeItem = {
            id: `TRD-${ticket}`,
            ticket,
            symbol: data.trade.symbol || 'XAUUSD.m',
            side: data.trade.side === 'BUY' ? 'BUY' : 'SELL',
            lots: data.trade.lots || (closingPos?.lots ?? 0.01),
            entryPrice: data.trade.entry_price || (closingPos?.openPrice ?? 0),
            exitPrice: data.trade.exit_price || (closingPos?.currentPrice ?? 0),
            pnl: data.trade.pnl || (closingPos?.profit ?? 0),
            pips: data.trade.pips || (closingPos?.pips ?? 0),
            closeTime: new Date().toISOString(),
            exitReason: 'MANUAL_UI',
          };
          setClosedTrades((prev) => [newClosed, ...prev]);
        }
      } else {
        if (closingPos) {
          setPositions((prev) => [...prev, closingPos]);
        }
        setActionNotice(`Close failed: ${data.error || 'Broker rejected order'}`);
      }
    } catch {
      if (closingPos) {
        setPositions((prev) => [...prev, closingPos]);
      }
      setActionNotice('Network error closing position.');
    } finally {
      setClosingTickets((prev) => {
        const next = new Set(prev);
        next.delete(ticket);
        return next;
      });
      syncLiveState();
    }
  };

  // TradingView Direct Embed URL with Watchlist, Details, and Harmonic Tools
  const tvEmbedUrl = `https://www.tradingview.com/widgetembed/?symbol=${encodeURIComponent(activeSymbol)}&interval=${activeInterval}&theme=${theme}&style=1&locale=en&hide_side_toolbar=0&allow_symbol_change=1&saveimage=1&details=1&calendar=1&hotlist=1&withdateranges=1&watchlist=OANDA%3AXAUUSD%2CFX%3AEURUSD%2CFX%3AGBPUSD%2CFX%3AUSDJPY%2CFOREXCOM%3ASPX500%2CFOREXCOM%3ANSXUSD%2CBITSTAMP%3ABTCUSD`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', width: '100%', color: 'var(--text-primary)' }}>

      {/* 1. TOP TELEMETRY & BROKER STRIP */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: 'var(--bg-card)',
          border: '1px solid var(--border-default)',
          borderRadius: '8px',
          padding: '12px 18px',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          <div>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Broker Gateway
            </span>
            <div style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--text-primary)' }}>
              {brokerGatewayName}
            </div>
          </div>

          <div style={{ height: '24px', width: '1px', backgroundColor: 'var(--border-subtle)' }} />

          <div>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Account Number
            </span>
            <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--accent-gold)', fontFamily: 'var(--font-mono, monospace)' }}>
              #{liveAccountNumber} {brokerServer ? `(${brokerServer})` : ''}
            </div>
          </div>

          <div style={{ height: '24px', width: '1px', backgroundColor: 'var(--border-subtle)' }} />

          <div>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Balance / Equity
            </span>
            <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-mono, monospace)' }}>
              ${balance.toFixed(2)} <span style={{ color: 'var(--text-muted)' }}>/</span> ${equity.toFixed(2)}
            </div>
          </div>

          <div style={{ height: '24px', width: '1px', backgroundColor: 'var(--border-subtle)' }} />

          <div>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Live Quote (Bid / Ask)
            </span>
            <div style={{ fontSize: '13.5px', fontWeight: 700, fontFamily: 'var(--font-mono, monospace)' }}>
              <span style={{ color: 'var(--accent-green)' }}>{bidPrice > 0 ? bidPrice.toFixed(2) : '—'}</span>
              <span style={{ color: 'var(--text-muted)', margin: '0 4px' }}>/</span>
              <span style={{ color: 'var(--accent-red)' }}>{askPrice > 0 ? askPrice.toFixed(2) : '—'}</span>
              <span style={{ fontSize: '11px', color: 'var(--accent-gold)', marginLeft: '6px', fontWeight: 600 }}>
                ({spreadPips > 0 ? `${spreadPips.toFixed(1)} pips` : '—'})
              </span>
            </div>
          </div>

          <div style={{ height: '24px', width: '1px', backgroundColor: 'var(--border-subtle)' }} />

          <div>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Floating P&L
            </span>
            <div
              style={{
                fontSize: '13.5px',
                fontWeight: 800,
                color: floatingPnl >= 0 ? 'var(--accent-green)' : 'var(--accent-red)',
                fontFamily: 'var(--font-mono, monospace)',
              }}
            >
              {floatingPnl >= 0 ? '+' : ''}${floatingPnl.toFixed(2)}
            </div>
          </div>

          <div style={{ height: '24px', width: '1px', backgroundColor: 'var(--border-subtle)' }} />

          <div>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Today's P&L
            </span>
            <div
              style={{
                fontSize: '13.5px',
                fontWeight: 800,
                color: dailyPnl >= 0 ? 'var(--accent-green)' : 'var(--accent-red)',
                fontFamily: 'var(--font-mono, monospace)',
              }}
            >
              {dailyPnl >= 0 ? '+' : ''}${dailyPnl.toFixed(2)}
            </div>
          </div>

          <div style={{ height: '24px', width: '1px', backgroundColor: 'var(--border-subtle)' }} />

          <div>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Week's P&L
            </span>
            <div
              style={{
                fontSize: '13.5px',
                fontWeight: 800,
                color: weeklyPnl >= 0 ? 'var(--accent-green)' : 'var(--accent-red)',
                fontFamily: 'var(--font-mono, monospace)',
              }}
            >
              {weeklyPnl >= 0 ? '+' : ''}${weeklyPnl.toFixed(2)}
            </div>
          </div>

          <div style={{ height: '24px', width: '1px', backgroundColor: 'var(--border-subtle)' }} />

          <div>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Month's P&L
            </span>
            <div
              style={{
                fontSize: '13.5px',
                fontWeight: 800,
                color: monthlyPnl >= 0 ? 'var(--accent-green)' : 'var(--accent-red)',
                fontFamily: 'var(--font-mono, monospace)',
              }}
            >
              {monthlyPnl >= 0 ? '+' : ''}${monthlyPnl.toFixed(2)}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {!isBridgeConnected ? (
            <span
              style={{
                fontSize: '11px',
                fontFamily: 'var(--font-mono, monospace)',
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: '4px',
                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                color: 'var(--accent-red)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                letterSpacing: '0.02em',
              }}
              title="MetaTrader 5 terminal is not authorized on the broker trade server. In MT5, log in with active credentials via File -> Login to Trade Account."
            >
              BROKER OFFLINE (AUTHORIZATION REQUIRED)
            </span>
          ) : !isMt5AlgoAllowed ? (
            <span
              style={{
                fontSize: '11px',
                fontFamily: 'var(--font-mono, monospace)',
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: '4px',
                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                color: 'var(--accent-red)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                letterSpacing: '0.02em',
              }}
              title="MetaTrader 5 terminal master switch is disabled. In MT5, press Ctrl + E or click 'Algo Trading' on the top toolbar to enable automated execution."
            >
              ALGO TRADING SWITCH OFF (PRESS CTRL+E)
            </span>
          ) : null}

          <span
            style={{
              fontSize: '11px',
              fontFamily: 'var(--font-mono, monospace)',
              fontWeight: 700,
              padding: '4px 10px',
              borderRadius: '4px',
              backgroundColor: isBridgeConnected ? 'var(--accent-green-subtle)' : 'var(--accent-red-subtle)',
              color: isBridgeConnected ? 'var(--accent-green)' : 'var(--accent-red)',
              border: `1px solid ${isBridgeConnected ? 'var(--accent-green-border)' : 'var(--accent-red-border)'}`,
            }}
          >
            {isBridgeConnected ? 'MT5 GATEWAY ONLINE' : 'MT5 DISCONNECTED'}
          </span>

          {lastSyncTime && (
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono, monospace)' }}>
              {lastSyncTime} UTC
            </span>
          )}
        </div>
      </div>

      {/* 2. AI QUANT SIGNAL RADAR & AUTONOMOUS GOVERNOR */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '12px',
        }}
      >
        {/* Card A: Market Regime & Directional Bias */}
        <div
          style={{
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-default)',
            borderRadius: '8px',
            padding: '14px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              AI Market Regime &amp; Bias
            </span>
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '4px',
                backgroundColor: 'var(--accent-gold-subtle)',
                color: 'var(--accent-gold)',
                border: '1px solid var(--border-accent)',
              }}
            >
              {marketRegime}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
            <span style={{ fontSize: '18px', fontWeight: 800, color: fusedSignal?.side === 'SELL' ? 'var(--accent-red)' : 'var(--accent-green)' }}>
              {fusedSignal?.side || 'BUY'} SIGNAL
            </span>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              {Math.round((fusedSignal?.confidence || 0.78) * 100)}% Confidence
            </span>
          </div>

          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
            {trendDescription}
          </p>
        </div>

        {/* Card B: Live Institutional Setup Parameters */}
        <div
          style={{
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-default)',
            borderRadius: '8px',
            padding: '14px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Active Setup Thesis
            </span>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: (fusedSignal && fusedSignal.side !== 'NO_TRADE') ? 'var(--accent-gold)' : 'var(--text-muted)' }}>
              {(fusedSignal && fusedSignal.side !== 'NO_TRADE' && fusedSignal.risk_reward > 0) ? `R:R ${fusedSignal.risk_reward}:1` : 'SCANNING (NO ACTIVE TRIGGER)'}
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontFamily: 'var(--font-mono, monospace)' }}>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>Entry: </span>
              <strong>{(fusedSignal && fusedSignal.side !== 'NO_TRADE' && fusedSignal.entry > 0) ? `$${fusedSignal.entry.toFixed(2)}` : '—'}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--accent-red)' }}>Hard SL: </span>
              <strong>{(fusedSignal && fusedSignal.side !== 'NO_TRADE' && fusedSignal.stop_loss > 0) ? `$${fusedSignal.stop_loss.toFixed(2)}` : '—'}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--accent-green)' }}>Target TP: </span>
              <strong>{(fusedSignal && fusedSignal.side !== 'NO_TRADE' && fusedSignal.take_profit > 0) ? `$${fusedSignal.take_profit.toFixed(2)}` : '—'}</strong>
            </div>
          </div>

          <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
            Engine: <strong>{(fusedSignal && fusedSignal.side !== 'NO_TRADE') ? fusedSignal.strategy_id : 'XAU Institutional Confluence Engine (Awaiting Bar Close)'}</strong>
          </div>
        </div>

        {/* Card C: Autonomous Fleet Governor & Arm Switch */}
        <div
          style={{
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-default)',
            borderRadius: '8px',
            padding: '14px 18px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Fleet Automation Governor
            </span>
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '4px',
                backgroundColor: isAutoTradingActive ? 'var(--accent-green-subtle)' : 'var(--accent-red-subtle)',
                color: isAutoTradingActive ? 'var(--accent-green)' : 'var(--accent-red)',
                border: `1px solid ${isAutoTradingActive ? 'var(--accent-green-border)' : 'var(--accent-red-border)'}`,
              }}
            >
              {isAutoTradingActive ? 'ARMED & ACTIVE' : 'PAUSED'}
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
              <div>Max Lot Cap: <strong>0.02 Lot</strong></div>
              <div>Daily Loss Ceiling: <strong>5.0%</strong></div>
              <div style={{ marginTop: '2px' }}>
                MT5 Master Terminal: {' '}
                <strong style={{ color: isMt5AlgoAllowed ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                  {isMt5AlgoAllowed ? 'ALGO PERMITTED' : 'ALGO BLOCKED (CTRL+E)'}
                </strong>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleAutoTrading}
              disabled={isTogglingAuto}
              style={{
                padding: '6px 14px',
                fontSize: '12px',
                fontWeight: 700,
                borderRadius: '6px',
                border: isAutoTradingActive ? '1px solid var(--accent-red-border)' : '1px solid var(--accent-green-border)',
                backgroundColor: isAutoTradingActive ? 'var(--accent-red-subtle)' : 'var(--accent-green-subtle)',
                color: isAutoTradingActive ? 'var(--accent-red)' : 'var(--accent-green)',
                cursor: isTogglingAuto ? 'not-allowed' : 'pointer',
              }}
            >
              {isTogglingAuto ? 'Updating...' : (isAutoTradingActive ? 'Pause AI Fleet' : 'Arm AI Fleet')}
            </button>
          </div>
        </div>
      </div>

      {actionNotice && (
        <div
          style={{
            backgroundColor: 'var(--bg-surface-2)',
            border: '1px solid var(--border-accent)',
            borderRadius: '6px',
            padding: '10px 16px',
            fontSize: '12.5px',
            color: 'var(--text-gold)',
          }}
        >
          {actionNotice}
        </div>
      )}

      {/* 3. FULL DESKTOP TRADINGVIEW ADVANCED WORKBENCH (FULL SCREEN CAPABLE IN-PAGE) */}
      <div
        ref={chartBoxRef}
        style={isFullscreen ? {
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: '100vw',
          height: '100vh',
          zIndex: 999999,
          backgroundColor: 'var(--bg-base, #030712)',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: 0,
          border: 'none',
          overflow: 'hidden',
        } : {
          background: 'var(--bg-card)',
          borderRadius: '10px',
          border: '1px solid var(--border-default)',
          overflow: 'hidden',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.08)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Interactive Top Toolbar: Symbols, Timeframes & In-Page Fullscreen Toggle */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '10px 16px',
            backgroundColor: 'var(--bg-surface-1)',
            borderBottom: '1px solid var(--border-default)',
            flexWrap: 'wrap',
            gap: '10px',
            flexShrink: 0,
          }}
        >
          {/* Symbol Switchers */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--accent-gold)', letterSpacing: '0.5px' }}>
              TRADINGVIEW WORKBENCH
            </span>

            <div style={{ height: '16px', width: '1px', backgroundColor: 'var(--border-subtle)' }} />

            {[
              { label: 'OANDA XAUUSD', val: 'OANDA:XAUUSD' },
              { label: 'FX GOLD', val: 'FX:XAUUSD' },
              { label: 'CAPITALCOM', val: 'CAPITALCOM:GOLD' },
              { label: 'TVC GOLD', val: 'TVC:GOLD' },
            ].map((s) => (
              <button
                key={s.val}
                type="button"
                onClick={() => setActiveSymbol(s.val)}
                style={{
                  padding: '4px 9px',
                  fontSize: '11px',
                  fontWeight: 600,
                  borderRadius: '4px',
                  border: activeSymbol === s.val ? '1px solid var(--accent-gold)' : '1px solid var(--border-default)',
                  backgroundColor: activeSymbol === s.val ? 'var(--accent-gold-subtle)' : 'transparent',
                  color: activeSymbol === s.val ? 'var(--accent-gold)' : 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* Timeframe Selectors & In-Page Full Screen Toggle */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { label: '1m', val: '1' },
              { label: '5m', val: '5' },
              { label: '15m', val: '15' },
              { label: '30m', val: '30' },
              { label: '1H', val: '60' },
              { label: '4H', val: '240' },
              { label: '1D', val: 'D' },
              { label: '1W', val: 'W' },
            ].map((tf) => (
              <button
                key={tf.val}
                type="button"
                onClick={() => setActiveInterval(tf.val)}
                style={{
                  padding: '4px 8px',
                  fontSize: '11px',
                  fontWeight: 700,
                  fontFamily: 'var(--font-mono, monospace)',
                  borderRadius: '4px',
                  border: activeInterval === tf.val ? '1px solid var(--accent-gold)' : '1px solid var(--border-default)',
                  backgroundColor: activeInterval === tf.val ? 'var(--accent-gold-subtle)' : 'transparent',
                  color: activeInterval === tf.val ? 'var(--accent-gold)' : 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                {tf.label}
              </button>
            ))}

            <div style={{ height: '16px', width: '1px', backgroundColor: 'var(--border-subtle)', margin: '0 4px' }} />

            {/* In-Page Full Screen Button */}
            <button
              type="button"
              onClick={toggleFullscreen}
              style={{
                padding: '5px 12px',
                fontSize: '11px',
                fontWeight: 700,
                borderRadius: '4px',
                border: isFullscreen ? '1px solid var(--accent-red-border)' : '1px solid var(--border-accent)',
                backgroundColor: isFullscreen ? 'var(--accent-red-subtle)' : 'var(--accent-gold-subtle)',
                color: isFullscreen ? 'var(--accent-red)' : 'var(--accent-gold)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
              title={isFullscreen ? 'Exit Full Screen view (Esc)' : 'Expand chart to Full Screen in-page'}
            >
              {isFullscreen ? (
                <>
                  <span>[x] Exit Full Screen</span>
                  <span style={{ fontSize: '10px', opacity: 0.7 }}>(Esc)</span>
                </>
              ) : (
                <>
                  <span>Full Screen</span>
                  <span aria-hidden="true">&harr;</span>
                </>
              )}
            </button>

            {/* ONLY External Destination: JustMarkets Partner Portal */}
            <a
              href="https://one.justmarkets.link/a/tohstb0d83"
              target="_blank"
              rel="noopener noreferrer sponsored"
              style={{
                padding: '5px 12px',
                fontSize: '11px',
                fontWeight: 700,
                borderRadius: '4px',
                border: '1px solid var(--accent-green-border)',
                backgroundColor: 'var(--accent-green-subtle)',
                color: 'var(--accent-green)',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
              title="Open JustMarkets Partner Cabinet"
            >
              <span>JustMarkets MT5</span>
              <span aria-hidden="true">&rarr;</span>
            </a>
          </div>
        </div>

        {/* Embedded Full TradingView Chart Container with Guaranteed Min-Height */}
        <div
          style={{
            width: '100%',
            height: isFullscreen ? 'calc(100vh - 52px)' : '850px',
            minHeight: isFullscreen ? 'calc(100vh - 52px)' : '850px',
            background: 'var(--bg-base)',
            flex: 1,
            position: 'relative',
          }}
        >
          <iframe
            key={`${activeSymbol}-${activeInterval}-${theme}-${isFullscreen}`}
            src={tvEmbedUrl}
            style={{
              width: '100%',
              height: '100%',
              minHeight: isFullscreen ? 'calc(100vh - 52px)' : '850px',
              border: 'none',
              display: 'block',
            }}
            allow="fullscreen"
            title={`TradingView Advanced Chart - ${activeSymbol}`}
          />
        </div>
      </div>

      {/* 4. STRUCTURED TRADE BLOTTER (POSITIONS, HISTORY, AI SIGNALS, RISK GOVERNOR) */}
      <div
        style={{
          background: 'var(--bg-card)',
          borderRadius: '10px',
          border: '1px solid var(--border-default)',
          overflow: 'hidden',
        }}
      >
        {/* Tab Headers */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            backgroundColor: 'var(--bg-surface-1)',
            borderBottom: '1px solid var(--border-default)',
            padding: '0 12px',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('positions')}
            style={{
              padding: '12px 18px',
              fontSize: '12.5px',
              fontWeight: activeTab === 'positions' ? 700 : 500,
              color: activeTab === 'positions' ? 'var(--accent-gold)' : 'var(--text-muted)',
              borderBottom: activeTab === 'positions' ? '2px solid var(--accent-gold)' : '2px solid transparent',
              background: 'transparent',
              borderTop: 'none',
              borderLeft: 'none',
              borderRight: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span>Active Positions</span>
            <span
              style={{
                fontSize: '10.5px',
                padding: '1px 6px',
                borderRadius: '10px',
                backgroundColor: positions.length > 0 ? 'var(--accent-green)' : 'var(--border-default)',
                color: '#FFFFFF',
              }}
            >
              {positions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            style={{
              padding: '12px 18px',
              fontSize: '12.5px',
              fontWeight: activeTab === 'history' ? 700 : 500,
              color: activeTab === 'history' ? 'var(--accent-gold)' : 'var(--text-muted)',
              borderBottom: activeTab === 'history' ? '2px solid var(--accent-gold)' : '2px solid transparent',
              background: 'transparent',
              borderTop: 'none',
              borderLeft: 'none',
              borderRight: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span>Closed Trades History</span>
            <span
              style={{
                fontSize: '10.5px',
                padding: '1px 6px',
                borderRadius: '10px',
                backgroundColor: 'var(--border-default)',
                color: 'var(--text-muted)',
              }}
            >
              {closedTrades.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('signals')}
            style={{
              padding: '12px 18px',
              fontSize: '12.5px',
              fontWeight: activeTab === 'signals' ? 700 : 500,
              color: activeTab === 'signals' ? 'var(--accent-gold)' : 'var(--text-muted)',
              borderBottom: activeTab === 'signals' ? '2px solid var(--accent-gold)' : '2px solid transparent',
              background: 'transparent',
              borderTop: 'none',
              borderLeft: 'none',
              borderRight: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span>AI Signals &amp; Setups Stream</span>
            <span
              style={{
                fontSize: '10.5px',
                padding: '1px 6px',
                borderRadius: '10px',
                backgroundColor: candidateSetups.length > 0 ? 'var(--accent-gold)' : 'var(--border-default)',
                color: candidateSetups.length > 0 ? '#0B0F19' : 'var(--text-muted)',
                fontWeight: 700,
              }}
            >
              {candidateSetups.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('governor')}
            style={{
              padding: '12px 18px',
              fontSize: '12.5px',
              fontWeight: activeTab === 'governor' ? 700 : 500,
              color: activeTab === 'governor' ? 'var(--accent-gold)' : 'var(--text-muted)',
              borderBottom: activeTab === 'governor' ? '2px solid var(--accent-gold)' : '2px solid transparent',
              background: 'transparent',
              borderTop: 'none',
              borderLeft: 'none',
              borderRight: 'none',
              cursor: 'pointer',
            }}
          >
            <span>Risk Governor Specifications</span>
          </button>
        </div>

        {/* Tab 1: Active Positions Table */}
        {activeTab === 'positions' && (
          <div>
            {positions.length === 0 ? (
              <div style={{ padding: '36px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                {isBridgeConnected
                  ? 'No active positions on JustMarkets MT5.'
                  : 'Positions unavailable: MT5 bridge is disconnected.'}
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-default)', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '10px 14px' }}>Ticket</th>
                      <th style={{ padding: '10px 14px' }}>Side</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Lots</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Open Price</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Current Price</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>SL</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>TP</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>P&L ($)</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Pips</th>
                      <th style={{ padding: '10px 14px', textAlign: 'center' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {positions.map((p) => {
                      const isClosing = closingTickets.has(p.ticket);
                      return (
                        <tr key={p.ticket} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-secondary)' }}>
                            #{p.ticket}
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <span
                              style={{
                                fontSize: '10.5px',
                                fontWeight: 700,
                                color: p.side === 'BUY' ? 'var(--accent-green)' : 'var(--accent-red)',
                              }}
                            >
                              {p.side}
                            </span>
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)' }}>
                            {p.lots.toFixed(2)}
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)' }}>
                            {p.openPrice.toFixed(2)}
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-primary)' }}>
                            {p.currentPrice.toFixed(2)}
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)' }}>
                            {p.stopLoss && p.stopLoss > 0 ? p.stopLoss.toFixed(2) : '—'}
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)' }}>
                            {p.takeProfit && p.takeProfit > 0 ? p.takeProfit.toFixed(2) : '—'}
                          </td>
                          <td
                            style={{
                              padding: '10px 14px',
                              textAlign: 'right',
                              fontFamily: 'var(--font-mono, monospace)',
                              fontWeight: 700,
                              color: p.profit >= 0 ? 'var(--accent-green)' : 'var(--accent-red)',
                            }}
                          >
                            {p.profit >= 0 ? '+' : ''}${p.profit.toFixed(2)}
                          </td>
                          <td
                            style={{
                              padding: '10px 14px',
                              textAlign: 'right',
                              fontFamily: 'var(--font-mono, monospace)',
                              color: p.pips >= 0 ? 'var(--accent-green)' : 'var(--accent-red)',
                            }}
                          >
                            {p.pips >= 0 ? '+' : ''}{p.pips.toFixed(1)}
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                            <button
                              type="button"
                              onClick={() => handleClosePosition(p.ticket)}
                              disabled={isClosing}
                              style={{
                                padding: '4px 10px',
                                fontSize: '11px',
                                fontWeight: 600,
                                backgroundColor: isClosing ? 'var(--bg-surface-2)' : 'var(--accent-red-subtle)',
                                color: isClosing ? 'var(--text-muted)' : 'var(--accent-red)',
                                border: '1px solid var(--accent-red-border)',
                                borderRadius: '4px',
                                cursor: isClosing ? 'not-allowed' : 'pointer',
                              }}
                            >
                              {isClosing ? 'Closing...' : 'Close Market'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Closed History Table */}
        {activeTab === 'history' && (
          <div>
            {/* Top Bar for Closed History */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 18px',
                backgroundColor: 'var(--bg-surface-1)',
                border: '1px solid var(--border-default)',
                borderRadius: '6px',
                marginBottom: '16px',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-mono, monospace)', textTransform: 'uppercase' }}>
                  Audited Execution Journal
                </span>
                <span
                  style={{
                    fontSize: '11px',
                    fontFamily: 'var(--font-mono, monospace)',
                    color: 'var(--text-muted)',
                    background: 'var(--bg-base)',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {closedTrades.length} Completed Trades
                </span>
              </div>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono, monospace)' }}>
                Account #{displayAccount} &bull; JustMarkets MT5
              </span>
            </div>

            {closedTrades.length === 0 ? (
              <div style={{ padding: '36px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                No closed trades recorded yet for this session.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-default)', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '10px 14px' }}>Ticket</th>
                      <th style={{ padding: '10px 14px' }}>Date &amp; Time (UTC)</th>
                      <th style={{ padding: '10px 14px' }}>Side</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Lots</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Entry</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Exit</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Net P&amp;L ($)</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Pips</th>
                      <th style={{ padding: '10px 14px' }}>Exit Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {closedTrades.map((t) => (
                      <tr key={t.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-secondary)' }}>
                          #{t.ticket}
                        </td>
                        <td style={{ padding: '10px 14px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono, monospace)', whiteSpace: 'nowrap' }}>
                          {t.closeTime ? t.closeTime.slice(0, 16).replace('T', ' ') : '—'}
                        </td>
                        <td style={{ padding: '10px 14px' }}>
                          <span
                            style={{
                              fontSize: '10.5px',
                              fontWeight: 700,
                              color: t.side === 'BUY' ? 'var(--accent-green)' : 'var(--accent-red)',
                            }}
                          >
                            {t.side}
                          </span>
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)' }}>
                          {t.lots.toFixed(2)}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)' }}>
                          {t.entryPrice.toFixed(2)}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-primary)' }}>
                          {t.exitPrice.toFixed(2)}
                        </td>
                        <td
                          style={{
                            padding: '10px 14px',
                            textAlign: 'right',
                            fontFamily: 'var(--font-mono, monospace)',
                            fontWeight: 700,
                            color: t.pnl >= 0 ? 'var(--accent-green)' : 'var(--accent-red)',
                          }}
                        >
                          {t.pnl >= 0 ? '+' : ''}${t.pnl.toFixed(2)}
                        </td>
                        <td
                          style={{
                            padding: '10px 14px',
                            textAlign: 'right',
                            fontFamily: 'var(--font-mono, monospace)',
                            color: t.pips >= 0 ? 'var(--accent-green)' : 'var(--accent-red)',
                          }}
                        >
                          {t.pips >= 0 ? '+' : ''}{t.pips.toFixed(1)}
                        </td>
                        <td style={{ padding: '10px 14px', color: 'var(--text-muted)', fontSize: '11px' }}>
                          {t.exitReason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* DEDICATED TOTALS SECTION AT THE BOTTOM JUST UNDER THE TRADES MADE */}
            <div
              style={{
                marginTop: '20px',
                padding: '18px 20px',
                backgroundColor: 'var(--bg-surface-1)',
                border: '1px solid var(--border-default)',
                borderRadius: '8px',
                boxShadow: '0 4px 14px rgba(0, 0, 0, 0.25)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderBottom: '1px solid var(--border-subtle)',
                  paddingBottom: '12px',
                  marginBottom: '14px',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--accent-gold)',
                      display: 'inline-block',
                    }}
                  />
                  <span
                    style={{
                      fontSize: '12px',
                      fontFamily: 'var(--font-mono, monospace)',
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                    }}
                  >
                    Audited Journal Totals &amp; Period Breakdown
                  </span>
                </div>
                <span
                  style={{
                    fontSize: '11px',
                    fontFamily: 'var(--font-mono, monospace)',
                    color: 'var(--text-muted)',
                  }}
                >
                  Account #{displayAccount} &bull; JustMarkets Execution Journal
                </span>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: '14px',
                }}
              >
                {/* 1. Today's Total */}
                <div
                  style={{
                    padding: '14px 16px',
                    backgroundColor: 'var(--bg-base)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '6px',
                  }}
                >
                  <div
                    style={{
                      fontSize: '11px',
                      fontFamily: 'var(--font-mono, monospace)',
                      color: 'var(--text-muted)',
                      textTransform: 'uppercase',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span>Today's Total</span>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '10.5px' }}>
                      {dailyTradesCount} {dailyTradesCount === 1 ? 'trade' : 'trades'}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: '20px',
                      fontWeight: 800,
                      fontFamily: 'var(--font-mono, monospace)',
                      color: dailyPnl >= 0 ? 'var(--accent-green)' : 'var(--accent-red)',
                      marginTop: '6px',
                    }}
                  >
                    {dailyPnl >= 0 ? '+' : ''}${dailyPnl.toFixed(2)}
                  </div>
                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '4px', fontFamily: 'var(--font-mono, monospace)' }}>
                    Daily compounding floor target: +10%
                  </div>
                </div>

                {/* 2. Weekly Total */}
                <div
                  style={{
                    padding: '14px 16px',
                    backgroundColor: 'var(--bg-base)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '6px',
                  }}
                >
                  <div
                    style={{
                      fontSize: '11px',
                      fontFamily: 'var(--font-mono, monospace)',
                      color: 'var(--text-muted)',
                      textTransform: 'uppercase',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span>Weekly Total</span>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '10.5px' }}>
                      {weeklyTradesCount} {weeklyTradesCount === 1 ? 'trade' : 'trades'}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: '20px',
                      fontWeight: 800,
                      fontFamily: 'var(--font-mono, monospace)',
                      color: weeklyPnl >= 0 ? 'var(--accent-green)' : 'var(--accent-red)',
                      marginTop: '6px',
                    }}
                  >
                    {weeklyPnl >= 0 ? '+' : ''}${weeklyPnl.toFixed(2)}
                  </div>
                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '4px', fontFamily: 'var(--font-mono, monospace)' }}>
                    Week-to-date realized profit
                  </div>
                </div>

                {/* 3. Monthly Total */}
                <div
                  style={{
                    padding: '14px 16px',
                    backgroundColor: 'var(--bg-base)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '6px',
                  }}
                >
                  <div
                    style={{
                      fontSize: '11px',
                      fontFamily: 'var(--font-mono, monospace)',
                      color: 'var(--text-muted)',
                      textTransform: 'uppercase',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span>Monthly Total</span>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '10.5px' }}>
                      {monthlyTradesCount} {monthlyTradesCount === 1 ? 'trade' : 'trades'}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: '20px',
                      fontWeight: 800,
                      fontFamily: 'var(--font-mono, monospace)',
                      color: monthlyPnl >= 0 ? 'var(--accent-green)' : 'var(--accent-red)',
                      marginTop: '6px',
                    }}
                  >
                    {monthlyPnl >= 0 ? '+' : ''}${monthlyPnl.toFixed(2)}
                  </div>
                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '4px', fontFamily: 'var(--font-mono, monospace)' }}>
                    Month-to-date realized profit
                  </div>
                </div>

                {/* 4. Cumulative Total Closed Profit */}
                <div
                  style={{
                    padding: '14px 16px',
                    backgroundColor: 'var(--bg-base)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '6px',
                  }}
                >
                  <div
                    style={{
                      fontSize: '11px',
                      fontFamily: 'var(--font-mono, monospace)',
                      color: 'var(--text-muted)',
                      textTransform: 'uppercase',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span>Cumulative P&amp;L</span>
                    <span style={{ color: 'var(--accent-gold)', fontWeight: 700, fontSize: '10.5px' }}>
                      {computedWinRate}% Win Rate
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: '20px',
                      fontWeight: 800,
                      fontFamily: 'var(--font-mono, monospace)',
                      color: computedTotalPnl >= 0 ? 'var(--accent-green)' : 'var(--accent-red)',
                      marginTop: '6px',
                    }}
                  >
                    {computedTotalPnl >= 0 ? '+' : ''}${computedTotalPnl.toFixed(2)}
                  </div>
                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '4px', fontFamily: 'var(--font-mono, monospace)' }}>
                    {totalTradesCount} closed trades &bull; {computedTotalPips >= 0 ? '+' : ''}{computedTotalPips.toFixed(1)} pips
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: AI Quant Candidate Setups Stream */}
        {activeTab === 'signals' && (
          <div>
            {candidateSetups.length === 0 ? (
              <div style={{ padding: '36px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                AI Model actively evaluating price action. No unconfirmed setups pending this bar.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-default)', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '10px 14px' }}>Timestamp</th>
                      <th style={{ padding: '10px 14px' }}>Strategy Engine</th>
                      <th style={{ padding: '10px 14px' }}>Direction</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Entry Level</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Stop Loss</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Take Profit</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>R:R Ratio</th>
                      <th style={{ padding: '10px 14px' }}>Setup Thesis &amp; Killzone Trigger</th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidateSetups.map((s, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)' }}>
                          {(s.timestamp || '').slice(11, 19) || '—'}
                        </td>
                        <td style={{ padding: '10px 14px', fontWeight: 600, color: 'var(--accent-gold)' }}>
                          {s.strategy_id}
                        </td>
                        <td style={{ padding: '10px 14px' }}>
                          <span
                            style={{
                              fontSize: '10.5px',
                              fontWeight: 700,
                              color: s.side === 'BUY' ? 'var(--accent-green)' : 'var(--accent-red)',
                            }}
                          >
                            {s.side}
                          </span>
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)' }}>
                          {s.entry.toFixed(2)}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', color: 'var(--accent-red)' }}>
                          {s.stop_loss.toFixed(2)}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', color: 'var(--accent-green)' }}>
                          {s.take_profit.toFixed(2)}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700 }}>
                          {s.risk_reward}:1
                        </td>
                        <td style={{ padding: '10px 14px', color: 'var(--text-secondary)', fontSize: '11.5px', maxWidth: '420px', lineHeight: 1.4 }}>
                          {s.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Risk Governor Specifications */}
        {activeTab === 'governor' && (
          <div style={{ padding: '24px 20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px' }}>
            <div style={{ padding: '16px', background: 'var(--bg-surface-1)', borderRadius: '6px', border: '1px solid var(--border-default)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontFamily: 'var(--font-mono, monospace)' }}>
                Capital Preservation Boundary
              </div>
              <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '6px' }}>
                Max 1.5% - 2.0% Risk / Trade
              </div>
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px', lineHeight: 1.5 }}>
                Every autonomous trade executed by the fleet has an absolute hard stop loss. Lot sizing scales dynamically according to verified account equity.
              </p>
            </div>

            <div style={{ padding: '16px', background: 'var(--bg-surface-1)', borderRadius: '6px', border: '1px solid var(--border-default)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontFamily: 'var(--font-mono, monospace)' }}>
                Session Drawdown Limit
              </div>
              <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--accent-gold)', marginTop: '6px' }}>
                5.0% Max Daily Loss Ceiling
              </div>
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px', lineHeight: 1.5 }}>
                If daily cumulative drawdowns touch 5.0%, all active orders are closed immediately and the bot pauses execution until the next trading day.
              </p>
            </div>

            <div style={{ padding: '16px', background: 'var(--bg-surface-1)', borderRadius: '6px', border: '1px solid var(--border-default)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontFamily: 'var(--font-mono, monospace)' }}>
                Dynamic Break-Even Lock
              </div>
              <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--accent-green)', marginTop: '6px' }}>
                Lock +15 Pips Into Profit
              </div>
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px', lineHeight: 1.5 }}>
                When XAUUSD moves +15 pips in favor of the trade, the engine automatically adjusts the Stop Loss to Entry + 2 pips to eliminate downside risk.
              </p>
            </div>

            <div style={{ padding: '16px', background: 'var(--bg-surface-1)', borderRadius: '6px', border: '1px solid var(--border-default)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontFamily: 'var(--font-mono, monospace)' }}>
                Terminal Execution Gateway
              </div>
              <div style={{ fontSize: '15px', fontWeight: 700, color: (isBridgeConnected && isMt5AlgoAllowed) ? 'var(--accent-green)' : 'var(--accent-red)', marginTop: '6px' }}>
                {(isBridgeConnected && isMt5AlgoAllowed) ? 'MT5 Algo Trading Permitted' : (!isBridgeConnected ? 'Broker Authorization Required' : 'MT5 Algo Trading Switch Off')}
              </div>
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px', lineHeight: 1.5 }}>
                {(isBridgeConnected && isMt5AlgoAllowed)
                  ? 'MetaTrader 5 client authorization is active. Signals passing algorithmic risk verification dispatch directly to JustMarkets.'
                  : !isBridgeConnected
                  ? 'The Algo Trading toolbar button in MT5 is ON, but the terminal is not authorized on the broker trade server (Invalid account). In MT5, log in with active credentials via File -> Login to Trade Account, or open a fresh demo account.'
                  : 'MetaTrader 5 desktop client switch is off. To dispatch orders, focus MT5 on the VPS and press Ctrl + E (or click the Algo Trading icon on the toolbar).'}
              </p>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
