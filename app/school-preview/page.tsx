import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';

export const metadata: Metadata = {
  title: 'School Preview | Forex & Gold Risk Curriculum',
  description: 'Explore the Velarion Forex School curriculum preview: essential checkpoints covering leverage, margin, costs, losses, position risk, demo vs live, and automation consent.',
};

export default function SchoolPreviewPage() {
  const checkpoints = [
    {
      num: '01',
      title: 'Leverage and Margin Mechanics',
      summary: 'Understand how leverage multiplies buying power and downside exposure. Learn how margin requirements are calculated in MT5 and how liquidation stop-out triggers occur.',
      lessonRef: 'Lesson 8',
      focus: 'Capital Preservation',
    },
    {
      num: '02',
      title: 'Trading Costs, Spreads and Slippage',
      summary: 'Differentiate between spread markups, raw ECN commissions, overnight swap fees, and execution slippage during high-impact gold volatility spikes.',
      lessonRef: 'Lesson 5 & 29',
      focus: 'Friction Management',
    },
    {
      num: '03',
      title: 'Loss Asymmetry and Expectancy Math',
      summary: 'Why high win rates fail without positive risk-to-reward. A 73% win rate with -$5 average losses and +$0.38 wins produces negative expectancy. Learn mathematical trade expectancy formulas.',
      lessonRef: 'Lesson 21 & 25',
      focus: 'Mathematical Edge',
    },
    {
      num: '04',
      title: 'Position Risk: Standard Cent vs. Standard Accounts',
      summary: 'Understand contract specifications in Spot Gold. 100 oz standard contracts require $100-$500+ balances to keep 0.01 lot within a 2% risk budget. Smaller contract sizes still carry risk; no balance makes execution safe or guarantees access.',
      lessonRef: 'Lesson 7 & 23',
      focus: 'Lot Sizing Precision',
    },
    {
      num: '05',
      title: 'Demo vs. Live Execution Realities',
      summary: 'Why demo results do not automatically guarantee live execution success. Contrast zero-slippage demo fills with live market depth, latency, and trader psychology.',
      lessonRef: 'Lesson 12 & 26',
      focus: 'Execution Realism',
    },
    {
      num: '06',
      title: 'Algorithmic Automation Consent and Emergency Controls',
      summary: 'Automated trading governance principles: why automation is off by default, how pre-trade ATR risk filters work, and how to operate instant pause and emergency stop controls.',
      lessonRef: 'Lesson 38',
      focus: 'System Governance',
    },
    {
      num: '07',
      title: 'Order Flow, Footprint, Volume Profile & GEX Regime Confirmation',
      summary: 'Move beyond static ICT Fair Value Gaps and Order Blocks by validating liquidity levels with Volume Profile (POC/LVN), Heatmap depth, Big Trades Delta Divergence, Footprint Stacked Imbalances, and Net Gamma Exposure (GEX).',
      lessonRef: 'Lessons 41–48',
      focus: 'Institutional Microstructure',
    },
  ];

  return (
    <div style={{ backgroundColor: 'var(--bg-base)', minHeight: '100vh', color: 'var(--text-primary)' }}>
      {/* Header Banner */}
      <section style={{ borderBottom: '1px solid var(--border-default)', padding: '56px 24px 48px', backgroundColor: 'var(--bg-surface-1)' }}>
        <div style={{ maxWidth: '1080px', margin: '0 auto' }}>
          <span
            style={{
              fontSize: '11px',
              fontFamily: 'var(--font-mono, monospace)',
              color: 'var(--accent-gold)',
              fontWeight: 700,
              letterSpacing: '1px',
              textTransform: 'uppercase',
            }}
          >
            Curriculum Public Preview
          </span>
          <h1
            style={{
              fontSize: '32px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              marginTop: '6px',
              letterSpacing: '-0.5px',
            }}
          >
            Velarion Forex School Curriculum
          </h1>
          <p style={{ fontSize: '15px', color: 'var(--text-secondary)', maxWidth: '720px', marginTop: '8px', lineHeight: 1.6 }}>
            Explore the complete 48-lesson structured curriculum across 6 stages. All lessons are free to study &mdash; from foundational market mechanics and ICT/SMC structure to Institutional Order Flow, Footprint Charts, and Net Gamma Exposure (GEX).
          </p>
        </div>
      </section>

      {/* Checkpoints Grid */}
      <section style={{ padding: '64px 24px', maxWidth: '1080px', margin: '0 auto' }}>
        <div style={{ marginBottom: '32px' }}>
          <h2 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)' }}>
            Core Risk &amp; Strategy Checkpoints
          </h2>
          <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Start with the curriculum preview, then review the affiliate and risk disclosures. JustMarkets handles any account registration and broker services. Velarion does not currently link member accounts or execute trades.
          </p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: '24px',
          }}
        >
          {checkpoints.map((cp) => (
            <div
              key={cp.num}
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-default)',
                borderRadius: '10px',
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <span
                    className="mono-nums"
                    style={{
                      fontSize: '14px',
                      fontWeight: 800,
                      color: 'var(--accent-gold)',
                      background: 'var(--accent-gold-subtle)',
                      padding: '2px 8px',
                      borderRadius: '4px',
                      border: '1px solid var(--border-accent)',
                    }}
                  >
                    CHECKPOINT {cp.num}
                  </span>
                  <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)' }}>
                    {cp.lessonRef}
                  </span>
                </div>
                <h3 style={{ fontSize: '17px', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 8px' }}>
                  {cp.title}
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>
                  {cp.summary}
                </p>
              </div>

              <div style={{ marginTop: '20px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: 'var(--accent-green)', fontWeight: 600 }}>
                  {cp.focus}
                </span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Passing Score: 100%
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Call to Action Card */}
        <div
          style={{
            marginTop: '48px',
            background: 'var(--bg-surface-1)',
            border: '1px solid var(--border-default)',
            borderRadius: '12px',
            padding: '32px',
            textAlign: 'center',
          }}
        >
          <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700, color: 'var(--accent-gold)', textTransform: 'uppercase' }}>
            START LEARNING TODAY
          </span>
          <h3 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', margin: '8px 0 10px' }}>
            Ready to Begin Your Education?
          </h3>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', maxWidth: '600px', margin: '0 auto 24px', lineHeight: 1.6 }}>
            Access all 48 lessons free in the Velarion Academy. Master currency mechanics, Smart Money Concepts, Volume Profile, Liquidity Heatmaps, Footprint Clusters, Net Gamma Exposure, and risk management. No broker account or deposit required.
          </p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link
              href="/academy"
              style={{
                padding: '11px 22px',
                fontSize: '13.5px',
                fontWeight: 700,
                backgroundColor: 'var(--accent-gold)',
                color: '#07130F',
                borderRadius: '6px',
                textDecoration: 'none',
              }}
            >
              Enter Forex Academy &rarr;
            </Link>
            <Link
              href="/how-it-works"
              style={{
                padding: '11px 20px',
                fontSize: '13.5px',
                fontWeight: 600,
                border: '1px solid var(--border-default)',
                backgroundColor: 'var(--bg-card)',
                color: 'var(--text-primary)',
                borderRadius: '6px',
                textDecoration: 'none',
              }}
            >
              How Velarion Works
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
