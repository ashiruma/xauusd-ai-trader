'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  EaLicenseRecord,
  FREE_ACCESS_STEPS,
  getEaWebRequestWhitelistOrigin,
  getLicenseStatusDisplay,
  getTierLabel,
} from '@/lib/ea-connection';
import { IbTransferModal } from './ConnectionModals';
import { trackMetaEvent } from '@/lib/meta-pixel';
import styles from './connection.module.css';

function CopyIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function ExternalLinkIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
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

function ArrowDownIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="12" y1="5" x2="12" y2="19" />
      <polyline points="19 12 12 19 5 12" />
    </svg>
  );
}

interface FourStepConnectionFlowProps {
  partnerCode: string;
  partnerLink: string;
  initialAccountId?: string;
  initialEmail?: string;
  initialEnvironment?: 'DEMO' | 'LIVE';
  initialLicense?: EaLicenseRecord | null;
  isAuthenticated?: boolean;
  showHeader?: boolean;
  showUnlinkButton?: boolean;
  onLicenseIssued?: (license: EaLicenseRecord) => void;
  onUnlinked?: () => void;
}

export default function FourStepConnectionFlow({
  partnerCode,
  partnerLink,
  initialAccountId = '',
  initialEmail = '',
  initialEnvironment = 'DEMO',
  initialLicense = null,
  isAuthenticated = false,
  showHeader = true,
  showUnlinkButton = false,
  onLicenseIssued,
  onUnlinked,
}: FourStepConnectionFlowProps) {
  const [accountId, setAccountId] = useState(initialAccountId ? initialAccountId.replace(/\D/g, '') : '');
  const [email, setEmail] = useState(initialEmail || '');
  const [telegram, setTelegram] = useState(initialLicense?.telegramHandle || '');
  const [environment, setEnvironment] = useState<'DEMO' | 'LIVE'>(initialEnvironment);
  const [server, setServer] = useState(initialEnvironment === 'LIVE' ? 'JustMarkets-Live' : 'JustMarkets-Demo3');

  const [license, setLicense] = useState<EaLicenseRecord | null>(initialLicense);
  const [submitting, setSubmitting] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const webRequestOrigin = getEaWebRequestWhitelistOrigin();

  const copyValue = async (field: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const canSubmit = accountId.trim().length >= 5 && email.trim().includes('@') && !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanId = accountId.trim().replace(/\D/g, '');
    if (!/^\d{5,15}$/.test(cleanId)) {
      setErrorMsg('Please enter a valid 5 to 15 digit JustMarkets MT5 Account ID.');
      return;
    }

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Please enter the email address registered with your JustMarkets profile.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/ea/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mt5AccountId: cleanId,
          email: email.trim(),
          telegram: telegram.trim() || undefined,
          environment,
          server,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.license) {
        trackMetaEvent('Lead', {
          content_name: 'MT5 Free IB Connection',
          content_category: environment,
        });
        setLicense(data.license as EaLicenseRecord);
        setSuccessMsg(data.message || `MT5 #${cleanId} recorded and license provisioned.`);
        onLicenseIssued?.(data.license as EaLicenseRecord);
      } else {
        setErrorMsg(data.error || data.message || 'Unable to verify and issue license key.');
      }
    } catch {
      setErrorMsg('Network error submitting your MT5 Account ID. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlink = async () => {
    if (!confirm('Disconnect this MT5 account from your profile? Active telemetry and automation will pause immediately.')) {
      return;
    }
    setUnlinking(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/accounts/unlink', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        setAccountId('');
        setLicense(null);
        setSuccessMsg('MT5 account disconnected from your Velarion profile.');
        onUnlinked?.();
      } else {
        setErrorMsg(data.error || data.message || 'Failed to disconnect account.');
      }
    } catch {
      setErrorMsg('Network error disconnecting account.');
    } finally {
      setUnlinking(false);
    }
  };

  const statusMeta = license ? getLicenseStatusDisplay(license.status) : null;

  return (
    <>
      {showHeader && (
        <div className={styles.headerCentered}>
          <span className={styles.eyebrowPill}>
            <span>FREE IB ACCESS</span>
          </span>
          <h2 className={styles.sectionTitle}>
            How to Get <span className={styles.titleAccentGold}>Free Access</span>
          </h2>
          <p className={styles.sectionSubtitle}>
            Follow these four steps to connect your JustMarkets MT5 account and receive your Velarion runtime license key.
          </p>

          <div className={styles.stepperRow} style={{ marginTop: '24px' }}>
            {FREE_ACCESS_STEPS.map((step, idx) => (
              <React.Fragment key={step.num}>
                <span className={`${styles.stepperItem} ${idx === 3 ? styles.stepperItemActive : ''}`}>
                  <span className={`${styles.stepperNum} ${idx === 3 ? styles.stepperNumActive : ''}`}>
                    {idx + 1}
                  </span>
                  <span>{step.shortLabel}</span>
                </span>
                {idx < FREE_ACCESS_STEPS.length - 1 && (
                  <span aria-hidden="true" style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
                    &gt;
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>

          <div className={styles.skipLinkRow}>
            <a href="#free-access-form" className={styles.skipLink}>
              <span>Already done steps 1 to 3? Skip to the form</span>
              <ArrowDownIcon />
            </a>
          </div>
        </div>
      )}

      <div className={styles.flowStack}>
        {/* STEP 01: Register via Partner Link */}
        <article className={styles.flowCard}>
          <div className={styles.flowRail}>
            <span className={styles.flowBadge}>01</span>
            <span className={styles.flowLine} aria-hidden="true" />
          </div>
          <div className={styles.flowBody}>
            <h3>Register via Partner Link</h3>
            <p className={styles.flowDesc}>
              Register a new JustMarkets profile through our active official partner link so your account qualifies for 100% subsidized Free Access.
            </p>

            <div className={styles.flowSubPanel}>
              <span className={styles.flowSubLabel}>OFFICIAL BROKER PARTNER: JUSTMARKETS</span>
              <div className={styles.partnerCodeRow}>
                <div>
                  <span className={styles.licenseMetaLabel}>ACTIVE IB PARTNER CODE</span>
                  <code className={styles.monoCode}>{partnerCode}</code>
                </div>
                <button
                  type="button"
                  onClick={() => copyValue('partnerCode', partnerCode)}
                  className={`${styles.copyBtn} ${copiedField === 'partnerCode' ? styles.copyBtnCopied : ''}`}
                >
                  {copiedField === 'partnerCode' ? <CheckIcon /> : <CopyIcon />}
                  <span>{copiedField === 'partnerCode' ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <a
                  href={partnerLink}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  className={`${styles.btnInline} ${styles.ctaGold}`}
                  style={{ flex: '1 1 220px' }}
                >
                  <span>Register JustMarkets Account</span>
                  <ExternalLinkIcon />
                </a>
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(true)}
                  className={`${styles.btnInline} ${styles.ctaOutline}`}
                  style={{ flex: '1 1 240px' }}
                >
                  <UserTransferIcon />
                  <span>Already Registered? Transfer IB</span>
                </button>
              </div>
            </div>
          </div>
        </article>

        {/* STEP 02: Complete Verification (KYC) */}
        <article className={styles.flowCard}>
          <div className={styles.flowRail}>
            <span className={styles.flowBadge}>02</span>
            <span className={styles.flowLine} aria-hidden="true" />
          </div>
          <div className={styles.flowBody}>
            <h3>Complete Verification (KYC)</h3>
            <p className={styles.flowDesc} style={{ marginBottom: 0 }}>
              Complete standard identity and address verification directly inside your JustMarkets client portal. Velarion never collects your identity documents or holds client funds.
            </p>
          </div>
        </article>

        {/* STEP 03: Open MT5 Trading Account */}
        <article className={styles.flowCard}>
          <div className={styles.flowRail}>
            <span className={styles.flowBadge}>03</span>
            <span className={styles.flowLine} aria-hidden="true" />
          </div>
          <div className={styles.flowBody}>
            <h3>Open MT5 Trading Account</h3>
            <p className={styles.flowDesc}>
              Create a new MetaTrader 5 account inside JustMarkets. You can start on Demo first or open a live Standard Cent / Standard account.
            </p>

            <div className={styles.flowSubPanel}>
              <span className={styles.flowSubLabel}>RECOMMENDED ACCOUNT SETUP</span>
              <div className={styles.recommendedGrid}>
                <span style={{ color: 'var(--text-secondary)' }}>Platform</span>
                <strong style={{ color: 'var(--text-primary)' }}>MetaTrader 5 (MT5)</strong>
              </div>
              <div className={styles.recommendedGrid}>
                <span style={{ color: 'var(--text-secondary)' }}>Account Type ($10 - $500)</span>
                <strong style={{ color: 'var(--text-primary)' }}>Standard Cent Account (1 USD = 100 USC)</strong>
              </div>
              <div className={styles.recommendedGrid}>
                <span style={{ color: 'var(--text-secondary)' }}>Account Type ($500+)</span>
                <strong style={{ color: 'var(--text-primary)' }}>Standard / Raw Spread MT5</strong>
              </div>
            </div>
          </div>
        </article>

        {/* STEP 04: Get Your Free Access (#free-access-form) */}
        <article id="free-access-form" className={`${styles.flowCard} ${styles.flowCardHighlighted}`}>
          <div className={styles.flowRail}>
            <span className={styles.flowBadge}>04</span>
          </div>
          <div className={styles.flowBody}>
            <h3>Get Your Free Access &amp; Runtime License Key</h3>
            <p className={styles.flowDesc}>
              {isAuthenticated ? (
                <>
                  Enter your JustMarkets MT5 Account ID and registered email below. We record your IB attribution under code{' '}
                  <code className={styles.monoCode} style={{ fontSize: '12.5px' }}>{partnerCode}</code> and provision your runtime license key.
                </>
              ) : (
                <>
                  Sign in or create a free Velarion member account to bind your JustMarkets MT5 Account ID under code{' '}
                  <code className={styles.monoCode} style={{ fontSize: '12.5px' }}>{partnerCode}</code> and receive your personal runtime license key.
                </>
              )}
            </p>

            {errorMsg && (
              <div role="alert" className={`${styles.alertBox} ${styles.alertError}`} style={{ marginBottom: '14px' }}>
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div role="status" className={`${styles.alertBox} ${styles.alertSuccess}`} style={{ marginBottom: '14px' }}>
                {successMsg}
              </div>
            )}

            {!isAuthenticated ? (
              <div className={styles.flowSubPanel}>
                <span className={styles.flowSubLabel}>MEMBER ACCOUNT REQUIRED</span>
                <p className={styles.flowDesc} style={{ marginBottom: 0 }}>
                  Runtime license keys are bound strictly to your authenticated Velarion profile to protect your MT5 Account ID and key ownership.
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                  <Link
                    href="/login?mode=signup&redirect=/connect"
                    className={`${styles.btnInline} ${styles.ctaEmerald}`}
                    style={{ flex: '1 1 220px' }}
                  >
                    Create Free Member Account
                  </Link>
                  <Link
                    href="/login?redirect=/connect"
                    className={`${styles.btnInline} ${styles.ctaOutline}`}
                    style={{ flex: '1 1 200px' }}
                  >
                    Sign In to Existing Account
                  </Link>
                </div>

                <div className={styles.securityNote}>
                  <ShieldIcon />
                  <span>
                    Non-custodial guarantee: Never enter a broker master password, PIN, or trading password. Velarion authorizes your EA locally via your numeric MT5 Account ID and online WebRequest license key.
                  </span>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className={styles.formGrid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="velarion-mt5-account-id" className={styles.fieldLabel}>
                    MT5 Account ID *
                  </label>
                  <input
                    id="velarion-mt5-account-id"
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={15}
                    placeholder="12345678"
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value.replace(/\D/g, ''))}
                    className={`${styles.textInput} ${styles.monoInput}`}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="velarion-registered-email" className={styles.fieldLabel}>
                    Registered Email *
                  </label>
                  <input
                    id="velarion-registered-email"
                    type="email"
                    required
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={styles.textInput}
                  />
                </div>

                <div className={styles.formRow2}>
                  <div className={styles.fieldGroup}>
                    <label htmlFor="velarion-ea-env" className={styles.fieldLabel}>
                      Account Environment
                    </label>
                    <select
                      id="velarion-ea-env"
                      value={environment}
                      onChange={(e) => {
                        const nextEnv = e.target.value as 'DEMO' | 'LIVE';
                        setEnvironment(nextEnv);
                        if (nextEnv === 'DEMO') setServer('JustMarkets-Demo3');
                        if (nextEnv === 'LIVE' && server.includes('Demo')) setServer('JustMarkets-Live');
                      }}
                      className={styles.selectInput}
                    >
                      <option value="DEMO">Demo (Strategy Validation)</option>
                      <option value="LIVE">Live (Standard Cent / Standard)</option>
                    </select>
                  </div>

                  <div className={styles.fieldGroup}>
                    <label htmlFor="velarion-ea-server" className={styles.fieldLabel}>
                      Broker Server
                    </label>
                    <select
                      id="velarion-ea-server"
                      value={server}
                      onChange={(e) => {
                        const val = e.target.value;
                        setServer(val);
                        setEnvironment(val.includes('Demo') ? 'DEMO' : 'LIVE');
                      }}
                      className={styles.selectInput}
                    >
                      <option value="JustMarkets-Demo3">JustMarkets-Demo3</option>
                      <option value="JustMarkets-Demo">JustMarkets-Demo</option>
                      <option value="JustMarkets-Live">JustMarkets-Live</option>
                      <option value="JustMarkets-Live2">JustMarkets-Live2</option>
                    </select>
                  </div>
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="velarion-telegram" className={styles.fieldLabel}>
                    Telegram
                    <span className={styles.fieldOptional}>(optional)</span>
                  </label>
                  <input
                    id="velarion-telegram"
                    type="text"
                    placeholder="@username"
                    value={telegram}
                    onChange={(e) => setTelegram(e.target.value)}
                    className={styles.textInput}
                  />
                </div>

                <div className={styles.securityNote}>
                  <ShieldIcon />
                  <span>
                    Non-custodial guarantee: Never enter a broker master password, PIN, or trading password. Velarion authorizes your EA locally via your numeric MT5 Account ID and online WebRequest license key.
                  </span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className={`${styles.tierCtaBtn} ${styles.ctaEmerald}`}
                    style={{
                      flex: '1 1 220px',
                      opacity: canSubmit ? 1 : 0.55,
                      cursor: canSubmit ? 'pointer' : 'not-allowed',
                    }}
                  >
                    <span>
                      {submitting
                        ? 'Provisioning License...'
                        : license
                        ? 'Update Bound MT5 Account'
                        : 'Verify & Get Access'}
                    </span>
                  </button>

                  {showUnlinkButton && (license || initialAccountId) && (
                    <button
                      type="button"
                      disabled={unlinking}
                      onClick={handleUnlink}
                      className={`${styles.btnInline} ${styles.ctaOutline}`}
                      style={{
                        color: 'var(--accent-red)',
                        borderColor: 'var(--accent-red-border)',
                      }}
                    >
                      {unlinking ? 'Disconnecting...' : 'Disconnect Account'}
                    </button>
                  )}
                </div>
              </form>
            )}

            {/* Issued / Active License Key Card */}
            {license && statusMeta && (
              <div className={styles.licenseCard} role="region" aria-label="Provisioned Runtime License">
                <div className={styles.licenseHeader}>
                  <div>
                    <span className={styles.flowSubLabel}>YOUR RUNTIME LICENSE KEY</span>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
                      {getTierLabel(license.tier)}
                    </div>
                  </div>
                  <span
                    className={`${styles.statusPill} ${
                      statusMeta.tone === 'active'
                        ? styles.statusActive
                        : statusMeta.tone === 'pending'
                        ? styles.statusPending
                        : styles.statusDanger
                    }`}
                  >
                    {statusMeta.label}
                  </span>
                </div>

                <div className={styles.licenseKeyBox}>
                  <code className={styles.licenseKeyText}>{license.licenseKey}</code>
                  <button
                    type="button"
                    onClick={() => copyValue('licenseKey', license.licenseKey)}
                    className={`${styles.copyBtn} ${copiedField === 'licenseKey' ? styles.copyBtnCopied : ''}`}
                  >
                    {copiedField === 'licenseKey' ? <CheckIcon /> : <CopyIcon />}
                    <span>{copiedField === 'licenseKey' ? 'Copied' : 'Copy Key'}</span>
                  </button>
                </div>

                <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                  {statusMeta.description}
                </p>

                <div className={styles.licenseMetaGrid}>
                  <div>
                    <span className={styles.licenseMetaLabel}>Bound MT5 Account(s)</span>
                    <span className={`${styles.licenseMetaVal} ${styles.monoCode}`} style={{ fontSize: '13px' }}>
                      {license.boundAccounts.length > 0 ? license.boundAccounts.join(', ') : 'Unbound'}
                    </span>
                  </div>
                  <div>
                    <span className={styles.licenseMetaLabel}>Account Slots</span>
                    <span className={styles.licenseMetaVal}>
                      {license.boundAccounts.length} / {license.maxAccounts >= 9999 ? 'Unlimited' : license.maxAccounts}
                    </span>
                  </div>
                  <div>
                    <span className={styles.licenseMetaLabel}>Broker &amp; IB Code</span>
                    <span className={styles.licenseMetaVal}>
                      {license.broker} ({license.partnerCode || partnerCode})
                    </span>
                  </div>
                  <div>
                    <span className={styles.licenseMetaLabel}>WebRequest Origin</span>
                    <span className={`${styles.licenseMetaVal} ${styles.monoCode}`} style={{ fontSize: '12px' }}>
                      {webRequestOrigin}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', paddingTop: '4px' }}>
                  <a href="#downloads" className={`${styles.btnInline} ${styles.ctaGold}`} style={{ fontSize: '12.5px', padding: '8px 16px' }}>
                    Download MT5 EA (.ex5)
                  </a>
                  {isAuthenticated ? (
                    <>
                      <Link href="/academy" className={`${styles.btnInline} ${styles.ctaOutline}`} style={{ fontSize: '12.5px', padding: '8px 16px' }}>
                        Open Forex Academy
                      </Link>
                      <Link href="/terminal" className={`${styles.btnInline} ${styles.ctaOutline}`} style={{ fontSize: '12.5px', padding: '8px 16px' }}>
                        Live Terminal
                      </Link>
                    </>
                  ) : (
                    <Link href="/login?mode=signup" className={`${styles.btnInline} ${styles.ctaOutline}`} style={{ fontSize: '12.5px', padding: '8px 16px' }}>
                      Create Member Workspace
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        </article>
      </div>

      <IbTransferModal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        partnerCode={partnerCode}
      />
    </>
  );
}
