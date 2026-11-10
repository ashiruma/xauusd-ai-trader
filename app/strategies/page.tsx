import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';

export const metadata: Metadata = {
  title: 'Trading Methodologies & Analytical Models | Velarion Markets',
  description: 'Explore the 4 structured trading methodologies developed by Velarion: Trend Pullback, Session Breakout, Liquidity Sweep, and Mean Reversion.',
  openGraph: {
    title: 'Trading Methodologies & Analytical Models | Velarion Markets',
    description: 'Explore structured, rule-based trading methodologies for Spot Gold (XAUUSD) and Forex markets.',
    url: 'https://www.velarion.co.ke/strategies'
  }
};

const strategiesData = [
  {
    tag: 'STRATEGY 01',
    title: 'Trend Pullback Strategy',
    summary: 'A disciplined trend-following methodology designed to join established market momentum during healthy retracements rather than chasing breakout peaks.',
    conditions: 'Strong trending market regimes characterized by consistent series of higher highs and higher lows (bullish) or lower highs and lower lows (bearish).',
    methodology: 'The model waits for a clear impulsive displacement, then identifies a corrective pullback into key technical confluence zones &mdash; such as the 50%&ndash;61.8% Fibonacci retracement level, dynamic moving average support, or an unmitigated order block. Once price rejection is confirmed, position entry is evaluated in the direction of the dominant trend.',
    concepts: [
      'Market Structure & Swing Points (Lesson 15)',
      'Multiple Timeframe Alignment (Lesson 16)',
      'Order Blocks & Re-test Confluence (Lesson 18)',
      'Asymmetrical Risk-to-Reward Placement (Lesson 21)'
    ],
    risks: 'Trend exhaustion, sudden macro news reversals (e.g. unexpected interest rate headlines), and choppy sideways consolidation ranges.',
    lessonRef: '/academy/lesson-15'
  },
  {
    tag: 'STRATEGY 02',
    title: 'Session Breakout Strategy',
    summary: 'A volatility expansion methodology calibrated to capture directional volume bursts during high-liquidity market open windows.',
    conditions: 'Pre-market low-volatility consolidation ranges (typically the Asian session) followed by volume influxes at the London and New York market opens.',
    methodology: 'The strategy establishes the exact high and low boundaries of the pre-session range. As the London Open (07:00 UTC) or New York Open (12:00 UTC) arrives, sudden volume bursts frequently push price out of the range. The model confirms institutional participation via tick volume expansion and candlestick body closes beyond the boundary before considering entries.',
    concepts: [
      'Market Sessions & Global Liquidity Clocks (Lesson 20)',
      'Support & Resistance Range Boundaries (Lesson 14)',
      'Economic Calendar Timing & News Events (Lesson 19)',
      'Stop-Loss Placement Beyond Range Extreme (Lesson 11)'
    ],
    risks: 'False breakouts ("liquidity probes") where price briefly breaches a boundary to trigger stops before sharply reversing back inside the range.',
    lessonRef: '/academy/lesson-20'
  },
  {
    tag: 'STRATEGY 03',
    title: 'Liquidity Sweep Strategy',
    summary: 'A Smart Money Concepts (SMC) methodology that identifies institutional stop runs and market structure shifts around major swing levels.',
    conditions: 'Key structural swing highs and lows, double tops, double bottoms, or equal highs/lows where retail stop-loss orders heavily cluster.',
    methodology: 'Institutional participants require massive liquidity to fill large order sizes. The model tracks price as it probes beyond obvious retail resistance (Buy-Side Liquidity) or support (Sell-Side Liquidity). If price sweeps the level and immediately produces a Market Structure Shift (MSS) with energetic displacement back into the prior range, an entry is evaluated targeting the opposing internal liquidity pool.',
    concepts: [
      'Smart Money Concepts & Order Flow (Lesson 28)',
      'Fair Value Gaps & Inefficient Pricing (Lesson 18)',
      'Liquidity Pools & Stop-Loss Clustering (Lesson 20)',
      'Risk Management on Structural Invalidation (Lesson 24)'
    ],
    risks: 'Sustained runaway trend momentum where price breaks through liquidity pools without pausing, generating consecutive stop-outs if counter-trend entries are forced.',
    lessonRef: '/academy/lesson-28'
  },
  {
    tag: 'STRATEGY 04',
    title: 'Mean Reversion Strategy',
    summary: 'A statistical framework that identifies overextended price movements and models the probability of return to fair value.',
    conditions: 'Range-bound, non-trending, or late-stage exhausted market conditions with well-defined boundaries and low macro volatility.',
    methodology: 'Price rarely moves in a straight line without consolidating or returning to its statistical average. Using Bollinger Bands and Average True Range (ATR) multiples, the model identifies when price is stretched more than 2 to 2.5 standard deviations away from its 20-period baseline. When exhaustion candles (long wicks, shrinking volume) appear at extremes, a reversion trade back toward the mean is evaluated.',
    concepts: [
      'Technical Indicators & Statistical Baselines (Lesson 17)',
      'Drawdown Mitigation & Position Sizing (Lesson 23)',
      'Expectancy Math & Probability Distribution (Lesson 25)',
      'Trading Psychology & Counter-Trend Discipline (Lesson 26)'
    ],
    risks: 'Severe trend expansion. During strong macro-driven momentum (such as geopolitical escalations in gold), price can remain overextended far longer than a mean reversion model expects.',
    lessonRef: '/academy/lesson-17'
  }
];

export default function StrategiesPage() {
  return (
    <div style={{ backgroundColor: 'var(--bg-base)', minHeight: '100vh', color: 'var(--text-primary)' }}>
      {/* Header Banner */}
      <section style={{ borderBottom: '1px solid var(--border-default)', padding: '64px 24px 56px', backgroundColor: 'var(--bg-surface-1)' }}>
        <div style={{ maxWidth: '1080px', margin: '0 auto' }}>
          <nav aria-label="Breadcrumb" style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)', marginBottom: '16px' }}>
            <Link href="/" style={{ color: 'var(--text-secondary)' }}>HOME</Link>
            <span style={{ margin: '0 8px' }}>/</span>
            <span style={{ color: 'var(--accent-gold)' }}>TRADING METHODOLOGIES</span>
          </nav>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '4px 12px', background: 'var(--accent-gold-subtle)', border: '1px solid var(--border-accent)', borderRadius: '6px', marginBottom: '14px' }}>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--accent-gold)', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase' }}>
              ANALYTICAL FRAMEWORKS
            </span>
          </div>

          <h1 style={{ fontSize: '36px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.5px', marginBottom: '14px' }}>
            Structured Trading Methodologies
          </h1>

          <p style={{ fontSize: '16px', color: 'var(--text-secondary)', maxWidth: '780px', lineHeight: 1.7, margin: 0 }}>
            Every strategy taught at Velarion is derived from transparent, mathematical rules rather than emotional discretion. Explore our four analytical methodologies, understand the market conditions they evaluate, and study the underlying educational theory.
          </p>
        </div>
      </section>

      {/* Main Content */}
      <section style={{ padding: '64px 24px 96px', maxWidth: '1080px', margin: '0 auto' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '36px' }}>
          {strategiesData.map((strat) => (
            <article
              key={strat.tag}
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-default)',
                borderRadius: '12px',
                padding: '36px 32px',
                boxShadow: '0 4px 15px rgba(0, 0, 0, 0.03)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                <span
                  style={{
                    fontSize: '11px',
                    fontFamily: 'var(--font-mono, monospace)',
                    fontWeight: 800,
                    color: 'var(--accent-gold)',
                    background: 'var(--accent-gold-subtle)',
                    padding: '4px 12px',
                    borderRadius: '4px',
                    border: '1px solid var(--border-accent)',
                    letterSpacing: '0.08em',
                  }}
                >
                  {strat.tag}
                </span>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    color: 'var(--text-muted)',
                  }}
                >
                  ANALYTICAL &amp; EDUCATIONAL MODEL
                </span>
              </div>

              <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 12px' }}>
                {strat.title}
              </h2>

              <p style={{ fontSize: '15px', color: 'var(--text-secondary)', lineHeight: 1.65, margin: '0 0 24px' }}>
                {strat.summary}
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px', marginBottom: '24px' }}>
                <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '20px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-gold)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>
                    Market Conditions Analyzed
                  </div>
                  <p style={{ fontSize: '13.5px', color: 'var(--text-primary)', lineHeight: 1.6, margin: 0 }}>
                    {strat.conditions}
                  </p>
                </div>

                <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '20px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-red)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>
                    Associated Risk Factors
                  </div>
                  <p style={{ fontSize: '13.5px', color: 'var(--text-primary)', lineHeight: 1.6, margin: 0 }}>
                    {strat.risks}
                  </p>
                </div>
              </div>

              <div style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '20px 24px', marginBottom: '24px' }}>
                <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>
                  Core Methodology &amp; Execution Rules
                </div>
                <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.7, margin: 0 }}>
                  {strat.methodology}
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', borderTop: '1px solid var(--border-subtle)', paddingTop: '20px' }}>
                <div>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '4px' }}>
                    Underlying Syllabus Foundations
                  </span>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {strat.concepts.map((concept, idx) => (
                      <span key={idx} style={{ fontSize: '12px', color: 'var(--text-secondary)', background: 'var(--bg-surface-1)', padding: '2px 8px', borderRadius: '4px', border: '1px solid var(--border-default)' }}>
                        {concept}
                      </span>
                    ))}
                  </div>
                </div>

                <Link href={strat.lessonRef} className="btn btn-secondary" style={{ fontSize: '13px', padding: '10px 18px', whiteSpace: 'nowrap' }}>
                  Study Lesson &rarr;
                </Link>
              </div>
            </article>
          ))}
        </div>

        {/* Risk Warning Notice */}
        <div
          style={{
            marginTop: '48px',
            background: 'var(--bg-surface-1)',
            border: '1.5px solid var(--accent-red-border, rgba(239, 68, 68, 0.3))',
            borderRadius: '12px',
            padding: '28px 32px',
          }}
        >
          <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 800, color: 'var(--accent-red)', textTransform: 'uppercase', marginBottom: '8px' }}>
            REGULATORY TRANSPARENCY &bull; NO PROFIT GUARANTEES
          </div>
          <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px' }}>
            Capital Preservation Protocol
          </h3>
          <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.65, margin: '0 0 16px' }}>
            No trading strategy guarantees profitable trades or eliminates market risk. Leveraged Forex and CFD trading involves significant risk of capital loss. Past testing results, hypothetical models, and historical setups do not represent future market outcomes. Always test strategies on simulated demo accounts before risking capital.
          </p>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Link href="/academy" className="btn btn-primary" style={{ fontSize: '13px', padding: '10px 20px', fontWeight: 700 }}>
              Master Strategies in Academy &rarr;
            </Link>
            <Link href="/risk-and-performance" className="btn btn-ghost" style={{ fontSize: '13px', border: '1px solid var(--border-default)' }}>
              Read 160-Trade Expectancy Audit
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
