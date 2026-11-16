import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';
import PageHero from '@/components/shared/PageHero';
import RiskNoticeStrip from '@/components/shared/RiskNoticeStrip';
import SectionHeader from '@/components/shared/SectionHeader';
import CTABand from '@/components/shared/CTABand';

export const metadata: Metadata = {
  title: 'Forex Education Hierarchy | BabyPips, ICT, SMC, and Velarion Gold Specialization',
  description:
    'An institutional comparative guide to the global Forex education landscape: from retail fundamentals (BabyPips) to conceptual price action (ICT, SMC), and focused Spot Gold (XAU/USD) systematic execution at Velarion Academy.',
  keywords: [
    'forex education hierarchy',
    'babypips alternative',
    'after babypips what next',
    'ICT gold trading',
    'SMC gold trading academy',
    'best forex academy gold',
    'institutional price action ranking',
    'XAUUSD mentorship',
  ],
  alternates: {
    canonical: '/academy/hierarchy',
  },
  openGraph: {
    title: 'The Forex Education Hierarchy: BabyPips, ICT, SMC, and Velarion',
    description:
      'Where to go after BabyPips and ICT: Why Velarion Academy represents the sovereign Gold (XAU/USD) specialization in modern algorithmic trading.',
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
      limitations: 'Lagging retail indicators, does not teach institutional liquidity, spreads focus over 30+ currency pairs',
      idealFor: 'Complete beginners learning terminology and pip math',
    },
    {
      tier: 'Tier 02: Conceptual Order Flow',
      provider: 'Inner Circle Trader (ICT)',
      focus: 'Multi-asset theoretical price action (Forex, Indices)',
      concepts: 'Fair Value Gaps (FVG), Order Blocks, Liquidity Sweeps, IPDA, Killzones',
      limitations: 'Hundreds of hours of unstructured lectures, difficult mechanical rule-sets, high discretionary variance',
      idealFor: 'Traders seeking raw understanding of algorithmic market manipulation',
    },
    {
      tier: 'Tier 03: Mechanical Market Structure',
      provider: 'Smart Money Concepts (SMC) & Photon',
      focus: 'Multi-timeframe structural mapping',
      concepts: 'BOS, CHoCH, internal vs swing structure, supply and demand mitigations',
      limitations: 'Abstract application across noisy currency pairs, lacks monoculture asset mastery',
      idealFor: 'Discretionary traders wanting rule-based structural charting',
    },
    {
      tier: 'Tier 04: Sovereign Gold Specialization',
      provider: 'Velarion Academy',
      focus: 'Exclusively Spot Gold (XAU/USD) institutional trading',
      concepts: 'Fusion of ICT liquidity sweeps, Photon mechanical structure, sovereign macro debasement, and hard 3% risk governors',
      limitations: 'Requires unassisted comprehension evaluations and linked broker verification to unlock advanced execution modules',
      idealFor: 'Traders who have completed basic education and want disciplined, high-liquidity Gold mastery',
    },
  ];

  return (
    <div style={{ backgroundColor: 'var(--rd-bg, #FDFBF6)', color: 'var(--rd-text, #141A16)' }}>
      {/* Hero */}
      <PageHero
        eyebrowLeft="Industry Positioning"
        eyebrowRight="Institutional Taxonomy"
        title="The Forex Education Hierarchy: From Retail Basics to Gold Specialization"
        description="Every serious trader progresses through distinct developmental stages. Here is how BabyPips, Inner Circle Trader (ICT), Smart Money Concepts (SMC), and Velarion Academy fit together into a coherent mastery pathway."
        actions={[
          {
            label: 'Start the 40-Lesson Curriculum',
            href: '/academy',
            variant: 'gold',
            arrow: true,
          },
          {
            label: 'Explore Why Gold Only',
            href: '/why-gold',
            variant: 'outline-light',
          },
        ]}
      />

      <RiskNoticeStrip />

      <main style={{ maxWidth: '1240px', margin: '0 auto', padding: '64px 24px 96px' }}>
        {/* Section 1: The Four Tiers Overview */}
        <section style={{ marginBottom: '64px' }}>
          <SectionHeader
            eyebrow="DEVELOPMENTAL ARCHITECTURE"
            title="The Four Stages of Trader Competence"
            description="Most retail traders fail because they jump directly from BabyPips basics into live capital without mastering a single sovereign asset."
          />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px', marginTop: '36px' }}>
            <div style={{ background: '#fff', border: '1px solid var(--rd-border, rgba(20,26,22,0.08))', borderRadius: '8px', padding: '24px' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--rd-text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                STAGE 01 &bull; LITERACY
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 10px', color: 'var(--rd-text)' }}>
                BabyPips
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--rd-text-secondary)', lineHeight: 1.6, margin: 0 }}>
                Establishes base retail literacy: what is a pip, how leverage works, bid/ask spreads, and basic order types. Essential for vocabulary, but insufficient for institutional execution.
              </p>
            </div>

            <div style={{ background: '#fff', border: '1px solid var(--rd-border, rgba(20,26,22,0.08))', borderRadius: '8px', padding: '24px' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--rd-text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                STAGE 02 &bull; THEORY
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 10px', color: 'var(--rd-text)' }}>
                ICT &amp; SMC
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--rd-text-secondary)', lineHeight: 1.6, margin: 0 }}>
                Unveils institutional liquidity mechanics: how central banks and algorithmic dealers engineer liquidity pools, sweep retail stop losses, and mitigate order blocks.
              </p>
            </div>

            <div style={{ background: '#fff', border: '1.5px solid var(--rd-gold, #D4AF37)', borderRadius: '8px', padding: '24px', position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', top: 0, right: 0, background: 'var(--rd-gold, #D4AF37)', color: '#000', fontSize: '10px', fontWeight: 800, padding: '3px 10px', borderBottomLeftRadius: '6px', textTransform: 'uppercase' }}>
                SPECIALIZED EXECUTION
              </div>
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--rd-gold-text, #926E17)', textTransform: 'uppercase', marginBottom: '6px' }}>
                STAGE 03 &bull; MASTERY
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 10px', color: 'var(--rd-text)' }}>
                Velarion Academy
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--rd-text-secondary)', lineHeight: 1.6, margin: 0 }}>
                The sovereign culmination: Takes the best of ICT liquidity sweeps and Photon mechanical structure, and applies them exclusively to Spot Gold (XAU/USD) with mathematical risk governors.
              </p>
            </div>
          </div>
        </section>

        {/* Section 2: Detailed Comparison Table */}
        <section style={{ marginBottom: '64px' }}>
          <SectionHeader
            eyebrow="COMPARATIVE MATRIX"
            title="Forex Academy Ecosystem Comparison"
            description="A side-by-side analysis of scope, methodology, asset focus, and execution rigor."
          />

          <div style={{ overflowX: 'auto', marginTop: '28px', background: '#fff', borderRadius: '8px', border: '1px solid var(--rd-border, rgba(20,26,22,0.08))' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: 'var(--rd-bg-subtle, #F7F5EE)', borderBottom: '1px solid var(--rd-border)' }}>
                  <th style={{ padding: '14px 18px', fontWeight: 800, color: 'var(--rd-text)' }}>Platform / School</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800, color: 'var(--rd-text)' }}>Asset Specialization</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800, color: 'var(--rd-text)' }}>Methodology</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800, color: 'var(--rd-text)' }}>Risk Governance</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800, color: 'var(--rd-text)' }}>Primary Role</th>
                </tr>
              </thead>
              <tbody>
                {comparisonData.map((row, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid var(--rd-border-subtle, rgba(20,26,22,0.05))', background: idx === 3 ? 'rgba(212, 175, 55, 0.04)' : undefined }}>
                    <td style={{ padding: '16px 18px', verticalAlign: 'top' }}>
                      <strong style={{ color: 'var(--rd-text)', display: 'block', fontSize: '14px' }}>
                        {row.provider}
                      </strong>
                      <span style={{ fontSize: '11px', color: 'var(--rd-text-muted)' }}>
                        {row.tier}
                      </span>
                    </td>
                    <td style={{ padding: '16px 18px', verticalAlign: 'top', color: idx === 3 ? 'var(--rd-gold-text)' : 'var(--rd-text-secondary)', fontWeight: idx === 3 ? 700 : 400 }}>
                      {row.focus}
                    </td>
                    <td style={{ padding: '16px 18px', verticalAlign: 'top', color: 'var(--rd-text-secondary)', lineHeight: 1.5 }}>
                      {row.concepts}
                    </td>
                    <td style={{ padding: '16px 18px', verticalAlign: 'top', color: 'var(--rd-text-secondary)', lineHeight: 1.5 }}>
                      {idx === 3 ? (
                        <strong style={{ color: '#10B981' }}>Hard 3% daily limit, unassisted exams, compounding simulators</strong>
                      ) : (
                        'Discretionary retail suggestions'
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

        {/* Section 3: Why Gold Monoculture is the Final Frontier */}
        <section style={{ background: '#0B1914', borderRadius: '12px', padding: '40px', color: '#F5F2EB', marginBottom: '64px' }}>
          <div style={{ maxWidth: '800px' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--accent-gold, #E5C07B)' }}>
              SOVEREIGN SPECIALIZATION THESIS
            </span>
            <h2 style={{ fontSize: '26px', fontWeight: 800, margin: '8px 0 16px', color: '#F5F2EB' }}>
              Why Ranking After BabyPips &amp; ICT Means Mastering One Sovereign Asset
            </h2>
            <p style={{ fontSize: '14.5px', lineHeight: 1.7, color: '#A0AEC0', margin: '0 0 24px' }}>
              BabyPips gives you the alphabet. ICT and SMC teach you the grammar. But true professional execution requires a single instrument where your pattern recognition achieves absolute statistical edge.
            </p>
            <p style={{ fontSize: '14.5px', lineHeight: 1.7, color: '#A0AEC0', margin: '0 0 28px' }}>
              Spot Gold (XAU/USD) is that instrument. With over $130 billion in daily turnover, zero counterparty risk, and clean macroeconomic expansion profiles during the London and New York overlaps, Gold eliminates the multi-currency noise that causes 90% of retail traders to fail.
            </p>

            <Link
              href="/why-gold"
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
              Read the Complete Sovereign Gold Dossier &rarr;
            </Link>
          </div>
        </section>

        {/* CTABand */}
        <CTABand />
      </main>
    </div>
  );
}
