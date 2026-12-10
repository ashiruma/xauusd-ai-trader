import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';
import { getPartnerRotationState } from '@/lib/server/partner-store';
import { LEARNER_JOURNEY_STEPS, CLEAR_EXPECTATIONS_ROWS } from '@/lib/site-data';
import PageHero from '@/components/shared/PageHero';
import RiskNoticeStrip from '@/components/shared/RiskNoticeStrip';
import SectionHeader from '@/components/shared/SectionHeader';
import CTABand from '@/components/shared/CTABand';

export const metadata: Metadata = {
  title: 'How It Works | The Learner Journey | Velarion Academy',
  description:
    'Velarion is built around a single sequence: understand the market, study the method, practise without capital, then decide. Explore the 6-step learner pathway.',
  alternates: {
    canonical: '/how-it-works',
  },
};

export const dynamic = 'force-dynamic';

export default async function HowItWorksPage() {
  const partnerState = await getPartnerRotationState();
  const activePartnerCode = partnerState.activeCode || DEFAULT_PARTNER_CONFIG.primaryCode;
  return (
    <div style={{ backgroundColor: 'var(--rd-bg, #FDFBF6)', color: 'var(--rd-text, #141A16)' }}>
      {/* Hero */}
      <PageHero
        eyebrowLeft="How It Works"
        eyebrowRight="The Learner Journey"
        title="A Disciplined Pathway From First Principles to Practice"
        description="Velarion is built around a single sequence: understand the market, study the method, practise without capital, then decide. This page sets out exactly how that pathway runs."
        actions={[
          {
            label: 'Start Learning Free',
            href: '/academy',
            variant: 'gold',
            arrow: true,
          },
          {
            label: 'Explore Methodologies',
            href: '/strategies',
            variant: 'outline-light',
          },
        ]}
      />

      {/* Risk Notice Strip */}
      <RiskNoticeStrip />

      {/* 01 / THE SEQUENCE */}
      <section className="rd-section rd-section-ivory">
        <div className="rd-container">
          <SectionHeader
            eyebrow="01 / THE SEQUENCE"
            title="Six Steps, In Order"
            description="A disciplined, step-by-step pathway prioritizing education and practice before any capital decision."
          />

          <div
            style={{
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              gap: '20px',
              maxWidth: '940px',
            }}
          >
            {/* Vertical Connecting Line */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: '18px',
                bottom: '18px',
                left: '13px',
                width: '1px',
                backgroundColor: '#DFC99B',
              }}
            />

            {LEARNER_JOURNEY_STEPS.map((step) => (
              <div
                key={step.num}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '28px 1fr',
                  gap: '20px',
                  alignItems: 'flex-start',
                  position: 'relative',
                }}
              >
                {/* Numbered Gold Circle */}
                <div
                  aria-hidden="true"
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--rd-bg, #FDFBF6)',
                    border: '1.5px solid var(--rd-gold, #D4A03C)',
                    color: 'var(--rd-gold-text, #9A6F1A)',
                    fontSize: '11px',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: '18px',
                    zIndex: 1,
                  }}
                >
                  {step.circleNum}
                </div>

                {/* Step Card */}
                <article
                  style={{
                    backgroundColor: 'var(--rd-bg-card, #FAF7F0)',
                    border: '1px solid var(--rd-border, #E5DEC9)',
                    borderRadius: '6px',
                    padding: '24px 28px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      gap: '12px',
                      flexWrap: 'wrap',
                      marginBottom: '8px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        letterSpacing: '0.12em',
                        textTransform: 'uppercase',
                        color: 'var(--rd-text-muted, #6E7670)',
                      }}
                    >
                      STEP {step.num}
                    </span>
                    <span
                      aria-hidden="true"
                      style={{ color: 'var(--rd-border-strong, #D5CCB4)', fontSize: '12px' }}
                    >
                      |
                    </span>
                    <h3
                      style={{
                        fontFamily: 'var(--font-serif)',
                        fontSize: '18px',
                        fontWeight: 500,
                        color: 'var(--rd-text, #141A16)',
                        margin: 0,
                      }}
                    >
                      {step.title}
                    </h3>
                  </div>

                  <p
                    style={{
                      fontSize: '13.5px',
                      color: 'var(--rd-text-secondary, #3B443E)',
                      lineHeight: 1.65,
                      margin: 0,
                      maxWidth: '680px',
                    }}
                  >
                    {step.description}
                  </p>
                </article>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 02 / CLEAR EXPECTATIONS */}
      <section className="rd-section rd-section-warm">
        <div className="rd-container">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: '48px',
              alignItems: 'flex-start',
            }}
          >
            {/* Left Heading Block */}
            <div>
              <div className="rd-section-eyebrow">
                <span className="rd-section-eyebrow-rule" aria-hidden="true" />
                <span>02 / CLEAR EXPECTATIONS</span>
              </div>
              <h2
                className="rd-section-title"
                style={{ maxWidth: '420px', marginBottom: '16px' }}
              >
                What Velarion Is, and What It Is Not
              </h2>
              <p
                style={{
                  fontSize: '14px',
                  color: 'var(--rd-text-secondary, #3B443E)',
                  lineHeight: 1.7,
                  margin: 0,
                  maxWidth: '420px',
                }}
              >
                Understanding the structure up front removes ambiguity. Velarion is an education
                and analytical platform — it is not a broker and it does not manage money.
              </p>
            </div>

            {/* Right 4-Row Definition Table */}
            <div
              role="table"
              aria-label="What Velarion is and what it is not"
              style={{
                borderTop: '1px solid var(--rd-border, #E5DEC9)',
              }}
            >
              {CLEAR_EXPECTATIONS_ROWS.map((row) => (
                <div
                  key={row.label}
                  role="row"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(150px, 195px) 1fr',
                    gap: '16px 24px',
                    padding: '20px 0',
                    borderBottom: '1px solid var(--rd-border, #E5DEC9)',
                    alignItems: 'baseline',
                  }}
                >
                  <div
                    role="rowheader"
                    style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      letterSpacing: '0.11em',
                      textTransform: 'uppercase',
                      color: 'var(--rd-text, #141A16)',
                    }}
                  >
                    {row.label}
                  </div>
                  <div
                    role="cell"
                    style={{
                      fontSize: '13.5px',
                      color: 'var(--rd-text-secondary, #3B443E)',
                      lineHeight: 1.6,
                    }}
                  >
                    {row.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 03 / BROKER RELATIONSHIP */}
      <section className="rd-section rd-section-ivory">
        <div className="rd-container">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
              border: '1px solid var(--rd-border, #E5DEC9)',
              borderRadius: '6px',
              overflow: 'hidden',
              backgroundColor: 'var(--rd-bg-card, #FAF7F0)',
            }}
          >
            {/* Left Light Pane */}
            <div style={{ padding: '40px 36px' }}>
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                  color: '#B88628',
                  marginBottom: '10px',
                }}
              >
                03 / BROKER RELATIONSHIP
              </div>
              <h2
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize: 'clamp(24px, 3vw, 30px)',
                  fontWeight: 400,
                  color: 'var(--rd-text, #141A16)',
                  margin: '0 0 14px',
                  lineHeight: 1.2,
                }}
              >
                Transparent Broker Partnership
              </h2>
              <p
                style={{
                  fontSize: '14px',
                  color: 'var(--rd-text-secondary, #3B443E)',
                  lineHeight: 1.7,
                  margin: '0 0 26px',
                }}
              >
                Velarion has an affiliate partnership with JustMarkets. A broker deposit is never
                required to access educational lessons. When you choose to trade, your funds remain
                in your custody with the broker.
              </p>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '12.5px',
                    color: 'var(--rd-badge-exp-color, #5C4616)',
                  }}
                >
                  <span>Partner Code:</span>
                  <strong style={{ fontFamily: 'var(--font-mono, monospace)', fontWeight: 700 }}>
                    {activePartnerCode}
                  </strong>
                </span>

                <Link
                  href="/legal/ib-disclosure"
                  className="rd-btn rd-btn-outline-dark"
                  style={{ padding: '9px 18px', fontSize: '12.5px' }}
                >
                  <span>Read the Disclosure</span>
                  <span aria-hidden="true">&rarr;</span>
                </Link>
              </div>
            </div>

            {/* Right Dark Pane */}
            <div
              style={{
                backgroundColor: '#0A1410',
                color: '#F4F1EA',
                padding: '40px 36px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: '20px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#D4A03C"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={{ flexShrink: 0, marginTop: '2px' }}
                >
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <p
                  style={{
                    fontSize: '13.5px',
                    color: 'rgba(244, 241, 234, 0.88)',
                    lineHeight: 1.65,
                    margin: 0,
                  }}
                >
                  Velarion never accepts deposits, never holds customer funds, and never asks for
                  your broker master trading password.
                </p>
              </div>

              <div
                aria-hidden="true"
                style={{
                  height: '1px',
                  backgroundColor: 'rgba(244, 241, 234, 0.12)',
                }}
              />

              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#D4A03C"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={{ flexShrink: 0, marginTop: '2px' }}
                >
                  <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                  <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                </svg>
                <p
                  style={{
                    fontSize: '13.5px',
                    color: 'rgba(244, 241, 234, 0.88)',
                    lineHeight: 1.65,
                    margin: 0,
                  }}
                >
                  All 48 lessons across 6 stages are available without a broker account. Education comes before any
                  capital decision.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA Band */}
      <CTABand />
    </div>
  );
}
