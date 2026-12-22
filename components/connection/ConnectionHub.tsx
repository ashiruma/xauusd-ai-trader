'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ConnectionModeDefinition,
  EA_CONNECTION_MODES,
  EaLicenseRecord,
  FREE_ACCESS_STEPS,
} from '@/lib/ea-connection';
import { useActivePartner } from '@/components/providers/PartnerProvider';
import { IbTransferModal } from './ConnectionModals';
import FourStepConnectionFlow from './FourStepConnectionFlow';
import EaDownloadSection from './EaDownloadSection';
import styles from './connection.module.css';

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={styles.tierCheckIcon}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

function ActivityIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </svg>
  );
}

function UserTransferIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="8.5" cy="7" r="4" />
      <polyline points="17 11 19 13 23 9" />
    </svg>
  );
}

function ModeIcon({ modeId }: { modeId: ConnectionModeDefinition['id'] }) {
  if (modeId === 'cloud_managed') {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    );
  }
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

interface FreeConnectionCardsProps {
  actionMode: 'scroll' | 'link';
}

function FreeConnectionCards({ actionMode }: FreeConnectionCardsProps) {
  return (
    <div className={styles.tiersGrid}>
      {EA_CONNECTION_MODES.map((mode) => {
        const isManaged = mode.id === 'cloud_managed';
        const href =
          mode.ctaTarget === 'free_flow'
            ? actionMode === 'scroll'
              ? '#free-access-flow'
              : '/connect#free-access-flow'
            : actionMode === 'scroll'
            ? '#downloads'
            : '/connect#downloads';

        return (
          <article
            key={mode.id}
            className={`${styles.tierCard} ${
              isManaged ? styles.tierCardEmerald : styles.tierCardGold
            }`}
          >
            {mode.badge && (
              <span
                className={styles.floatingBadge}
                style={
                  isManaged
                    ? { background: 'var(--accent-green)', color: '#FFFFFF' }
                    : undefined
                }
              >
                {mode.badge}
              </span>
            )}

            <div
              className={`${styles.tierEyebrow} ${
                isManaged ? styles.tierEyebrowEmerald : styles.tierEyebrowGold
              }`}
            >
              <ModeIcon modeId={mode.id} />
              <span>{mode.eyebrow}</span>
            </div>

            <h3 className={styles.tierTitle}>{mode.title}</h3>

            <div className={styles.tierPriceRow}>
              <span
                className={`${styles.tierPrice} ${
                  isManaged ? styles.tierPriceEmerald : ''
                }`}
              >
                {mode.priceDisplay}
              </span>
              <span className={styles.tierPriceUnit}>ZERO SUBSCRIPTION FEES</span>
            </div>

            <p className={styles.tierSubtitle}>{mode.subtitle}</p>

            {mode.steps && (
              <ol className={styles.tierStepsList}>
                {mode.steps.map((stepText, idx) => (
                  <li key={stepText} className={styles.tierStepItem}>
                    <span className={styles.tierStepNum}>{idx + 1}</span>
                    <span>{stepText}</span>
                  </li>
                ))}
              </ol>
            )}

            {mode.features && (
              <ul className={styles.tierFeatureList}>
                {mode.features.map((feature) => (
                  <li key={feature} className={styles.tierFeatureItem}>
                    <CheckIcon />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            )}

            <div
              className={
                mode.calloutTone === 'emerald'
                  ? styles.tierCalloutEmerald
                  : styles.tierCalloutGold
              }
            >
              {mode.calloutText}
            </div>

            {actionMode === 'scroll' ? (
              <a
                href={href}
                className={`${styles.tierCtaBtn} ${
                  isManaged ? styles.ctaEmerald : styles.ctaGold
                }`}
              >
                <span>{mode.ctaLabel}</span>
                <ArrowRightIcon />
              </a>
            ) : (
              <Link
                href={href}
                className={`${styles.tierCtaBtn} ${
                  isManaged ? styles.ctaEmerald : styles.ctaGold
                }`}
              >
                <span>{mode.ctaLabel}</span>
                <ArrowRightIcon />
              </Link>
            )}
          </article>
        );
      })}
    </div>
  );
}

interface ConnectionHubProps {
  initialPartnerCode: string;
  initialPartnerLink: string;
  initialAccountId?: string;
  initialEmail?: string;
  initialLicense?: EaLicenseRecord | null;
  isAuthenticated?: boolean;
}

export default function ConnectionHub({
  initialPartnerCode,
  initialPartnerLink,
  initialAccountId = '',
  initialEmail = '',
  initialLicense = null,
  isAuthenticated = false,
}: ConnectionHubProps) {
  const partner = useActivePartner();
  const activeCode = partner.code || initialPartnerCode;
  const activeLink = partner.link || initialPartnerLink;

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [issuedLicense, setIssuedLicense] = useState<EaLicenseRecord | null>(initialLicense);
  const [stats, setStats] = useState<{
    issuedToday: number;
    activeLicenses: number;
    activeTerminals: number;
    bridgeOnline: boolean;
  }>({
    issuedToday: 0,
    activeLicenses: 0,
    activeTerminals: 0,
    bridgeOnline: false,
  });

  useEffect(() => {
    fetch('/api/ea/stats', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success) {
          setStats({
            issuedToday: Number(data.issuedToday || 0),
            activeLicenses: Number(data.activeLicenses || 0),
            activeTerminals: Number(data.activeTerminals || 0),
            bridgeOnline: Boolean(data.bridgeOnline),
          });
        }
      })
      .catch(() => {
        // Non-fatal stats fetch
      });
  }, []);

  return (
    <div className={styles.wrapper}>
      {/* Live License & Terminal Activity Bar */}
      <div className={styles.activityBar}>
        <div className={styles.activityInner}>
          <span className={styles.activityBadge}>
            <ActivityIcon />
            <span>100% FREE IB ACCESS · LIVE TELEMETRY</span>
          </span>

          <div className={styles.activityMetrics}>
            <div className={styles.activityMetric}>
              <span className={styles.activityMetricValue}>{stats.issuedToday}</span>
              <span className={styles.activityMetricLabel}>ACCOUNTS LINKED TODAY</span>
            </div>
            <div className={styles.activityMetric}>
              <span className={styles.activityMetricValue}>{stats.activeLicenses}</span>
              <span className={styles.activityMetricLabel}>ACTIVE FREE CONNECTIONS</span>
            </div>
            <div className={styles.activityMetric}>
              <span className={styles.activityMetricValue}>MT5</span>
              <span className={styles.activityMetricLabel}>
                {stats.bridgeOnline ? 'MANAGED ENGINE & BRIDGE ONLINE' : 'FREE IB VERIFICATION ONLINE'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* #pricing — 100% Free Access & Connection Modes */}
      <section id="pricing" className={styles.section} aria-labelledby="connect-pricing-heading">
        <div className={styles.container}>
          <div className={styles.headerCentered}>
            <span className={styles.eyebrow}>100% FREE · JUSTMARKETS PARTNER ACCESS</span>
            <h1 id="connect-pricing-heading" className={styles.sectionTitle}>
              Connect to Velarion <span className={styles.titleAccentGold}>For Free</span>
            </h1>
            <p className={styles.sectionSubtitle}>
              Zero platform fees and zero subscriptions. Let the Velarion system decide for you with no downloads required, or download the compiled MT5 EA directly if you prefer self-hosting.
            </p>
          </div>

          <FreeConnectionCards actionMode="scroll" />
        </div>
      </section>

      {/* Quick 2x2 Summary Strip ("How to Get Free Access") */}
      <section className={styles.sectionAlt} aria-labelledby="free-summary-heading">
        <div className={styles.container}>
          <div className={styles.headerCentered}>
            <span className={styles.eyebrow}>FREE ACCESS OVERVIEW</span>
            <h2 id="free-summary-heading" className={styles.sectionTitle}>
              How to Get <span className={styles.titleAccentGold}>Free Access</span>
            </h2>
            <p className={styles.sectionSubtitle}>
              Four transparent steps to connect your JustMarkets MT5 account with zero subscription fees.
            </p>
          </div>

          <div className={styles.summaryStepsGrid}>
            {FREE_ACCESS_STEPS.map((step) => (
              <div key={step.num} className={styles.summaryStepCard}>
                <span className={styles.summaryStepCircle}>{step.num}</span>
                <span className={styles.summaryStepTitle}>{step.title}</span>
              </div>
            ))}
          </div>

          <div className={styles.summaryActions}>
            <a href="#free-access-flow" className={`${styles.btnInline} ${styles.ctaEmerald}`}>
              <span>Start Free Access</span>
              <ArrowRightIcon />
            </a>
            <button
              type="button"
              onClick={() => setTransferModalOpen(true)}
              className={`${styles.btnInline} ${styles.ctaOutline}`}
            >
              <UserTransferIcon />
              <span>Already Registered? Not Under Our Link</span>
            </button>
          </div>
        </div>
      </section>

      {/* Full 4-Step Vertical IB Connection Flow */}
      <section id="free-access-flow" className={styles.section} aria-label="4-Step Free Access Connection Flow">
        <div className={styles.container}>
          <FourStepConnectionFlow
            partnerCode={activeCode}
            partnerLink={activeLink}
            initialAccountId={initialAccountId}
            initialEmail={initialEmail}
            initialLicense={issuedLicense}
            isAuthenticated={isAuthenticated}
            onLicenseIssued={(lic) => setIssuedLicense(lic)}
          />
        </div>
      </section>

      {/* Optional EA Downloads & MetaTrader WebRequest Whitelist Setup */}
      <EaDownloadSection
        defaultLicenseKey={issuedLicense?.licenseKey || ''}
        defaultAccountId={issuedLicense?.boundAccounts?.[0] || initialAccountId}
      />

      <IbTransferModal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        partnerCode={activeCode}
      />
    </div>
  );
}

/**
 * Compact public homepage section displaying the 100% Free Managed vs Optional EA Download cards
 * and the 2x2 Free Access summary with direct deep links to /connect.
 */
export function HomepageConnectionSection({
  partnerCode,
}: {
  partnerCode: string;
}) {
  const partner = useActivePartner();
  const activeCode = partner.code || partnerCode;
  const [transferModalOpen, setTransferModalOpen] = useState(false);

  return (
    <section id="pricing" className={styles.section} aria-labelledby="home-connect-title">
      <div className={styles.container}>
        <div className={styles.headerCentered}>
          <span className={styles.eyebrow}>06B / 100% FREE MT5 CONNECTION</span>
          <h2 id="home-connect-title" className={styles.sectionTitle}>
            Connect to Velarion <span className={styles.titleAccentGold}>For Free</span>
          </h2>
          <p className={styles.sectionSubtitle}>
            No subscriptions or hidden fees. Connect through our JustMarkets IB partnership so the system decides for you with zero downloads — or grab the optional `.ex5` build for your own MT5 terminal.
          </p>
        </div>

        <FreeConnectionCards actionMode="link" />

        <div style={{ marginTop: '44px' }}>
          <div className={styles.headerCentered} style={{ marginBottom: '24px' }}>
            <span className={styles.eyebrow}>FREE IB PATHWAY</span>
            <h3 className={styles.sectionTitle} style={{ fontSize: '26px' }}>
              How to Get <span className={styles.titleAccentGold}>Free Access</span>
            </h3>
          </div>

          <div className={styles.summaryStepsGrid}>
            {FREE_ACCESS_STEPS.map((step) => (
              <div key={step.num} className={styles.summaryStepCard}>
                <span className={styles.summaryStepCircle}>{step.num}</span>
                <span className={styles.summaryStepTitle}>{step.title}</span>
              </div>
            ))}
          </div>

          <div className={styles.summaryActions}>
            <Link href="/connect#free-access-flow" className={`${styles.btnInline} ${styles.ctaEmerald}`}>
              <span>Free Access</span>
              <ArrowRightIcon />
            </Link>
            <button
              type="button"
              onClick={() => setTransferModalOpen(true)}
              className={`${styles.btnInline} ${styles.ctaOutline}`}
            >
              <UserTransferIcon />
              <span>Already Registered? Not Under Our Link</span>
            </button>
          </div>
        </div>
      </div>

      <IbTransferModal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        partnerCode={activeCode}
      />
    </section>
  );
}
