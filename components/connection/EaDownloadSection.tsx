'use client';

import React, { useState } from 'react';
import {
  EA_DOWNLOAD_ARTIFACTS,
  EA_PRESET_ARTIFACTS,
  getEaVerifyEndpointUrl,
  getEaWebRequestWhitelistOrigin,
} from '@/lib/ea-connection';
import styles from './connection.module.css';

function DownloadIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function KeyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
    </svg>
  );
}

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

function SlidersIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="4" y1="21" x2="4" y2="14" />
      <line x1="4" y1="10" x2="4" y2="3" />
      <line x1="12" y1="21" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12" y2="3" />
      <line x1="20" y1="21" x2="20" y2="16" />
      <line x1="20" y1="12" x2="20" y2="3" />
      <line x1="1" y1="14" x2="7" y2="14" />
      <line x1="9" y1="8" x2="15" y2="8" />
      <line x1="17" y1="16" x2="23" y2="16" />
    </svg>
  );
}

interface EaDownloadSectionProps {
  compact?: boolean;
  defaultLicenseKey?: string;
  defaultAccountId?: string;
  showSectionWrapper?: boolean;
}

export default function EaDownloadSection({
  compact = false,
  defaultLicenseKey = '',
  defaultAccountId = '',
  showSectionWrapper = true,
}: EaDownloadSectionProps) {
  const whitelistOrigin = getEaWebRequestWhitelistOrigin();
  const verifyEndpoint = getEaVerifyEndpointUrl();
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [testKey, setTestKey] = useState(defaultLicenseKey);
  const [testAccount, setTestAccount] = useState(defaultAccountId);
  const [testing, setTesting] = useState(false);
  const [testOutput, setTestOutput] = useState<{ ok: boolean; text: string } | null>(null);

  const handleCopyWhitelist = async () => {
    try {
      await navigator.clipboard.writeText(whitelistOrigin);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleVerifyTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestOutput(null);
    if (!testKey.trim() || !testAccount.trim()) {
      setTestOutput({ ok: false, text: 'Enter both a license key (VLR-XXXX-XXXX-XXXX) and MT5 Account ID to test.' });
      return;
    }
    setTesting(true);
    try {
      const res = await fetch('/api/ea/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          license_key: testKey.trim(),
          account_id: testAccount.trim(),
          broker: 'JustMarkets',
          version: '1.00',
        }),
      });
      const data = await res.json();
      setTestOutput({
        ok: Boolean(data.valid),
        text: `${data.code || 'RESPONSE'}: ${data.message || 'Verification completed.'}`,
      });
    } catch {
      setTestOutput({ ok: false, text: 'Unable to reach /api/ea/verify right now.' });
    } finally {
      setTesting(false);
    }
  };

  const inner = (
    <div className={showSectionWrapper ? styles.container : undefined}>
      {!compact && (
        <div className={styles.headerCentered}>
          <span className={styles.eyebrowPill}>
            <DownloadIcon />
            <span>OPTIONAL DIRECT DOWNLOAD</span>
          </span>
          <h2 className={styles.sectionTitle}>Download Velarion Gold EA (Free)</h2>
          <p className={styles.sectionSubtitle}>
            Downloading is not required when using the Managed Connection above. If you prefer running the EA directly inside your own MetaTrader 5 terminal, download the compiled <code>.ex5</code> file into your <strong>MQL5/Experts</strong> folder.
          </p>
        </div>
      )}

      {/* Compiled EA Download Grid */}
      <div className={styles.downloadGrid}>
        {EA_DOWNLOAD_ARTIFACTS.map((artifact) => (
          <article key={artifact.id} className={styles.downloadCard}>
            <div className={styles.downloadTop}>
              <div className={styles.downloadTitleGroup}>
                <span className={styles.downloadIconCircle} aria-hidden="true">
                  <DownloadIcon />
                </span>
                <div>
                  <h3 className={styles.downloadTitle}>{artifact.title}</h3>
                  <div className={styles.downloadSubtitle}>{artifact.subtitle}</div>
                  <div className={styles.downloadFilename}>{artifact.filename}</div>
                </div>
              </div>
              <span
                className={`${styles.statusPill} ${
                  artifact.available ? styles.statusActive : styles.statusPending
                }`}
              >
                {artifact.badge}
              </span>
            </div>

            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>
              {artifact.description}
            </p>

            <div className={styles.runtimePill}>
              <KeyIcon />
              <span>100% Free &middot; Attach to XAUUSD M1 chart in Strategy Tester or Demo first</span>
            </div>

            {artifact.available ? (
              <a
                href={`/api/ea/download?artifact=${encodeURIComponent(artifact.id)}`}
                download={artifact.filename}
                className={`${styles.tierCtaBtn} ${styles.ctaGold}`}
              >
                <DownloadIcon />
                <span>Download Free {artifact.platform} Build ({artifact.version})</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                className={`${styles.tierCtaBtn} ${styles.ctaOutline}`}
                style={{ opacity: 0.58, cursor: 'not-allowed' }}
              >
                <span>Coming Soon</span>
              </button>
            )}
          </article>
        ))}
      </div>

      <p className={styles.vpsHint}>
        Optional self-hosted tip: If running locally, use a low-latency VPS near your JustMarkets trade server (&lt; 10 ms ideal; avoid latency above 100 ms).
      </p>

      {/* Preset .set Files Banner */}
      <div className={styles.presetBanner}>
        <div className={styles.downloadTitleGroup}>
          <span className={styles.downloadIconCircle} aria-hidden="true">
            <SlidersIcon />
          </span>
          <div>
            <h3 className={styles.downloadTitle} style={{ fontSize: '16px' }}>
              Free calibrated preset .set files
            </h3>
            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: '2px 0 0' }}>
              Ready-made XAUUSD M1 parameter files tuned for JustMarkets Standard Cent ($10-$500) and Standard accounts.
            </p>
          </div>
        </div>

        <div className={styles.presetButtons}>
          {EA_PRESET_ARTIFACTS.map((preset) => (
            <a
              key={preset.id}
              href={`/api/ea/download?artifact=${encodeURIComponent(preset.id)}`}
              download={preset.filename}
              className={styles.copyBtn}
              style={{ textDecoration: 'none', padding: '8px 14px' }}
            >
              <DownloadIcon />
              <span>{preset.id.includes('cent') ? 'Cent Preset (.set)' : 'Standard Preset (.set)'}</span>
            </a>
          ))}
        </div>
      </div>

      {/* Setup Note: WebRequest Whitelist Box */}
      <div className={styles.setupNoteCard}>
        <h3 className={styles.setupNoteTitle}>Optional WebRequest Setup (for online license &amp; server telemetry)</h3>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.55 }}>
          When using WebRequest-enabled builds, add this origin to your MetaTrader allowlist once per terminal. Broker master passwords are never required:
        </p>

        <div className={styles.whitelistBox}>
          <code className={styles.whitelistUrl}>{whitelistOrigin}</code>
          <button
            type="button"
            onClick={handleCopyWhitelist}
            className={`${styles.copyBtn} ${copiedUrl ? styles.copyBtnCopied : ''}`}
          >
            {copiedUrl ? <CheckIcon /> : <CopyIcon />}
            <span>{copiedUrl ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <p className={styles.setupPath}>
          MT5 -&gt; Tools -&gt; Options -&gt; Expert Advisors -&gt; tick &quot;Allow WebRequest for listed URL&quot; -&gt; add <strong>{whitelistOrigin}</strong> -&gt; OK.
        </p>
        <p className={styles.setupPath} style={{ fontSize: '11.5px' }}>
          Runtime endpoint: <code>{verifyEndpoint}</code>
        </p>

        {/* Live WebRequest Endpoint Self-Test */}
        <form onSubmit={handleVerifyTest} className={styles.verifyTesterBox}>
          <span className={styles.flowSubLabel}>Test Runtime License Verification</span>
          <div className={styles.verifyTesterRow}>
            <input
              type="text"
              value={testKey}
              onChange={(e) => setTestKey(e.target.value.toUpperCase())}
              placeholder="VLR-XXXX-XXXX-XXXX"
              aria-label="License key to verify"
              className={`${styles.textInput} ${styles.monoInput}`}
            />
            <input
              type="text"
              inputMode="numeric"
              value={testAccount}
              onChange={(e) => setTestAccount(e.target.value.replace(/\D/g, ''))}
              placeholder="MT5 Account ID"
              aria-label="MT5 Account ID to verify"
              className={`${styles.textInput} ${styles.monoInput}`}
            />
            <button
              type="submit"
              disabled={testing}
              className={`${styles.btnInline} ${styles.ctaOutline}`}
            >
              {testing ? 'Checking...' : 'Test Verification'}
            </button>
          </div>

          {testOutput && (
            <div
              role="status"
              className={`${styles.alertBox} ${testOutput.ok ? styles.alertSuccess : styles.alertError}`}
            >
              {testOutput.text}
            </div>
          )}
        </form>
      </div>
    </div>
  );

  if (!showSectionWrapper) return inner;

  return (
    <section id="downloads" className={styles.sectionAlt} aria-label="Download Velarion EA">
      {inner}
    </section>
  );
}
