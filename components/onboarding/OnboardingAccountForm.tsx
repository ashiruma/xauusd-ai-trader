'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useActivePartner } from '@/components/providers/PartnerProvider';
import {
  EaLicenseRecord,
  getEaWebRequestWhitelistOrigin,
  getLicenseStatusDisplay,
} from '@/lib/ea-connection';
import { IbTransferModal } from '@/components/connection/ConnectionModals';

interface OnboardingAccountFormProps {
  initialAccountId?: string | null;
  userEmail?: string | null;
  partnerCode?: string;
  partnerLink?: string;
}

export default function OnboardingAccountForm({
  initialAccountId,
  userEmail,
  partnerCode,
  partnerLink,
}: OnboardingAccountFormProps) {
  const partner = useActivePartner();
  const activeCode = partner.code || partnerCode || 'tohstb0d83';
  const activeLink = partner.link || partnerLink || 'https://one.justmarkets.link/a/tohstb0d83';
  const webRequestOrigin = getEaWebRequestWhitelistOrigin();

  const [accountId, setAccountId] = useState(initialAccountId || '');
  const [email, setEmail] = useState(userEmail || '');
  const [telegram, setTelegram] = useState('');
  const [server, setServer] = useState('JustMarkets-Demo3');
  const [environment, setEnvironment] = useState<'DEMO' | 'LIVE'>('DEMO');
  const [loading, setLoading] = useState(false);
  const [license, setLicense] = useState<EaLicenseRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const clean = accountId.trim().replace(/\D/g, '');
    if (!clean || clean.length < 5 || clean.length > 15) {
      setErrorMsg('Please enter a valid 5 to 15 digit JustMarkets MT5 account number.');
      return;
    }

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Please enter your registered email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/ea/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mt5AccountId: clean,
          email: email.trim(),
          telegram: telegram.trim() || undefined,
          server,
          environment,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success && data.license) {
        setLicense(data.license as EaLicenseRecord);
      } else {
        setErrorMsg(data.error || data.message || 'Failed to bind MT5 account. Please verify your account ID.');
      }
    } catch {
      setErrorMsg('Network error connecting to the Velarion license service. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyKey = async () => {
    if (!license?.licenseKey) return;
    try {
      await navigator.clipboard.writeText(license.licenseKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  if (license) {
    const statusMeta = getLicenseStatusDisplay(license.status);
    return (
      <div
        style={{
          background: 'var(--bg-surface-1)',
          border: '1px solid var(--border-accent)',
          borderRadius: '10px',
          padding: '20px',
          marginTop: '18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: '10px',
              fontWeight: 700,
              fontFamily: 'var(--font-code, monospace)',
              color: 'var(--text-gold)',
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
            }}
          >
            RUNTIME LICENSE PROVISIONED
          </span>
          <span
            style={{
              padding: '3px 9px',
              borderRadius: '999px',
              fontSize: '10px',
              fontWeight: 700,
              fontFamily: 'var(--font-code, monospace)',
              background:
                statusMeta.tone === 'active'
                  ? 'var(--accent-green-subtle)'
                  : 'var(--accent-gold-subtle)',
              color: statusMeta.tone === 'active' ? 'var(--accent-green)' : 'var(--text-gold)',
              border: `1px solid ${
                statusMeta.tone === 'active' ? 'var(--accent-green-border)' : 'var(--border-accent)'
              }`,
            }}
          >
            {statusMeta.label}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
            padding: '10px 14px',
            borderRadius: '8px',
            background: 'var(--bg-dark)',
            color: 'var(--bullion-gold-bright)',
          }}
        >
          <code style={{ fontFamily: 'var(--font-code, monospace)', fontSize: '14.5px', fontWeight: 700 }}>
            {license.licenseKey}
          </code>
          <button
            type="button"
            onClick={handleCopyKey}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              border: '1px solid rgba(212, 173, 88, 0.45)',
              background: copiedKey ? 'var(--accent-green)' : 'rgba(212, 173, 88, 0.16)',
              color: '#FFFFFF',
              fontSize: '11.5px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {copiedKey ? 'Copied' : 'Copy Key'}
          </button>
        </div>

        <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
          MT5 #{license.boundAccounts[0]} recorded under code <code>{activeCode}</code>. Whitelist{' '}
          <code>{webRequestOrigin}</code> inside MetaTrader 5 WebRequest settings.
        </p>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <Link
            href="/connect#downloads"
            style={{
              padding: '9px 14px',
              background: 'var(--accent-gold)',
              color: '#0B1511',
              fontWeight: 700,
              fontSize: '12.5px',
              borderRadius: '6px',
              textDecoration: 'none',
            }}
          >
            Download MT5 EA (.ex5) &rarr;
          </Link>
          <Link
            href="/academy"
            style={{
              padding: '9px 14px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-default)',
              color: 'var(--text-primary)',
              fontWeight: 600,
              fontSize: '12.5px',
              borderRadius: '6px',
              textDecoration: 'none',
            }}
          >
            Open Academy &rarr;
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        style={{
          background: 'var(--bg-surface-1)',
          border: '1px solid var(--border-default)',
          borderRadius: '10px',
          padding: '18px',
          marginTop: '18px',
        }}
      >
        {errorMsg && (
          <div
            role="alert"
            style={{
              padding: '10px 12px',
              background: 'var(--accent-red-subtle)',
              border: '1px solid var(--accent-red-border)',
              borderRadius: '6px',
              color: 'var(--accent-red)',
              fontSize: '12.5px',
              marginBottom: '12px',
            }}
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <label
              htmlFor="onboarding-account-id"
              style={{
                display: 'block',
                fontSize: '11px',
                fontFamily: 'var(--font-code, monospace)',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: 'var(--text-secondary)',
                marginBottom: '5px',
              }}
            >
              MT5 Account ID *
            </label>
            <input
              id="onboarding-account-id"
              type="text"
              inputMode="numeric"
              required
              maxLength={15}
              value={accountId}
              onChange={(e) => setAccountId(e.target.value.replace(/\D/g, ''))}
              placeholder="12345678"
              style={{
                width: '100%',
                padding: '10px 12px',
                fontSize: '14px',
                fontFamily: 'var(--font-code, monospace)',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-default)',
                borderRadius: '6px',
                color: 'var(--text-primary)',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div>
            <label
              htmlFor="onboarding-email"
              style={{
                display: 'block',
                fontSize: '11px',
                fontFamily: 'var(--font-code, monospace)',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: 'var(--text-secondary)',
                marginBottom: '5px',
              }}
            >
              Registered Email *
            </label>
            <input
              id="onboarding-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              style={{
                width: '100%',
                padding: '10px 12px',
                fontSize: '13.5px',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-default)',
                borderRadius: '6px',
                color: 'var(--text-primary)',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label
                htmlFor="onboarding-server"
                style={{
                  display: 'block',
                  fontSize: '11px',
                  fontFamily: 'var(--font-code, monospace)',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  color: 'var(--text-secondary)',
                  marginBottom: '5px',
                }}
              >
                Broker Server
              </label>
              <select
                id="onboarding-server"
                value={server}
                onChange={(e) => {
                  setServer(e.target.value);
                  setEnvironment(e.target.value.includes('Demo') ? 'DEMO' : 'LIVE');
                }}
                style={{
                  width: '100%',
                  padding: '9px 10px',
                  fontSize: '12.5px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-default)',
                  borderRadius: '6px',
                  color: 'var(--text-primary)',
                  boxSizing: 'border-box',
                }}
              >
                <option value="JustMarkets-Demo3">JustMarkets-Demo3</option>
                <option value="JustMarkets-Demo">JustMarkets-Demo</option>
                <option value="JustMarkets-Live">JustMarkets-Live</option>
                <option value="JustMarkets-Live2">JustMarkets-Live2</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="onboarding-telegram"
                style={{
                  display: 'block',
                  fontSize: '11px',
                  fontFamily: 'var(--font-code, monospace)',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  color: 'var(--text-secondary)',
                  marginBottom: '5px',
                }}
              >
                Telegram (optional)
              </label>
              <input
                id="onboarding-telegram"
                type="text"
                value={telegram}
                onChange={(e) => setTelegram(e.target.value)}
                placeholder="@username"
                style={{
                  width: '100%',
                  padding: '9px 10px',
                  fontSize: '12.5px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-default)',
                  borderRadius: '6px',
                  color: 'var(--text-primary)',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>

          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: 1.45 }}>
            Non-custodial: Never enter a broker master password. Access is verified via runtime WebRequest license keys.
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              padding: '11px 16px',
              background: 'var(--accent-green)',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '13.5px',
              borderRadius: '6px',
              border: 'none',
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.7 : 1,
            }}
          >
            {loading ? 'Provisioning License...' : 'Verify & Get Runtime License'}
          </button>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingTop: '2px' }}>
            <a
              href={activeLink}
              target="_blank"
              rel="noopener noreferrer sponsored"
              style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-gold)', textDecoration: 'underline', textUnderlineOffset: '3px' }}
            >
              Register JustMarkets ({activeCode}) &rarr;
            </a>
            <button
              type="button"
              onClick={() => setTransferModalOpen(true)}
              style={{
                border: 'none',
                background: 'none',
                padding: 0,
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--text-secondary)',
                textDecoration: 'underline',
                textUnderlineOffset: '3px',
                cursor: 'pointer',
              }}
            >
              Already registered? Transfer IB
            </button>
          </div>
        </form>
      </div>

      <IbTransferModal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        partnerCode={activeCode}
      />
    </>
  );
}
