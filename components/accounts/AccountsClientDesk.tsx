'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useActivePartner } from '@/components/providers/PartnerProvider';
import {
  EaLicenseRecord,
  getLicenseStatusDisplay,
  getTierLabel,
} from '@/lib/ea-connection';
import FourStepConnectionFlow from '@/components/connection/FourStepConnectionFlow';
import EaDownloadSection from '@/components/connection/EaDownloadSection';

interface AccountsClientDeskProps {
  currentAccountId: string;
  isInitiallyLinked: boolean;
  userEmail: string;
  initialEnvironment?: 'DEMO' | 'LIVE';
  initialPartnerCode: string;
  initialPartnerLink: string;
  initialLicense: EaLicenseRecord | null;
}

export default function AccountsClientDesk({
  currentAccountId,
  isInitiallyLinked,
  userEmail,
  initialEnvironment = 'DEMO',
  initialPartnerCode,
  initialPartnerLink,
  initialLicense,
}: AccountsClientDeskProps) {
  const partner = useActivePartner();
  const activeCode = partner.code || initialPartnerCode;
  const activeLink = partner.link || initialPartnerLink;

  const [linkedAccountId, setLinkedAccountId] = useState(
    currentAccountId ? currentAccountId.replace(/\D/g, '') : '',
  );
  const [isLinked, setIsLinked] = useState(isInitiallyLinked);
  const [license, setLicense] = useState<EaLicenseRecord | null>(initialLicense);
  const [copiedKey, setCopiedKey] = useState(false);

  const statusMeta = license ? getLicenseStatusDisplay(license.status) : null;

  const copyLicenseKey = async () => {
    if (!license?.licenseKey) return;
    try {
      await navigator.clipboard.writeText(license.licenseKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      {/* Current Member Connection & License Summary Card */}
      {isLinked && linkedAccountId && (
        <section
          aria-label="Active MT5 Connection Summary"
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-accent)',
            borderTop: '3px solid var(--accent-green)',
            borderRadius: '12px',
            padding: '24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <span
                style={{
                  fontSize: '10.5px',
                  fontFamily: 'var(--font-code, monospace)',
                  color: 'var(--accent-green)',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.1em',
                }}
              >
                LINKED MT5 ACCOUNT
              </span>
              <h2
                style={{
                  fontFamily: 'var(--font-heading)',
                  fontSize: '22px',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  margin: '4px 0 0',
                }}
              >
                JustMarkets MT5 #{linkedAccountId}
              </h2>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '10.5px',
                  fontFamily: 'var(--font-code, monospace)',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: '999px',
                  background: 'var(--bg-surface-2)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-secondary)',
                }}
              >
                ENV: {initialEnvironment}
              </span>
              {statusMeta && (
                <span
                  style={{
                    fontSize: '10.5px',
                    fontFamily: 'var(--font-code, monospace)',
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background:
                      statusMeta.tone === 'active'
                        ? 'var(--accent-green-subtle)'
                        : statusMeta.tone === 'pending'
                        ? 'var(--accent-gold-subtle)'
                        : 'var(--accent-red-subtle)',
                    border: `1px solid ${
                      statusMeta.tone === 'active'
                        ? 'var(--accent-green-border)'
                        : statusMeta.tone === 'pending'
                        ? 'var(--border-accent)'
                        : 'var(--accent-red-border)'
                    }`,
                    color:
                      statusMeta.tone === 'active'
                        ? 'var(--accent-green)'
                        : statusMeta.tone === 'pending'
                        ? 'var(--text-gold)'
                        : 'var(--accent-red)',
                  }}
                >
                  LICENSE: {statusMeta.label}
                </span>
              )}
            </div>
          </div>

          {license && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
                padding: '12px 16px',
                borderRadius: '8px',
                background: 'var(--bg-dark)',
                color: 'var(--bullion-gold-bright)',
                border: '1px solid rgba(212, 173, 88, 0.35)',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '10px',
                    fontFamily: 'var(--font-code, monospace)',
                    color: 'var(--text-on-dark-muted)',
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                  }}
                >
                  {getTierLabel(license.tier)}
                </div>
                <code
                  style={{
                    fontFamily: 'var(--font-code, monospace)',
                    fontSize: '16px',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                  }}
                >
                  {license.licenseKey}
                </code>
              </div>

              <button
                type="button"
                onClick={copyLicenseKey}
                style={{
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: '1px solid rgba(212, 173, 88, 0.45)',
                  background: copiedKey ? 'var(--accent-green)' : 'rgba(212, 173, 88, 0.16)',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {copiedKey ? 'Copied Key' : 'Copy License Key'}
              </button>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              paddingTop: '4px',
            }}
          >
            <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
              Partner Code: <code style={{ fontFamily: 'var(--font-code)', color: 'var(--text-gold)', fontWeight: 700 }}>{activeCode}</code> &middot; Non-custodial (zero broker passwords)
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Link
                href="/academy"
                style={{
                  padding: '7px 14px',
                  borderRadius: '6px',
                  background: 'var(--accent-gold)',
                  color: '#0B1511',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                Continue Forex Academy &rarr;
              </Link>
              <Link
                href="/terminal"
                style={{
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-surface-1)',
                  color: 'var(--text-primary)',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
              >
                Open Terminal
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* 4-Step JustMarkets IB Connection & License Provisioning Flow */}
      <section aria-label="4-Step Connection Flow">
        <FourStepConnectionFlow
          partnerCode={activeCode}
          partnerLink={activeLink}
          initialAccountId={linkedAccountId}
          initialEmail={userEmail}
          initialEnvironment={initialEnvironment}
          initialLicense={license}
          isAuthenticated
          showHeader={!isLinked}
          showUnlinkButton={isLinked}
          onLicenseIssued={(nextLic) => {
            setLicense(nextLic);
            setIsLinked(true);
            if (nextLic.boundAccounts[0]) {
              setLinkedAccountId(nextLic.boundAccounts[0]);
            }
          }}
          onUnlinked={() => {
            setIsLinked(false);
            setLinkedAccountId('');
            setLicense(null);
          }}
        />
      </section>

      {/* EA Binary Download & MetaTrader WebRequest Whitelist Setup */}
      <section
        id="downloads"
        aria-label="EA Downloads and WebRequest Setup"
        style={{
          paddingTop: '12px',
          borderTop: '1px solid var(--border-default)',
        }}
      >
        <div style={{ marginBottom: '20px' }}>
          <span
            style={{
              fontSize: '10.5px',
              fontFamily: 'var(--font-code, monospace)',
              color: 'var(--text-gold)',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.12em',
            }}
          >
            LOCAL MT5 INSTALLATION
          </span>
          <h2
            style={{
              fontFamily: 'var(--font-heading)',
              fontSize: '22px',
              fontWeight: 700,
              color: 'var(--text-primary)',
              margin: '4px 0 4px',
            }}
          >
            Download Velarion EA &amp; Whitelist WebRequest
          </h2>
          <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', margin: 0 }}>
            Install the compiled <code>.ex5</code> binary inside MetaTrader 5, load your preferred <code>.set</code> preset, and authorize the Velarion license endpoint.
          </p>
        </div>

        <EaDownloadSection
          compact
          showSectionWrapper={false}
          defaultLicenseKey={license?.licenseKey || ''}
          defaultAccountId={linkedAccountId}
        />
      </section>
    </div>
  );
}
