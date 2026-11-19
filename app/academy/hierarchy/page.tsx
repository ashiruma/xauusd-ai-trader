import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';
import PageHero from '@/components/shared/PageHero';
import RiskNoticeStrip from '@/components/shared/RiskNoticeStrip';
import SectionHeader from '@/components/shared/SectionHeader';
import CTABand from '@/components/shared/CTABand';

export const metadata: Metadata = {
  title: 'Trading Education Hierarchy | BabyPips, ICT, SMC, Order Flow, GEX & Velarion',
  description:
    'An institutional comparative guide to modern trading education: from retail fundamentals (BabyPips) and structural price action (ICT, SMC, Photon) to live Order Flow (Heatmap, Volume Profile, Delta, Footprint), Options Net Gamma Exposure (GEX), and Velarion Academy.',
  keywords: [
    'forex education hierarchy',
    'babypips alternative',
    'after babypips and ICT what next',
    'ICT plus order flow',
    'footprint volume profile GEX academy',
    'order flow gold trading',
    'net gamma exposure trading',
    'XAUUSD institutional mentorship',
  ],
  alternates: {
    canonical: '/academy/hierarchy',
  },
  openGraph: {
    title: 'The Trading Education Hierarchy: From BabyPips & ICT to Order Flow & GEX',
    description:
      'Why static ICT boxes alone are not enough: How Velarion Academy unifies ICT/SMC structure with Volume Profile, Liquidity Heatmaps, Delta, Footprint, and Net Gamma Exposure.',
    url: 'https://www.velarion.co.ke/academy/hierarchy',
    type: 'article',
  },
};

export default function HierarchyPage() {
  const comparisonData = [
    {
      tier: 'Tier 01: Retail Foundation',
      provider: 'BabyPips (School of Pipsology)',
      focus: 'Generic multi-pair retail Forex',
      concepts: 'Pips, leverage, lot math, chart patterns, moving averages, RSI/MACD',
      limitations: 'Lagging retail indicators, does not teach institutional liquidity or real order flow',
      idealFor: 'Complete beginners learning terminology and pip math',
    },
    {
      tier: 'Tier 02: Conceptual Order Flow',
      provider: 'Inner Circle Trader (ICT) & SMC',
      focus: 'Multi-asset structural price action (Forex, Indices)',
      concepts: 'Fair Value Gaps (FVG), Order Blocks, Liquidity Sweeps, Killzones',
      limitations: 'Static boxes alone lack real-time order-book depth, absorption, or dealer gamma telemetry',
      idealFor: 'Traders mapping liquidity locations and session timing',
    },
    {
      tier: 'Tier 03: Mechanical Market Structure',
      provider: 'Photon Trading & Mechanical SMC',
      focus: 'Rule-based multi-timeframe charting',
      concepts: 'Objective BOS, CHoCH, internal vs swing structure, mechanical invalidation',
      limitations: 'Relies on candlestick geometry without intra-candle Bid/Ask volume confirmation',
      idealFor: 'Traders establishing systematic rule-based charting',
    },
    {
      tier: 'Tier 04: Live Microstructure & Dealer Positioning',
      provider: 'Order Flow & Options Telemetry',
      focus: 'Futures (ES / SPX / COMEX GC) & Institutional Order Books',
      concepts: 'Liquidity Heatmaps, Volume Profile (POC/VAH/VAL/LVN), Delta/CVD & Big Trades, Footprint Clusters, Net Gamma Exposure (GEX)',
      limitations: 'Requires higher-timeframe structural context and strict risk limits to avoid tape-reading overtrading',
      idealFor: 'Traders confirming genuine absorption, trapped flow, and volatility regimes',
    },
    {
      tier: 'Tier 05: Complete Unified Stack',
      provider: 'Velarion Academy (48-Lesson Track)',
      focus: 'Spot Gold (XAU/USD) + Cross-Market Futures/GEX Context',
      concepts: 'Unifies ICT/SMC location + Photon mechanics + Heatmap/Volume Profile/Delta/Footprint + GEX regimes + 3% risk governors',
      limitations: 'Requires unassisted 100% comprehension exams and strict risk discipline across 6 progressive stages',
      idealFor: 'Serious students seeking the complete institutional skill set without get-rich-quick hype',
    },
  ];

  return (
    <div style={{ backgroundColor: 'var(--rd-bg, #FDFBF6)', color: 'var(--rd-text, #141A16)' }}>
      {/* Hero */}
      <PageHero
        eyebrowLeft="Industry Positioning"
        eyebrowRight="5-Tier Institutional Taxonomy"
        title="The Trading Education Hierarchy: From BabyPips & ICT to Order Flow & GEX"
        description="Static Fair Value Gaps and Order Blocks are only half the picture. Here is how BabyPips, ICT/SMC, Photon structure, Institutional Order Flow, and Net Gamma Exposure (GEX) unite inside Velarion Academy's 48-lesson mastery pathway."
        actions={[
          {
            label: 'Start the 48-Lesson Curriculum',
            href: '/academy',
            variant: 'gold',
            arrow: true,
          },
          {
            label: 'Explore Stage 06: Order Flow & GEX',
            href: '/academy/lesson-41',
            variant: 'outline-light',
          },
        ]}
      />

      <RiskNoticeStrip />

      <main style={{ maxWidth: '1240px', margin: '0 auto', padding: '64px 24px 96px' }}>
        {/* Section 1: The Five Stages Overview */}
        <section style={{ marginBottom: '64px' }}>
          <SectionHeader
            eyebrow="DEVELOPMENTAL ARCHITECTURE"
            title="The Five Tiers of Trader Competence"
            description="Traders who stop at static chart patterns compete against desks equipped with Depth-of-Market Heatmaps, Volume Profiles, Footprint Delta, and Net Gamma Exposure."
          />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px', marginTop: '36px' }}>
            <div style={{ background: '#fff', border: '1px solid var(--rd-border, rgba(20,26,22,0.08))', borderRadius: '8px', padding: '24px' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--rd-text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                TIER 01 &bull; LITERACY
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 10px', color: 'var(--rd-text)' }}>
                BabyPips &amp; Basics
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--rd-text-secondary)', lineHeight: 1.6, margin: 0 }}>
                Establishes vocabulary: pips, lot sizing, margin, and basic indicators. Necessary literacy, but vulnerable to lagging signals and multi-pair noise.
              </p>
            </div>

            <div style={{ background: '#fff', border: '1px solid var(--rd-border, rgba(20,26,22,0.08))', borderRadius: '8px', padding: '24px' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--rd-text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                TIER 02-03 &bull; STRUCTURE
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 10px', color: 'var(--rd-text)' }}>
                ICT, SMC &amp; Photon
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--rd-text-secondary)', lineHeight: 1.6, margin: 0 }}>
                Reveals where liquidity rests: Fair Value Gaps, Order Blocks, Killzones, and objective Market Structure Shifts. Identifies high-value chart locations.
              </p>
            </div>

            <div style={{ background: '#fff', border: '1px solid var(--rd-border, rgba(20,26,22,0.08))', borderRadius: '8px', padding: '24px' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--rd-gold-text, #926E17)', textTransform: 'uppercase', marginBottom: '6px' }}>
                TIER 04 &bull; LIVE TELEMETRY
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 10px', color: 'var(--rd-text)' }}>
                Order Flow &amp; GEX
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--rd-text-secondary)', lineHeight: 1.6, margin: 0 }}>
                Exposes real auction execution: Liquidity Heatmaps, Volume Profile (POC/LVN), Delta &amp; Big Trades, Footprint Bid/Ask clusters, and Net Gamma Exposure (GEX).
              </p>
            </div>

            <div style={{ background: '#fff', border: '1.5px solid var(--rd-gold, #D4AF37)', borderRadius: '8px', padding: '24px', position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', top: 0, right: 0, background: 'var(--rd-gold, #D4AF37)', color: '#000', fontSize: '10px', fontWeight: 800, padding: '3px 10px', borderBottomLeftRadius: '6px', textTransform: 'uppercase' }}>
                UNIFIED MASTERY
              </div>
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--rd-gold-text, #926E17)', textTransform: 'uppercase', marginBottom: '6px' }}>
                TIER 05 &bull; FULL STACK
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 10px', color: 'var(--rd-text)' }}>
                Velarion Academy
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--rd-text-secondary)', lineHeight: 1.6, margin: 0 }}>
                Combines ICT/SMC structure and Photon mechanics WITH live Order Flow &amp; GEX confirmation, Futures-to-Gold (GC/XAUUSD) mapping, and strict 3% risk governors.
              </p>
            </div>
          </div>
        </section>

        {/* Section 2: Detailed Comparison Table */}
        <section style={{ marginBottom: '64px' }}>
          <SectionHeader
            eyebrow="COMPARATIVE MATRIX"
            title="Trading Education Ecosystem Comparison"
            description="Why combining structural location (ICT/SMC) with professional Order Flow and GEX eliminates retail guesswork."
          />

          <div style={{ overflowX: 'auto', marginTop: '28px', background: '#fff', borderRadius: '8px', border: '1px solid var(--rd-border, rgba(20,26,22,0.08))' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: 'var(--rd-bg-subtle, #F7F5EE)', borderBottom: '1px solid var(--rd-border)' }}>
                  <th style={{ padding: '14px 18px', fontWeight: 800, color: 'var(--rd-text)' }}>Platform / Tier</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800, color: 'var(--rd-text)' }}>Asset Focus</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800, color: 'var(--rd-text)' }}>Core Tools &amp; Methodology</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800, color: 'var(--rd-text)' }}>Risk &amp; Verification</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800, color: 'var(--rd-text)' }}>Primary Role</th>
                </tr>
              </thead>
              <tbody>
                {comparisonData.map((row, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid var(--rd-border-subtle, rgba(20,26,22,0.05))', background: idx === 4 ? 'rgba(212, 175, 55, 0.05)' : undefined }}>
                    <td style={{ padding: '16px 18px', verticalAlign: 'top' }}>
                      <strong style={{ color: 'var(--rd-text)', display: 'block', fontSize: '14px' }}>
                        {row.provider}
                      </strong>
                      <span style={{ fontSize: '11px', color: 'var(--rd-text-muted)' }}>
                        {row.tier}
                      </span>
                    </td>
                    <td style={{ padding: '16px 18px', verticalAlign: 'top', color: idx === 4 ? 'var(--rd-gold-text)' : 'var(--rd-text-secondary)', fontWeight: idx === 4 ? 700 : 400 }}>
                      {row.focus}
                    </td>
                    <td style={{ padding: '16px 18px', verticalAlign: 'top', color: 'var(--rd-text-secondary)', lineHeight: 1.5 }}>
                      {row.concepts}
                    </td>
                    <td style={{ padding: '16px 18px', verticalAlign: 'top', color: 'var(--rd-text-secondary)', lineHeight: 1.5 }}>
                      {idx === 4 ? (
                        <strong style={{ color: '#10B981' }}>Hard 3% daily limit, unassisted exams, 50-trade MAE/MFE audits</strong>
                      ) : (
                        row.limitations
                      )}
                    </td>
                    <td style={{ padding: '16px 18px', verticalAlign: 'top', color: 'var(--rd-text-muted)', fontSize: '12px' }}>
                      {row.idealFor}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 3: Why Static FVGs & Order Blocks Need Order Flow */}
        <section style={{ background: '#0B1914', borderRadius: '12px', padding: '40px', color: '#F5F2EB', marginBottom: '64px' }}>
          <div style={{ maxWidth: '860px' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--accent-gold, #E5C07B)' }}>
              STAGE 06 INSTITUTIONAL UPGRADE
            </span>
            <h2 style={{ fontSize: '26px', fontWeight: 800, margin: '8px 0 16px', color: '#F5F2EB' }}>
              Why Static Fair Value Gaps &amp; Order Blocks Need Order Flow &amp; GEX
            </h2>
            <p style={{ fontSize: '14.5px', lineHeight: 1.7, color: '#CBD5E1', margin: '0 0 18px' }}>
              Traders who learn only static chart patterns—drawing Fair Value Gaps and Order Blocks in isolation—cannot tell whether institutional limit orders are actually defending that price or stepping out of the way. Worse, influencers sell get-rich-quick shortcuts around isolated screenshots instead of teaching trading as an analytical skill.
            </p>
            <p style={{ fontSize: '14.5px', lineHeight: 1.7, color: '#CBD5E1', margin: '0 0 28px' }}>
              Inside Stage 06 (Lessons 41–48), Velarion Academy teaches students how to combine ICT/SMC structural liquidity with <strong style={{ color: '#FDE68A' }}>Liquidity Heatmaps</strong>, <strong style={{ color: '#FDE68A' }}>Volume Profile (POC, VAH/VAL, LVN)</strong>, <strong style={{ color: '#FDE68A' }}>Delta &amp; Big Trades</strong>, <strong style={{ color: '#FDE68A' }}>Footprint Clusters</strong>, and <strong style={{ color: '#FDE68A' }}>Net Gamma Exposure (GEX)</strong>—and how to translate COMEX Gold Futures (GC) &amp; SPX context directly into Spot Gold (XAUUSD) execution.
            </p>

            <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
              <Link
                href="/academy/lesson-41"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '12px 24px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--accent-gold, #E5C07B)',
                  color: '#06100C',
                  fontWeight: 800,
                  fontSize: '13px',
                  textDecoration: 'none',
                }}
              >
                Start Stage 06: Order Flow &amp; GEX &rarr;
              </Link>
              <Link
                href="/why-gold"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '12px 24px',
                  borderRadius: '6px',
                  border: '1px solid rgba(229, 192, 123, 0.4)',
                  color: '#F5F2EB',
                  fontWeight: 700,
                  fontSize: '13px',
                  textDecoration: 'none',
                }}
              >
                Read the Sovereign Gold Dossier &rarr;
              </Link>
            </div>
          </div>
        </section>

        {/* CTABand */}
        <CTABand />
      </main>
    </div>
  );
}
