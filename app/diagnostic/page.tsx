import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { CURRICULUM_TOTAL_LESSONS, CURRICULUM_TOTAL_STAGES } from '@/lib/site-data';
import RiskNoticeStrip from '@/components/shared/RiskNoticeStrip';
import DiagnosticClient from './DiagnosticClient';
import styles from './diagnostic.module.css';

export const metadata: Metadata = {
  title: 'Interactive XAU/USD Risk & Structure Diagnostic | Velarion Academy',
  description:
    'Test your Spot Gold (XAU/USD) liquidity reading and 14-point risk firewall sizing in 60 seconds, then unlock your personalized stage inside Velarion\'s free 48-lesson curriculum.',
  alternates: {
    canonical: '/diagnostic',
  },
  openGraph: {
    title: 'Interactive XAU/USD Risk & Structure Diagnostic | Velarion Academy',
    description:
      'Test your Spot Gold (XAU/USD) discipline on a live M15 liquidity sweep and 14-point risk firewall simulator. 100% free educational access — no deposit required.',
    url: 'https://www.velarion.co.ke/diagnostic',
    type: 'website',
    images: [{ url: '/assets/og-diagnostic.jpg', width: 1200, height: 630, alt: 'Velarion Interactive XAU/USD Diagnostic' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Interactive XAU/USD Risk & Structure Diagnostic | Velarion Academy',
    description:
      'Test your Spot Gold (XAU/USD) discipline and unlock your exact stage inside Velarion\'s 48-lesson curriculum.',
    images: ['/assets/og-diagnostic.jpg'],
  },
};

export default function DiagnosticPage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="diagnostic-hero-heading">
        <div className="rd-container">
          <div className={styles.heroTopBar}>
            <span className={styles.heroTopLeft}>VELARION ACADEMY &mdash; INTERACTIVE DIAGNOSTIC</span>
            <span className={styles.heroTopRight}>
              <span className="badge-vermilion" style={{ fontSize: '9px', padding: '2px 7px' }}>
                XAU/USD SPECIALIZED
              </span>
              <span>60-SECOND ASSESSMENT</span>
            </span>
          </div>

          <div className={styles.heroGrid}>
            <div>
              <div className={styles.heroEyebrow}>
                <span className={styles.heroEyebrowRule} aria-hidden="true" />
                <span>SPOT GOLD STRUCTURE &amp; RISK FIREWALL TEST</span>
              </div>
              <h1 id="diagnostic-hero-heading" className={styles.heroHeading}>
                Test Your XAU/USD Discipline.
                <span className={styles.headlineVermilion}>Unlock Your Exact Study Track.</span>
              </h1>
              <p className={styles.heroDescription}>
                Run a simulated London-open Gold liquidity sweep and stress-test your lot sizing against Velarion&apos;s 14-point deterministic risk firewall. Get matched directly to the right stage of our free {CURRICULUM_TOTAL_LESSONS}-lesson curriculum.
              </p>
            </div>

            <div className={styles.heroMetaBox} aria-label="Diagnostic highlights">
              <div className={styles.heroMetaRow}>
                <span className={styles.heroMetaNum} style={{ color: 'var(--brand-vermilion)' }}>
                  {CURRICULUM_TOTAL_LESSONS}
                </span>
                <span className={styles.heroMetaLabel}>FREE LESSONS ACROSS 0{CURRICULUM_TOTAL_STAGES} STAGES</span>
              </div>
              <div className={styles.heroMetaRow}>
                <span className={styles.heroMetaNum}>14</span>
                <span className={styles.heroMetaLabel}>DETERMINISTIC RISK FIREWALL GATES</span>
              </div>
              <div className={styles.heroMetaRow}>
                <span className={styles.heroMetaNum} style={{ color: '#00A879' }}>
                  $0
                </span>
                <span className={styles.heroMetaLabel}>DEPOSIT REQUIRED TO STUDY</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <RiskNoticeStrip />

      <Suspense
        fallback={
          <div className="rd-container" style={{ padding: '48px 0', textAlign: 'center', fontSize: '13px', color: 'var(--rd-text-muted)' }}>
            Loading Interactive XAU/USD Diagnostic...
          </div>
        }
      >
        <DiagnosticClient />
      </Suspense>
    </div>
  );
}
