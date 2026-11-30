'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface OrderFlowDomLevel {
  price: number;
  size: number;
  side: string;
  persistence_seconds: number;
  is_persistent_wall: boolean;
}

export interface OrderFlowVolumeBin {
  price: number;
  total_volume: number;
  buy_volume: number;
  sell_volume: number;
  delta: number;
  is_poc: boolean;
  is_hvn: boolean;
  is_lvn: boolean;
  in_value_area: boolean;
}

export interface OrderFlowAbsorptionEvent {
  timestamp: string;
  symbol: string;
  side: string;
  level_price: number;
  spot_mapped_price: number | null;
  aggressive_volume: number;
  resting_wall_size: number;
  persistence_seconds: number;
  net_advance_ticks: number;
  reversal_ticks: number;
  hvn_aligned: boolean;
}

export type OrderFlowSourceClass = 'NONE' | 'CME_LIVE' | 'CME_REPLAY' | 'PROXY_SANDBOX';

export interface OrderFlowSnapshotData {
  provider: string;
  connected: boolean;
  data_source_class?: OrderFlowSourceClass;
  tradeable?: boolean;
  replay_progress_pct?: number | null;
  data_clock?: string | null;
  granularity: string;
  futures_symbol: string;
  last_update_age_ms: number | null;
  status_message: string;
  basis: {
    gc_price: number | null;
    spot_price: number | null;
    basis_offset: number | null;
    updated_at: string | null;
    is_valid: boolean;
  };
  volume_profile: {
    symbol: string;
    tick_size: number;
    poc_price: number | null;
    vah_price: number | null;
    val_price: number | null;
    hvn_prices: number[];
    lvn_prices: number[];
    total_volume: number;
    cumulative_delta: number;
    bins: OrderFlowVolumeBin[];
  } | null;
  dom: {
    timestamp: string;
    symbol: string;
    best_bid: number;
    best_ask: number;
    bids: OrderFlowDomLevel[];
    asks: OrderFlowDomLevel[];
    source: string;
  } | null;
  recent_absorptions: OrderFlowAbsorptionEvent[];
  hvn_ready: boolean;
  dom_ready: boolean;
  absorption_ready: boolean;
}

interface OrderFlowPanelProps {
  snapshot: OrderFlowSnapshotData | null;
}

export default function OrderFlowPanel({ snapshot }: OrderFlowPanelProps) {
  // Throttle visual DOM & profile renders at 100ms + requestAnimationFrame batching
  const [rendered, setRendered] = useState<OrderFlowSnapshotData | null>(snapshot);
  const pendingRef = useRef<OrderFlowSnapshotData | null>(snapshot);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    pendingRef.current = snapshot;
    if (timerRef.current !== null) return;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      rafRef.current = window.requestAnimationFrame(() => {
        setRendered(pendingRef.current);
      });
    }, 100);
  }, [snapshot]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const isLiveL2 = Boolean(rendered?.connected && rendered.granularity === 'L2_DEPTH_AND_TRADES');
  const sourceClass: OrderFlowSourceClass = rendered?.data_source_class ?? 'NONE';
  const isTradeable = Boolean(isLiveL2 && rendered?.tradeable === true && sourceClass === 'CME_LIVE');
  const isReplay = sourceClass === 'CME_REPLAY';
  const isProxy = sourceClass === 'PROXY_SANDBOX';
  const instrumentLabel = isProxy ? `${rendered?.futures_symbol || 'PAXGUSDT'} PROXY` : 'CME GC';
  // Only translate levels to XAUUSD when the EFP basis is fresh and valid
  const basisOffset = rendered?.basis?.is_valid ? rendered?.basis?.basis_offset ?? null : null;
  const mapToSpot = (gcPx: number | null | undefined): string => {
    if (gcPx === null || gcPx === undefined || basisOffset === null) return '—';
    return `$${(gcPx - basisOffset).toFixed(2)}`;
  };
  const dataClockLabel = rendered?.data_clock ? new Date(rendered.data_clock).toISOString().replace('T', ' ').slice(0, 19) + ' UTC' : '—';

  if (!isLiveL2) {
    return (
      <div
        style={{
          padding: '20px',
          fontVariantNumeric: 'tabular-nums',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            padding: '14px 16px',
            borderRadius: '12px',
            backgroundColor: 'var(--term-bg-secondary, rgba(15, 23, 42, 0.7))',
            backdropFilter: 'blur(14px)',
            border: '1px solid var(--term-border, rgba(255, 255, 255, 0.08))',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F5C451" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 9v4" />
              <path d="M12 17h.01" />
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            </svg>
            <div>
              <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--term-text-primary, #F8FAFC)' }}>
                CME COMEX GC Order Flow Offline (L1 Broker Feed Active)
              </div>
              <div style={{ fontSize: '12px', color: 'var(--term-text-muted, #94A3B8)', marginTop: '2px' }}>
                {rendered?.status_message || 'No L2 futures feed configured. Volume Profile, DOM resting walls, and aggressor absorption are withheld rather than fabricated from OHLCV candles.'}
              </div>
            </div>
          </div>

          <span
            style={{
              fontFamily: 'var(--term-font-mono, monospace)',
              fontSize: '11px',
              fontWeight: 700,
              padding: '4px 10px',
              borderRadius: '999px',
              border: '1px solid rgba(245, 196, 81, 0.35)',
              color: '#F5C451',
            }}
          >
            {rendered?.granularity || 'L1_TOP_OF_BOOK'}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '12px',
          }}
        >
          <div style={{ padding: '12px 14px', borderRadius: '8px', border: '1px solid var(--term-border-subtle, #334155)' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--term-text-muted, #94A3B8)', textTransform: 'uppercase' }}>
              Option A: Databento GLBX.MDP3
            </div>
            <div style={{ fontFamily: 'var(--term-font-mono, monospace)', fontSize: '11.5px', color: 'var(--term-text-secondary, #CBD5E1)', marginTop: '6px', lineHeight: 1.55 }}>
              ORDERFLOW__ENABLED=true<br />
              ORDERFLOW__PROVIDER=databento<br />
              ORDERFLOW__FUTURES_SYMBOL=GC.n.0<br />
              ORDERFLOW__DATABENTO_API_KEY=...
            </div>
          </div>

          <div style={{ padding: '12px 14px', borderRadius: '8px', border: '1px solid var(--term-border-subtle, #334155)' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--term-text-muted, #94A3B8)', textTransform: 'uppercase' }}>
              Option B: Tradovate MD WebSocket
            </div>
            <div style={{ fontFamily: 'var(--term-font-mono, monospace)', fontSize: '11.5px', color: 'var(--term-text-secondary, #CBD5E1)', marginTop: '6px', lineHeight: 1.55 }}>
              ORDERFLOW__ENABLED=true<br />
              ORDERFLOW__PROVIDER=tradovate<br />
              ORDERFLOW__TRADOVATE_SYMBOL=GCG7<br />
              ORDERFLOW__TRADOVATE_CID / SEC=...
            </div>
          </div>

          <div style={{ padding: '12px 14px', borderRadius: '8px', border: '1px solid var(--term-border-subtle, #334155)' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--term-text-muted, #94A3B8)', textTransform: 'uppercase' }}>
              Verify: Databento Historical Replay
            </div>
            <div style={{ fontFamily: 'var(--term-font-mono, monospace)', fontSize: '11.5px', color: 'var(--term-text-secondary, #CBD5E1)', marginTop: '6px', lineHeight: 1.55, overflowWrap: 'anywhere' }}>
              ORDERFLOW__ENABLED=true<br />
              ORDERFLOW__PROVIDER=databento_replay<br />
              ORDERFLOW__REPLAY_FILE_PATH=...dbn.zst<br />
              Real CME GC capture, never tradeable
            </div>
          </div>

          <div style={{ padding: '12px 14px', borderRadius: '8px', border: '1px solid var(--term-border-subtle, #334155)' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--term-text-muted, #94A3B8)', textTransform: 'uppercase' }}>
              Verify: Free PAXGUSDT Proxy Sandbox
            </div>
            <div style={{ fontFamily: 'var(--term-font-mono, monospace)', fontSize: '11.5px', color: 'var(--term-text-secondary, #CBD5E1)', marginTop: '6px', lineHeight: 1.55 }}>
              ORDERFLOW__ENABLED=true<br />
              ORDERFLOW__PROVIDER=paxg_sandbox<br />
              Public gold-token book, NOT CME<br />
              Pipeline test only, never tradeable
            </div>
          </div>

          <div style={{ padding: '12px 14px', borderRadius: '8px', border: '1px solid var(--term-border-subtle, #334155)' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--term-text-muted, #94A3B8)', textTransform: 'uppercase' }}>
              EFP Basis Translation
            </div>
            <div style={{ fontSize: '12px', color: 'var(--term-text-secondary, #CBD5E1)', marginTop: '6px', lineHeight: 1.55 }}>
              Spot XAUUSD Quote: {rendered?.basis?.spot_price ? `$${rendered.basis.spot_price.toFixed(2)}` : '—'}<br />
              GC Futures Quote: {rendered?.basis?.gc_price ? `$${rendered.basis.gc_price.toFixed(2)}` : 'Offline'}<br />
              Live Offset (GC - Spot): {basisOffset !== null ? `${basisOffset >= 0 ? '+' : ''}${basisOffset.toFixed(2)}` : '—'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const vp = rendered?.volume_profile;
  const dom = rendered?.dom;
  const maxBinVol = Math.max(...(vp?.bins?.map((b) => b.total_volume) || [1]), 1);
  const asksDesc = [...(dom?.asks || [])].slice(0, 10).sort((a, b) => b.price - a.price);
  const bidsDesc = [...(dom?.bids || [])].slice(0, 10).sort((a, b) => b.price - a.price);
  const maxDomSz = Math.max(
    ...[...asksDesc, ...bidsDesc].map((l) => l.size),
    1
  );

  return (
    <div
      style={{
        padding: '16px 20px',
        fontVariantNumeric: 'tabular-nums',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
      }}
    >
      {/* Data provenance banner: only CME_LIVE is ever tradeable */}
      <div
        role="status"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
          padding: '8px 12px',
          borderRadius: '8px',
          border: `1px solid ${isTradeable ? 'rgba(38, 208, 124, 0.45)' : 'rgba(245, 196, 81, 0.45)'}`,
          backgroundColor: isTradeable ? 'rgba(38, 208, 124, 0.08)' : 'rgba(245, 196, 81, 0.08)',
          fontSize: '11.5px',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: isTradeable ? '#26D07C' : '#F5C451' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {isTradeable ? (
              <path d="M20 6 9 17l-5-5" />
            ) : (
              <>
                <circle cx="12" cy="12" r="10" />
                <path d="M12 8v4" />
                <path d="M12 16h.01" />
              </>
            )}
          </svg>
          {isTradeable
            ? 'LIVE CME GC - ELIGIBLE FOR STRATEGY GATING'
            : isReplay
            ? 'HISTORICAL CME GC REPLAY - VERIFICATION ONLY, NOT TRADEABLE'
            : isProxy
            ? `${rendered?.futures_symbol || 'PAXGUSDT'} PUBLIC PROXY - NOT CME DATA, NOT TRADEABLE`
            : 'UNCLASSIFIED SOURCE - NOT TRADEABLE'}
        </span>
        <span style={{ fontFamily: 'var(--term-font-mono, monospace)', color: 'var(--term-text-muted, #94A3B8)' }}>
          {isReplay && rendered?.replay_progress_pct !== null && rendered?.replay_progress_pct !== undefined
            ? `Replay ${rendered.replay_progress_pct.toFixed(1)}% | Data clock ${dataClockLabel}`
            : `Data clock ${dataClockLabel}`}
        </span>
      </div>
      {/* Top 3-Step Confluence & EFP Telemetry Bar */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
          gap: '10px',
        }}
      >
        <div style={{ padding: '12px 14px', borderRadius: '10px', backgroundColor: 'var(--term-bg-secondary)', border: '1px solid var(--term-border)' }}>
          <div style={{ fontSize: '10.5px', color: 'var(--term-text-muted, #94A3B8)', textTransform: 'uppercase' }}>
            Feed &amp; EFP Basis ({rendered?.futures_symbol})
          </div>
          <div style={{ fontFamily: 'var(--term-font-mono, monospace)', fontWeight: 700, fontSize: '13.5px', marginTop: '4px', color: isTradeable ? '#22C58B' : '#F5C451' }}>
            {isTradeable ? `${rendered?.provider.toUpperCase()} LIVE` : isReplay ? 'CME REPLAY' : isProxy ? 'PAXG PROXY' : rendered?.provider.toUpperCase()} ({basisOffset !== null ? `${basisOffset >= 0 ? '+' : ''}${basisOffset.toFixed(2)}` : '—'})
          </div>
          <div style={{ fontSize: '11px', color: 'var(--term-text-muted, #94A3B8)', marginTop: '2px' }}>
            {isProxy ? 'PAXG' : 'GC'} {rendered?.basis?.gc_price?.toFixed(2) || '—'} / Spot {isReplay ? 'N/A (Replay)' : rendered?.basis?.spot_price?.toFixed(2) || '—'}
          </div>
        </div>

        <div style={{ padding: '12px 14px', borderRadius: '10px', backgroundColor: 'var(--term-bg-secondary)', border: '1px solid var(--term-border)' }}>
          <div style={{ fontSize: '10.5px', color: 'var(--term-text-muted, #94A3B8)', textTransform: 'uppercase' }}>
            1. HVN Context
          </div>
          <div style={{ fontFamily: 'var(--term-font-mono, monospace)', fontWeight: 700, fontSize: '13.5px', marginTop: '4px', color: rendered?.hvn_ready ? '#22C58B' : 'var(--term-text-secondary, #CBD5E1)' }}>
            {rendered?.hvn_ready ? 'AT HVN NODE' : 'MONITORING'}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--term-text-muted, #94A3B8)', marginTop: '2px' }}>
            POC {vp?.poc_price?.toFixed(2) || '—'} ({mapToSpot(vp?.poc_price)})
          </div>
        </div>

        <div style={{ padding: '12px 14px', borderRadius: '10px', backgroundColor: 'var(--term-bg-secondary)', border: '1px solid var(--term-border)' }}>
          <div style={{ fontSize: '10.5px', color: 'var(--term-text-muted, #94A3B8)', textTransform: 'uppercase' }}>
            2. DOM Persistence
          </div>
          <div style={{ fontFamily: 'var(--term-font-mono, monospace)', fontWeight: 700, fontSize: '13.5px', marginTop: '4px', color: rendered?.dom_ready ? '#22C58B' : 'var(--term-text-secondary, #CBD5E1)' }}>
            {rendered?.dom_ready ? 'WALL CONFIRMED' : 'SCANNING BOOK'}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--term-text-muted, #94A3B8)', marginTop: '2px' }}>
            VAL {vp?.val_price?.toFixed(2) || '—'} / VAH {vp?.vah_price?.toFixed(2) || '—'}
          </div>
        </div>

        <div style={{ padding: '12px 14px', borderRadius: '10px', backgroundColor: 'var(--term-bg-secondary)', border: '1px solid var(--term-border)' }}>
          <div style={{ fontSize: '10.5px', color: 'var(--term-text-muted, #94A3B8)', textTransform: 'uppercase' }}>
            3. Absorption &amp; CVD
          </div>
          <div style={{ fontFamily: 'var(--term-font-mono, monospace)', fontWeight: 700, fontSize: '13.5px', marginTop: '4px', color: rendered?.absorption_ready ? '#F5C451' : 'var(--term-text-secondary, #CBD5E1)' }}>
            {rendered?.absorption_ready ? 'ABSORPTION TRIGGER' : 'NO ACTIVE SWEEP'}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--term-text-muted, #94A3B8)', marginTop: '2px' }}>
            CVD: {vp ? `${vp.cumulative_delta >= 0 ? '+' : ''}${vp.cumulative_delta}` : '0'} | Vol: {vp?.total_volume ?? 0}
          </div>
        </div>
      </div>

      {/* Main 3-Column Orderflow Grid: Volume Profile | Live DOM | Absorption Tape */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '14px',
        }}
      >
        {/* Column 1: Session Volume Profile */}
        <div style={{ backgroundColor: 'var(--term-bg-secondary)', border: '1px solid var(--term-border)', borderRadius: '10px', padding: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '11px', fontWeight: 700 }}>
            <span>VOLUME PROFILE ({vp?.tick_size?.toFixed(2) || '0.10'} TICK)</span>
            <span style={{ color: 'var(--term-text-muted, #94A3B8)' }}>BUY / SELL DELTA</span>
          </div>
          <div style={{ maxHeight: '280px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '3px', fontFamily: 'var(--term-font-mono, monospace)', fontSize: '11px' }}>
            {!vp?.bins?.length ? (
              <div style={{ color: 'var(--term-text-muted, #94A3B8)', padding: '16px 0', textAlign: 'center', fontFamily: 'inherit' }}>
                Awaiting aggressor trade prints for session Volume Profile.
              </div>
            ) : (
              [...(vp?.bins || [])].reverse().slice(0, 24).map((b) => {
              const totalPct = Math.round((b.total_volume / maxBinVol) * 100);
              const buyPct = b.total_volume > 0 ? Math.round((b.buy_volume / b.total_volume) * totalPct) : 0;
              const sellPct = Math.max(0, totalPct - buyPct);
              return (
                <div
                  key={b.price}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '64px 1fr 56px',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '2px 4px',
                    borderLeft: b.is_poc ? '2px solid #F5C451' : b.is_hvn ? '2px solid #26D07C' : '2px solid transparent',
                    backgroundColor: b.is_poc ? 'rgba(245, 196, 81, 0.10)' : 'transparent',
                  }}
                >
                  <span style={{ fontWeight: b.is_poc || b.is_hvn ? 700 : 400 }}>
                    {b.price.toFixed(2)}
                  </span>
                  <div style={{ height: '10px', display: 'flex', backgroundColor: 'rgba(148, 163, 184, 0.14)', borderRadius: '2px', overflow: 'hidden' }}>
                    <div style={{ width: `${buyPct}%`, backgroundColor: '#26D07C' }} />
                    <div style={{ width: `${sellPct}%`, backgroundColor: '#EF4444' }} />
                  </div>
                  <span style={{ textAlign: 'right', color: b.delta >= 0 ? '#26D07C' : '#EF4444' }}>
                    {b.delta >= 0 ? '+' : ''}{b.delta}
                  </span>
                </div>
              );
              })
            )}
          </div>
        </div>

        {/* Column 2: Resting L2 DOM Ladder */}
        <div style={{ backgroundColor: 'var(--term-bg-secondary)', border: '1px solid var(--term-border)', borderRadius: '10px', padding: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '11px', fontWeight: 700 }}>
            <span>{instrumentLabel} L2 DOM ({dom?.source || 'LIVE'})</span>
            <span style={{ color: 'var(--term-text-muted, #94A3B8)' }}>PERSISTENCE</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontFamily: 'var(--term-font-mono, monospace)', fontSize: '11px' }}>
            {asksDesc.map((a) => {
              const barPct = Math.round((a.size / maxDomSz) * 100);
              return (
                <div key={`ask-${a.price}`} style={{ display: 'grid', gridTemplateColumns: '64px 48px 1fr 54px', alignItems: 'center', gap: '6px', padding: '2px 4px', position: 'relative' }}>
                  <span style={{ color: '#EF4444', fontWeight: a.is_persistent_wall ? 700 : 500 }}>{a.price.toFixed(2)}</span>
                  <span style={{ textAlign: 'right' }}>{a.size}</span>
                  <div style={{ height: '8px', backgroundColor: 'rgba(239, 68, 68, 0.14)', borderRadius: '2px' }}>
                    <div style={{ width: `${barPct}%`, height: '100%', backgroundColor: a.is_persistent_wall ? '#EF4444' : 'rgba(239, 68, 68, 0.55)' }} />
                  </div>
                  <span style={{ textAlign: 'right', color: a.is_persistent_wall ? '#F5C451' : 'var(--term-text-muted, #94A3B8)' }}>
                    {a.persistence_seconds > 0 ? `${a.persistence_seconds.toFixed(1)}s` : '—'}
                  </span>
                </div>
              );
            })}

            <div style={{ padding: '4px 6px', margin: '3px 0', borderTop: '1px solid #F5C451', borderBottom: '1px solid #F5C451', display: 'flex', justifyContent: 'space-between', color: '#F5C451', fontWeight: 700 }}>
              <span>SPREAD</span>
              <span>{dom && dom.best_ask > 0 && dom.best_bid > 0 ? (dom.best_ask - dom.best_bid).toFixed(2) : '—'}</span>
            </div>

            {bidsDesc.map((b) => {
              const barPct = Math.round((b.size / maxDomSz) * 100);
              return (
                <div key={`bid-${b.price}`} style={{ display: 'grid', gridTemplateColumns: '64px 48px 1fr 54px', alignItems: 'center', gap: '6px', padding: '2px 4px', position: 'relative' }}>
                  <span style={{ color: '#26D07C', fontWeight: b.is_persistent_wall ? 700 : 500 }}>{b.price.toFixed(2)}</span>
                  <span style={{ textAlign: 'right' }}>{b.size}</span>
                  <div style={{ height: '8px', backgroundColor: 'rgba(38, 208, 124, 0.14)', borderRadius: '2px' }}>
                    <div style={{ width: `${barPct}%`, height: '100%', backgroundColor: b.is_persistent_wall ? '#26D07C' : 'rgba(38, 208, 124, 0.55)' }} />
                  </div>
                  <span style={{ textAlign: 'right', color: b.is_persistent_wall ? '#F5C451' : 'var(--term-text-muted, #94A3B8)' }}>
                    {b.persistence_seconds > 0 ? `${b.persistence_seconds.toFixed(1)}s` : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Column 3: Aggressor Absorption Log */}
        <div style={{ backgroundColor: 'var(--term-bg-secondary)', border: '1px solid var(--term-border)', borderRadius: '10px', padding: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '11px', fontWeight: 700 }}>
            <span>ABSORPTION DETECTOR</span>
            <span style={{ color: 'var(--term-text-muted, #94A3B8)' }}>RECENT TRIGGERS</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '280px', overflowY: 'auto', fontSize: '11.5px' }}>
            {!rendered?.recent_absorptions?.length ? (
              <div style={{ color: 'var(--term-text-muted, #94A3B8)', padding: '16px 0', textAlign: 'center' }}>
                No aggressor absorption events detected yet in this session.
              </div>
            ) : (
              [...rendered.recent_absorptions].reverse().map((evt, i) => (
                <div
                  key={`${evt.timestamp}-${evt.level_price}-${i}`}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: '1px solid var(--term-border-subtle, #334155)',
                    fontFamily: 'var(--term-font-mono, monospace)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                    <span style={{ color: evt.side === 'BULLISH_ABSORPTION' ? '#26D07C' : '#EF4444' }}>
                      {evt.side === 'BULLISH_ABSORPTION' ? 'BULLISH ABSORB' : 'BEARISH ABSORB'}
                    </span>
                    <span>{evt.level_price.toFixed(2)} ({evt.spot_mapped_price !== null ? `$${evt.spot_mapped_price.toFixed(2)}` : '—'})</span>
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--term-text-muted, #94A3B8)', marginTop: '4px' }}>
                    Agg: {evt.aggressive_volume}{isProxy ? 'u' : 'ct'} vs Wall: {evt.resting_wall_size}{isProxy ? 'u' : 'ct'} ({evt.persistence_seconds.toFixed(1)}s) | Adv: {evt.net_advance_ticks}t / Rev: {evt.reversal_ticks}t
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
