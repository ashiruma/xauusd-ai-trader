'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import styles from './TradingViewTerminal.module.css';
import TradingViewChart from './TradingViewChart';
import { voiceManager } from '@/lib/voice/voice-manager';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';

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

function formatSignedUsd(value: number): string {
  if (value > 0) return `+$${value.toFixed(2)}`;
  if (value < 0) return `-$${Math.abs(value).toFixed(2)}`;
  return '$0.00';
}

function getSignedColorClass(value: number): string {
  if (value > 0) return styles.textPositive;
  if (value < 0) return styles.textNegative;
  return '';
}

const isDeadTunnelUrl = (url?: string | null): boolean => {
  if (!url || typeof url !== 'string') return true;
  const trimmed = url.trim().toLowerCase();
  if (trimmed === 'null' || trimmed === 'undefined') return true;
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

const clearClientTunnelCache = () => {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem('velarion_tunnel_url');
    } catch {}
  }
  if (typeof document !== 'undefined') {
    document.cookie = 'velarion_tunnel_url=; path=/; max-age=0; SameSite=Lax';
  }
};

export default function TradingViewTerminal({
  accountId = '1200084818',
  isOwner = false,
}: {
  accountId?: string;
  isOwner?: boolean;
}) {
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
  const [freeMargin, setFreeMargin] = useState<number | null>(null);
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
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const defaultAdmin = process.env.NEXT_PUBLIC_ADMIN_MT5_ACCOUNT || '1200084818';
  const initialAccount = !accountId ? defaultAdmin : accountId;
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
  const [isMt5AlgoAllowed, setIsMt5AlgoAllowed] = useState<boolean>(false);
  const [isEmergencyStop, setIsEmergencyStop] = useState<boolean>(false);

  const displayAccount = !liveAccountNumber ? defaultAdmin : liveAccountNumber;
  const totalTradesCount = closedTrades.length;
  const winCount = closedTrades.filter((t) => t.pnl > 0).length;
  const computedWinRate = totalTradesCount > 0 ? ((winCount / totalTradesCount) * 100).toFixed(1) : '0.0';
  const computedTotalPips = Number(closedTrades.reduce((acc, t) => acc + (t.pips || 0), 0).toFixed(1));
  const computedTotalPnl = closedTrades.length > 0
    ? Number(closedTrades.reduce((acc, t) => acc + (t.pnl || 0), 0).toFixed(2))
    : realizedPnl;
  const todaySessionNetPnl = Number((dailyPnl + floatingPnl).toFixed(2));

  // Connection hysteresis & snapshot preservation across transient VPS blips
  const consecutiveFailuresRef = useRef<number>(0);
  const hasLoadedLiveSnapshotRef = useRef<boolean>(false);
  const isSyncInFlightRef = useRef<boolean>(false);

  // Live voice callouts state & diff tracking
  const [voiceAlertsEnabled, setVoiceAlertsEnabled] = useState<boolean>(false);
  const prevPositionsRef = useRef<Map<number, PositionItem>>(new Map());
  const prevClosedTicketsRef = useRef<Set<number>>(new Set());
  const hasInitializedVoiceRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('velarion_voice_alerts_enabled');
      if (saved === 'true') {
        setVoiceAlertsEnabled(true);
      }
    } catch {}
  }, []);

  const toggleVoiceAlerts = useCallback(() => {
    setVoiceAlertsEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('velarion_voice_alerts_enabled', String(next));
      } catch {}
      if (next) {
        voiceManager.speak({
          id: 'alert-voice-toggle',
          text: 'Voice alerts enabled',
          priority: 'ALERT',
        });
      }
      return next;
    });
  }, []);

  // Chart Container Ref
  const chartBoxRef = useRef<HTMLDivElement>(null);
  const blotterRef = useRef<HTMLDivElement>(null);

  // Track global theme (defaults to Readdy warm ivory light mode unless dark mode is active)
  useEffect(() => {
    const updateTheme = () => {
      const attr = document.documentElement.getAttribute('data-theme');
      setTheme(attr === 'dark' ? 'dark' : 'light');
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

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const qTunnel = params.get('tunnel');
        if (qTunnel && qTunnel.startsWith('https://') && !isDeadTunnelUrl(qTunnel)) {
          const cleanTunnel = qTunnel.trim().replace(/\/$/, '');
          localStorage.setItem('velarion_tunnel_url', cleanTunnel);
          document.cookie = `velarion_tunnel_url=${encodeURIComponent(cleanTunnel)}; path=/; max-age=2592000; SameSite=Lax`;
          fetch('/api/bridge/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tunnelUrl: cleanTunnel }),
          }).catch(() => {});
        } else {
          const existing = localStorage.getItem('velarion_tunnel_url');
          if (existing && (isDeadTunnelUrl(existing) || existing.includes('trycloudflare.com'))) {
            clearClientTunnelCache();
          }
        }
      } catch {}
    }
  }, []);

  // Synchronize Live Broker State & AI Quant Intelligence (non-overlapping with transient blip hysteresis)
  const syncLiveState = useCallback(async (): Promise<boolean> => {
    if (isSyncInFlightRef.current) return true;
    isSyncInFlightRef.current = true;
    try {
      let storedTunnel = typeof window !== 'undefined' ? localStorage.getItem('velarion_tunnel_url') : null;
      const hasExplicitTunnelParam =
        typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('tunnel');
      if (
        isDeadTunnelUrl(storedTunnel) ||
        (storedTunnel && storedTunnel.includes('trycloudflare.com') && !hasExplicitTunnelParam)
      ) {
        clearClientTunnelCache();
        storedTunnel = null;
      }

      // If no tunnel URL is in local storage, automatically discover it from live VPS heartbeat
      if (!storedTunnel) {
        try {
          const hbRes = await fetch('/api/bridge/heartbeat', { cache: 'no-store' });
          if (hbRes.ok) {
            const hb = await hbRes.json();
            if (hb?.is_online && hb?.heartbeat?.tunnel_url && !isDeadTunnelUrl(hb.heartbeat.tunnel_url)) {
              storedTunnel = hb.heartbeat.tunnel_url.trim().replace(/\/$/, '');
              if (typeof window !== 'undefined') {
                localStorage.setItem('velarion_tunnel_url', storedTunnel);
              }
              if (typeof document !== 'undefined') {
                document.cookie = `velarion_tunnel_url=${encodeURIComponent(storedTunnel)}; path=/; max-age=2592000; SameSite=Lax`;
              }
            }
          }
        } catch {}
      }

      const headers: Record<string, string> = {};
      if (storedTunnel) {
        headers['x-velarion-tunnel-url'] = storedTunnel;
        if (typeof document !== 'undefined') {
          document.cookie = `velarion_tunnel_url=${encodeURIComponent(storedTunnel)}; path=/; max-age=2592000; SameSite=Lax`;
        }
      }
      const res = await fetch('/api/trades/live', { cache: 'no-store', headers });
      if (res.ok) {
        const data = await res.json();
        const connected = Boolean(
          (data.isLiveBrokerConnection && data.status === 'ONLINE') ||
          data.is_connected ||
          data.status === 'CONNECTED'
        );

        if (connected) {
          consecutiveFailuresRef.current = 0;
          hasLoadedLiveSnapshotRef.current = true;
          setIsBridgeConnected(true);
        } else {
          consecutiveFailuresRef.current += 1;
          if (!hasLoadedLiveSnapshotRef.current || consecutiveFailuresRef.current >= 5) {
            setIsBridgeConnected(false);
          }
          if (storedTunnel && storedTunnel !== 'https://api.velarion.co.ke' && !hasExplicitTunnelParam) {
            clearClientTunnelCache();
          }
        }

        if (data.accountNumber) {
          setLiveAccountNumber(data.accountNumber);
        } else {
          setLiveAccountNumber(defaultAdmin);
        }
        if (connected || !hasLoadedLiveSnapshotRef.current) {
          if (data.broker) {
            setBrokerGatewayName(data.broker);
          }
          if (data.server) {
            setBrokerServer(data.server);
          }
        }

        // Preserve verified ledger balance/equity across momentary VPS blips so figures never flash $0.00
        if (data.account && (connected || !hasLoadedLiveSnapshotRef.current)) {
          setBalance(Number(data.account.balance || 0));
          setEquity(Number(data.account.equity || data.account.balance || 0));
          if (typeof data.account.freeMargin === 'number') {
            setFreeMargin(data.account.freeMargin);
          } else if (typeof data.account.margin_free === 'number') {
            setFreeMargin(data.account.margin_free);
          } else {
            setFreeMargin(null);
          }
          setFloatingPnl(Number(data.account.openPnl || 0));
          setRealizedPnl(Number(data.account.totalProfit || 0));
          setDailyPnl(Number(data.account.dailyProfit || 0));
          setWeeklyPnl(Number(data.account.weeklyProfit || 0));
          setMonthlyPnl(Number(data.account.monthlyProfit || 0));
          setDailyTradesCount(Number(data.account.dailyTradesCount || 0));
          setWeeklyTradesCount(Number(data.account.weeklyTradesCount || 0));
          setMonthlyTradesCount(Number(data.account.monthlyTradesCount || 0));
        }

        if (data.quote && (connected || !hasLoadedLiveSnapshotRef.current)) {
          setBidPrice(Number(data.quote.bid || 0));
          setAskPrice(Number(data.quote.ask || 0));
          setSpreadPips(Number(data.quote.spreadPips || 0));
          setSpreadPoints(Number(data.quote.spreadPoints || 0));
          setMarketRegime(data.quote.regime || 'RANGE');
          setTrendDescription(data.quote.trendDescription || 'Range-bound consolidation');
        }

        if (data.aiSignals) {
          setFusedSignal(data.aiSignals.fusedSignal ?? null);
          const liveSetups = Array.isArray(data.aiSignals.candidateSetups) ? data.aiSignals.candidateSetups : [];
          if (liveSetups.length > 0) {
            setCandidateSetups(liveSetups);
          } else if (Array.isArray(data.aiSignals.recentSignals) && data.aiSignals.recentSignals.length > 0) {
            const derivedSetups: CandidateSetup[] = data.aiSignals.recentSignals
              .filter((s: Record<string, unknown>) => (s.side === 'BUY' || s.side === 'SELL') && Number(s.entry || 0) > 0)
              .slice(0, 15)
              .map((s: Record<string, unknown>) => {
                let parsedReason = 'Quantitative confluence setup';
                if (Array.isArray(s.reasons) && s.reasons.length > 0) {
                  parsedReason = s.reasons.join(' ');
                } else if (typeof s.reasons_json === 'string' && s.reasons_json.trim()) {
                  try {
                    const arr = JSON.parse(s.reasons_json);
                    if (Array.isArray(arr) && arr.length > 0) parsedReason = arr.join(' ');
                  } catch {
                    parsedReason = s.reasons_json;
                  }
                }
                return {
                  strategy_id: String(s.strategy_id || 'XAU_CONFLUENCE'),
                  symbol: String(s.symbol || 'XAUUSD.m'),
                  side: String(s.side),
                  entry: Number(s.entry || 0),
                  stop_loss: Number(s.stop_loss || 0),
                  take_profit: Number(s.take_profit || 0),
                  risk_reward: Number(s.risk_reward || 2.0),
                  reason: parsedReason,
                  timestamp: String(s.timestamp || ''),
                };
              });
            if (derivedSetups.length > 0) {
              setCandidateSetups(derivedSetups);
            }
          }
        } else if (!connected && consecutiveFailuresRef.current >= 5) {
          setFusedSignal(null);
        }

        if (data.fleetStatus && (connected || !hasLoadedLiveSnapshotRef.current)) {
          if (typeof data.fleetStatus.algoTradingAllowed === 'boolean') {
            setIsMt5AlgoAllowed(data.fleetStatus.algoTradingAllowed);
          }
          if (typeof data.fleetStatus.emergencyStop === 'boolean') {
            setIsEmergencyStop(data.fleetStatus.emergencyStop);
          }
        }

        if (Array.isArray(data.positions) && (connected || !hasLoadedLiveSnapshotRef.current)) {
          const mapped: PositionItem[] = data.positions.map((p: Record<string, unknown>) => ({
            ticket: Number(p.ticket || 0),
            symbol: String(p.symbol || 'XAUUSD.m'),
            side: (p.type === 'BUY' || p.side === 'BUY') ? 'BUY' : 'SELL',
            lots: Number(p.lots || 0.01),
            openPrice: Number(p.entryPrice || 0),
            currentPrice: Number(p.currentPrice || 0),
            stopLoss: Number(p.stopLoss || 0),
            takeProfit: Number(p.takeProfit || 0),
            profit: Number(p.pnl || 0),
            pips: Number(p.pips || 0),
            openTime: String(p.openTime || ''),
          }));
          setPositions(mapped);

          // Voice Callouts Diff Detection for Active Positions
          if (hasInitializedVoiceRef.current && voiceAlertsEnabled) {
            mapped.forEach((pos) => {
              const prev = prevPositionsRef.current.get(pos.ticket);
              if (!prev) {
                voiceManager.speak({
                  id: `order-fill-${pos.ticket}`,
                  text: `Order filled: ${pos.side} ${pos.lots} lots XAUUSD at ${pos.openPrice.toFixed(2)}.`,
                  priority: 'ALERT',
                });
              } else if (
                pos.stopLoss &&
                prev.stopLoss !== undefined &&
                pos.stopLoss !== prev.stopLoss &&
                ((pos.side === 'BUY' && pos.stopLoss >= pos.openPrice + 0.25) ||
                  (pos.side === 'SELL' && pos.stopLoss <= pos.openPrice - 0.25))
              ) {
                voiceManager.speak({
                  id: `order-be-${pos.ticket}`,
                  text: `Break even locked on ticket ${pos.ticket} at plus 25 points.`,
                  priority: 'ALERT',
                });
              }
            });
          }

          const currentMap = new Map<number, PositionItem>();
          mapped.forEach((p) => currentMap.set(p.ticket, p));
          prevPositionsRef.current = currentMap;
        }

        if (Array.isArray(data.recentTrades) && data.recentTrades.length > 0) {
          const mappedTrades: ClosedTradeItem[] = data.recentTrades.map((t: Record<string, unknown>) => ({
            id: String(t.id || `TRD-${t.ticket}`),
            ticket: Number(t.ticket || 0),
            symbol: String(t.symbol || 'XAUUSD.m'),
            side: String(t.type || 'BUY').toUpperCase() === 'BUY' ? 'BUY' : 'SELL',
            lots: Number(t.lots || 0.01),
            entryPrice: Number(t.entryPrice || 0),
            exitPrice: Number(t.exitPrice || 0),
            pnl: Number(t.pnl || 0),
            pips: Number(t.pips || 0),
            closeTime: String(t.closeTime || t.openTime || ''),
            exitReason: String(t.exitReason || 'TAKE_PROFIT'),
          }));
          setClosedTrades(mappedTrades);

          // Voice Callouts Diff Detection for Closed Trades
          if (hasInitializedVoiceRef.current && voiceAlertsEnabled) {
            mappedTrades.forEach((t) => {
              if (!prevClosedTicketsRef.current.has(t.ticket)) {
                if (t.pnl >= 0) {
                  voiceManager.speak({
                    id: `trade-close-${t.ticket}`,
                    text: `Trade closed: Profit ${Math.abs(t.pnl).toFixed(2)} dollars, ${t.pips} pips banked.`,
                    priority: 'ALERT',
                  });
                } else {
                  voiceManager.speak({
                    id: `trade-close-${t.ticket}`,
                    text: `Trade closed: Stop loss hit. Loss ${Math.abs(t.pnl).toFixed(2)} dollars.`,
                    priority: 'ALERT',
                  });
                }
              }
            });
          }

          mappedTrades.forEach((t) => prevClosedTicketsRef.current.add(t.ticket));
        }

        hasInitializedVoiceRef.current = true;

        if (connected) {
          setLastSyncTime(new Date().toISOString().slice(11, 19));
        }
        return connected;
      } else {
        // Fallback check against /api/live/status so the gateway badge reflects real engine reachability.
        // Connection state only; account figures stay scoped to /api/trades/live.
        const statusFallback = await fetch('/api/live/status', { cache: 'no-store', headers }).catch(() => null);
        if (statusFallback && statusFallback.ok) {
          const st = await statusFallback.json().catch(() => null);
          if (st && (st.is_connected || st.mt5_connected || st.status === 'CONNECTED')) {
            consecutiveFailuresRef.current = 0;
            setIsBridgeConnected(true);
            setLastSyncTime(new Date().toISOString().slice(11, 19));
            return true;
          }
        }
        consecutiveFailuresRef.current += 1;
        if (!hasLoadedLiveSnapshotRef.current || consecutiveFailuresRef.current >= 5) {
          setIsBridgeConnected(false);
        }
        return false;
      }
    } catch {
      consecutiveFailuresRef.current += 1;
      if (!hasLoadedLiveSnapshotRef.current || consecutiveFailuresRef.current >= 5) {
        setIsBridgeConnected(false);
      }
      return false;
    } finally {
      isSyncInFlightRef.current = false;
    }
  }, [defaultAdmin]);

  useEffect(() => {
    let active = true;
    let timerId: number | undefined;

    const runPoll = async () => {
      if (!active) return;
      const ok = await syncLiveState();
      if (!active) return;
      const isHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      const nextDelay = isHidden ? 12000 : ok ? 3500 : 5000;
      timerId = window.setTimeout(runPoll, nextDelay);
    };

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible' && active) {
        if (timerId !== undefined) window.clearTimeout(timerId);
        void runPoll();
      }
    };

    void runPoll();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }
    return () => {
      active = false;
      if (timerId !== undefined) window.clearTimeout(timerId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [syncLiveState]);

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

  // TradingView Direct Embed URL with Watchlist, Details, and Harmonic Tools (Protected)
  const tvEmbedUrl = `https://www.tradingview.com/widgetembed/?symbol=${encodeURIComponent(activeSymbol)}&interval=${activeInterval}&theme=${theme}&style=1&locale=en&hide_side_toolbar=0&allow_symbol_change=1&saveimage=1&details=1&calendar=1&hotlist=1&withdateranges=1&watchlist=OANDA%3AXAUUSD%2CFX%3AEURUSD%2CFX%3AGBPUSD%2CFX%3AUSDJPY%2CFOREXCOM%3ASPX500%2CFOREXCOM%3ANSXUSD%2CBITSTAMP%3ABTCUSD`;

  // Honest Signal Verification State (Never display unverified BUY/SELL when feed is unavailable)
  const hasVerifiedDirectionalSignal = Boolean(
    isBridgeConnected &&
    fusedSignal &&
    (fusedSignal.side === 'BUY' || fusedSignal.side === 'SELL')
  );

  const isPrimaryHostedWorker = Boolean(
    isOwner || (isBridgeConnected && displayAccount === liveAccountNumber)
  );
  const isAutoEngineArmed = Boolean(isBridgeConnected && isMt5AlgoAllowed && !isEmergencyStop);

  const availableMarginDisplay = freeMargin !== null
    ? `$${freeMargin.toFixed(2)}`
    : isBridgeConnected && positions.length === 0
    ? `$${equity.toFixed(2)}`
    : isBridgeConnected
    ? 'Managed in MT5'
    : '—';

  return (
    <div className={styles.terminalRoot}>
      {/* =====================================================================
          1. MAIN ACCOUNT OVERVIEW (Section 4B)
          ===================================================================== */}
      <section className={styles.accountOverviewCard} aria-label="Account Overview">
        <div className={styles.accountHeaderRow}>
          <div className={styles.brokerIdentityGroup}>
            <div className={styles.brokerIconBox} aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 21h18" />
                <path d="M3 10h18" />
                <path d="M5 6l7-3 7 3" />
                <path d="M4 10v11" />
                <path d="M20 10v11" />
                <path d="M8 14v3" />
                <path d="M12 14v3" />
                <path d="M16 14v3" />
              </svg>
            </div>
            <div className={styles.brokerTitleStack}>
              <div className={styles.brokerTitleLine}>
                <span className={styles.brokerName}>{brokerGatewayName}</span>
                <span className={styles.accountIdBadge}>
                  #{liveAccountNumber}{brokerServer ? ` • ${brokerServer}` : ''}
                </span>
              </div>
              <span className={styles.brokerSubtitle}>
                Spot Gold (XAUUSD) Brokerage Execution Account
              </span>
            </div>
          </div>

          <div className={styles.gatewayStatusCluster}>
            {!isBridgeConnected ? (
              <span
                className={`${styles.statusBadge} ${styles.badgeWarning}`}
                title="MetaTrader 5 terminal is not authorized on the broker trade server. In MT5, log in with active credentials via File -> Login to Trade Account."
              >
                Broker Authorization Required
              </span>
            ) : !isMt5AlgoAllowed ? (
              <span
                className={`${styles.statusBadge} ${styles.badgeWarning}`}
                title="MetaTrader 5 terminal master switch is disabled. In MT5, press Ctrl + E or click 'Algo Trading' on the top toolbar to enable automated execution."
              >
                Algo Switch Off (Press Ctrl+E)
              </span>
            ) : null}

            <span
              className={`${styles.statusBadge} ${isBridgeConnected ? styles.badgePositive : styles.badgeNegative}`}
            >
              <span
                className={styles.statusDot}
                style={{ backgroundColor: isBridgeConnected ? 'var(--term-positive)' : 'var(--term-negative)' }}
                aria-hidden="true"
              />
              <span>{isBridgeConnected ? 'MT5 Gateway Online' : 'MT5 Disconnected'}</span>
            </span>

            {lastSyncTime && (
              <span className={styles.syncTimestamp} title="Last telemetry synchronization">
                {lastSyncTime} UTC
              </span>
            )}
          </div>
        </div>

        <div className={styles.accountMetricsGrid}>
          {/* 1. Balance */}
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>Account Balance</span>
            <div className={styles.metricMajorValue}>
              ${balance.toFixed(2)}
            </div>
            <span className={styles.metricSubtext}>Settled ledger capital</span>
          </div>

          {/* 2. Equity */}
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>Account Equity</span>
            <div className={styles.metricMajorValue}>
              ${equity.toFixed(2)}
            </div>
            <span className={styles.metricSubtext}>Live liquidation value</span>
          </div>

          {/* 3. Live Bid / Ask Quote */}
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>Live Quote (Bid / Ask)</span>
            <div className={styles.quoteRow}>
              <span className={isBridgeConnected && bidPrice > 0 ? styles.textPositive : styles.textMuted}>
                {isBridgeConnected && bidPrice > 0 ? bidPrice.toFixed(2) : '—'}
              </span>
              <span className={styles.quoteSeparator}>/</span>
              <span className={isBridgeConnected && askPrice > 0 ? styles.textNegative : styles.textMuted}>
                {isBridgeConnected && askPrice > 0 ? askPrice.toFixed(2) : '—'}
              </span>
              {isBridgeConnected && spreadPips > 0 && (
                <span className={styles.spreadTag}>
                  {spreadPips.toFixed(1)} pips
                </span>
              )}
            </div>
            <span className={styles.metricSubtext}>
              {isBridgeConnected && spreadPoints > 0
                ? `${spreadPoints} pts ECN spread`
                : isBridgeConnected
                ? 'Direct MT5 tick stream'
                : 'Quote stream offline'}
            </span>
          </div>

          {/* 4. Floating P&L */}
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>Floating P&amp;L</span>
            <div className={`${styles.metricSecondaryValue} ${getSignedColorClass(floatingPnl)}`}>
              {formatSignedUsd(floatingPnl)}
            </div>
            <span className={styles.metricSubtext}>
              {positions.length} active {positions.length === 1 ? 'position' : 'positions'}
            </span>
          </div>

          {/* 5. Today's P&L */}
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>Today&apos;s P&amp;L</span>
            <div className={`${styles.metricSecondaryValue} ${getSignedColorClass(dailyPnl)}`}>
              {formatSignedUsd(dailyPnl)}
            </div>
            <span className={styles.metricSubtext}>
              {dailyTradesCount} {dailyTradesCount === 1 ? 'trade' : 'trades'} closed today
            </span>
          </div>

          {/* 6. Weekly & Monthly P&L */}
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>Period Performance</span>
            <div className={styles.periodDualStack}>
              <div className={styles.periodDualRow}>
                <span className={styles.periodDualLabel}>Weekly</span>
                <span className={`${styles.periodDualVal} ${getSignedColorClass(weeklyPnl)}`}>
                  {formatSignedUsd(weeklyPnl)}
                </span>
              </div>
              <div className={styles.periodDualRow}>
                <span className={styles.periodDualLabel}>Monthly</span>
                <span className={`${styles.periodDualVal} ${getSignedColorClass(monthlyPnl)}`}>
                  {formatSignedUsd(monthlyPnl)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          2. STATUS & INTELLIGENCE CARDS (Section 4C)
          ===================================================================== */}
      <section className={styles.intelligenceGrid} aria-label="Market Intelligence and Automation Status">
        {/* Card 1: AI Market Regime & Bias */}
        <article className={styles.intelCard}>
          <div className={styles.intelCardHeader}>
            <h2 className={styles.intelCardTitle}>AI Market Regime &amp; Bias</h2>
            <span
              className={`${styles.statusBadge} ${isBridgeConnected ? styles.badgeGold : styles.badgeWarning}`}
            >
              {isBridgeConnected ? (fusedSignal?.market_regime || marketRegime) : 'Feed Offline'}
            </span>
          </div>

          <div className={styles.intelPrimaryArea}>
            {!isBridgeConnected ? (
              <>
                <div className={styles.signalHeadlineRow}>
                  <span className={`${styles.signalHeadline} ${styles.textSecondary}`}>
                    Signal Unverified
                  </span>
                  <span className={styles.signalConfidence}>Market feed unavailable</span>
                </div>
                <p className={styles.intelDescription}>
                  Live MT5 market data is disconnected. Connect the broker gateway to verify real-time regime and directional bias.
                </p>
              </>
            ) : hasVerifiedDirectionalSignal && fusedSignal ? (
              <>
                <div className={styles.signalHeadlineRow}>
                  <span
                    className={`${styles.signalHeadline} ${
                      fusedSignal.side === 'SELL' ? styles.textNegative : styles.textPositive
                    }`}
                  >
                    {fusedSignal.side} Signal
                  </span>
                  <span className={styles.signalConfidence}>
                    {Math.round(fusedSignal.confidence * 100)}% Confidence
                  </span>
                </div>
                <p className={styles.intelDescription}>{trendDescription}</p>
              </>
            ) : (
              <>
                <div className={styles.signalHeadlineRow}>
                  <span className={styles.signalHeadline}>Neutral / Monitoring</span>
                  <span className={styles.signalConfidence}>
                    {fusedSignal && typeof fusedSignal.confidence === 'number' && fusedSignal.confidence > 0
                      ? `${Math.round(fusedSignal.confidence * 100)}% Confluence`
                      : 'Awaiting trigger'}
                  </span>
                </div>
                <p className={styles.intelDescription}>{trendDescription}</p>
              </>
            )}
          </div>
        </article>

        {/* Card 2: Active Setup Thesis */}
        <article className={styles.intelCard}>
          <div className={styles.intelCardHeader}>
            <h2 className={styles.intelCardTitle}>Active Setup Thesis</h2>
            <span
              className={`${styles.statusBadge} ${
                hasVerifiedDirectionalSignal && fusedSignal && fusedSignal.risk_reward > 0
                  ? styles.badgeGold
                  : styles.badgeNeutral
              }`}
            >
              {!isBridgeConnected
                ? 'Standby'
                : hasVerifiedDirectionalSignal && fusedSignal && fusedSignal.risk_reward > 0
                ? `R:R ${fusedSignal.risk_reward}:1`
                : 'Scanning'}
            </span>
          </div>

          <div className={styles.setupLevelsGrid}>
            <div className={styles.setupLevelItem}>
              <span className={styles.setupLevelLabel}>Entry</span>
              <span className={styles.setupLevelVal}>
                {hasVerifiedDirectionalSignal && fusedSignal && fusedSignal.entry > 0
                  ? `$${fusedSignal.entry.toFixed(2)}`
                  : '—'}
              </span>
            </div>
            <div className={styles.setupLevelItem}>
              <span className={`${styles.setupLevelLabel} ${styles.textNegative}`}>Hard Stop</span>
              <span className={styles.setupLevelVal}>
                {hasVerifiedDirectionalSignal && fusedSignal && fusedSignal.stop_loss > 0
                  ? `$${fusedSignal.stop_loss.toFixed(2)}`
                  : '—'}
              </span>
            </div>
            <div className={styles.setupLevelItem}>
              <span className={`${styles.setupLevelLabel} ${styles.textPositive}`}>Target TP</span>
              <span className={styles.setupLevelVal}>
                {hasVerifiedDirectionalSignal && fusedSignal && fusedSignal.take_profit > 0
                  ? `$${fusedSignal.take_profit.toFixed(2)}`
                  : '—'}
              </span>
            </div>
          </div>

          <div className={styles.engineMetaRow}>
            <span>Engine:</span>
            <span className={styles.engineMetaStrong}>
              {hasVerifiedDirectionalSignal && fusedSignal?.strategy_id
                ? fusedSignal.strategy_id
                : !isBridgeConnected
                ? 'Paused — awaiting live MT5 connection'
                : 'XAU Quantitative Confluence (Awaiting Bar Close)'}
            </span>
          </div>
        </article>

        {/* Card 3: Autonomous Execution Engine (Primary Hosted Worker) or Member Execution Notice */}
        {isPrimaryHostedWorker ? (
          <article className={styles.intelCard}>
            <div className={styles.intelCardHeader}>
              <h2 className={styles.intelCardTitle}>Autonomous Execution Engine</h2>
              <span
                className={`${styles.statusBadge} ${
                  isAutoEngineArmed ? styles.badgePositive : styles.badgeWarning
                }`}
              >
                {isAutoEngineArmed
                  ? 'Armed & Active'
                  : !isBridgeConnected
                  ? 'Gateway Offline'
                  : isEmergencyStop
                  ? 'Safety Pause'
                  : 'Algo Switch Off'}
              </span>
            </div>

            <div className={styles.governorSpecsList}>
              <div className={styles.governorSpecItem}>
                <span className={styles.governorSpecLabel}>Multi-Trade Cap</span>
                <span className={styles.governorSpecVal}>Up to 5 Positions</span>
              </div>
              <div className={styles.governorSpecItem}>
                <span className={styles.governorSpecLabel}>Daily Loss Ceiling</span>
                <span className={styles.governorSpecVal}>5.0%</span>
              </div>
            </div>

            <div className={styles.governorFooterRow}>
              <span className={styles.mt5PermText}>
                MT5 Worker:{' '}
                <strong
                  className={
                    !isBridgeConnected
                      ? styles.textMuted
                      : isMt5AlgoAllowed
                      ? styles.textPositive
                      : styles.textNegative
                  }
                >
                  {!isBridgeConnected
                    ? 'Disconnected'
                    : isMt5AlgoAllowed
                    ? 'Algo Permitted'
                    : 'Blocked (Press Ctrl+E)'}
                </strong>
              </span>
            </div>
          </article>
        ) : (
          <article className={styles.intelCard}>
            <div className={styles.intelCardHeader}>
              <h2 className={styles.intelCardTitle}>Member Execution</h2>
              <span className={`${styles.statusBadge} ${styles.badgeWarning}`}>Not available</span>
            </div>

            <p className={styles.mt5PermText}>
              Orders are not routed to member accounts in this release. Each member needs a separate hosted MT5 worker linked to their verified account.
            </p>
          </article>
        )}
      </section>

      {actionNotice && (
        <div className={styles.actionNoticeBanner} role="status" aria-live="polite">
          <span>{actionNotice}</span>
        </div>
      )}

      {/* =====================================================================
          3. TRADINGVIEW WORKBENCH (Section 4D — Chart Embed Strictly Protected)
          ===================================================================== */}
      <div
        ref={chartBoxRef}
        className={isFullscreen ? styles.workbenchFullscreen : styles.workbenchContainer}
      >
        {/* External Workbench Toolbar */}
        <div className={styles.workbenchToolbar}>
          <div className={styles.workbenchGroup}>
            <span className={styles.workbenchTitle}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={styles.textGold}>
                <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
                <polyline points="16 7 22 7 22 13" />
              </svg>
              <span>TradingView Workbench</span>
            </span>

            <div className={styles.workbenchDivider} aria-hidden="true" />

            <div className={styles.segmentedGroup} role="group" aria-label="Chart Symbol Selection">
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
                  aria-pressed={activeSymbol === s.val}
                  className={`${styles.segmentBtn} ${activeSymbol === s.val ? styles.segmentBtnActive : ''}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.workbenchGroup}>
            <div className={styles.segmentedGroup} role="group" aria-label="Chart Timeframe Selection">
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
                  aria-pressed={activeInterval === tf.val}
                  className={`${styles.segmentBtn} ${styles.segmentBtnMono} ${
                    activeInterval === tf.val ? styles.segmentBtnActive : ''
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>

            <div className={styles.workbenchDivider} aria-hidden="true" />

            <button
              type="button"
              onClick={toggleFullscreen}
              className={`${styles.toolbarActionBtn} ${isFullscreen ? styles.toolbarActionFullscreenExit : ''}`}
              title={isFullscreen ? 'Exit Full Screen view (Esc)' : 'Expand chart to Full Screen in-page'}
              aria-label={isFullscreen ? 'Exit Full Screen view' : 'Expand chart to Full Screen'}
            >
              {isFullscreen ? (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M8 3v3a2 2 0 0 1-2 2H3" />
                    <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
                    <path d="M3 16h3a2 2 0 0 1 2 2v3" />
                    <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
                  </svg>
                  <span>Exit Full Screen (Esc)</span>
                </>
              ) : (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M15 3h6v6" />
                    <path d="M9 21H3v-6" />
                    <path d="M21 3l-7 7" />
                    <path d="M3 21l7-7" />
                  </svg>
                  <span>Full Screen</span>
                </>
              )}
            </button>

            {/* Voice Alerts Toggle */}
            <button
              type="button"
              onClick={toggleVoiceAlerts}
              className={`${styles.toolbarActionBtn} ${voiceAlertsEnabled ? styles.toolbarActionPrimary : ''}`}
              title={voiceAlertsEnabled ? 'Live voice callouts active (Click to mute)' : 'Live voice callouts muted (Click to enable)'}
              aria-label={voiceAlertsEnabled ? 'Mute live voice callouts' : 'Enable live voice callouts'}
            >
              {voiceAlertsEnabled ? (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </svg>
                  <span>Voice Alerts: ON</span>
                </>
              ) : (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <line x1="23" y1="9" x2="17" y2="15" />
                    <line x1="17" y1="9" x2="23" y2="15" />
                  </svg>
                  <span>Voice Alerts: OFF</span>
                </>
              )}
            </button>

            {/* External Destination: JustMarkets Partner Portal */}
            <a
              href={DEFAULT_PARTNER_CONFIG.primaryLink}
              target="_blank"
              rel="noopener noreferrer sponsored"
              className={`${styles.toolbarActionBtn} ${styles.toolbarActionPrimary}`}
              title="Open JustMarkets Partner Cabinet"
            >
              <span>JustMarkets MT5</span>
              <span aria-hidden="true">&rarr;</span>
            </a>
          </div>
        </div>

        {/* Embedded Full-Featured TradingView Chart Engine */}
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
          <TradingViewChart
            symbol={activeSymbol}
            interval={activeInterval}
            theme={theme === 'light' ? 'light' : 'dark'}
            height={isFullscreen ? 'calc(100vh - 52px)' : '850px'}
            showToolbar={false}
          />
        </div>
      </div>

      {/* =====================================================================
          4. TRADING SUMMARY BAR (Section 4E)
          ===================================================================== */}
      <section className={styles.tradingSummaryBar} aria-label="Trading Summary">
        <div className={styles.summaryMetricsRow}>
          {/* Active Trades */}
          <div className={styles.summaryItem}>
            <div className={styles.summaryIcon} aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
              </svg>
            </div>
            <div className={styles.summaryTextStack}>
              <span className={styles.summaryLabel}>Active Trades</span>
              <span className={styles.summaryVal}>
                {positions.length} {positions.length === 1 ? 'Position' : 'Positions'}
              </span>
            </div>
          </div>

          {/* Session P&L */}
          <div className={styles.summaryItem}>
            <div className={styles.summaryIcon} aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="1" x2="12" y2="23" />
                <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
              </svg>
            </div>
            <div className={styles.summaryTextStack}>
              <span className={styles.summaryLabel}>Today&apos;s Session P&amp;L</span>
              <span className={`${styles.summaryVal} ${getSignedColorClass(todaySessionNetPnl)}`}>
                {formatSignedUsd(todaySessionNetPnl)}
              </span>
            </div>
          </div>

          {/* Free Margin */}
          <div className={styles.summaryItem}>
            <div className={styles.summaryIcon} aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </div>
            <div className={styles.summaryTextStack}>
              <span className={styles.summaryLabel}>Free Margin</span>
              <span className={styles.summaryVal}>{availableMarginDisplay}</span>
            </div>
          </div>

          {/* Account Equity */}
          <div className={styles.summaryItem}>
            <div className={styles.summaryIcon} aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <line x1="2" y1="10" x2="22" y2="10" />
              </svg>
            </div>
            <div className={styles.summaryTextStack}>
              <span className={styles.summaryLabel}>Account Equity</span>
              <span className={styles.summaryVal}>${equity.toFixed(2)}</span>
            </div>
          </div>
        </div>

        <div className={styles.summaryActionsGroup}>
          <button
            type="button"
            onClick={() => {
              setActiveTab('positions');
              blotterRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }}
            className={styles.toolbarActionBtn}
          >
            <span>Inspect Blotter</span>
          </button>
          {isPrimaryHostedWorker ? (
            <a
              href="/control"
              className={`${styles.toolbarActionBtn} ${styles.toolbarActionPrimary}`}
              title="Open Velarion Live MT5 Control Desk"
            >
              <span>Control Desk</span>
              <span aria-hidden="true">&rarr;</span>
            </a>
          ) : (
            <a
              href="https://one.justmarkets.link/a/tohstb0d83"
              target="_blank"
              rel="noopener noreferrer sponsored"
              className={`${styles.toolbarActionBtn} ${styles.toolbarActionPrimary}`}
              title="Manage orders or open discretionary trades in JustMarkets MT5"
            >
              <span>Open MT5 Desk</span>
              <span aria-hidden="true">&rarr;</span>
            </a>
          )}
        </div>
      </section>

      {/* =====================================================================
          5. STRUCTURED TRADE BLOTTER (Positions, History, Signals, Governor)
          ===================================================================== */}
      <section ref={blotterRef} className={styles.blotterCard} aria-label="Execution Blotter">
        {/* Tab Headers */}
        <div className={styles.tabBar} role="tablist" aria-label="Blotter Sections">
          <button
            type="button"
            id="blotter-tab-positions"
            role="tab"
            aria-selected={activeTab === 'positions'}
            aria-controls="blotter-panel-positions"
            onClick={() => setActiveTab('positions')}
            className={`${styles.tabBtn} ${activeTab === 'positions' ? styles.tabBtnActive : ''}`}
          >
            <span>Active Positions</span>
            <span
              className={`${styles.tabCountPill} ${positions.length > 0 ? styles.tabCountActive : ''}`}
            >
              {positions.length}
            </span>
          </button>

          <button
            type="button"
            id="blotter-tab-history"
            role="tab"
            aria-selected={activeTab === 'history'}
            aria-controls="blotter-panel-history"
            onClick={() => setActiveTab('history')}
            className={`${styles.tabBtn} ${activeTab === 'history' ? styles.tabBtnActive : ''}`}
          >
            <span>Closed Trades History</span>
            <span className={styles.tabCountPill}>{closedTrades.length}</span>
          </button>

          <button
            type="button"
            id="blotter-tab-signals"
            role="tab"
            aria-selected={activeTab === 'signals'}
            aria-controls="blotter-panel-signals"
            onClick={() => setActiveTab('signals')}
            className={`${styles.tabBtn} ${activeTab === 'signals' ? styles.tabBtnActive : ''}`}
          >
            <span>AI Signals &amp; Setups Stream</span>
            <span
              className={`${styles.tabCountPill} ${
                isBridgeConnected && candidateSetups.length > 0 ? styles.tabCountGold : ''
              }`}
            >
              {isBridgeConnected ? candidateSetups.length : 0}
            </span>
          </button>

          <button
            type="button"
            id="blotter-tab-governor"
            role="tab"
            aria-selected={activeTab === 'governor'}
            aria-controls="blotter-panel-governor"
            onClick={() => setActiveTab('governor')}
            className={`${styles.tabBtn} ${activeTab === 'governor' ? styles.tabBtnActive : ''}`}
          >
            <span>Risk Governor Specifications</span>
          </button>
        </div>

        {/* Tab 1: Active Positions Table */}
        {activeTab === 'positions' && (
          <div
            id="blotter-panel-positions"
            role="tabpanel"
            aria-labelledby="blotter-tab-positions"
            className={styles.blotterBody}
          >
            {positions.length === 0 ? (
              <div className={styles.emptyState}>
                {isBridgeConnected
                  ? 'No active positions open on JustMarkets MT5.'
                  : 'Active positions unavailable while the MT5 broker gateway is disconnected.'}
              </div>
            ) : (
              <div className={styles.tableScroll}>
                <table className={styles.dataTable}>
                  <thead>
                    <tr>
                      <th>Ticket</th>
                      <th>Side</th>
                      <th className={styles.alignRight}>Lots</th>
                      <th className={styles.alignRight}>Open Price</th>
                      <th className={styles.alignRight}>Current Price</th>
                      <th className={styles.alignRight}>Stop Loss</th>
                      <th className={styles.alignRight}>Take Profit</th>
                      <th className={styles.alignRight}>P&amp;L ($)</th>
                      <th className={styles.alignRight}>Pips</th>
                      <th className={styles.alignCenter}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {positions.map((p) => {
                      const isClosing = closingTickets.has(p.ticket);
                      return (
                        <tr key={p.ticket}>
                          <td className={`${styles.monoTech} ${styles.textSecondary}`}>
                            #{p.ticket}
                          </td>
                          <td>
                            <span
                              className={
                                p.side === 'BUY' ? styles.sideBadgeBuy : styles.sideBadgeSell
                              }
                            >
                              {p.side}
                            </span>
                          </td>
                          <td className={`${styles.alignRight} ${styles.monoTech}`}>
                            {p.lots.toFixed(2)}
                          </td>
                          <td className={`${styles.alignRight} ${styles.monoTech}`}>
                            {p.openPrice.toFixed(2)}
                          </td>
                          <td className={`${styles.alignRight} ${styles.monoTech}`}>
                            {p.currentPrice.toFixed(2)}
                          </td>
                          <td className={`${styles.alignRight} ${styles.monoTech} ${styles.textMuted}`}>
                            {p.stopLoss && p.stopLoss > 0 ? p.stopLoss.toFixed(2) : '—'}
                          </td>
                          <td className={`${styles.alignRight} ${styles.monoTech} ${styles.textMuted}`}>
                            {p.takeProfit && p.takeProfit > 0 ? p.takeProfit.toFixed(2) : '—'}
                          </td>
                          <td
                            className={`${styles.alignRight} ${styles.monoTech} ${getSignedColorClass(p.profit)}`}
                            style={{ fontWeight: 600 }}
                          >
                            {formatSignedUsd(p.profit)}
                          </td>
                          <td
                            className={`${styles.alignRight} ${styles.monoTech} ${getSignedColorClass(p.pips)}`}
                          >
                            {p.pips > 0 ? '+' : ''}
                            {p.pips.toFixed(1)}
                          </td>
                          <td className={styles.alignCenter}>
                            <button
                              type="button"
                              onClick={() => handleClosePosition(p.ticket)}
                              disabled={isClosing}
                              className={styles.closeMarketBtn}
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
          <div
            id="blotter-panel-history"
            role="tabpanel"
            aria-labelledby="blotter-tab-history"
            className={styles.blotterBody}
          >
            <div className={styles.journalHeaderBar}>
              <div className={styles.journalTitleGroup}>
                <span className={styles.journalTitle}>Audited Execution Journal</span>
                <span className={`${styles.statusBadge} ${styles.badgeNeutral}`}>
                  {closedTrades.length} Completed {closedTrades.length === 1 ? 'Trade' : 'Trades'}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <a
                  href="/api/reports/client-daily?format=csv"
                  download
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '12px',
                    padding: '5px 12px',
                    borderRadius: '5px',
                    background: 'rgba(214, 180, 106, 0.12)',
                    border: '1px solid rgba(214, 180, 106, 0.35)',
                    color: 'var(--term-accent-gold)',
                    textDecoration: 'none',
                    fontWeight: 500,
                  }}
                  title="Download itemized daily trade statement with pips and P&L (CSV)"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  <span>Export Statement (CSV)</span>
                </a>
                <span className={`${styles.monoTech} ${styles.textMuted}`} style={{ fontSize: '12px' }}>
                  Account #{displayAccount} &bull; JustMarkets MT5
                </span>
              </div>
            </div>

            {closedTrades.length === 0 ? (
              <div className={styles.emptyState}>
                No closed trades recorded yet for this session.
              </div>
            ) : (
              <div className={styles.tableScroll}>
                <table className={styles.dataTable}>
                  <thead>
                    <tr>
                      <th>Ticket</th>
                      <th>Date &amp; Time (UTC)</th>
                      <th>Side</th>
                      <th className={styles.alignRight}>Lots</th>
                      <th className={styles.alignRight}>Entry</th>
                      <th className={styles.alignRight}>Exit</th>
                      <th className={styles.alignRight}>Net P&amp;L ($)</th>
                      <th className={styles.alignRight}>Pips</th>
                      <th>Exit Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {closedTrades.map((t) => (
                      <tr key={t.id}>
                        <td className={`${styles.monoTech} ${styles.textSecondary}`}>
                          #{t.ticket}
                        </td>
                        <td className={`${styles.monoTech} ${styles.textMuted}`} style={{ whiteSpace: 'nowrap' }}>
                          {t.closeTime ? t.closeTime.slice(0, 16).replace('T', ' ') : '—'}
                        </td>
                        <td>
                          <span
                            className={
                              t.side === 'BUY' ? styles.sideBadgeBuy : styles.sideBadgeSell
                            }
                          >
                            {t.side}
                          </span>
                        </td>
                        <td className={`${styles.alignRight} ${styles.monoTech}`}>
                          {t.lots.toFixed(2)}
                        </td>
                        <td className={`${styles.alignRight} ${styles.monoTech}`}>
                          {t.entryPrice.toFixed(2)}
                        </td>
                        <td className={`${styles.alignRight} ${styles.monoTech}`}>
                          {t.exitPrice.toFixed(2)}
                        </td>
                        <td
                          className={`${styles.alignRight} ${styles.monoTech} ${getSignedColorClass(t.pnl)}`}
                          style={{ fontWeight: 600 }}
                        >
                          {formatSignedUsd(t.pnl)}
                        </td>
                        <td
                          className={`${styles.alignRight} ${styles.monoTech} ${getSignedColorClass(t.pips)}`}
                        >
                          {t.pips > 0 ? '+' : ''}
                          {t.pips.toFixed(1)}
                        </td>
                        <td className={styles.textMuted} style={{ fontSize: '12px' }}>
                          {t.exitReason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Audited Journal Totals & Period Breakdown */}
            <div className={styles.totalsPanel}>
              <div className={styles.totalsPanelHeader}>
                <span className={styles.journalTitle}>
                  Audited Journal Totals &amp; Period Breakdown
                </span>
                <span className={`${styles.monoTech} ${styles.textMuted}`} style={{ fontSize: '12px' }}>
                  Account #{displayAccount} &bull; JustMarkets Execution Journal
                </span>
              </div>

              <div className={styles.totalsGrid}>
                <div className={styles.totalMetricCard}>
                  <div className={styles.totalMetricTop}>
                    <span className={styles.totalMetricName}>Today&apos;s Total</span>
                    <span className={styles.totalMetricMeta}>
                      {dailyTradesCount} {dailyTradesCount === 1 ? 'trade' : 'trades'}
                    </span>
                  </div>
                  <div className={`${styles.totalMetricFigure} ${getSignedColorClass(dailyPnl)}`}>
                    {formatSignedUsd(dailyPnl)}
                  </div>
                  <span className={styles.totalMetricMeta}>
                    Daily compounding target: +10%
                  </span>
                </div>

                <div className={styles.totalMetricCard}>
                  <div className={styles.totalMetricTop}>
                    <span className={styles.totalMetricName}>Weekly Total</span>
                    <span className={styles.totalMetricMeta}>
                      {weeklyTradesCount} {weeklyTradesCount === 1 ? 'trade' : 'trades'}
                    </span>
                  </div>
                  <div className={`${styles.totalMetricFigure} ${getSignedColorClass(weeklyPnl)}`}>
                    {formatSignedUsd(weeklyPnl)}
                  </div>
                  <span className={styles.totalMetricMeta}>Week-to-date realized P&amp;L</span>
                </div>

                <div className={styles.totalMetricCard}>
                  <div className={styles.totalMetricTop}>
                    <span className={styles.totalMetricName}>Monthly Total</span>
                    <span className={styles.totalMetricMeta}>
                      {monthlyTradesCount} {monthlyTradesCount === 1 ? 'trade' : 'trades'}
                    </span>
                  </div>
                  <div className={`${styles.totalMetricFigure} ${getSignedColorClass(monthlyPnl)}`}>
                    {formatSignedUsd(monthlyPnl)}
                  </div>
                  <span className={styles.totalMetricMeta}>Month-to-date realized P&amp;L</span>
                </div>

                <div className={styles.totalMetricCard}>
                  <div className={styles.totalMetricTop}>
                    <span className={styles.totalMetricName}>Cumulative P&amp;L</span>
                    <span className={`${styles.totalMetricMeta} ${styles.textGold}`} style={{ fontWeight: 600 }}>
                      {computedWinRate}% Win Rate
                    </span>
                  </div>
                  <div className={`${styles.totalMetricFigure} ${getSignedColorClass(computedTotalPnl)}`}>
                    {formatSignedUsd(computedTotalPnl)}
                  </div>
                  <span className={styles.totalMetricMeta}>
                    {totalTradesCount} closed &bull; {computedTotalPips > 0 ? '+' : ''}
                    {computedTotalPips.toFixed(1)} pips
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: AI Quant Candidate Setups Stream */}
        {activeTab === 'signals' && (
          <div
            id="blotter-panel-signals"
            role="tabpanel"
            aria-labelledby="blotter-tab-signals"
            className={styles.blotterBody}
          >
            {!isBridgeConnected || candidateSetups.length === 0 ? (
              <div className={styles.emptyState}>
                {isBridgeConnected
                  ? 'AI Confluence Engine actively evaluating price action. No unconfirmed setups pending this bar.'
                  : 'Candidate setups stream unavailable while the MT5 broker gateway is disconnected.'}
              </div>
            ) : (
              <div className={styles.tableScroll}>
                <table className={styles.dataTable}>
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Strategy Engine</th>
                      <th>Direction</th>
                      <th className={styles.alignRight}>Entry Level</th>
                      <th className={styles.alignRight}>Stop Loss</th>
                      <th className={styles.alignRight}>Take Profit</th>
                      <th className={styles.alignRight}>R:R Ratio</th>
                      <th>Setup Thesis &amp; Killzone Trigger</th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidateSetups.map((s) => (
                      <tr key={`${s.strategy_id}-${s.symbol}-${s.side}-${s.entry}-${s.timestamp}`}>
                        <td className={`${styles.monoTech} ${styles.textMuted}`}>
                          {(s.timestamp || '').slice(11, 19) || '—'}
                        </td>
                        <td className={styles.textGold} style={{ fontWeight: 600 }}>
                          {s.strategy_id}
                        </td>
                        <td>
                          <span
                            className={
                              s.side === 'BUY' ? styles.sideBadgeBuy : styles.sideBadgeSell
                            }
                          >
                            {s.side}
                          </span>
                        </td>
                        <td className={`${styles.alignRight} ${styles.monoTech}`}>
                          {Number(s.entry || 0).toFixed(2)}
                        </td>
                        <td className={`${styles.alignRight} ${styles.monoTech} ${styles.textNegative}`}>
                          {Number(s.stop_loss || 0).toFixed(2)}
                        </td>
                        <td className={`${styles.alignRight} ${styles.monoTech} ${styles.textPositive}`}>
                          {Number(s.take_profit || 0).toFixed(2)}
                        </td>
                        <td className={`${styles.alignRight} ${styles.monoTech}`} style={{ fontWeight: 600 }}>
                          {Number(s.risk_reward || 0)}:1
                        </td>
                        <td className={styles.textSecondary} style={{ maxWidth: '440px', lineHeight: 1.5 }}>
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
          <div
            id="blotter-panel-governor"
            role="tabpanel"
            aria-labelledby="blotter-tab-governor"
            className={styles.blotterBody}
          >
            <div className={styles.governorTabGrid}>
              <div className={styles.governorInfoCard}>
                <span className={styles.governorInfoLabel}>Capital Preservation Boundary</span>
                <div className={styles.governorInfoTitle}>Max 1.5% – 2.0% Risk / Trade</div>
                <p className={styles.governorInfoDesc}>
                  Every autonomous trade executed by the fleet carries an absolute hard stop loss. Position sizing scales dynamically according to verified account equity.
                </p>
              </div>

              <div className={styles.governorInfoCard}>
                <span className={styles.governorInfoLabel}>Session Drawdown Limit</span>
                <div className={`${styles.governorInfoTitle} ${styles.textGold}`}>
                  5.0% Max Daily Loss Ceiling
                </div>
                <p className={styles.governorInfoDesc}>
                  If daily cumulative drawdown reaches 5.0%, active orders close immediately and execution pauses until the next UTC trading session.
                </p>
              </div>

              <div className={styles.governorInfoCard}>
                <span className={styles.governorInfoLabel}>Dynamic Break-Even Lock</span>
                <div className={`${styles.governorInfoTitle} ${styles.textPositive}`}>
                  Lock +15 Pips Into Profit
                </div>
                <p className={styles.governorInfoDesc}>
                  When XAUUSD advances +15 pips in favor of an active position, the engine shifts Stop Loss to Entry + 2 pips to protect capital.
                </p>
              </div>

              <div className={styles.governorInfoCard}>
                <span className={styles.governorInfoLabel}>Terminal Execution Gateway</span>
                <div
                  className={`${styles.governorInfoTitle} ${
                    isBridgeConnected && isMt5AlgoAllowed ? styles.textPositive : styles.textNegative
                  }`}
                >
                  {isBridgeConnected && isMt5AlgoAllowed
                    ? 'MT5 Algo Trading Permitted'
                    : !isBridgeConnected
                    ? 'Broker Authorization Required'
                    : 'MT5 Algo Trading Switch Off'}
                </div>
                <p className={styles.governorInfoDesc}>
                  {isBridgeConnected && isMt5AlgoAllowed
                    ? 'MetaTrader 5 client authorization is active. Verified confluence signals dispatch directly to JustMarkets.'
                    : !isBridgeConnected
                    ? 'Terminal is not currently authorized on the broker trade server. In MT5 on the VPS, log in via File -> Login to Trade Account.'
                    : 'MetaTrader 5 desktop client switch is disabled. Focus MT5 on the VPS and press Ctrl + E (or click Algo Trading on the toolbar).'}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
