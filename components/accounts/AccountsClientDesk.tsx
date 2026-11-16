'use client';

import React, { useState } from 'react';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';

interface AccountsClientDeskProps {
  currentAccountId: string;
  isInitiallyLinked: boolean;
  isOwner: boolean;
  userEmail: string;
  isInitiallyFunded?: boolean;
  initialEnvironment?: 'DEMO' | 'LIVE' | string;
}

export default function AccountsClientDesk({
  currentAccountId,
  isInitiallyLinked,
  isOwner,
  userEmail,
  isInitiallyFunded,
  initialEnvironment,
}: AccountsClientDeskProps) {
  const isGraduated = Boolean(isInitiallyFunded || initialEnvironment === 'LIVE');
  const [accountId, setAccountId] = useState(currentAccountId ? currentAccountId.replace(/\D/g, '') : '');
  const [server, setServer] = useState(isGraduated ? 'JustMarkets-Live' : 'JustMarkets-Demo3');
  const [environment, setEnvironment] = useState<'DEMO' | 'LIVE'>(isGraduated ? 'LIVE' : 'DEMO');
  const [investorPassword, setInvestorPassword] = useState('');
  const [isLinked, setIsLinked] = useState(isInitiallyLinked);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'warning'; text: string } | null>(null);

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    if (!accountId.trim() || !/^\d{6,10}$/.test(accountId.trim())) {
      setStatusMessage({
        type: 'error',
        text: 'Please enter a valid 6-10 digit JustMarkets MT5 account ID.',
      });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/accounts/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: accountId.trim(),
          server,
          environment,
          investorPassword: investorPassword.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setIsLinked(true);
        setStatusMessage({
          type: 'success',
          text: data.message || `Account #${accountId} successfully linked.`,
        });
      } else {
        setStatusMessage({
          type: 'error',
          text: data.message || data.error || 'Failed to link account.',
        });
      }
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Network error linking account. Please verify backend connection and retry.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleUnlink = async () => {
    if (!confirm('Are you sure you want to disconnect this account? Active telemetry and automation will be disarmed immediately.')) {
      return;
    }

    setLoading(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/accounts/unlink', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsLinked(false);
        setAccountId('');
        setStatusMessage({
          type: 'success',
          text: data.message || 'Account successfully disconnected.',
        });
      } else {
        setStatusMessage({
          type: 'error',
          text: data.message || 'Failed to disconnect account.',
        });
      }
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Network error disconnecting account.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* Status Notice */}
      {statusMessage && (
        <div
          style={{
            padding: '12px 18px',
            borderRadius: '8px',
            fontSize: '13px',
            backgroundColor:
              statusMessage.type === 'success'
                ? 'var(--accent-green-subtle)'
                : statusMessage.type === 'warning'
                ? 'var(--accent-gold-subtle)'
                : 'var(--accent-red-subtle)',
            color:
              statusMessage.type === 'success'
                ? 'var(--accent-green)'
                : statusMessage.type === 'warning'
                ? 'var(--accent-gold)'
                : 'var(--accent-red)',
            border: `1px solid ${
              statusMessage.type === 'success'
                ? 'var(--accent-green-border)'
                : statusMessage.type === 'warning'
                ? 'var(--border-accent)'
                : 'var(--accent-red-border)'
            }`,
          }}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Linked Account Card */}
      {isLinked ? (
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-default)',
            borderRadius: '12px',
            padding: '28px',
            boxShadow: '0 4px 15px rgba(0, 0, 0, 0.04)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', marginBottom: '20px' }}>
            <div>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--accent-green)', fontWeight: 700, textTransform: 'uppercase' }}>
                ACTIVE INTEGRATION
              </span>
              <h2 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0 0' }}>
                JustMarkets MT5 #{accountId}
              </h2>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontFamily: 'var(--font-mono, monospace)',
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: '4px',
                  backgroundColor: environment === 'DEMO' ? 'rgba(3, 105, 161, 0.1)' : 'var(--accent-green-subtle)',
                  color: environment === 'DEMO' ? '#0369A1' : 'var(--accent-green)',
                  border: `1px solid ${environment === 'DEMO' ? 'rgba(3, 105, 161, 0.25)' : 'var(--accent-green-border)'}`,
                }}
              >
                ENVIRONMENT: {environment}
              </span>
              <button
                type="button"
                onClick={handleUnlink}
                disabled={loading}
                style={{
                  padding: '6px 12px',
                  fontSize: '12px',
                  fontWeight: 600,
                  backgroundColor: 'var(--accent-red-subtle)',
                  color: 'var(--accent-red)',
                  border: '1px solid var(--accent-red-border)',
                  borderRadius: '5px',
                  cursor: loading ? 'not-allowed' : 'pointer',
                }}
              >
                {loading ? 'Disconnecting...' : 'Disconnect Account'}
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '16px',
              padding: '18px',
              backgroundColor: 'var(--bg-surface-1)',
              border: '1px solid var(--border-default)',
              borderRadius: '8px',
              fontSize: '13px',
              marginBottom: '20px',
            }}
          >
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Broker Server</span>
              <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>{server}</div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Attribution Code</span>
              <div style={{ fontWeight: 700, color: 'var(--accent-gold)', marginTop: '2px', fontFamily: 'var(--font-mono, monospace)' }}>
                {DEFAULT_PARTNER_CONFIG.primaryCode}
              </div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Permissions Granted</span>
              <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
                {environment === 'LIVE' ? 'Live Order Execution & Portfolio Monitoring' : 'Demo Order Execution & Portfolio Monitoring'}
              </div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Security Mode</span>
              <div style={{ fontWeight: 700, color: 'var(--accent-green)', marginTop: '2px' }}>
                Non-Custodial (No Master Password)
              </div>
            </div>
          </div>

          <div style={{
            background: 'var(--accent-gold-subtle)',
            border: '1px solid var(--border-accent)',
            borderRadius: '6px',
            padding: '14px 18px',
            marginBottom: '16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div>
              <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '13.5px' }}>
                Forex School Milestone 1 Unlocked
              </div>
              <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                Your MT5 account is connected. Lessons 3, 4, and 5 are ready for study.
              </div>
            </div>
            <a
              href="/academy"
              className="btn btn-primary"
              style={{ fontSize: '12.5px', padding: '6px 14px', textDecoration: 'none' }}
            >
              Continue to Forex School &rarr;
            </a>
          </div>

          <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
            To view live market telemetry or adjust automated demo risk controls, visit the <a href="/overview" style={{ color: 'var(--accent-gold)', fontWeight: 600 }}>Overview</a>, <a href="/automation" style={{ color: 'var(--accent-gold)', fontWeight: 600 }}>Automation</a> desks, or the <a href="/terminal" style={{ color: 'var(--accent-gold)', fontWeight: 600 }}>Live Trading Terminal</a>.
          </div>
        </div>
      ) : (
        /* Account Linking Form */
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-default)',
            borderRadius: '12px',
            padding: '28px',
            boxShadow: '0 4px 15px rgba(0, 0, 0, 0.04)',
          }}
        >
          <div style={{ marginBottom: '20px' }}>
            <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px' }}>
              Connect JustMarkets MT5 Account
            </h2>
            <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', margin: 0 }}>
              Enter your JustMarkets MT5 Account ID and select your server environment. Velarion operates strictly on non-custodial least privilege: master passwords are never required.
            </p>
          </div>

          <form onSubmit={handleLink} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            
            {/* Account ID */}
            <div>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                JustMarkets MT5 Account ID *
              </label>
              <input
                type="text"
                placeholder="e.g. 1200084818"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value.replace(/\D/g, ''))}
                required
                maxLength={10}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  fontSize: '14px',
                  fontFamily: 'var(--font-mono, monospace)',
                  backgroundColor: 'var(--bg-input)',
                  border: '1px solid var(--border-default)',
                  borderRadius: '6px',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            {/* Server & Environment Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                  Execution Environment *
                </label>
                <select
                  value={environment}
                  onChange={(e) => {
                    const val = e.target.value as 'DEMO' | 'LIVE';
                    setEnvironment(val);
                    if (val === 'DEMO') setServer('JustMarkets-Demo3');
                    if (val === 'LIVE' && server.includes('Demo')) setServer('JustMarkets-Live');
                  }}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    fontSize: '13px',
                    backgroundColor: 'var(--bg-input)',
                    border: '1px solid var(--border-default)',
                    borderRadius: '6px',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="DEMO">Demo Environment (Practice & Strategy Validation)</option>
                  <option value="LIVE">Live Capital Execution (Real JustMarkets Account)</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                  Broker Server *
                </label>
                <select
                  value={server}
                  onChange={(e) => {
                    const val = e.target.value;
                    setServer(val);
                    if (val.includes('Demo')) setEnvironment('DEMO');
                    else setEnvironment('LIVE');
                  }}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    fontSize: '13px',
                    backgroundColor: 'var(--bg-input)',
                    border: '1px solid var(--border-default)',
                    borderRadius: '6px',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="JustMarkets-Demo3">JustMarkets-Demo3 (Demo Practice Account)</option>
                  <option value="JustMarkets-Live">JustMarkets-Live (Standard / Pro / Raw / Cent Account)</option>
                  <option value="JustMarkets-Live2">JustMarkets-Live2 (Secondary Live Cluster)</option>
                </select>
              </div>
            </div>

            <div style={{ padding: '10px 14px', background: 'rgba(212, 175, 55, 0.08)', border: '1px solid rgba(212, 175, 55, 0.25)', borderRadius: '6px', fontSize: '12px', color: 'var(--text-secondary)' }}>
              <strong style={{ color: 'var(--bullion-gold, #D4AF37)' }}>Micro &amp; Cent Account Compatibility:</strong> Accounts from $10+ are fully supported. For deposits under $50, JustMarkets Standard Cent accounts (where $10 = 1,000 USC) or Standard accounts with 0.01 micro lot execution allow full compounding without margin risk.
            </div>

            {/* Investor Password (Optional) */}
            <div>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                Investor Password (Optional, Read-Only)
              </label>
              <span style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '6px' }}>
                Optional: Enter your read-only investor password if you want to verify balance and equity before arming live execution.
              </span>
              <input
                type="password"
                placeholder="Optional read-only investor password"
                value={investorPassword}
                onChange={(e) => setInvestorPassword(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  fontSize: '13px',
                  backgroundColor: 'var(--bg-input)',
                  border: '1px solid var(--border-default)',
                  borderRadius: '6px',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            {/* Submit Button */}
            <div style={{ marginTop: '10px' }}>
              <button
                type="submit"
                disabled={loading}
                style={{
                  padding: '12px 26px',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  backgroundColor: 'var(--accent-gold)',
                  color: '#000000',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <span>{loading ? 'Linking Account...' : 'Link MT5 Account'}</span>
                {!loading && <span aria-hidden="true">&rarr;</span>}
              </button>
            </div>

          </form>
        </div>
      )}

      {/* Regulated Broker Partnership Reference Card */}
      <div
        style={{
          background: 'var(--bg-surface-1)',
          border: '1px solid var(--border-default)',
          borderRadius: '10px',
          padding: '20px 24px',
          fontSize: '13px',
          color: 'var(--text-secondary)',
          lineHeight: 1.6,
        }}
      >
        <strong style={{ color: 'var(--text-primary)' }}>Do Not Have a JustMarkets Account Yet?</strong>
        <p style={{ margin: '6px 0 12px' }}>
          Open an MT5 Standard Cent or Standard account through the official Velarion partner referral link to receive 100% subsidized membership with zero platform subscriptions.
        </p>
        <a
          href={DEFAULT_PARTNER_CONFIG.primaryLink}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            fontSize: '12.5px',
            fontWeight: 700,
            color: 'var(--accent-gold)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <span>Open Account via JustMarkets (Partner Code: {DEFAULT_PARTNER_CONFIG.primaryCode})</span>
          <span aria-hidden="true">&rarr;</span>
        </a>
      </div>

    </div>
  );
}
