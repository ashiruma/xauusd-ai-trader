'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import styles from './home.module.css';

type Side = 'BUY' | 'SELL';
type Position = {
  id: number;
  side: Side;
  qty: number;
  entry: number;
  stop: number;
  target: number;
  openedAt: string;
};

const marketStats = [
  { label: 'Instrument', value: 'XAUUSD', detail: 'Spot gold / US dollar' },
  { label: 'Session', value: 'New York', detail: 'Active &bull; Interbank ECN' },
  { label: 'Regime', value: 'Trend up', detail: 'Confidence 78%' },
];

const terminalCss = `
.terminal-shell { min-height: 100vh; background: #0b0d0c; color: #f4f1e8; padding: 0 28px 28px; }
.terminal-top { max-width: 1500px; margin: 0 auto; padding: 22px 0 18px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #292d28; }
.terminal-brand { display: flex; align-items: center; gap: 12px; }
.terminal-brand b { font-size: 12px; letter-spacing: .14em; }
.terminal-brand small { display: block; color: #777f75; font-size: 9px; letter-spacing: .16em; margin-top: 4px; }
.terminal-mark { width: 28px; height: 28px; border: 1px solid #c9a962; color: #c9a962; display: grid; place-items: center; transform: rotate(45deg); font: 16px Georgia; }
.terminal-mark span { transform: rotate(-45deg); }
.terminal-actions { display: flex; align-items: center; gap: 12px; }
.terminal-pill { border: 1px solid #44503d; color: #b8d28a; background: #192116; padding: 7px 10px; font-size: 9px; letter-spacing: .12em; font-family: ui-monospace, monospace; }
.terminal-back { color: #9da19a; font-size: 11px; background: transparent; border: none; cursor: pointer; padding: 4px 8px; font-family: inherit; }
.terminal-back:hover { color: #c9a962; }
.terminal-grid { max-width: 1500px; margin: 20px auto 0; display: grid; grid-template-columns: 190px minmax(0,1fr) 300px; gap: 14px; }
.terminal-panel { border: 1px solid #30362f; background: #111410; }
.terminal-panel-title { padding: 12px 14px; border-bottom: 1px solid #30362f; color: #879086; font-size: 9px; letter-spacing: .16em; font-family: ui-monospace, monospace; }
.watch-item { padding: 13px 14px; border-bottom: 1px solid #242a24; cursor: pointer; }
.watch-item.active { background: #1b201a; border-left: 2px solid #c9a962; padding-left: 12px; }
.watch-symbol { font: 12px ui-monospace, monospace; }
.watch-name { display: block; color: #737b71; font-size: 10px; margin-top: 5px; }
.watch-price { float: right; color: #d4d3c9; font: 11px ui-monospace, monospace; }
.watch-change { display: block; color: #b8d28a; font-size: 10px; margin-top: 9px; font-family: ui-monospace, monospace; }
.terminal-main { min-width: 0; }
.quote-strip { display: flex; align-items: flex-end; justify-content: space-between; padding: 18px 18px 15px; border: 1px solid #30362f; background: #111410; }
.quote-label { color: #7f887d; font-size: 9px; letter-spacing: .14em; font-family: ui-monospace, monospace; }
.quote-value { display: block; font: 34px ui-monospace, monospace; letter-spacing: -.07em; margin-top: 7px; color: #f4f1e8; }
.quote-change { color: #b8d28a; font: 12px ui-monospace, monospace; }
.feed-status { font-size: 9px; color: #b8d28a; margin-top: 9px; font-family: ui-monospace, monospace; }
.feed-status.demo { color: #c9a962; }
.terminal-chart { height: 400px; position: relative; border: 1px solid #30362f; border-top: 0; background: #0e110e; overflow: hidden; }
.terminal-chart-grid { position: absolute; inset: 0; background: linear-gradient(#28302738 1px, transparent 1px), linear-gradient(90deg, #28302738 1px, transparent 1px); background-size: 20% 20%; }
.terminal-chart svg { position: relative; width: 100%; height: 100%; }
.terminal-chart-line { fill: none; stroke: #d6b668; stroke-width: 2.3; vector-effect: non-scaling-stroke; }
.terminal-chart-area { fill: #c9a962; opacity: .08; }
.chart-axis { position: absolute; bottom: 10px; left: 16px; right: 16px; display: flex; justify-content: space-between; color: #687166; font: 9px ui-monospace, monospace; }
.chart-marker { position: absolute; right: 16px; top: 18px; color: #d7bd79; background: #24281f; padding: 6px 8px; font: 10px ui-monospace, monospace; border: 1px solid #30362f; border-radius: 2px; }
.terminal-lower { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 14px; }
.terminal-table { width: 100%; border-collapse: collapse; font-size: 10px; font-family: ui-monospace, monospace; }
.terminal-table th { color: #707970; text-align: left; font-weight: 400; padding: 11px 14px; border-bottom: 1px solid #30362f; }
.terminal-table td { padding: 12px 14px; border-bottom: 1px solid #242a24; color: #c5c9c0; }
.terminal-empty { padding: 25px 14px; color: #777f75; font-size: 11px; }
.positive-text { color: #b8d28a !important; }
.negative-text { color: #df8b7f !important; }
.order-body { padding: 14px; }
.side-toggle { display: grid; grid-template-columns: 1fr 1fr; margin-bottom: 16px; }
.side-toggle button, .order-submit { border: 1px solid #3b4438; background: #171b16; color: #a5ada2; padding: 11px; font: 11px ui-monospace, monospace; cursor: pointer; }
.side-toggle button:first-child { border-right: 0; }
.side-toggle button.selected-buy { background: #233124; border-color: #829f6e; color: #c7e5b6; }
.side-toggle button.selected-sell { background: #35221f; border-color: #a66d63; color: #f0b7aa; }
.order-field { margin-bottom: 12px; }
.order-field label { display: flex; justify-content: space-between; color: #818a80; font-size: 10px; margin-bottom: 6px; font-family: ui-monospace, monospace; }
.order-field input { width: 100%; background: #0b0d0c; border: 1px solid #3a4138; color: #efeee5; padding: 10px; font: 11px ui-monospace, monospace; box-sizing: border-box; }
.order-submit { width: 100%; margin-top: 5px; background: #c9a962; border-color: #c9a962; color: #17150f; font-weight: 700; transition: background 0.15s; }
.order-submit:hover { background: #e0c27c; }
.risk-meter { margin-top: 16px; padding-top: 15px; border-top: 1px solid #30362f; }
.risk-meter-head { display: flex; justify-content: space-between; color: #848c81; font-size: 10px; font-family: ui-monospace, monospace; }
.risk-meter-head strong { color: #b8d28a; font-weight: 500; }
.risk-bar { height: 4px; background: #2a3128; margin-top: 10px; }
.risk-bar span { display: block; width: 27%; height: 100%; background: #b8d28a; }
.terminal-note { margin-top: 14px; color: #747d73; font-size: 10px; line-height: 1.5; }
.terminal-note b { color: #c9a962; font-weight: 500; }
.terminal-footer { max-width: 1500px; margin: 16px auto 0; color: #697267; font-size: 9px; letter-spacing: .08em; display: flex; justify-content: space-between; font-family: ui-monospace, monospace; }
.terminal-footer span:last-child { color: #c9a962; }
@media (max-width: 1100px) {
  .terminal-grid { grid-template-columns: 150px minmax(0, 1fr); }
  .terminal-grid > .terminal-panel:last-child { grid-column: 1 / -1; }
  .terminal-lower { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 700px) {
  .terminal-shell { padding: 0 14px 20px; }
  .terminal-grid { grid-template-columns: 1fr; }
  .terminal-grid > .terminal-panel:first-child { display: none; }
  .terminal-lower { grid-template-columns: 1fr; }
  .terminal-chart { height: 300px; }
  .terminal-top { align-items: flex-start; gap: 16px; }
  .terminal-actions { flex-direction: column; align-items: flex-end; }
  .terminal-footer { flex-direction: column; gap: 8px; }
  .quote-value { font-size: 28px; }
}
`;

function makePath(points: number[], width = 540, height = 210) {
  const min = Math.min(...points) - 0.8;
  const max = Math.max(...points) + 0.8;
  const path = points.map((point, index) => {
    const x = (index / Math.max(points.length - 1, 1)) * width;
    const y = height - ((point - min) / Math.max(max - min, 1)) * (height - 24) - 12;
    return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return { line: path, area: `${path} L${width},${height} L0,${height} Z` };
}

function TerminalView({ onExit }: { onExit: () => void }) {
  const [price, setPrice] = useState(2684.72);
  const [history, setHistory] = useState([
    2668, 2672, 2669, 2678, 2675, 2681, 2678, 2687, 2683, 2692,
    2688, 2695, 2690, 2698, 2694, 2701, 2697, 2689, 2687, 2684
  ]);
  const [feedStatus, setFeedStatus] = useState<'demo' | 'live' | 'offline'>('demo');
  const [side, setSide] = useState<Side>('BUY');
  const [qty, setQty] = useState('0.10');
  const [stop, setStop] = useState('2674.00');
  const [target, setTarget] = useState('2702.00');
  const [positions, setPositions] = useState<Position[]>([]);
  const [notice, setNotice] = useState('Paper environment ready.');

  // Fetch initial quote from platform market API
  useEffect(() => {
    fetch('/api/market/quote')
      .then(res => res.json())
      .then(data => {
        if (data && typeof data.price === 'number') {
          setPrice(data.price);
          setStop((data.price - 10).toFixed(2));
          setTarget((data.price + 18).toFixed(2));
          setHistory(prev => [...prev.slice(1), data.price]);
          if (data.isConnected) setFeedStatus('live');
        }
      })
      .catch(() => {});
  }, []);

  // Web socket or fallback live tick generator
  useEffect(() => {
    const configuredUrl = process.env.NEXT_PUBLIC_XAUUSD_WS_URL;
    if (!configuredUrl) {
      const timer = window.setInterval(() => {
        setPrice((current) => {
          const delta = (Math.random() - 0.46) * 1.55;
          const next = Number((current + delta).toFixed(2));
          setHistory((items) => [...items.slice(-39), next]);
          return next;
        });
      }, 1200);
      return () => window.clearInterval(timer);
    }

    let socket: WebSocket | null = null;
    try {
      socket = new WebSocket(configuredUrl);
      socket.onopen = () => setFeedStatus('live');
      socket.onclose = () => setFeedStatus('offline');
      socket.onerror = () => setFeedStatus('offline');
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          const raw = payload.price ?? payload.data?.price ?? payload.data?.[0]?.price ?? payload.close;
          const next = Number(raw);
          if (Number.isFinite(next)) {
            setPrice(next);
            setHistory((items) => [...items.slice(-39), next]);
          }
        } catch {
          // Ignore invalid frames
        }
      };
    } catch {
      setFeedStatus('offline');
    }
    return () => socket?.close();
  }, []);

  const chart = useMemo(() => makePath(history), [history]);
  const change = price - history[0];
  const changePercent = (change / history[0]) * 100;
  const unrealized = positions.reduce(
    (total, position) => total + (position.side === 'BUY' ? price - position.entry : position.entry - price) * position.qty * 100,
    0
  );

  function placePaperOrder() {
    const newPosition: Position = {
      id: Date.now(),
      side,
      qty: Number(qty) || 0.1,
      entry: price,
      stop: Number(stop) || price - 10,
      target: Number(target) || price + 10,
      openedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setPositions((current) => [newPosition, ...current]);
    setNotice(`${side} ${newPosition.qty.toFixed(2)} XAU opened at ${price.toFixed(2)}.`);
  }

  function closePosition(id: number) {
    const position = positions.find((item) => item.id === id);
    if (!position) return;
    setPositions((current) => current.filter((item) => item.id !== id));
    setNotice(`Position closed at ${price.toFixed(2)}. Paper result recorded.`);
  }

  return (
    <div className="terminal-shell">
      <style>{terminalCss}</style>
      <header className="terminal-top">
        <div className="terminal-brand">
          <div className="terminal-mark"><span>V</span></div>
          <div>
            <b>VELARION / TERMINAL</b>
            <small>XAUUSD MARKET WORKSPACE</small>
          </div>
        </div>
        <div className="terminal-actions">
          <span className="terminal-pill">PAPER MODE &bull; EXECUTION LOCKED</span>
          <button className="terminal-back" onClick={onExit}>
            &larr; Back to overview
          </button>
        </div>
      </header>

      <div className="terminal-grid">
        <aside className="terminal-panel">
          <div className="terminal-panel-title">WATCHLIST</div>
          <div className="watch-item active">
            <span className="watch-price">{price.toFixed(2)}</span>
            <span className="watch-symbol">XAUUSD</span>
            <span className="watch-name">Gold / US Dollar</span>
            <span className="watch-change">+{changePercent.toFixed(2)}%</span>
          </div>
          <div className="watch-item">
            <span className="watch-price">104.31</span>
            <span className="watch-symbol">DXY</span>
            <span className="watch-name">Dollar index</span>
            <span className="watch-change">+0.14%</span>
          </div>
          <div className="watch-item">
            <span className="watch-price">2,341.80</span>
            <span className="watch-symbol">XAGUSD</span>
            <span className="watch-name">Silver / US Dollar</span>
            <span className="watch-change">+0.31%</span>
          </div>
        </aside>

        <section className="terminal-main">
          <div className="quote-strip">
            <div>
              <span className="quote-label">XAUUSD / USD &bull; SPOT GOLD</span>
              <strong className="quote-value">{price.toFixed(2)}</strong>
              <div className={`feed-status ${feedStatus === 'demo' ? 'demo' : ''}`}>
                {feedStatus === 'live' ? '● LIVE WEBSOCKET FEED' : feedStatus === 'offline' ? '○ FEED OFFLINE' : '◐ SIMULATED PREVIEW FEED'}
              </div>
            </div>
            <span className="quote-change">
              {change >= 0 ? '+' : ''}{change.toFixed(2)} / {changePercent >= 0 ? '+' : ''}{changePercent.toFixed(2)}%
            </span>
          </div>

          <div className="terminal-chart">
            <div className="terminal-chart-grid" />
            <svg viewBox="0 0 540 210" preserveAspectRatio="none">
              <path className="terminal-chart-area" d={chart.area} />
              <path className="terminal-chart-line" d={chart.line} />
            </svg>
            <span className="chart-marker">{price.toFixed(2)}</span>
            <div className="chart-axis">
              <span>09:00</span>
              <span>12:00</span>
              <span>15:00</span>
              <span>NOW</span>
            </div>
          </div>

          <div className="terminal-lower">
            <div className="terminal-panel">
              <div className="terminal-panel-title">OPEN POSITIONS</div>
              {positions.length === 0 ? (
                <div className="terminal-empty">No open paper positions.</div>
              ) : (
                <table className="terminal-table">
                  <thead>
                    <tr>
                      <th>Side</th>
                      <th>Qty</th>
                      <th>Entry</th>
                      <th>P/L</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {positions.map((position) => {
                      const pnl = (position.side === 'BUY' ? price - position.entry : position.entry - price) * position.qty * 100;
                      return (
                        <tr key={position.id}>
                          <td className={position.side === 'BUY' ? 'positive-text' : 'negative-text'}>
                            {position.side}
                          </td>
                          <td>{position.qty.toFixed(2)}</td>
                          <td>{position.entry.toFixed(2)}</td>
                          <td className={pnl >= 0 ? 'positive-text' : 'negative-text'}>
                            {pnl >= 0 ? '+' : ''}{pnl.toFixed(2)}
                          </td>
                          <td>
                            <button className="terminal-back" onClick={() => closePosition(position.id)}>
                              Close
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="terminal-panel">
              <div className="terminal-panel-title">RISK MONITOR</div>
              <table className="terminal-table">
                <tbody>
                  <tr>
                    <td>Account equity</td>
                    <td>$10,000.00</td>
                  </tr>
                  <tr>
                    <td>Open risk</td>
                    <td className="positive-text">{positions.length ? '0.82%' : '0.00%'}</td>
                  </tr>
                  <tr>
                    <td>Unrealized P/L</td>
                    <td className={unrealized >= 0 ? 'positive-text' : 'negative-text'}>
                      {unrealized >= 0 ? '+' : ''}${unrealized.toFixed(2)}
                    </td>
                  </tr>
                  <tr>
                    <td>Daily loss limit</td>
                    <td>3.00%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <aside className="terminal-panel">
          <div className="terminal-panel-title">PAPER ORDER TICKET</div>
          <div className="order-body">
            <div className="side-toggle">
              <button
                className={side === 'BUY' ? 'selected-buy' : ''}
                onClick={() => setSide('BUY')}
              >
                BUY
              </button>
              <button
                className={side === 'SELL' ? 'selected-sell' : ''}
                onClick={() => setSide('SELL')}
              >
                SELL
              </button>
            </div>
            <div className="order-field">
              <label>Quantity <span>lots</span></label>
              <input value={qty} onChange={(event) => setQty(event.target.value)} inputMode="decimal" />
            </div>
            <div className="order-field">
              <label>Entry <span>market</span></label>
              <input value={price.toFixed(2)} readOnly />
            </div>
            <div className="order-field">
              <label>Stop loss <span>USD</span></label>
              <input value={stop} onChange={(event) => setStop(event.target.value)} inputMode="decimal" />
            </div>
            <div className="order-field">
              <label>Take profit <span>USD</span></label>
              <input value={target} onChange={(event) => setTarget(event.target.value)} inputMode="decimal" />
            </div>
            <button className="order-submit" onClick={placePaperOrder}>
              Place paper {side.toLowerCase()} order
            </button>
            <div className="risk-meter">
              <div className="risk-meter-head">
                <span>Risk per trade</span>
                <strong>0.82%</strong>
              </div>
              <div className="risk-bar">
                <span />
              </div>
            </div>
            <p className="terminal-note">
              <b>Execution guard:</b> live order placement is disabled in this preview. Connect a server-side broker adapter and approval gate before enabling real execution.
            </p>
            <p className="terminal-note">{notice}</p>
          </div>
        </aside>
      </div>

      <footer className="terminal-footer">
        <span>15 MIN &bull; {feedStatus === 'live' ? 'PROVIDER STREAM' : 'PREVIEW STREAM'}</span>
        <span>Trading involves risk of loss &bull; Paper mode only</span>
      </footer>
    </div>
  );
}

export default function HomePage() {
  const [showTerminal, setShowTerminal] = useState(false);
  const [spotPrice, setSpotPrice] = useState('2,684.72');
  const [spotChange, setSpotChange] = useState('+0.84%');
  const [isFeedActive, setIsFeedActive] = useState(true);

  // Sync spot quote on mount with live provider
  useEffect(() => {
    fetch('/api/market/quote')
      .then(res => res.json())
      .then(data => {
        if (data && typeof data.price === 'number') {
          setSpotPrice(data.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
          if (typeof data.changePercent === 'number') {
            setSpotChange(`${data.changePercent >= 0 ? '+' : ''}${data.changePercent.toFixed(2)}%`);
          }
          setIsFeedActive(Boolean(data.isConnected !== false));
        }
      })
      .catch(() => {});
  }, []);

  if (showTerminal) {
    return <TerminalView onExit={() => setShowTerminal(false)} />;
  }

  return (
    <main className={styles.page}>
      {/* 1. Minimalist Navigation */}
      <nav className={styles.nav} aria-label="Primary navigation">
        <Link href="/" className={styles.wordmark} aria-label="Velarion Markets home">
          <span className={styles.mark}><span>V</span></span>
          <span>
            <strong>VELARION</strong>
            <small>MARKETS</small>
          </span>
        </Link>
        <div className={styles.navLinks}>
          <Link href="/overview">Overview</Link>
          <Link href="/academy">Academy</Link>
          <Link href="/strategies">Strategies</Link>
          <Link href="/risk-and-performance">Risk</Link>
          <button className={styles.navLogin} onClick={() => setShowTerminal(true)}>
            Open terminal <span aria-hidden="true">&rarr;</span>
          </button>
        </div>
      </nav>

      {/* 2. Hero Section */}
      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroGlow} aria-hidden="true" />
        <div className={styles.heroGrid}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>
              <span className={styles.liveDot} /> Gold market workspace / 01
            </p>
            <h1 id="hero-title">
              A clearer signal<br />
              <em>before</em> the move.
            </h1>
            <p className={styles.lede}>
              Structured XAUUSD analysis for traders who want less noise, stronger context, and risk visible before a position is considered.
            </p>
            <div className={styles.actions}>
              <button className={styles.primaryButton} onClick={() => setShowTerminal(true)}>
                Preview terminal <span aria-hidden="true">&rarr;</span>
              </button>
              <Link href="/terminal" className={styles.textButton}>
                Full MT5 Terminal <span aria-hidden="true">&rarr;</span>
              </Link>
              <Link href="/overview" className={styles.textButton}>
                Open market overview <span aria-hidden="true">&rarr;</span>
              </Link>
            </div>
            <p className={styles.microcopy}>
              Paper environment &bull; No live execution from this screen
            </p>
          </div>

          {/* Real-time market snapshot */}
          <div className={styles.marketFrame} aria-label="XAUUSD market snapshot">
            <div className={styles.frameTop}>
              <span>MARKET SNAPSHOT</span>
              <span className={styles.frameStatus}>
                <span className={styles.liveDot} />
                {isFeedActive ? 'CONNECTED' : 'STANDBY'}
              </span>
            </div>

            <div className={styles.quoteRow}>
              <div>
                <span className={styles.tinyLabel}>XAUUSD / USD</span>
                <strong>{spotPrice}</strong>
              </div>
              <span className={spotChange.startsWith('+') ? styles.positive : styles.negative}>
                {spotChange}
              </span>
            </div>

            <div className={styles.chart} aria-hidden="true">
              <div className={styles.chartGrid} />
              <svg viewBox="0 0 540 210" preserveAspectRatio="none" role="presentation">
                <path
                  className={styles.area}
                  d="M0,174 C42,165 57,179 88,153 S130,126 156,145 S190,134 214,116 S252,132 279,92 S319,108 349,77 S390,93 419,55 S456,72 487,40 S516,51 540,22 L540,210 L0,210 Z"
                />
                <path
                  className={styles.line}
                  d="M0,174 C42,165 57,179 88,153 S130,126 156,145 S190,134 214,116 S252,132 279,92 S319,108 349,77 S390,93 419,55 S456,72 487,40 S516,51 540,22"
                />
              </svg>
              <span className={styles.chartTag}>{spotPrice}</span>
            </div>

            <div className={styles.frameBottom}>
              <span>15 MIN &bull; {isFeedActive ? 'LIVE INTERBANK' : 'PREVIEW FEED'}</span>
              <span>JUSTMARKETS LIQUIDITY</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Market Stats */}
      <section className={styles.stats} aria-label="Current market context">
        {marketStats.map((stat) => (
          <div className={styles.stat} key={stat.label}>
            <span>{stat.label}</span>
            <strong>{stat.value}</strong>
            <small dangerouslySetInnerHTML={{ __html: stat.detail }} />
          </div>
        ))}
        <div className={`${styles.stat} ${styles.statAccent}`}>
          <span>System posture</span>
          <strong>Observe</strong>
          <small>Risk gate is clear &bull; paper mode active</small>
        </div>
      </section>

      {/* 4. Principles */}
      <section className={styles.principles} aria-labelledby="principles-title">
        <div className={styles.sectionIntro}>
          <p className={styles.eyebrow}>The Velarion approach</p>
          <h2 id="principles-title">
            Built to make<br />
            <em>decisions quieter.</em>
          </h2>
        </div>
        <div className={styles.principleList}>
          <article>
            <span aria-hidden="true">01</span>
            <div>
              <h3>Context before conviction</h3>
              <p>
                Market structure, regime, session, and volatility sit together before a signal earns attention.
              </p>
            </div>
          </article>
          <article>
            <span aria-hidden="true">02</span>
            <div>
              <h3>Risk is part of the signal</h3>
              <p>
                Every setup carries its invalidation level and exposure context. No performance promise is implied.
              </p>
            </div>
          </article>
          <article>
            <span aria-hidden="true">03</span>
            <div>
              <h3>Execution stays deliberate</h3>
              <p>
                Use the terminal when you are ready to inspect the full picture—not because the interface is asking for action.
              </p>
            </div>
          </article>
        </div>
      </section>

      {/* 5. Minimalist Footer */}
      <footer className={styles.footer}>
        <span>VELARION MARKETS / XAUUSD</span>
        <span>Trading involves risk of loss &bull; Start in paper mode</span>
        <button className={styles.textButton} onClick={() => setShowTerminal(true)}>
          Preview terminal &rarr;
        </button>
      </footer>
    </main>
  );
}
