import React from 'react';
import { Metadata } from 'next';
import { DOCUMENTED_MODELS, DOCUMENTED_MODELS_COUNT } from '@/lib/site-data';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';
import { getPartnerRotationState } from '@/lib/server/partner-store';
import PageHero from '@/components/shared/PageHero';
import RiskNoticeStrip from '@/components/shared/RiskNoticeStrip';
import SectionHeader from '@/components/shared/SectionHeader';
import ModelCard from '@/components/shared/ModelCard';
import CTABand from '@/components/shared/CTABand';

export const metadata: Metadata = {
  title: 'Trading Strategies | Five Documented Models | Velarion Academy',
  description:
    'Develop a structured trading approach. Explore the five documented analytical models taught at Velarion: Trend Pullback, Session Breakout, Liquidity Sweep, Mean Reversion, and Order Flow Absorption & GEX Confluence.',
  openGraph: {
    title: 'Trading Strategies | Five Documented Models | Velarion Academy',
    description:
      'Explore trading methodologies uniting market structure with Order Flow (Volume Profile, Liquidity Heatmaps, Delta, Footprint) and Net Gamma Exposure (GEX).',
    url: 'https://www.velarion.co.ke/strategies',
  },
};

export const dynamic = 'force-dynamic';

export default async function StrategiesPage() {
  const partnerState = await getPartnerRotationState();
  const activePartnerCode = partnerState.activeCode || DEFAULT_PARTNER_CONFIG.primaryCode;
  return (
    <div className="rd-page">
      <style>{`
        @media (max-width: 820px) {
          .rd-model-card-horizontal {
            grid-template-columns: 1fr !important;
          }
          .rd-model-card-horizontal > div:first-child {
            border-right: none !important;
            border-bottom: 1px solid var(--rd-border-subtle);
          }
          .rd-limitations-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>

      {/* Dark Hero */}
      <PageHero
        id="strategies-hero-title"
        eyebrowPrimary="Trading Strategies"
        eyebrowSecondary={`${DOCUMENTED_MODELS_COUNT} Documented Models • Capital Preservation Protocol`}
        title="Develop a Structured Trading Approach."
        description={`Explore ${DOCUMENTED_MODELS_COUNT} documented methodologies—from structural setups to Order Flow Absorption & GEX Confluence—presented as disciplined educational frameworks under partner governance (${activePartnerCode}), not performance claims.`}
      />

      {/* Risk Notice Strip */}
      <RiskNoticeStrip />

      {/* 01 / Methodology Library */}
      <section className="rd-section" aria-labelledby="methodology-library-title">
        <div className="rd-container">
          <SectionHeader
            id="methodology-library-title"
            eyebrow="01 / METHODOLOGY LIBRARY"
            title="Structured Trading Methodologies"
            intro={
              <>
                <span style={{ display: 'block', marginBottom: '12px' }}>
                  Explore our quantitative execution models and analytical frameworks. These methodologies are presented as educational models to help learners understand how systematic rules remove emotion from market analysis.
                </span>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    fontSize: '11.5px',
                    color: 'var(--rd-text-muted)',
                  }}
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="var(--rd-gold)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                  </svg>
                  <span>
                    Terms marked with a dotted underline open a plain-language definition without leaving the page.
                  </span>
                </span>
              </>
            }
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {DOCUMENTED_MODELS.map((model) => (
              <ModelCard
                key={model.tag}
                model={model}
                variant="horizontal"
                enableGlossaryTooltips={true}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 02 / How to Read a Model */}
      <section className="rd-section-alt" aria-labelledby="limitations-title">
        <div className="rd-container">
          <SectionHeader
            id="limitations-title"
            eyebrow="02 / HOW TO READ A MODEL"
            title="Every Model States Its Own Limitations"
            intro="A methodology is only useful if its failure modes are documented alongside its logic."
          />

          <div
            className="rd-limitations-grid"
            style={{
              background: 'var(--rd-bg-card)',
              border: '1px solid var(--rd-border)',
              borderRadius: 'var(--rd-radius)',
              padding: '28px 30px',
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '28px',
            }}
          >
            {[
              {
                num: '01',
                title: 'Market Conditions',
                desc: 'Where the model is designed to operate. Outside these conditions the rules are not applicable.',
              },
              {
                num: '02',
                title: 'Core Concepts',
                desc: 'The analytical vocabulary the model depends on, all of which is taught inside the Academy.',
              },
              {
                num: '03',
                title: 'Risk Factors',
                desc: 'The specific failure modes to watch for. Documented honestly, not hidden.',
              },
            ].map((col) => (
              <div key={col.num}>
                <div
                  style={{
                    fontFamily: 'var(--font-serif)',
                    fontSize: '18px',
                    color: 'var(--rd-border-strong)',
                    marginBottom: '10px',
                  }}
                >
                  {col.num}
                </div>
                <h3
                  style={{
                    fontFamily: 'var(--font-serif)',
                    fontSize: '16px',
                    fontWeight: 500,
                    color: 'var(--rd-text)',
                    margin: '0 0 8px',
                  }}
                >
                  {col.title}
                </h3>
                <p
                  style={{
                    fontSize: '12.5px',
                    lineHeight: 1.6,
                    color: 'var(--rd-text-secondary)',
                    margin: 0,
                  }}
                >
                  {col.desc}
                </p>
              </div>
            ))}
          </div>

          <p
            style={{
              marginTop: '18px',
              fontSize: '11.5px',
              lineHeight: 1.6,
              color: 'var(--rd-text-muted)',
              maxWidth: '580px',
            }}
          >
            No strategy, indicator, or automated tool guarantees profit. Backtested results and demo simulations do not predict future outcomes. Leveraged trading carries a substantial risk of capital loss.
          </p>
        </div>
      </section>

      {/* CTA Band: Context-Aware For Strategies */}
      <CTABand
        eyebrow="APPLY SYSTEMATIC MODELS"
        title="Bridge Strategy Concepts With Order Flow Confirmation."
        description="Study all five documented quantitative models in our 48-lesson curriculum or inspect live price action in the terminal."
        primaryLabel="Explore Forex Academy"
        primaryHref="/academy"
        secondaryLabel="Open Live Terminal"
        secondaryHref="/terminal"
      />
    </div>
  );
}
