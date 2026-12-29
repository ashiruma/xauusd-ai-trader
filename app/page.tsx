import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';
import { getPartnerRotationState } from '@/lib/server/partner-store';
import {
  HOME_VALUE_PROPS,
  LEARNER_JOURNEY_STEPS,
  DOCUMENTED_MODELS,
  CURRICULUM_TOTAL_LESSONS,
  CURRICULUM_TOTAL_STAGES,
  TECHNOLOGY_CARDS,
  TRUST_CARDS,
} from '@/lib/site-data';
import HomeLearningProgress from '@/components/HomeLearningProgress';
import RiskNoticeStrip from '@/components/shared/RiskNoticeStrip';
import SectionHeader from '@/components/shared/SectionHeader';
import StageAccordion from '@/components/shared/StageAccordion';
import ModelCard from '@/components/shared/ModelCard';
import FaqAccordion from '@/components/shared/FaqAccordion';
import CTABand from '@/components/shared/CTABand';
import { HomepageConnectionSection } from '@/components/connection/ConnectionHub';
import styles from './home.module.css';

export const metadata: Metadata = {
  title: 'Velarion Academy | Institutional Gold (XAU/USD) & Order Flow Academy',
  description:
    'Master Spot Gold (XAU/USD) and institutional execution with Velarion. Access our structured 48-lesson curriculum covering Smart Money Concepts, ICT liquidity sweeps, Volume Profile, Liquidity Heatmaps, Footprint Clusters, Net Gamma Exposure (GEX), and quantitative risk discipline.',
  keywords: [
    'gold trading academy',
    'XAUUSD trading course',
    'order flow trading academy',
    'footprint volume profile GEX',
    'smart money concepts gold',
    'ICT gold trading',
    'forex mentorship kenya',
    'spot gold execution',
  ],
  openGraph: {
    title: 'Velarion Academy | Institutional Gold (XAU/USD) & Order Flow Academy',
    description:
      'Master Spot Gold (XAU/USD) with 48 structured lessons uniting Smart Money Concepts with Order Flow (Heatmap, Volume Profile, Delta, Footprint) and Net Gamma Exposure (GEX).',
    url: 'https://www.velarion.co.ke/',
    type: 'website',
    images: [{ url: '/assets/og-cover.jpg', width: 1200, height: 630, alt: 'Velarion Academy Gold & Order Flow Education' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Velarion Academy | Institutional Gold (XAU/USD) & Order Flow Academy',
    description:
      'Master Spot Gold (XAU/USD) with 48 structured lessons uniting Smart Money Concepts with Order Flow (Heatmap, Volume Profile, Delta, Footprint) and Net Gamma Exposure (GEX).',
    images: ['/assets/og-cover.jpg'],
  },
};

function ArrowRightIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

function AcademyIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
      <path d="M6 12v5c3 3 9 3 12 0v-5" />
    </svg>
  );
}

function StrategiesIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
      <polyline points="16 7 22 7 22 13" />
    </svg>
  );
}

function TechnologyIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </svg>
  );
}

function TrustIcon({ index }: { index: number }) {
  if (index === 0) {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
      </svg>
    );
  }
  if (index === 1) {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    );
  }
  if (index === 2) {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const partnerState = await getPartnerRotationState();
  const partnerCode = partnerState.activeCode || DEFAULT_PARTNER_CONFIG.primaryCode;

  return (
    <div className={styles.page}>
      {/* =========================================================================
          Dark Hero Section
          ========================================================================= */}
      <section className={styles.hero} aria-labelledby="hero-heading">
        <div className="rd-container">
          <div className={styles.heroTopBar}>
            <span className={styles.heroTopLeft}>
              VELARION ACADEMY &mdash; FOREX EDUCATION
            </span>
            <span className={styles.heroTopRight}>
              <span className="badge-vermilion" style={{ fontSize: '9px', padding: '2px 7px' }}>XAU/USD SPECIALIZED</span>
            </span>
          </div>

          <div className={styles.heroMainGrid}>
            <div className={styles.heroCopy}>
              <div className={styles.heroEyebrow}>
                <span className={styles.heroEyebrowRule} aria-hidden="true" />
                <span>VELARION ACADEMY | FOREX EDUCATION</span>
              </div>

              <h1 id="hero-heading" className={styles.heroHeading}>
                Learn Forex Trading.
                <span className={styles.headlineVermilion}>Build Skills.</span>
                Trade With Discipline.
              </h1>

              <p className={styles.heroDescription}>
                Start your Forex trading journey with structured lessons, practical market analysis and risk management education. Understand how the markets work, develop your analytical skills and learn to make more disciplined trading decisions before putting your capital at risk.
              </p>

              <div className={styles.heroActions}>
                <Link href="/academy" className="rd-btn-vermilion">
                  <span>Start Learning Free</span>
                  <ArrowRightIcon />
                </Link>
                <a href="#curriculum" className="rd-btn-outline-dark">
                  <span>Explore Our Learning Programme</span>
                </a>
              </div>
            </div>

            <div className={styles.heroStatsCol} aria-label="Curriculum overview statistics">
              <div className={styles.heroStatRow}>
                <span className={styles.heroStatNum} style={{ color: 'var(--brand-vermilion)' }}>{CURRICULUM_TOTAL_LESSONS}</span>
                <span className={styles.heroStatLabel}>STRUCTURED LESSONS</span>
              </div>
              <div className={styles.heroStatRow}>
                <span className={styles.heroStatNum}>{String(CURRICULUM_TOTAL_STAGES).padStart(2, '0')}</span>
                <span className={styles.heroStatLabel}>PROGRESSIVE STAGES</span>
              </div>
              <div className={styles.heroStatRow}>
                <span className={styles.heroStatNum}>100%</span>
                <span className={styles.heroStatLabel}>FREE EDUCATIONAL ACCESS</span>
              </div>
              <p className={styles.heroStatFootnote}>
                No broker deposit required to begin studying
              </p>
            </div>
          </div>

          <div className={styles.heroBottomBar}>
            <span>Education first. Your capital stays safely with your regulated broker.</span>
            <span className={styles.heroBottomRight}>100% FREE EDUCATIONAL ACCESS</span>
          </div>
        </div>
      </section>

      {/* =========================================================================
          Risk Notice Strip & Resume Learning Card
          ========================================================================= */}
      <RiskNoticeStrip />
      <HomeLearningProgress />

      {/* =========================================================================
          01 / Platform Overview: What Velarion Offers
          ========================================================================= */}
      <section className="rd-section" aria-labelledby="offerings-title">
        <div className="rd-container">
          <SectionHeader
            id="offerings-title"
            eyebrow="01 / PLATFORM OVERVIEW"
            title="What Velarion Offers"
            intro="Three interconnected pillars designed to take you from foundational literacy to structured analysis and disciplined trading execution."
            rightMeta={
              <div className="rd-section-right-meta">
                <span className="rd-eyebrow-rule" aria-hidden="true" />
                <span>EDUCATION &bull; METHODOLOGY &bull; TOOLS</span>
              </div>
            }
          />

          <div className={styles.offeringsGrid}>
            {/* Card 1: Forex Academy (Dark Featured Card) */}
            <article className={`${styles.offeringCard} ${styles.offeringDarkCard}`}>
              <div className={styles.offeringTopRow}>
                <span className={styles.primaryProductTag}>PRIMARY PRODUCT</span>
                <span className={styles.offeringIconCircle} aria-hidden="true">
                  <AcademyIcon />
                </span>
              </div>

              <div className={styles.offeringEyebrow}>01 / CORE EDUCATION</div>
              <h3 className={styles.offeringTitle}>Forex Academy</h3>
              <div className={styles.offeringSubtitle}>
                Learn the Markets. Build Your Foundation.
              </div>
              <p className={styles.offeringDesc}>
                Develop your understanding of Forex trading through structured lessons covering market fundamentals, technical analysis, trading concepts and risk management.
              </p>

              <Link href="/academy" className="rd-btn-vermilion" style={{ width: 'fit-content', marginTop: 'auto' }}>
                <span>Explore the Academy</span>
                <ArrowRightIcon />
              </Link>
            </article>

            {/* Card 2: Trading Strategies */}
            <article className={styles.offeringCard}>
              <div className={styles.offeringTopRow}>
                <span className={styles.offeringEyebrow}>02 / METHODOLOGY</span>
                <span className={styles.offeringIconCircle} aria-hidden="true">
                  <StrategiesIcon />
                </span>
              </div>

              <h3 className={styles.offeringTitle}>Trading Strategies</h3>
              <div className={styles.offeringSubtitle}>
                Develop a Structured Trading Approach.
              </div>
              <p className={styles.offeringDesc}>
                Explore trading methodologies that help you understand market structure, identify potential opportunities and approach market analysis systematically.
              </p>

              <Link href="/strategies" className={styles.offeringTextLink}>
                <span>Explore Strategies</span>
                <ArrowRightIcon />
              </Link>
            </article>

            {/* Card 3: Trading Technology */}
            <article className={styles.offeringCard}>
              <div className={styles.offeringTopRow}>
                <span className={styles.offeringEyebrow}>03 / TOOLS &amp; ANALYSIS</span>
                <span className={styles.offeringIconCircle} aria-hidden="true">
                  <TechnologyIcon />
                </span>
              </div>

              <h3 className={styles.offeringTitle}>Trading Technology</h3>
              <div className={styles.offeringSubtitle}>
                Technology Supporting Better Market Analysis.
              </div>
              <p className={styles.offeringDesc}>
                Discover Velarion&apos;s analytical tools and trading technology designed to support structured market analysis and systematic trading.
              </p>

              <Link href="/technology" className={styles.offeringTextLink}>
                <span>Explore Technology</span>
                <ArrowRightIcon />
              </Link>
            </article>
          </div>
        </div>
      </section>

      {/* =========================================================================
          02 / Our Philosophy: Why Learn With Velarion? (Bordered 3x2 Grid)
          ========================================================================= */}
      <section className="rd-section-alt" aria-labelledby="why-title">
        <div className="rd-container">
          <SectionHeader
            id="why-title"
            eyebrow="02 / OUR PHILOSOPHY"
            title="Why Learn With Velarion?"
            intro="We believe sustainable trading is built on mathematical discipline, sound risk management, and rigorous market education rather than get-rich-quick claims."
            centered
          />

          <div className={styles.philosophyGrid}>
            {HOME_VALUE_PROPS.map((val) => (
              <div key={val.num} className={styles.philosophyCell}>
                <div className={styles.philosophyCellHeader}>
                  <span className={styles.philosophyTag}>{val.num} / ADVANTAGE</span>
                  <span className={styles.philosophyNum}>{val.num}</span>
                </div>
                <h3>{val.title}</h3>
                <p>{val.description}</p>
                <div className={styles.philosophyRule} aria-hidden="true" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =========================================================================
          03 / Syllabus Breakdown: The 48-Lesson Learning Programme
          ========================================================================= */}
      <section id="curriculum" className="rd-section" aria-labelledby="programme-title">
        <div className="rd-container">
          <SectionHeader
            id="programme-title"
            eyebrow="03 / SYLLABUS BREAKDOWN"
            title={`The ${CURRICULUM_TOTAL_LESSONS}-Lesson Learning Programme`}
            intro={`Our complete curriculum is organized into ${CURRICULUM_TOTAL_STAGES} progressive stages—from fundamentals and ICT liquidity to Institutional Order Flow (Heatmaps, Volume Profile, Delta, Footprint) and Net Gamma Exposure (GEX).`}
            rightMeta={
              <span className="rd-section-right-pill">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                  <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                </svg>
                <span>{CURRICULUM_TOTAL_LESSONS} LESSONS &bull; {CURRICULUM_TOTAL_STAGES} STAGES</span>
              </span>
            }
          />

          <StageAccordion defaultOpenStage={1} showLessonLinks={false} />

          <div className={styles.syllabusFooterRow}>
            <p className={styles.syllabusFooterNote}>
              Educational access is free. No broker account or deposit is required to study.
            </p>
            <Link href="/academy" className="rd-btn-gold">
              <span>Explore Full {CURRICULUM_TOTAL_LESSONS}-Lesson Academy</span>
              <ArrowRightIcon />
            </Link>
          </div>
        </div>
      </section>

      {/* =========================================================================
          04 / The Learner Journey: How Velarion Works
          ========================================================================= */}
      <section className="rd-section-alt" aria-labelledby="how-it-works-title">
        <div className="rd-container">
          <SectionHeader
            id="how-it-works-title"
            eyebrow="04 / THE LEARNER JOURNEY"
            title="How Velarion Works"
            intro="A disciplined, step-by-step pathway prioritizing education and practice before any capital decision."
            centered
          />

          <div className={styles.stepsGrid}>
            {LEARNER_JOURNEY_STEPS.map((step, index) => (
              <div key={step.num} className={styles.stepCard}>
                <div className={styles.stepHeader}>
                  <span className={styles.stepCircle}>{index + 1}</span>
                  <span className={styles.stepCode}>STEP {step.num}</span>
                </div>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </div>
            ))}
          </div>

          <div className={styles.partnerCallout}>
            <div className={styles.partnerCalloutInner}>
              <h4>Transparent Broker Partnership</h4>
              <p>
                Velarion has an affiliate partnership with JustMarkets (Partner Code:{' '}
                <code className={styles.partnerCodeChip}>{partnerCode}</code>). A broker deposit is never required to access educational lessons. When you choose to trade, your funds remain in your custody with the broker.
              </p>
            </div>

            <Link href="/legal/ib-disclosure" className="rd-btn-outline-light">
              <span>Read Partner Disclosure</span>
              <ArrowRightIcon />
            </Link>
          </div>
        </div>
      </section>

      {/* =========================================================================
          05 / Methodology: Structured Trading Methodologies (5 Models)
          ========================================================================= */}
      <section className="rd-section" aria-labelledby="strategies-title">
        <div className="rd-container">
          <SectionHeader
            id="strategies-title"
            eyebrow="05 / METHODOLOGY"
            title="Structured Trading Methodologies"
            intro="Explore our 5 quantitative execution models and analytical frameworks—from structural trend and liquidity setups to Order Flow Absorption & GEX Confluence. Presented strictly as educational models."
          />

          <div className={styles.modelsGrid}>
            {DOCUMENTED_MODELS.map((model) => (
              <ModelCard key={model.tag} model={model} variant="grid" />
            ))}
          </div>

          <div style={{ marginTop: '36px', textAlign: 'center' }}>
            <Link href="/strategies" className="rd-btn-outline-light">
              <span>View Detailed Strategy Frameworks</span>
              <ArrowRightIcon />
            </Link>
          </div>
        </div>
      </section>

      {/* =========================================================================
          06 / Trading Technology (Dark Section)
          ========================================================================= */}
      <section className="rd-section-dark" aria-labelledby="tech-title">
        <div className="rd-container">
          <SectionHeader
            id="tech-title"
            eyebrow="06 / TRADING TECHNOLOGY"
            title="Technology Supporting Better Market Analysis"
            intro="Discover the analytical tools that assist learners in tracking market structure and studying price action in real time."
            centered
          />

          <div className={styles.techGrid}>
            {TECHNOLOGY_CARDS.map((card) => (
              <div key={card.title} className={styles.techCard}>
                <span className={styles.techBadge}>{card.badge}</span>
                <h3>{card.title}</h3>
                <p>{card.description}</p>
              </div>
            ))}
          </div>

          <div style={{ marginTop: '36px', textAlign: 'center' }}>
            <Link href="/terminal" className="rd-btn-outline-dark">
              <span>Explore Analytical Terminal</span>
              <ArrowRightIcon />
            </Link>
          </div>
        </div>
      </section>

      {/* =========================================================================
          06B / MT5 EA Connection, Access Tiers & Free IB Access
          ========================================================================= */}
      <HomepageConnectionSection partnerCode={partnerCode} />

      {/* =========================================================================
          07 / Integrity & Disclosure: Trust and Transparency
          ========================================================================= */}
      <section className="rd-section-alt" aria-labelledby="trust-title">
        <div className="rd-container">
          <SectionHeader
            id="trust-title"
            eyebrow="07 / INTEGRITY & DISCLOSURE"
            title="Trust and Transparency"
            intro="Honesty is fundamental to everything we build. Here is our exact operational model, non-custodial structure, and broker relationship."
          />

          <div className={styles.trustGrid}>
            {TRUST_CARDS.map((item, idx) => (
              <div key={item.tag} className={styles.trustCard}>
                <div className={styles.trustHeader}>
                  <span className={styles.trustTag}>{item.tag}</span>
                  <span className={styles.trustIconBox} aria-hidden="true">
                    <TrustIcon index={idx} />
                  </span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =========================================================================
          08 / Questions & Answers: Frequently Asked Questions
          ========================================================================= */}
      <section className="rd-section" aria-labelledby="faq-title">
        <div className="rd-container">
          <SectionHeader
            id="faq-title"
            eyebrow="08 / QUESTIONS & ANSWERS"
            title="Frequently Asked Questions"
            intro="Everything you need to know about Velarion Academy, our curriculum, and how our platform operates."
            centered
          />

          <FaqAccordion />
        </div>
      </section>

      {/* =========================================================================
          CTA Band
          ========================================================================= */}
      <CTABand />
    </div>
  );
}
