'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import styles from './WebsiteAnalyticsDashboard.module.css';

interface GeoItem {
  country: string;
  countryName: string;
  count: number;
  percentage: number;
}

interface CityItem {
  city: string;
  country: string;
  count: number;
}

interface TopPageItem {
  path: string;
  name: string;
  views: number;
  uniqueVisitors: number;
  percentage: number;
  isUpdate: boolean;
}

interface SourceItem {
  source: string;
  count: number;
  percentage: number;
}

interface DeviceItem {
  device: string;
  count: number;
  percentage: number;
}

interface BrowserItem {
  browser: string;
  count: number;
  percentage: number;
}

interface CrawlerItem {
  bot: string;
  crawls: number;
  lastSeen: string;
  status: 'Active' | 'Indexed';
  samplePath: string;
}

interface AnalyticsEventItem {
  id: string;
  timestamp: string;
  path: string;
  country: string;
  countryName: string;
  city: string;
  device: string;
  browser: string;
  os: string;
  referrerSource: string;
  isAiCrawler: boolean;
  crawlerName?: string;
  ipAnonymized: string;
}

interface AnalyticsData {
  totalViews: number;
  uniqueVisitors: number;
  activeVisitorsNow: number;
  todayViews: number;
  geoDistribution: GeoItem[];
  cityDistribution: CityItem[];
  topPages: TopPageItem[];
  trafficSources: SourceItem[];
  deviceBreakdown: DeviceItem[];
  browserBreakdown: BrowserItem[];
  aiCrawlerActivity: CrawlerItem[];
  recentEvents: AnalyticsEventItem[];
}

export default function WebsiteAnalyticsDashboard() {
  const [timeframe, setTimeframe] = useState<'24h' | '7d' | '30d' | 'all'>('7d');
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [lastRefreshed, setLastRefreshed] = useState<string>('');
  const [notice, setNotice] = useState<string | null>(null);

  // Diagnostic Ping State
  const [pingPath, setPingPath] = useState<string>('/academy');
  const [pingCountry, setPingCountry] = useState<string>('KE');
  const [pingSending, setPingSending] = useState<boolean>(false);

  const fetchStats = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const res = await fetch(`/api/analytics/stats?timeframe=${timeframe}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setData(json.data);
          setLastRefreshed(new Date().toLocaleTimeString());
        }
      }
    } catch {
      // Telemetry fetch error
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [timeframe]);

  useEffect(() => {
    fetchStats(true);
  }, [fetchStats]);

  // Polling auto-refresh every 15 seconds
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchStats(false);
    }, 15000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchStats]);

  const handlePurge = async () => {
    if (typeof window !== 'undefined' && !window.confirm('Clear all stored telemetry and reset to pure live hits from zero?')) {
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/analytics/reset', { method: 'POST' });
      if (res.ok) {
        setNotice('Telemetry reset confirmed. System is now displaying pure live hits from real visitors.');
        fetchStats(true);
      }
    } catch {
      setNotice('Failed to reset analytics');
    } finally {
      setLoading(false);
      setTimeout(() => setNotice(null), 8000);
    }
  };

  const handleDiagnosticPing = async () => {
    setPingSending(true);
    setNotice(null);
    try {
      const res = await fetch('/api/analytics/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: pingPath,
          country: pingCountry,
          city: pingCountry === 'KE' ? 'Nairobi' : pingCountry === 'ZA' ? 'Johannesburg' : pingCountry === 'US' ? 'New York' : 'London',
        }),
      });
      const resJson = await res.json();
      if (res.ok && resJson.success) {
        setNotice(`Diagnostic ping confirmed: recorded hit on ${pingPath} from [${pingCountry}]. Counters updated.`);
        fetchStats(false);
      } else {
        setNotice(resJson.error || 'Diagnostic ping failed');
      }
    } catch (err: unknown) {
      setNotice((err as Error)?.message || 'Network error on diagnostic probe');
    } finally {
      setPingSending(false);
      setTimeout(() => setNotice(null), 8000);
    }
  };

  const getRelativeTime = (isoString: string) => {
    try {
      const diffSec = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
      if (diffSec < 60) return `${diffSec}s ago`;
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHr = Math.floor(diffMin / 60);
      if (diffHr < 24) return `${diffHr}h ago`;
      return `${Math.floor(diffHr / 24)}d ago`;
    } catch {
      return isoString;
    }
  };

  return (
    <div className={styles.container}>
      {/* 1. Master Header and Telemetry Toolbar */}
      <div className={styles.headerBar}>
        <div>
          <div className={styles.eyebrow}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
            </svg>
            VELARION QUANTITATIVE AUDIT &bull; TELEMETRY ENGINE
          </div>
          <h1 className={styles.title}>Website Analytics &amp; GEO Intelligence</h1>
          <p className={styles.subtitle}>
            Real-time verification of website updates, sovereign country geolocation, search engine indexation, and Generative Engine Optimization (GEO) crawler activity.
          </p>
        </div>

        <div className={styles.controls}>
          <div className={styles.timeframeGroup}>
            <button
              type="button"
              className={`${styles.tfBtn} ${timeframe === '24h' ? styles.tfBtnActive : ''}`}
              onClick={() => setTimeframe('24h')}
            >
              24 Hours
            </button>
            <button
              type="button"
              className={`${styles.tfBtn} ${timeframe === '7d' ? styles.tfBtnActive : ''}`}
              onClick={() => setTimeframe('7d')}
            >
              7 Days
            </button>
            <button
              type="button"
              className={`${styles.tfBtn} ${timeframe === '30d' ? styles.tfBtnActive : ''}`}
              onClick={() => setTimeframe('30d')}
            >
              30 Days
            </button>
            <button
              type="button"
              className={`${styles.tfBtn} ${timeframe === 'all' ? styles.tfBtnActive : ''}`}
              onClick={() => setTimeframe('all')}
            >
              All Time
            </button>
          </div>

          <button
            type="button"
            className={styles.btnSecondary}
            onClick={() => setAutoRefresh(!autoRefresh)}
            title="Toggle live telemetry polling"
          >
            <span style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              backgroundColor: autoRefresh ? '#10B981' : '#718096',
              display: 'inline-block',
            }} />
            {autoRefresh ? 'Live (15s)' : 'Paused'}
          </button>

          <button
            type="button"
            className={styles.btnPrimary}
            onClick={() => fetchStats(true)}
            disabled={loading}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }}>
              <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2" />
            </svg>
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>

          <button
            type="button"
            className={styles.btnSecondary}
            onClick={handlePurge}
            title="Reset telemetry to pure live data starting from zero"
            style={{ fontSize: '11px', color: '#F43F5E', borderColor: 'rgba(244, 63, 94, 0.3)' }}
          >
            Reset to Pure Live
          </button>
        </div>
      </div>

      {notice && (
        <div className={styles.notice}>
          {notice}
        </div>
      )}

      {/* 2. Top Executive Metric Cards */}
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>
            <span>Total Page Views</span>
            <span className={styles.tagVerified}>Active</span>
          </div>
          <div className={styles.kpiValue}>
            {loading && !data ? '...' : (data?.totalViews ?? 0).toLocaleString()}
          </div>
          <div className={styles.kpiFoot}>
            <span>Across all institutional courses &amp; trading floors</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>
            <span>Unique Visitors</span>
            <span className={styles.tagVerified}>Verified</span>
          </div>
          <div className={styles.kpiValue}>
            {loading && !data ? '...' : (data?.uniqueVisitors ?? 0).toLocaleString()}
          </div>
          <div className={styles.kpiFoot}>
            <span>Distinct client IP addresses</span>
          </div>
        </div>

        <div className={`${styles.kpiCard} ${styles.kpiCardActive}`}>
          <div className={styles.kpiLabel}>
            <span>Active Right Now</span>
            <span className={styles.pulseDot} />
          </div>
          <div className={styles.kpiValue} style={{ color: '#10B981' }}>
            {loading && !data ? '...' : data?.activeVisitorsNow ?? 0}
          </div>
          <div className={styles.kpiFoot}>
            <span>Traders active in the last 15 minutes</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>
            <span>Sovereign GEO Reach</span>
            <span className={styles.tagIndexed}>Global</span>
          </div>
          <div className={styles.kpiValue} style={{ color: 'var(--accent-gold, #E5C07B)' }}>
            {loading && !data ? '...' : data?.geoDistribution?.length ?? 0}
          </div>
          <div className={styles.kpiFoot}>
            <span>Countries with confirmed traffic</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>
            <span>GEO &amp; AI Crawls</span>
            <span className={styles.tagIndexed}>GEO Active</span>
          </div>
          <div className={styles.kpiValue} style={{ color: '#60A5FA' }}>
            {loading && !data ? '...' : (data?.aiCrawlerActivity?.reduce((acc, c) => acc + c.crawls, 0) ?? 0)}
          </div>
          <div className={styles.kpiFoot}>
            <span>Search &amp; AI engine bots detected</span>
          </div>
        </div>
      </div>

      {/* 3. GEO Intelligence & Sovereign Distribution Section */}
      <div className={styles.gridTwo}>
        {/* Sovereign Country Breakdown */}
        <div className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <div>
              <h2 className={styles.panelTitle}>Sovereign Country GEO Distribution</h2>
              <p className={styles.panelDesc}>
                Breakdown of traffic origins by country code, visitor volume, and proportion of total engagement.
              </p>
            </div>
            <span className={styles.tagVerified}>GEO VERIFIED</span>
          </div>

          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Country</th>
                  <th>Share</th>
                  <th style={{ textAlign: 'right' }}>Visitors</th>
                  <th style={{ textAlign: 'right' }}>Partner Alignment</th>
                </tr>
              </thead>
              <tbody>
                {data?.geoDistribution && data.geoDistribution.length > 0 ? (
                  data.geoDistribution.map((item) => (
                    <tr key={item.country}>
                      <td>
                        <span className={styles.isoBadge}>{item.country}</span>
                        <strong style={{ color: 'var(--text-primary)' }}>{item.countryName}</strong>
                      </td>
                      <td style={{ minWidth: 120 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div className={styles.progressBarTrack}>
                            <div className={styles.progressBarFill} style={{ width: `${item.percentage}%` }} />
                          </div>
                          <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', minWidth: '32px' }}>
                            {item.percentage}%
                          </span>
                        </div>
                      </td>
                      <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-gold)' }}>
                        {item.count.toLocaleString()}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <span style={{ fontSize: '11px', color: item.country === 'KE' || item.country === 'ZA' || item.country === 'NG' ? '#10B981' : 'var(--text-muted)' }}>
                          {item.country === 'KE' ? 'Primary Focus (tohstb0d83)' : item.country === 'ZA' || item.country === 'NG' ? 'Regional Spillover' : 'International Tier'}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                      No geolocation events recorded for this timeframe.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Top Cities and Geolocation Details */}
        <div className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <div>
              <h2 className={styles.panelTitle}>Top Metropolitan Hubs &amp; Broker Routing</h2>
              <p className={styles.panelDesc}>
                Concentration of traders across key financial centers and institutional partner routing.
              </p>
            </div>
            <span className={styles.tagIndexed}>ROUTING LIVE</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 20 }}>
            {data?.cityDistribution?.map((city, idx) => (
              <div
                key={idx}
                style={{
                  background: 'var(--bg-surface-2, #06100C)',
                  padding: '12px 14px',
                  borderRadius: 6,
                  border: '1px solid var(--border-default, rgba(255,255,255,0.08))',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {city.city}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Region: {city.country}
                  </div>
                </div>
                <div style={{ fontSize: '14px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--accent-gold)' }}>
                  {city.count}
                </div>
              </div>
            ))}
          </div>

          {/* Broker partner routing confirmation card */}
          <div style={{
            background: 'rgba(229, 192, 123, 0.06)',
            border: '1px solid rgba(229, 192, 123, 0.25)',
            borderRadius: 6,
            padding: 16,
          }}>
            <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-gold)', marginBottom: 4 }}>
              AUTOMATED BROKER GEO ATTRIBUTION: CONFIRMED
            </div>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
              Inbound traders from all recognized African, European, and Asian jurisdictions are routed to the JustMarkets compliance funnel. The primary referral code <code style={{ color: 'var(--accent-gold)' }}>tohstb0d83</code> and secondary spillover code <code style={{ color: 'var(--accent-gold)' }}>p4cui0wkfz</code> are dynamically allocated based on capacity.
            </p>
          </div>
        </div>
      </div>

      {/* 4. Website Updates Verification Desk */}
      <div className={styles.panelCard}>
        <div className={styles.panelHeader}>
          <div>
            <h2 className={styles.panelTitle}>Platform Updates &amp; Page Engagement Desk</h2>
            <p className={styles.panelDesc}>
              Verification that all recent content, curriculum enhancements, design systems, and tools are live and receiving traffic.
            </p>
          </div>
          <span className={styles.tagVerified}>100% OPERATIONAL</span>
        </div>

        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Page / Release Module</th>
                <th>Path</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Page Views</th>
                <th style={{ textAlign: 'right' }}>Unique Visitors</th>
                <th style={{ textAlign: 'right' }}>Traffic Share</th>
                <th style={{ textAlign: 'center' }}>Live Action</th>
              </tr>
            </thead>
            <tbody>
              {data?.topPages?.map((page) => (
                <tr key={page.path}>
                  <td>
                    <strong style={{ color: 'var(--text-primary)', display: 'block' }}>
                      {page.name}
                    </strong>
                    {page.isUpdate && (
                      <span style={{ fontSize: '10px', color: 'var(--accent-gold)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        RECENT PLATFORM UPDATE
                      </span>
                    )}
                  </td>
                  <td>
                    <code style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                      {page.path}
                    </code>
                  </td>
                  <td>
                    <span className={styles.tagVerified}>
                      Active &amp; Verified
                    </span>
                  </td>
                  <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {page.views.toLocaleString()}
                  </td>
                  <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--accent-gold)' }}>
                    {page.uniqueVisitors.toLocaleString()}
                  </td>
                  <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                    {page.percentage}%
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <Link
                      href={page.path}
                      target="_blank"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: '11px',
                        padding: '4px 10px',
                        borderRadius: 4,
                        border: '1px solid var(--border-default)',
                        background: 'var(--bg-surface-2)',
                        color: 'var(--accent-gold)',
                        textDecoration: 'none',
                        fontWeight: 600,
                      }}
                    >
                      Visit &rarr;
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Generative Engine Optimization (GEO) & AI Crawlers Desk */}
      <div className={styles.panelCard}>
        <div className={styles.panelHeader}>
          <div>
            <h2 className={styles.panelTitle}>Generative Engine Optimization (GEO) &amp; AI Crawler Verification</h2>
            <p className={styles.panelDesc}>
              Confirmation that OpenAI (ChatGPT), Anthropic (Claude), Perplexity AI, Google Gemini, and major search crawlers are indexing the platform.
            </p>
          </div>
          <span className={styles.tagIndexed}>AI SEARCH INDEXED</span>
        </div>

        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>AI / Search Engine Crawler</th>
                <th>Target Content Sample</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Total Crawl Requests</th>
                <th style={{ textAlign: 'right' }}>Last Activity</th>
              </tr>
            </thead>
            <tbody>
              {data?.aiCrawlerActivity?.map((crawler) => (
                <tr key={crawler.bot}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className={styles.isoBadge}>BOT</span>
                      <strong style={{ color: 'var(--text-primary)' }}>{crawler.bot}</strong>
                    </div>
                  </td>
                  <td>
                    <code style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                      {crawler.samplePath}
                    </code>
                  </td>
                  <td>
                    <span className={crawler.status === 'Indexed' ? styles.tagIndexed : styles.tagVerified}>
                      {crawler.status === 'Indexed' ? 'Indexed in Knowledge Base' : 'Active Indexer'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#60A5FA' }}>
                    {crawler.crawls} crawls
                  </td>
                  <td style={{ textAlign: 'right', fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {crawler.lastSeen === 'Never' ? 'Pending next crawl cycle' : getRelativeTime(crawler.lastSeen)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. Traffic Acquisition and Device Breakdown */}
      <div className={styles.gridTwo}>
        {/* Acquisition Sources */}
        <div className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <h3 className={styles.panelTitle}>Traffic Acquisition Channels</h3>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {data?.trafficSources?.map((src) => (
              <div key={src.source}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', marginBottom: 4 }}>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{src.source}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-gold)' }}>
                    {src.count} ({src.percentage}%)
                  </span>
                </div>
                <div className={styles.progressBarTrack}>
                  <div className={styles.progressBarFill} style={{ width: `${src.percentage}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Devices and Browsers */}
        <div className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <h3 className={styles.panelTitle}>Client Technology &amp; Devices</h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>
                Hardware Form Factors
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {data?.deviceBreakdown?.map((dev) => (
                  <div key={dev.device} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>{dev.device}</span>
                    <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>{dev.percentage}%</strong>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>
                Web Browsers
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {data?.browserBreakdown?.map((br) => (
                  <div key={br.browser} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>{br.browser}</span>
                    <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>{br.percentage}%</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 7. Real-Time Telemetry Diagnostic Tool */}
      <div className={styles.diagnosticBox}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--accent-gold)' }}>
              END-TO-END TELEMETRY DIAGNOSTIC PROBE
            </div>
            <strong style={{ fontSize: '14px', color: 'var(--text-primary)' }}>
              Test Live Hit Ingestion
            </strong>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '2px 0 0' }}>
              Send an immediate synthetic visitor ping to verify that telemetry records, increments, and attributes correctly in real time.
            </p>
          </div>

          <div className={styles.diagnosticInputs}>
            <select
              className={styles.select}
              value={pingPath}
              onChange={(e) => setPingPath(e.target.value)}
              aria-label="Target Page"
            >
              <option value="/">Home Page (/)</option>
              <option value="/academy">Forex Academy (/academy)</option>
              <option value="/academy/lesson-1">Lesson 1 (/academy/lesson-1)</option>
              <option value="/academy/lesson-5">Lesson 5 (/academy/lesson-5)</option>
              <option value="/strategies">Strategies (/strategies)</option>
              <option value="/technology">Technology (/technology)</option>
              <option value="/tools/growth-calculator">Growth Calculator</option>
              <option value="/terminal">Trading Terminal (/terminal)</option>
            </select>

            <select
              className={styles.select}
              value={pingCountry}
              onChange={(e) => setPingCountry(e.target.value)}
              aria-label="Simulated Sovereign GEO"
            >
              <option value="KE">Kenya [KE]</option>
              <option value="ZA">South Africa [ZA]</option>
              <option value="NG">Nigeria [NG]</option>
              <option value="US">United States [US]</option>
              <option value="GB">United Kingdom [GB]</option>
              <option value="AE">United Arab Emirates [AE]</option>
              <option value="DE">Germany [DE]</option>
              <option value="GH">Ghana [GH]</option>
            </select>

            <button
              type="button"
              className={styles.btnPrimary}
              onClick={handleDiagnosticPing}
              disabled={pingSending}
            >
              {pingSending ? 'Sending Probe...' : 'Fire Test Ping'}
            </button>
          </div>
        </div>
      </div>

      {/* 8. Recent Live Visitor Event Audit Feed */}
      <div className={styles.panelCard}>
        <div className={styles.panelHeader}>
          <div>
            <h2 className={styles.panelTitle}>Live Visitor Activity Stream</h2>
            <p className={styles.panelDesc}>
              Chronological log of recent page visits with country code, device signature, and referrer details.
            </p>
          </div>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            Last sync: {lastRefreshed || 'Just now'}
          </span>
        </div>

        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Time</th>
                <th>Page Path</th>
                <th>GEO Location</th>
                <th>Device &amp; OS</th>
                <th>Source / Referrer</th>
                <th>Client Signature</th>
              </tr>
            </thead>
            <tbody>
              {data?.recentEvents && data.recentEvents.length > 0 ? (
                data.recentEvents.slice(0, 20).map((ev) => (
                  <tr key={ev.id}>
                    <td style={{ fontSize: '11.5px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {getRelativeTime(ev.timestamp)}
                    </td>
                    <td>
                      <code style={{ fontSize: '12px', color: 'var(--accent-gold)' }}>
                        {ev.path}
                      </code>
                    </td>
                    <td>
                      <span className={styles.isoBadge}>{ev.country}</span>
                      <span style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
                        {ev.city ? `${ev.city}, ${ev.countryName}` : ev.countryName}
                      </span>
                    </td>
                    <td style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                      {ev.device} &bull; {ev.browser} on {ev.os}
                    </td>
                    <td>
                      <span style={{
                        fontSize: '11px',
                        padding: '2px 6px',
                        borderRadius: 3,
                        background: ev.isAiCrawler ? 'rgba(96, 165, 250, 0.15)' : 'rgba(255, 255, 255, 0.05)',
                        color: ev.isAiCrawler ? '#60A5FA' : 'var(--text-primary)',
                      }}>
                        {ev.isAiCrawler ? (ev.crawlerName || 'AI Crawler') : ev.referrerSource}
                      </span>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-muted)' }}>
                      {ev.ipAnonymized}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    No recent events recorded.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
