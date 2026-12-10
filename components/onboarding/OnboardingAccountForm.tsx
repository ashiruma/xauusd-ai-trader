'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useActivePartner } from '@/components/providers/PartnerProvider';

interface OnboardingAccountFormProps {
  initialAccountId?: string | null;
  userEmail?: string | null;
}

export default function OnboardingAccountForm({
  initialAccountId,
  userEmail,
}: OnboardingAccountFormProps) {
  const partner = useActivePartner();
  const [accountId, setAccountId] = useState(initialAccountId || '');
  const [server, setServer] = useState('JustMarkets-Demo3');
  const [environment, setEnvironment] = useState<'DEMO' | 'LIVE'>('DEMO');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(Boolean(initialAccountId));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const clean = accountId.trim().replace(/\D/g, '');
    if (!clean || clean.length < 5 || clean.length > 12) {
      setErrorMsg('Please enter a valid 5 to 12 digit JustMarkets MT5 account number.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/accounts/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: clean,
          server,
          environment,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setSuccess(true);
        // Refresh or route to academy/terminal
        setTimeout(() => {
          window.location.assign('/academy');
        }, 1200);
      } else {
        setErrorMsg(data.error || data.message || 'Failed to link account. Please verify your account ID.');
      }
    } catch {
      setErrorMsg('Network error connecting to verification bridge. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div
        style={{
          background: 'var(--bg-card, #0f172a)',
          border: '1px solid var(--accent-green, #10b981)',
          borderRadius: '12px',
          padding: '24px',
          marginTop: '20px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            padding: '4px 12px',
            background: 'rgba(212, 175, 55, 0.14)',
            borderRadius: '4px',
            fontSize: '11px',
            fontWeight: 700,
            color: 'var(--accent-gold, #d4af37)',
            letterSpacing: '0.8px',
            textTransform: 'uppercase',
            marginBottom: '12px',
          }}
        >
          MT5 ACCOUNT SUBMITTED &mdash; PENDING VERIFICATION
        </div>
        <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#f8fafc', margin: '0 0 8px' }}>
          JustMarkets MT5 #{accountId} Recorded
        </h3>
        <p style={{ fontSize: '13.5px', color: '#94a3b8', margin: '0 0 20px', lineHeight: 1.5 }}>
          Your MT5 account ID has been submitted for partner attribution review under code <code>{partner.code}</code>. An administrator will verify your broker registration before funded stages unlock.
        </p>

        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link
            href="/terminal"
            style={{
              padding: '10px 20px',
              background: 'var(--accent-gold, #d4af37)',
              color: '#000',
              fontWeight: 700,
              fontSize: '13px',
              borderRadius: '6px',
              textDecoration: 'none',
            }}
          >
            Launch Trading Floor &rarr;
          </Link>
          <Link
            href="/academy"
            style={{
              padding: '10px 20px',
              background: 'transparent',
              border: '1px solid var(--border-default, #334155)',
              color: '#f8fafc',
              fontWeight: 600,
              fontSize: '13px',
              borderRadius: '6px',
              textDecoration: 'none',
            }}
          >
            Access Forex Academy &rarr;
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        background: 'var(--bg-card, #0f172a)',
        border: '1px solid var(--border-default, #334155)',
        borderRadius: '12px',
        padding: '24px',
        marginTop: '20px',
      }}
    >
      <div style={{ marginBottom: '16px' }}>
        <span
          style={{
            fontSize: '11px',
            fontWeight: 700,
            color: 'var(--accent-gold, #d4af37)',
            letterSpacing: '0.8px',
            textTransform: 'uppercase',
            fontFamily: 'monospace',
          }}
        >
          MANDATORY ONBOARDING STEP
        </span>
        <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#f8fafc', margin: '4px 0 6px' }}>
          Connect Your JustMarkets Account
        </h3>
        <p style={{ fontSize: '13.5px', color: '#94a3b8', margin: 0, lineHeight: 1.5 }}>
          Enter your 6-10 digit JustMarkets MT5 account ID to complete attribution verification and unlock live telemetry blotters.
        </p>
      </div>

      {errorMsg && (
        <div
          style={{
            padding: '10px 14px',
            background: 'var(--accent-red-subtle, rgba(239, 68, 68, 0.15))',
            border: '1px solid var(--accent-red, #ef4444)',
            borderRadius: '6px',
            color: 'var(--accent-red, #ef4444)',
            fontSize: '13px',
            marginBottom: '16px',
          }}
        >
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div>
          <label
            htmlFor="onboarding-account-id"
            style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '6px' }}
          >
            JustMarkets MT5 Account ID
          </label>
          <input
            id="onboarding-account-id"
            type="text"
            required
            pattern="[0-9]*"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            placeholder="e.g. 12345678"
            style={{
              width: '100%',
              padding: '10px 14px',
              fontSize: '14px',
              fontFamily: 'monospace',
              background: 'var(--bg-surface-2, #1e293b)',
              border: '1px solid var(--border-default, #334155)',
              borderRadius: '6px',
              color: '#f8fafc',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div>
            <label
              htmlFor="onboarding-server"
              style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '6px' }}
            >
              Broker Server
            </label>
            <select
              id="onboarding-server"
              value={server}
              onChange={(e) => setServer(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                fontSize: '13px',
                background: 'var(--bg-surface-2, #1e293b)',
                border: '1px solid var(--border-default, #334155)',
                borderRadius: '6px',
                color: '#f8fafc',
                boxSizing: 'border-box',
              }}
            >
              <option value="JustMarkets-Demo3">JustMarkets-Demo3 (Default)</option>
              <option value="JustMarkets-Demo">JustMarkets-Demo</option>
              <option value="JustMarkets-Live">JustMarkets-Live</option>
              <option value="JustMarkets-Live2">JustMarkets-Live2</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="onboarding-env"
              style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '6px' }}
            >
              Account Environment
            </label>
            <select
              id="onboarding-env"
              value={environment}
              onChange={(e) => setEnvironment(e.target.value as 'DEMO' | 'LIVE')}
              style={{
                width: '100%',
                padding: '10px 12px',
                fontSize: '13px',
                background: 'var(--bg-surface-2, #1e293b)',
                border: '1px solid var(--border-default, #334155)',
                borderRadius: '6px',
                color: '#f8fafc',
                boxSizing: 'border-box',
              }}
            >
              <option value="DEMO">Demo Account</option>
              <option value="LIVE">Live Capital Account</option>
            </select>
          </div>
        </div>

        <div style={{ fontSize: '12px', color: '#64748b', lineHeight: 1.4 }}>
          Security notice: Velarion strictly adheres to non-custodial least-privilege principles. We never request or store master trading passwords.
        </div>

        <button
          type="submit"
          disabled={loading}
          style={{
            marginTop: '8px',
            padding: '12px 20px',
            background: 'var(--accent-gold, #d4af37)',
            color: '#000',
            fontWeight: 700,
            fontSize: '14px',
            borderRadius: '6px',
            border: 'none',
            cursor: loading ? 'not-allowed' : 'pointer',
            opacity: loading ? 0.7 : 1,
            transition: 'opacity 0.2s',
          }}
        >
          {loading ? 'Verifying & Provisioning...' : 'Link Account & Complete Onboarding'}
        </button>
      </form>
    </div>
  );
}
