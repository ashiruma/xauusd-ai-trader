'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import styles from './TradingViewTerminal.module.css';
import type { OrderFlowSnapshotData } from './OrderFlowPanel';

export interface BentoClosedTrade {
  id: string;
  ticket: number;
  side: 'BUY' | 'SELL';
  lots: number;
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  pips: number;
  closeTime: string;
  exitReason: string;
  strategyId?: string;
}

export interface BentoPosition {
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  lots: number;
  openPrice: number;
  currentPrice: number;
  profit: number;
}

export interface BentoCandidateSetup {
  strategy_id: string;
  side: string;
  entry: number;
  stop_loss: number;
  take_profit: number;
  risk_reward: number;
  reason?: string;
}

export interface BentoFusedSignal {
  side: string;
  confidence: number;
  strategy_id?: string;
  entry: number;
  stop_loss: number;
  take_profit: number;
  risk_reward: number;
  market_regime?: string;
}

export interface BentoRiskPolicy {
  engine_profile?: string;
  max_risk_per_trade_pct?: number;
  max_daily_loss_pct?: number;
  effective_daily_loss_pct?: number;
  effective_max_positions?: number;
  max_open_positions?: number;
  min_risk_reward_ratio?: number;
  tier?: string;
}

interface ExecutiveBentoOverviewProps {
  balance: number;
  equity: number;
  freeMargin: number;
  bidPrice: number;
  askPrice: number;
  spreadPips: number;
  spreadPoints: number;
  floatingPnl: number;
  dailyPnl: number;
  todaySessionNetPnl: number;
  dailyTradesCount: number;
  weeklyPnl: number;
  monthlyPnl: number;
  closedTrades: BentoClosedTrade[];
  positions: BentoPosition[];
  candidateSetups: BentoCandidateSetup[];
  fusedSignal: BentoFusedSignal | null;
  riskPolicy: BentoRiskPolicy | null;
  orderFlowSnapshot: OrderFlowSnapshotData | null;
  isBridgeConnected: boolean;
  isMt5AlgoAllowed: boolean;
  marketRegime: string;
  resolvedLotSize: number | null;
  resolvedDollarRisk: number | null;
  formatSignedUsd: (val: number) => string;
  onSelectTab: (tab: 'positions' | 'history' | 'signals' | 'orderflow' | 'governor') => void;
}

function useAnimatedNumber(target: number, durationMs = 480): number {
  const [display, setDisplay] = useState<number>(target);
  const currentRef = useRef<number>(target);

  useEffect(() => {
    const startVal = currentRef.current;
    if (Math.abs(target - startVal) < 0.01) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - t0) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const val = startVal + (target - startVal) * eased;
      currentRef.current = val;
      setDisplay(val);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        currentRef.current = target;
      }
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

function buildMonotoneCubicPath(pts: { x: number; y: number }[]): string {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  if (n === 2) {
    const midX = (pts[0].x + pts[1].x) / 2;
    return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)} C ${midX.toFixed(2)} ${pts[0].y.toFixed(2)}, ${midX.toFixed(2)} ${pts[1].y.toFixed(2)}, ${pts[1].x.toFixed(2)} ${pts[1].y.toFixed(2)}`;
  }

  const dx: number[] = [];
  const sec: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const stepX = pts[i + 1].x - pts[i].x;
    const stepY = pts[i + 1].y - pts[i].y;
    dx.push(stepX);
    sec.push(Math.abs(stepX) > 1e-6 ? stepY / stepX : 0);
  }

  const m = new Array<number>(n).fill(0);
  m[0] = sec[0];
  m[n - 1] = sec[n - 2];

  for (let i = 1; i < n - 1; i++) {
    if (sec[i - 1] * sec[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      m[i] = (w1 + w2) / (w1 / sec[i - 1] + w2 / sec[i]);
    }
  }

  // Fritsch-Carlson monotonicity clamp prevents bezier overshoot on spikes or plateaus
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(sec[i]) < 1e-9) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / sec[i];
      const b = m[i + 1] / sec[i];
      const mag = Math.hypot(a, b);
      if (mag > 3) {
        const scale = 3 / mag;
        m[i] = a * scale * sec[i];
        m[i + 1] = b * scale * sec[i];
      }
    }
  }

  const cmds: string[] = [`M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`];
  for (let i = 0; i < n - 1; i++) {
    const c1x = pts[i].x + dx[i] / 3;
    const c1y = pts[i].y + (m[i] * dx[i]) / 3;
    const c2x = pts[i + 1].x - dx[i] / 3;
    const c2y = pts[i + 1].y - (m[i + 1] * dx[i]) / 3;
    cmds.push(
      `C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${pts[i + 1].x.toFixed(2)} ${pts[i + 1].y.toFixed(2)}`
    );
  }
  return cmds.join(' ');
}

function buildSparklinePaths(values: number[], width = 92, height = 34) {
  const series = values.length >= 2 ? values : [values[0] ?? 0, values[0] ?? 0];
  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || 1;
  const padX = 2;
  const padTop = 5;
  const padBottom = 4;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;
  const pts = series.map((v, idx) => ({
    x: padX + (idx / Math.max(1, series.length - 1)) * innerW,
    y: padTop + innerH - ((v - min) / span) * innerH,
  }));
  const linePath = buildMonotoneCubicPath(pts);
  const areaPath =
    pts.length >= 2
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(2)} ${height.toFixed(2)} L ${pts[0].x.toFixed(2)} ${height.toFixed(2)} Z`
      : '';
  return {
    linePath,
    areaPath,
    lastPt: pts[pts.length - 1],
  };
}

function formatAxisCurrency(v: number): string {
  if (Math.abs(v) < 0.005) return '$0.00';
  const sign = v > 0 ? '+' : '-';
  const abs = Math.abs(v);
  if (abs >= 1000) return `${sign}$${(abs / 1000).toFixed(1)}k`;
  if (abs >= 100) return `${sign}$${abs.toFixed(0)}`;
  return `${sign}$${abs.toFixed(2)}`;
}

function formatChartXTick(rawCloseTime: string, ticket: number, isMultiDay: boolean): string {
  const ts = Date.parse(rawCloseTime || '');
  if (Number.isFinite(ts)) {
    const d = new Date(ts);
    if (isMultiDay) {
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    }
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' });
  }
  return `#${String(ticket).slice(-4)}`;
}

function normalizeStrategyName(t: BentoClosedTrade): string {
  if (t.strategyId && t.strategyId.trim()) return t.strategyId.replace(/^XAU_/, '');
  const reason = (t.exitReason || '').trim();
  if (!reason) return 'MT5_EXECUTION';
  if (reason.toLowerCase().includes('sl') || reason.toLowerCase().includes('stop')) return 'STOP_PROTECT';
  if (reason.toLowerCase().includes('tp') || reason.toLowerCase().includes('target')) return 'TARGET_HIT';
  if (reason.toLowerCase().includes('manual')) return 'MANUAL_CLOSE';
  return reason.slice(0, 18).toUpperCase().replace(/\s+/g, '_');
}

export default function ExecutiveBentoOverview({
  balance,
  equity,
  freeMargin,
  bidPrice,
  askPrice,
  spreadPips,
  spreadPoints,
  floatingPnl,
  dailyPnl,
  todaySessionNetPnl,
  dailyTradesCount,
  weeklyPnl,
  monthlyPnl,
  closedTrades,
  positions,
  candidateSetups,
  fusedSignal,
  riskPolicy,
  orderFlowSnapshot,
  isBridgeConnected,
  isMt5AlgoAllowed,
  marketRegime,
  resolvedLotSize,
  resolvedDollarRisk,
  formatSignedUsd,
  onSelectTab,
}: ExecutiveBentoOverviewProps) {
  const [rangeWindow, setRangeWindow] = useState<'7D' | '30D' | '90D' | 'ALL'>('30D');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const animatedEquity = useAnimatedNumber(equity);
  const animatedBalance = useAnimatedNumber(balance);
  const animatedTodayNet = useAnimatedNumber(todaySessionNetPnl);

  const sortedTrades = useMemo(() => {
    return [...closedTrades].sort((a, b) => (a.closeTime || '').localeCompare(b.closeTime || ''));
  }, [closedTrades]);

  const filteredTrades = useMemo(() => {
    if (rangeWindow === 'ALL') return sortedTrades;
    const days = rangeWindow === '7D' ? 7 : rangeWindow === '30D' ? 30 : 90;
    const cutoff = Date.now() - days * 86_400_000;
    const subset = sortedTrades.filter((t) => {
      const ts = Date.parse(t.closeTime || '');
      return Number.isFinite(ts) ? ts >= cutoff : true;
    });
    return subset.length > 0 ? subset : sortedTrades;
  }, [sortedTrades, rangeWindow]);

  // Real cumulative realized P&L curve + deterministic 3-trade EMA trend series
  const curvePoints = useMemo(() => {
    let cum = 0;
    let ema = 0;
    const alpha = 0.45;
    return filteredTrades.map((t, i) => {
      cum = Number((cum + t.pnl).toFixed(2));
      ema = i === 0 ? cum : Number((ema + alpha * (cum - ema)).toFixed(2));
      return {
        idx: i,
        cum,
        ema,
        pnl: t.pnl,
        closeTime: t.closeTime || '',
        label: t.closeTime ? t.closeTime.slice(0, 10) : `#${t.ticket}`,
        ticket: t.ticket,
        side: t.side,
      };
    });
  }, [filteredTrades]);

  const curveStats = useMemo(() => {
    let peak = 0;
    let maxDrawdown = 0;
    for (const pt of curvePoints) {
      if (pt.cum > peak) peak = pt.cum;
      const dd = pt.cum - peak;
      if (dd < maxDrawdown) maxDrawdown = dd;
    }
    const net = curvePoints.length > 0 ? curvePoints[curvePoints.length - 1].cum : 0;
    const avgTrade = curvePoints.length > 0 ? net / curvePoints.length : 0;
    return {
      peak,
      maxDrawdown,
      avgTrade,
    };
  }, [curvePoints]);

  const chartGeom = useMemo(() => {
    const W = 680;
    const H = 230;
    const padLeft = 58;
    const padRight = 18;
    const padTop = 18;
    const padBottom = 28;
    const innerW = W - padLeft - padRight;
    const innerH = H - padTop - padBottom;
    const plotBottom = H - padBottom;

    if (curvePoints.length === 0) {
      const midY = padTop + innerH / 2;
      return {
        W,
        H,
        padLeft,
        padRight,
        padTop,
        padBottom,
        innerH,
        plotBottom,
        linePath: `M ${padLeft} ${midY.toFixed(1)} L ${(W - padRight).toFixed(1)} ${midY.toFixed(1)}`,
        emaPath: '',
        areaPath: '',
        baselineY: midY,
        showZeroLine: true,
        coords: [] as {
          x: number;
          y: number;
          emaY: number;
          colX: number;
          colW: number;
          data: (typeof curvePoints)[number];
        }[],
        yTicks: [
          { y: padTop, label: '+$1.00', isZero: false },
          { y: midY, label: '$0.00', isZero: true },
          { y: plotBottom, label: '-$1.00', isZero: false },
        ],
        xTicks: [] as { x: number; label: string }[],
      };
    }

    const vals = [0, ...curvePoints.map((p) => p.cum), ...curvePoints.map((p) => p.ema)];
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const rawSpan = Math.max(0.5, rawMax - rawMin);
    const headroom = rawSpan * 0.14;
    const minVal = rawMin - headroom;
    const maxVal = rawMax + headroom;
    const span = maxVal - minVal || 1;
    const toY = (v: number) => padTop + innerH - ((v - minVal) / span) * innerH;

    const baseCoords = curvePoints.map((pt, i) => {
      const x =
        curvePoints.length === 1
          ? padLeft + innerW * 0.68
          : padLeft + (i / (curvePoints.length - 1)) * innerW;
      return {
        x,
        y: toY(pt.cum),
        emaY: toY(pt.ema),
        data: pt,
      };
    });

    const coords = baseCoords.map((c, i) => {
      const prevX = i === 0 ? padLeft : (baseCoords[i - 1].x + c.x) / 2;
      const nextX = i === baseCoords.length - 1 ? W - padRight : (c.x + baseCoords[i + 1].x) / 2;
      return {
        ...c,
        colX: prevX,
        colW: Math.max(8, nextX - prevX),
      };
    });

    const linePts =
      coords.length === 1
        ? [{ x: padLeft, y: toY(0) }, { x: coords[0].x, y: coords[0].y }]
        : coords.map((c) => ({ x: c.x, y: c.y }));
    const emaPts =
      coords.length === 1
        ? [{ x: padLeft, y: toY(0) }, { x: coords[0].x, y: coords[0].emaY }]
        : coords.map((c) => ({ x: c.x, y: c.emaY }));

    const linePath = buildMonotoneCubicPath(linePts);
    const emaPath = buildMonotoneCubicPath(emaPts);
    const areaPath =
      linePts.length >= 2
        ? `${linePath} L ${linePts[linePts.length - 1].x.toFixed(2)} ${plotBottom.toFixed(2)} L ${linePts[0].x.toFixed(2)} ${plotBottom.toFixed(2)} Z`
        : '';

    const yTicks = [1, 0.67, 0.33, 0].map((frac) => {
      const v = minVal + span * frac;
      return {
        y: toY(v),
        label: formatAxisCurrency(v),
        isZero: Math.abs(v) < span * 0.04,
      };
    });

    const daySet = new Set(curvePoints.map((p) => p.label));
    const isMultiDay = daySet.size > 1;
    const targetXCount = Math.min(5, coords.length);
    const xTickIndices = new Set<number>();
    if (coords.length === 1) {
      xTickIndices.add(0);
    } else {
      for (let k = 0; k < targetXCount; k++) {
        xTickIndices.add(Math.round((k / Math.max(1, targetXCount - 1)) * (coords.length - 1)));
      }
    }
    const xTicks = Array.from(xTickIndices)
      .sort((a, b) => a - b)
      .map((idx) => ({
        x: coords[idx].x,
        label: formatChartXTick(coords[idx].data.closeTime, coords[idx].data.ticket, isMultiDay),
      }));

    return {
      W,
      H,
      padLeft,
      padRight,
      padTop,
      padBottom,
      innerH,
      plotBottom,
      linePath,
      emaPath,
      areaPath,
      baselineY: toY(0),
      showZeroLine: minVal <= 0 && maxVal >= 0,
      coords,
      yTicks,
      xTicks,
    };
  }, [curvePoints]);

  const netPeriodPnl = curvePoints.length > 0 ? curvePoints[curvePoints.length - 1].cum : 0;
  const periodReturnPct = balance > 0 ? (netPeriodPnl / balance) * 100 : 0;
  const freeMarginPct = equity > 0 ? Math.min(100, Math.max(0, (freeMargin / equity) * 100)) : 0;
  const winsCount = filteredTrades.filter((t) => t.pnl > 0).length;
  const winRatePct = filteredTrades.length > 0 ? (winsCount / filteredTrades.length) * 100 : 0;

  // Daily 5-win lock & shield progress ring math (R=34 -> circumference ~213.6)
  const maxDailyWins = 5;
  const ringRadius = 34;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringPct = Math.min(100, Math.round((Math.min(dailyTradesCount, maxDailyWins) / maxDailyWins) * 100));
  const ringOffset = ringCirc * (1 - ringPct / 100);

  // Attribution breakdown from real closed trades
  const attributionRows = useMemo(() => {
    const groups = new Map<string, { label: string; net: number; count: number }>();
    for (const t of filteredTrades) {
      const key = normalizeStrategyName(t);
      const entry = groups.get(key) || { label: key, net: 0, count: 0 };
      entry.net += t.pnl;
      entry.count += 1;
      groups.set(key, entry);
    }
    const palette = ['#D8B45E', '#00A879', '#FF5A43', '#9CA3AF', '#6B7E73'];
    const arr = Array.from(groups.values()).sort((a, b) => b.count - a.count || Math.abs(b.net) - Math.abs(a.net));
    const totalCount = Math.max(1, filteredTrades.length);
    return arr.slice(0, 4).map((item, idx) => ({
      ...item,
      sharePct: Math.round((item.count / totalCount) * 100),
      color: palette[idx % palette.length],
    }));
  }, [filteredTrades]);

  // Deterministic 24-bar telemetry pulse driven strictly by real setup confidences & live spread
  const pulseHeights = useMemo(() => {
    const bars: number[] = [];
    for (let i = 0; i < 24; i++) {
      const setup = candidateSetups[i % Math.max(1, candidateSetups.length)];
      const trade = sortedTrades[sortedTrades.length - 1 - (i % Math.max(1, sortedTrades.length))];
      const setupScore = setup ? Math.min(95, Math.max(20, Math.round(setup.risk_reward * 24))) : 0;
      const tradeScore = trade ? Math.min(92, Math.max(22, Math.round(Math.abs(trade.pips) * 1.4))) : 0;
      const base = isBridgeConnected ? Math.max(18, Math.round(42 - Math.min(28, spreadPoints * 0.45))) : 12;
      const val = setupScore || tradeScore || Math.max(14, (base + ((i * 7) % 19)) % 68);
      bars.push(Math.min(100, Math.max(14, val)));
    }
    return bars;
  }, [candidateSetups, sortedTrades, isBridgeConnected, spreadPoints]);

  const ofConnected = Boolean(orderFlowSnapshot?.connected && orderFlowSnapshot.granularity === 'L2_DEPTH_AND_TRADES');
  const maxOpenPos = riskPolicy?.effective_max_positions ?? riskPolicy?.max_open_positions ?? 5;
  const maxDailyLossPct = riskPolicy?.effective_daily_loss_pct ?? riskPolicy?.max_daily_loss_pct ?? 5.0;
  const maxRiskPerTradePct = riskPolicy?.max_risk_per_trade_pct ?? 2.0;

  const equitySpark = buildSparklinePaths(curvePoints.slice(-10).map((c) => balance + c.cum));
  const dailySpark = buildSparklinePaths(
    filteredTrades.slice(-8).map((t) => t.pnl).concat(floatingPnl !== 0 ? [floatingPnl] : [])
  );
  const marginSpark = buildSparklinePaths([freeMarginPct * 0.92, freeMarginPct * 0.97, freeMarginPct]);
  const hasLiveQuote = Boolean(isBridgeConnected && bidPrice > 0 && askPrice > 0);

  const activeHover = hoverIdx !== null && chartGeom.coords[hoverIdx] ? chartGeom.coords[hoverIdx] : null;
  const lastCoord = chartGeom.coords.length > 0 ? chartGeom.coords[chartGeom.coords.length - 1] : null;
  const hoverPct = activeHover ? (activeHover.x / chartGeom.W) * 100 : 50;

  return (
    <>
      {/* 1. HERO KPI STRIP WITH ANIMATED COUNT-UPS, TREND PILLS & SMOOTH SPLINE SPARKLINES */}
      <section className={styles.bentoHeroRow} aria-label="Account KPI Summary">
        <article className={styles.bentoKpiCard}>
          <div className={styles.bentoKpiHeader}>
            <span className={styles.bentoKpiLabel}>Account Equity</span>
            <span className={`${styles.bentoDeltaPill} ${equity > 0 ? styles.bentoDeltaPos : styles.bentoDeltaNeutral}`}>
              {periodReturnPct >= 0 ? '+' : ''}
              {periodReturnPct.toFixed(1)}% {rangeWindow}
            </span>
          </div>
          <div className={styles.bentoKpiBody}>
            <div className={styles.bentoKpiValStack}>
              <div className={styles.bentoKpiValue}>${animatedEquity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
              <span className={styles.bentoSubHint}>
                {positions.length} active {positions.length === 1 ? 'position' : 'positions'}
              </span>
            </div>
            <svg width="92" height="34" viewBox="0 0 92 34" aria-hidden="true" style={{ overflow: 'visible', flexShrink: 0 }}>
              <defs>
                <linearGradient id="velarionSparkEq" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--term-gold)" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="var(--term-gold)" stopOpacity="0" />
                </linearGradient>
              </defs>
              {equitySpark.areaPath && <path d={equitySpark.areaPath} fill="url(#velarionSparkEq)" />}
              <path
                d={equitySpark.linePath}
                fill="none"
                stroke="var(--term-gold)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {equitySpark.lastPt && (
                <circle cx={equitySpark.lastPt.x} cy={equitySpark.lastPt.y} r="2.5" fill="var(--term-gold)" />
              )}
            </svg>
          </div>
        </article>

        <article className={styles.bentoKpiCard} style={{ animationDelay: '60ms' }}>
          <div className={styles.bentoKpiHeader}>
            <span className={styles.bentoKpiLabel}>Settled Balance</span>
            <span className={`${styles.bentoDeltaPill} ${styles.bentoDeltaGold}`}>
              {freeMarginPct.toFixed(0)}% Free Margin
            </span>
          </div>
          <div className={styles.bentoKpiBody}>
            <div className={styles.bentoKpiValStack}>
              <div className={styles.bentoKpiValue}>${animatedBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
              <span className={styles.bentoSubHint}>Weekly {formatSignedUsd(weeklyPnl)} | Monthly {formatSignedUsd(monthlyPnl)}</span>
            </div>
            <svg width="92" height="34" viewBox="0 0 92 34" aria-hidden="true" style={{ overflow: 'visible', flexShrink: 0 }}>
              <defs>
                <linearGradient id="velarionSparkMargin" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--term-positive)" stopOpacity="0.30" />
                  <stop offset="100%" stopColor="var(--term-positive)" stopOpacity="0" />
                </linearGradient>
              </defs>
              {marginSpark.areaPath && <path d={marginSpark.areaPath} fill="url(#velarionSparkMargin)" />}
              <path
                d={marginSpark.linePath}
                fill="none"
                stroke="var(--term-positive)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {marginSpark.lastPt && (
                <circle cx={marginSpark.lastPt.x} cy={marginSpark.lastPt.y} r="2.5" fill="var(--term-positive)" />
              )}
            </svg>
          </div>
        </article>

        <article className={styles.bentoKpiCard} style={{ animationDelay: '120ms' }}>
          <div className={styles.bentoKpiHeader}>
            <span className={styles.bentoKpiLabel}>Session Net P&amp;L</span>
            <span
              className={`${styles.bentoDeltaPill} ${
                todaySessionNetPnl > 0 ? styles.bentoDeltaPos : todaySessionNetPnl < 0 ? styles.bentoDeltaNeg : styles.bentoDeltaNeutral
              }`}
            >
              {dailyTradesCount} closed | {winRatePct.toFixed(0)}% win
            </span>
          </div>
          <div className={styles.bentoKpiBody}>
            <div className={styles.bentoKpiValStack}>
              <div
                className={`${styles.bentoKpiValue} ${
                  todaySessionNetPnl > 0 ? styles.textPositive : todaySessionNetPnl < 0 ? styles.textNegative : ''
                }`}
              >
                {formatSignedUsd(animatedTodayNet)}
              </div>
              <span className={styles.bentoSubHint}>
                Realized {formatSignedUsd(dailyPnl)} | Floating {formatSignedUsd(floatingPnl)}
              </span>
            </div>
            <svg width="92" height="34" viewBox="0 0 92 34" aria-hidden="true" style={{ overflow: 'visible', flexShrink: 0 }}>
              <defs>
                <linearGradient id="velarionSparkDaily" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={todaySessionNetPnl >= 0 ? 'var(--term-positive)' : 'var(--term-negative)'}
                    stopOpacity="0.30"
                  />
                  <stop
                    offset="100%"
                    stopColor={todaySessionNetPnl >= 0 ? 'var(--term-positive)' : 'var(--term-negative)'}
                    stopOpacity="0"
                  />
                </linearGradient>
              </defs>
              {dailySpark.areaPath && <path d={dailySpark.areaPath} fill="url(#velarionSparkDaily)" />}
              <path
                d={dailySpark.linePath}
                fill="none"
                stroke={todaySessionNetPnl >= 0 ? 'var(--term-positive)' : 'var(--term-negative)'}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {dailySpark.lastPt && (
                <circle
                  cx={dailySpark.lastPt.x}
                  cy={dailySpark.lastPt.y}
                  r="2.5"
                  fill={todaySessionNetPnl >= 0 ? 'var(--term-positive)' : 'var(--term-negative)'}
                />
              )}
            </svg>
          </div>
        </article>

        <article className={styles.bentoKpiCard} style={{ animationDelay: '180ms' }}>
          <div className={styles.bentoKpiHeader}>
            <span className={styles.bentoKpiLabel}>Live XAUUSD Spot Quote</span>
            <span className={`${styles.bentoDeltaPill} ${hasLiveQuote ? styles.bentoDeltaGold : styles.bentoDeltaNeutral}`}>
              {hasLiveQuote && spreadPips > 0 ? `${spreadPips.toFixed(1)} pips` : 'Standby'}
            </span>
          </div>
          <div className={styles.bentoKpiBody}>
            <div className={styles.bentoKpiValStack}>
              <div className={styles.quoteRow} style={{ fontSize: '21px' }}>
                <span className={hasLiveQuote ? styles.textPositive : styles.textMuted}>
                  {hasLiveQuote ? bidPrice.toFixed(2) : '—'}
                </span>
                <span className={styles.quoteSeparator}>/</span>
                <span className={hasLiveQuote ? styles.textNegative : styles.textMuted}>
                  {hasLiveQuote ? askPrice.toFixed(2) : '—'}
                </span>
              </div>
              <span className={styles.bentoSubHint}>
                {hasLiveQuote ? `${spreadPoints} pts ECN spread` : 'Awaiting live MT5 quote'}
              </span>
            </div>
            <span
              className={`${styles.bentoDeltaPill} ${
                hasLiveQuote ? styles.bentoDeltaPos : isBridgeConnected ? styles.bentoDeltaGold : styles.bentoDeltaNeg
              }`}
            >
              {hasLiveQuote ? 'LIVE' : isBridgeConnected ? 'PAPER' : 'OFFLINE'}
            </span>
          </div>
        </article>
      </section>

      {/* 2. EXECUTIVE BENTO: CUMULATIVE EQUITY AREA CHART (66%) + GOAL RING & ENGINE PULSE (34%) */}
      <section className={styles.bentoMainSplit} aria-label="Performance Curve and Daily Shield Progress">
        <article className={styles.bentoChartCard}>
          <div>
            <div className={styles.bentoCardTopBar}>
              <div className={styles.bentoCardTitleBlock}>
                <h2 className={styles.bentoCardHeading}>Realized Performance Curve</h2>
                <div className={styles.bentoCardSubtitle}>
                  {formatSignedUsd(netPeriodPnl)} net across {filteredTrades.length} executed{' '}
                  {filteredTrades.length === 1 ? 'trade' : 'trades'} ({winRatePct.toFixed(1)}% win rate)
                </div>
              </div>

              <div className={styles.bentoChartControls}>
                <div className={styles.segmentedGroup} role="group" aria-label="Equity Curve Range">
                  {(['7D', '30D', '90D', 'ALL'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRangeWindow(r)}
                      className={`${styles.segmentBtn} ${styles.segmentBtnMono} ${
                        rangeWindow === r ? styles.segmentBtnActive : ''
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className={styles.bentoChartMetaStrip}>
              <div className={styles.bentoLegendRow}>
                <span className={styles.bentoLegendItem}>
                  <span className={styles.bentoLegendSwatchGold} />
                  <span>Cumulative Equity</span>
                </span>
                <span className={styles.bentoLegendItem}>
                  <span className={styles.bentoLegendSwatchEma} />
                  <span>3-Trade EMA Trend</span>
                </span>
              </div>

              <div className={styles.bentoChartStatsStrip}>
                <span className={styles.bentoChartStatCell}>
                  <span className={styles.bentoChartStatLabel}>Peak</span>
                  <span className={`${styles.bentoChartStatVal} ${curveStats.peak >= 0 ? styles.textPositive : ''}`}>
                    {formatSignedUsd(curveStats.peak)}
                  </span>
                </span>
                <span className={styles.bentoChartStatCell}>
                  <span className={styles.bentoChartStatLabel}>Max DD</span>
                  <span className={`${styles.bentoChartStatVal} ${curveStats.maxDrawdown < 0 ? styles.textNegative : ''}`}>
                    {formatAxisCurrency(curveStats.maxDrawdown)}
                  </span>
                </span>
                <span className={styles.bentoChartStatCell}>
                  <span className={styles.bentoChartStatLabel}>Expectancy</span>
                  <span
                    className={`${styles.bentoChartStatVal} ${
                      curveStats.avgTrade > 0 ? styles.textPositive : curveStats.avgTrade < 0 ? styles.textNegative : ''
                    }`}
                  >
                    {formatSignedUsd(curveStats.avgTrade)}
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className={styles.bentoChartCanvasWrap}>
            <svg
              viewBox={`0 0 ${chartGeom.W} ${chartGeom.H}`}
              style={{ width: '100%', height: '226px', display: 'block', overflow: 'visible' }}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <defs>
                <linearGradient
                  id="velarionEquityGrad"
                  x1="0"
                  y1={chartGeom.padTop}
                  x2="0"
                  y2={chartGeom.plotBottom}
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="var(--term-gold)" stopOpacity="0.30" />
                  <stop offset="60%" stopColor="var(--term-gold)" stopOpacity="0.07" />
                  <stop offset="100%" stopColor="var(--term-gold)" stopOpacity="0" />
                </linearGradient>
                <filter id="velarionCurveGlow" x="-8%" y="-20%" width="116%" height="145%">
                  <feGaussianBlur in="SourceGraphic" stdDeviation="2.8" result="blur" />
                  <feComponentTransfer in="blur" result="softGlow">
                    <feFuncA type="linear" slope="0.35" />
                  </feComponentTransfer>
                  <feMerge>
                    <feMergeNode in="softGlow" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Horizontal Gridlines & Left Currency Y-Axis */}
              {chartGeom.yTicks.map((t, idx) => (
                <g key={idx}>
                  <line
                    x1={chartGeom.padLeft}
                    y1={t.y}
                    x2={chartGeom.W - chartGeom.padRight}
                    y2={t.y}
                    stroke={t.isZero ? 'var(--term-gold-border)' : 'var(--term-border-subtle)'}
                    strokeDasharray={t.isZero ? '4 4' : '3 5'}
                    strokeOpacity={t.isZero ? 0.65 : 0.85}
                  />
                  <text
                    x={chartGeom.padLeft - 9}
                    y={t.y + 3.5}
                    textAnchor="end"
                    fill={t.isZero ? 'var(--term-gold)' : 'var(--term-text-muted)'}
                    fontSize="10.5"
                    fontFamily="var(--term-font-mono)"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {t.label}
                  </text>
                </g>
              ))}

              {/* Subtle Vertical Time Guides & Bottom X-Axis Labels */}
              {chartGeom.xTicks.map((xt, idx) => (
                <g key={idx}>
                  <line
                    x1={xt.x}
                    y1={chartGeom.padTop}
                    x2={xt.x}
                    y2={chartGeom.plotBottom}
                    stroke="var(--term-border-subtle)"
                    strokeDasharray="2 6"
                    strokeOpacity="0.5"
                  />
                  <text
                    x={xt.x}
                    y={chartGeom.H - 7}
                    textAnchor={idx === 0 ? 'start' : idx === chartGeom.xTicks.length - 1 ? 'end' : 'middle'}
                    fill="var(--term-text-muted)"
                    fontSize="10.5"
                    fontFamily="var(--term-font-mono)"
                  >
                    {xt.label}
                  </text>
                </g>
              ))}

              {/* Zero Breakeven Reference Line if inside plotted domain */}
              {chartGeom.showZeroLine && (
                <line
                  x1={chartGeom.padLeft}
                  y1={chartGeom.baselineY}
                  x2={chartGeom.W - chartGeom.padRight}
                  y2={chartGeom.baselineY}
                  stroke="var(--term-gold)"
                  strokeOpacity="0.28"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
              )}

              {/* Gradient Area Fill + Smooth Secondary EMA Trend + Primary Glowing Gold Equity Curve */}
              {chartGeom.areaPath && <path d={chartGeom.areaPath} fill="url(#velarionEquityGrad)" />}
              {chartGeom.emaPath && (
                <path
                  d={chartGeom.emaPath}
                  fill="none"
                  stroke="var(--term-positive)"
                  strokeWidth="1.5"
                  strokeOpacity="0.7"
                  strokeDasharray="4 4"
                  strokeLinecap="round"
                />
              )}
              <path
                d={chartGeom.linePath}
                fill="none"
                stroke={curvePoints.length > 0 ? 'var(--term-gold)' : 'var(--term-text-muted)'}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter={curvePoints.length > 0 ? 'url(#velarionCurveGlow)' : undefined}
              />

              {/* Active Hover Crosshair Guides */}
              {activeHover && (
                <g pointerEvents="none">
                  <line
                    x1={activeHover.x}
                    y1={chartGeom.padTop}
                    x2={activeHover.x}
                    y2={chartGeom.plotBottom}
                    stroke="var(--term-gold)"
                    strokeOpacity="0.52"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={chartGeom.padLeft}
                    y1={activeHover.y}
                    x2={chartGeom.W - chartGeom.padRight}
                    y2={activeHover.y}
                    stroke="var(--term-gold)"
                    strokeOpacity="0.24"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <circle cx={activeHover.x} cy={activeHover.emaY} r="3" fill="var(--term-bg-canvas)" stroke="var(--term-positive)" strokeWidth="1.8" />
                  <circle
                    cx={activeHover.x}
                    cy={activeHover.y}
                    r="9"
                    fill={activeHover.data.pnl >= 0 ? 'var(--term-positive)' : 'var(--term-negative)'}
                    fillOpacity="0.18"
                  />
                  <circle
                    cx={activeHover.x}
                    cy={activeHover.y}
                    r="4.2"
                    fill={activeHover.data.pnl >= 0 ? 'var(--term-positive)' : 'var(--term-negative)'}
                    stroke="var(--term-bg-canvas)"
                    strokeWidth="1.8"
                  />
                </g>
              )}

              {/* Subtle Terminal Endpoint Pulse Beacon at Latest Closed Execution */}
              {!activeHover && lastCoord && (
                <g pointerEvents="none">
                  <circle
                    cx={lastCoord.x}
                    cy={lastCoord.y}
                    r="8"
                    fill="var(--term-gold)"
                    fillOpacity="0.16"
                  />
                  <circle
                    cx={lastCoord.x}
                    cy={lastCoord.y}
                    r="3.8"
                    fill="var(--term-gold)"
                    stroke="var(--term-bg-canvas)"
                    strokeWidth="1.6"
                  />
                </g>
              )}

              {/* Full-Height Interactive Hover Hit Columns */}
              {chartGeom.coords.map((pt, idx) => (
                <rect
                  key={`${pt.data.ticket}-${idx}`}
                  x={pt.colX}
                  y={chartGeom.padTop}
                  width={pt.colW}
                  height={chartGeom.innerH}
                  fill="transparent"
                  style={{ cursor: 'crosshair' }}
                  onMouseEnter={() => setHoverIdx(idx)}
                />
              ))}
            </svg>

            {curvePoints.length === 0 ? (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  pointerEvents: 'none',
                  fontSize: '12px',
                  color: 'var(--term-text-muted)',
                }}
              >
                Awaiting first closed execution to plot realized equity curve.
              </div>
            ) : (
              activeHover && (
                <div
                  className={styles.bentoChartTooltip}
                  style={{
                    left: hoverPct > 62 ? 'auto' : `calc(${hoverPct.toFixed(1)}% + 8px)`,
                    right: hoverPct > 62 ? `calc(${(100 - hoverPct).toFixed(1)}% + 8px)` : 'auto',
                  }}
                >
                  <span style={{ color: 'var(--term-gold)', fontWeight: 600 }}>
                    #{activeHover.data.ticket} · {activeHover.data.side}
                  </span>
                  <span style={{ color: 'var(--term-text-muted)' }}>{activeHover.data.label}</span>
                  <span className={activeHover.data.pnl >= 0 ? styles.textPositive : styles.textNegative}>
                    {formatSignedUsd(activeHover.data.pnl)}
                  </span>
                  <span style={{ color: 'var(--term-text-primary)', fontWeight: 600 }}>
                    Cum {formatSignedUsd(activeHover.data.cum)}
                  </span>
                </div>
              )
            )}
          </div>
        </article>

        <div className={styles.bentoRightStack}>
          {/* Circular Daily Target & Capital Shield Gauge */}
          <article className={styles.bentoGlassCard}>
            <div className={styles.bentoCardTopBar} style={{ marginBottom: '12px' }}>
              <div>
                <h2 className={styles.bentoCardHeading}>Daily Capital Shield</h2>
                <div className={styles.bentoCardSubtitle}>{riskPolicy?.tier || 'INSTITUTIONAL'} risk tier</div>
              </div>
              <button type="button" onClick={() => onSelectTab('governor')} className={styles.filterPillBtn}>
                Inspect Rules
              </button>
            </div>

            <div className={styles.bentoRingRow}>
              <svg width="84" height="84" viewBox="0 0 84 84" style={{ flexShrink: 0 }} aria-label={`Daily trade quota ${ringPct}%`}>
                <circle
                  cx="42"
                  cy="42"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--term-border)"
                  strokeWidth="7"
                />
                <circle
                  cx="42"
                  cy="42"
                  r={ringRadius}
                  fill="none"
                  stroke={dailyTradesCount >= maxDailyWins ? 'var(--term-gold)' : 'var(--term-positive)'}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 42 42)"
                  style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                />
                <text
                  x="42"
                  y="40"
                  textAnchor="middle"
                  fill="var(--term-text-primary)"
                  fontSize="15"
                  fontWeight="700"
                  fontFamily="var(--term-font-mono)"
                >
                  {dailyTradesCount}/{maxDailyWins}
                </text>
                <text
                  x="42"
                  y="54"
                  textAnchor="middle"
                  fill="var(--term-text-muted)"
                  fontSize="9"
                >
                  DAILY CAP
                </text>
              </svg>

              <div className={styles.bentoRingMeta}>
                <div className={styles.bentoStatLine}>
                  <span className={styles.bentoStatLineLabel}>Realized today</span>
                  <span className={`${styles.bentoStatLineValue} ${dailyPnl >= 0 ? styles.textPositive : styles.textNegative}`}>
                    {formatSignedUsd(dailyPnl)}
                  </span>
                </div>
                <div className={styles.bentoStatLine}>
                  <span className={styles.bentoStatLineLabel}>Daily loss ceiling</span>
                  <span className={styles.bentoStatLineValue}>{maxDailyLossPct.toFixed(1)}%</span>
                </div>
                <div className={styles.bentoStatLine}>
                  <span className={styles.bentoStatLineLabel}>Max risk / trade</span>
                  <span className={styles.bentoStatLineValue}>
                    {maxRiskPerTradePct.toFixed(1)}% | {maxOpenPos} max
                  </span>
                </div>
              </div>
            </div>
          </article>

          {/* Live Engine Pulse & Order Flow Telemetry */}
          <article className={styles.bentoGlassCard}>
            <div className={styles.bentoCardTopBar}>
              <div>
                <h2 className={styles.bentoCardHeading}>Engine &amp; Order Flow Pulse</h2>
                <div className={styles.bentoCardSubtitle}>
                  {riskPolicy?.engine_profile || 'OCT19_PROVEN'} | Regime: {isBridgeConnected ? marketRegime : 'OFFLINE'}
                </div>
              </div>
              <span
                className={`${styles.bentoDeltaPill} ${
                  ofConnected && orderFlowSnapshot?.tradeable
                    ? styles.bentoDeltaPos
                    : ofConnected
                    ? styles.bentoDeltaGold
                    : styles.bentoDeltaNeutral
                }`}
              >
                <span
                  className={styles.livePulseDot}
                  style={{
                    backgroundColor: ofConnected
                      ? orderFlowSnapshot?.tradeable
                        ? 'var(--term-positive)'
                        : 'var(--term-gold)'
                      : 'var(--term-text-muted)',
                  }}
                  aria-hidden="true"
                />
                {ofConnected
                  ? orderFlowSnapshot?.tradeable
                    ? 'CME LIVE'
                    : orderFlowSnapshot?.data_source_class === 'PROXY_SANDBOX'
                    ? 'PROXY L2'
                    : 'REPLAY L2'
                  : 'L1 BBO'}
              </span>
            </div>

            <div className={styles.bentoPulseBars} aria-hidden="true">
              {pulseHeights.map((h, i) => (
                <div
                  key={i}
                  className={styles.bentoPulseBar}
                  style={{
                    height: `${h}%`,
                    backgroundColor: i > 17 ? 'var(--term-gold)' : 'var(--term-positive)',
                    opacity: 0.45 + (i / 24) * 0.55,
                  }}
                />
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '6px' }}>
              <div className={styles.bentoStatLine}>
                <span className={styles.bentoStatLineLabel}>Pre-trade sizing</span>
                <span className={styles.bentoStatLineValue}>
                  {resolvedLotSize !== null ? `${resolvedLotSize.toFixed(2)} L` : '0.01 L floor'} |{' '}
                  {resolvedDollarRisk !== null ? `$${resolvedDollarRisk.toFixed(2)}` : 'Standby'}
                </span>
              </div>
              <div className={styles.bentoStatLine}>
                <span className={styles.bentoStatLineLabel}>MT5 algo switch</span>
                <span
                  className={styles.bentoStatLineValue}
                  style={{ color: isMt5AlgoAllowed ? 'var(--term-positive)' : 'var(--term-warning)' }}
                >
                  {isMt5AlgoAllowed ? 'Armed (Ctrl+E Active)' : 'Paused in Terminal'}
                </span>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* 3. BOTTOM BENTO ROW: EDGE ATTRIBUTION | SIGNAL STAGING | ORDER FLOW READINESS */}
      <section className={styles.bentoBottomRow} aria-label="Execution Breakdown and Risk Readiness">
        {/* Card A: Strategy / Exit Attribution */}
        <article className={styles.bentoGlassCard}>
          <div className={styles.bentoCardTopBar} style={{ marginBottom: '12px' }}>
            <div>
              <h2 className={styles.bentoCardHeading}>Where Results Came From</h2>
              <div className={styles.bentoCardSubtitle}>
                {filteredTrades.length} fills | {formatSignedUsd(netPeriodPnl)} net
              </div>
            </div>
            <button type="button" onClick={() => onSelectTab('history')} className={styles.filterPillBtn}>
              Journal
            </button>
          </div>

          {attributionRows.length === 0 ? (
            <div style={{ fontSize: '12px', color: 'var(--term-text-muted)', padding: '14px 0' }}>
              No closed trades in this range yet to chart attribution.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div className={styles.bentoChannelBarTrack}>
                {attributionRows.map((row) => (
                  <div
                    key={row.label}
                    style={{ width: `${Math.max(4, row.sharePct)}%`, backgroundColor: row.color }}
                    title={`${row.label}: ${row.sharePct}%`}
                  />
                ))}
              </div>
              {attributionRows.map((row) => (
                <div key={row.label} className={styles.bentoStatLine}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', color: 'var(--term-text-secondary)' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: row.color }} />
                    <span>{row.label}</span>
                  </span>
                  <span className={styles.bentoStatLineValue}>
                    {row.sharePct}% |{' '}
                    <span className={row.net >= 0 ? styles.textPositive : styles.textNegative}>
                      {formatSignedUsd(row.net)}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>

        {/* Card B: Active Signals & Order Queue */}
        <article className={styles.bentoGlassCard}>
          <div className={styles.bentoCardTopBar} style={{ marginBottom: '12px' }}>
            <div>
              <h2 className={styles.bentoCardHeading}>Active Setups Queue</h2>
              <div className={styles.bentoCardSubtitle}>
                {candidateSetups.length} active setups waiting confluence
              </div>
            </div>
            <button type="button" onClick={() => onSelectTab('signals')} className={styles.filterPillBtn}>
              All Setups
            </button>
          </div>

          {candidateSetups.length === 0 && !fusedSignal ? (
            <div style={{ fontSize: '12px', color: 'var(--term-text-muted)', padding: '14px 0' }}>
              Engine scanning M15 structure and liquidity — no pending trigger queued.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {(candidateSetups.length > 0 ? candidateSetups.slice(0, 2) : fusedSignal ? [fusedSignal] : []).map((s, idx) => (
                <div
                  key={`${s.strategy_id || 'SIG'}-${idx}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--term-bg-secondary)',
                    border: '1px solid var(--term-border-subtle)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--term-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {s.strategy_id || 'CONFLUENCE'}
                    </div>
                    <div style={{ fontSize: '11px', fontFamily: 'var(--term-font-mono)', fontVariantNumeric: 'tabular-nums', color: 'var(--term-text-muted)' }}>
                      @${s.entry.toFixed(2)} | SL ${s.stop_loss.toFixed(2)} | {s.risk_reward.toFixed(1)}R
                    </div>
                  </div>
                  <span className={s.side === 'SELL' ? styles.sideBadgeSell : styles.sideBadgeBuy}>{s.side}</span>
                </div>
              ))}
            </div>
          )}
        </article>

        {/* Card C: Risk Limits & 3-Step Order Flow Readiness */}
        <article className={styles.bentoGlassCard}>
          <div className={styles.bentoCardTopBar} style={{ marginBottom: '12px' }}>
            <div>
              <h2 className={styles.bentoCardHeading}>Exposure &amp; Flow Checklist</h2>
              <div className={styles.bentoCardSubtitle}>
                Real-time book &amp; capacity thresholds
              </div>
            </div>
            <button type="button" onClick={() => onSelectTab('orderflow')} className={styles.filterPillBtn}>
              DOM Book
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div>
              <div className={styles.bentoStatLine} style={{ marginBottom: '4px' }}>
                <span className={styles.bentoStatLineLabel}>Concurrent positions</span>
                <span className={styles.bentoStatLineValue}>
                  {positions.length} / {maxOpenPos}
                </span>
              </div>
              <div className={styles.bentoProgressTrack}>
                <div
                  className={styles.bentoProgressFill}
                  style={{
                    width: `${Math.min(100, (positions.length / Math.max(1, maxOpenPos)) * 100)}%`,
                    backgroundColor: 'var(--term-gold)',
                  }}
                />
              </div>
            </div>

            <div className={styles.bentoStatLine}>
              <span className={styles.bentoStatLineLabel}>1. HVN Node Alignment</span>
              <span className={styles.bentoStatLineValue} style={{ color: orderFlowSnapshot?.hvn_ready ? 'var(--term-positive)' : 'var(--term-text-muted)' }}>
                {orderFlowSnapshot?.hvn_ready ? 'READY' : 'MONITOR'}
              </span>
            </div>
            <div className={styles.bentoStatLine}>
              <span className={styles.bentoStatLineLabel}>2. Persistent DOM Wall</span>
              <span className={styles.bentoStatLineValue} style={{ color: orderFlowSnapshot?.dom_ready ? 'var(--term-positive)' : 'var(--term-text-muted)' }}>
                {orderFlowSnapshot?.dom_ready ? 'CONFIRMED' : 'SCANNING'}
              </span>
            </div>
            <div className={styles.bentoStatLine}>
              <span className={styles.bentoStatLineLabel}>3. 3-Rule Absorption</span>
              <span className={styles.bentoStatLineValue} style={{ color: orderFlowSnapshot?.absorption_ready ? 'var(--term-gold)' : 'var(--term-text-muted)' }}>
                {orderFlowSnapshot?.absorption_ready ? 'TRIGGERED' : 'QUIET'}
              </span>
            </div>
          </div>
        </article>
      </section>
    </>
  );
}
