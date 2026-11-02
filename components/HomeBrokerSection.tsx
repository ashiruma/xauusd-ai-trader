'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';

interface HomeBrokerSectionProps {
  initialSignedIn: boolean;
}

export default function HomeBrokerSection({ initialSignedIn }: HomeBrokerSectionProps) {
  const [isSignedIn, setIsSignedIn] = useState<boolean>(initialSignedIn);

  useEffect(() => {
    fetch('/api/auth/session')
      .then((res) => res.json())
      .then((data) => {
        if (data.authenticated) {
          setIsSignedIn(true);
        } else {
          setIsSignedIn(false);
        }
      })
      .catch(() => {
        // Fallback
      });
  }, []);

  return (
    <section style={{ padding: '48px 0 80px' }}>
      <div className="container-main">
        <div className="broker-card broker-card-grid">
          <div>
            <span className="status-badge status-completed" style={{ marginBottom: '12px' }}>
              OFFICIAL BROKER PARTNERSHIP
            </span>
            <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px', letterSpacing: '-0.3px' }}>
              Trade Spot Gold with Institutional Execution
            </h2>
            <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '20px' }}>
              Velarion members benefit from raw spreads, fast ECN execution, and MetaTrader 5 support through official broker partner JustMarkets. Register with partner code <code className="mono-nums" style={{ color: 'var(--accent-gold)' }}>{DEFAULT_PARTNER_CONFIG.primaryCode}</code> to unlock full platform features with zero subscription fees.
            </p>
            <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
              <a
                href={DEFAULT_PARTNER_CONFIG.primaryLink}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                style={{ padding: '12px 24px', fontSize: '13.5px' }}
              >
                <span>{isSignedIn ? 'JustMarkets Portal' : 'Open Broker Account'}</span>
                <span aria-hidden="true">&rarr;</span>
              </a>
              <span className="mono-nums" style={{ fontSize: '13px', color: 'var(--accent-gold)' }}>
                Partner Code: <strong>{DEFAULT_PARTNER_CONFIG.primaryCode}</strong>
              </span>
            </div>
          </div>

          <div style={{
            background: 'var(--bg-surface-2)',
            border: '1px solid var(--border-default)',
            borderRadius: 'var(--radius-md)',
            padding: '22px'
          }}>
            {isSignedIn ? (
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent-green)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Member Connection Status
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  <div>Connected via official partner code: <code className="mono-nums" style={{ color: 'var(--accent-gold)' }}>{DEFAULT_PARTNER_CONFIG.primaryCode}</code></div>
                  <div>Direct MetaTrader 5 execution enabled for XAUUSD.</div>
                  <div>Deposit and withdrawal requests are processed directly via your JustMarkets client portal.</div>
                </div>
                <div style={{ marginTop: '16px' }}>
                  <Link href="/terminal" className="btn btn-secondary" style={{ width: '100%', fontSize: '12.5px', padding: '8px 14px' }}>
                    Go to Trading Terminal &rarr;
                  </Link>
                </div>
              </div>
            ) : (
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent-gold)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Broker Advantage
                </div>
                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  <li style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ color: 'var(--accent-green)', fontWeight: 700 }}>[+]</span>
                    <span>Raw XAUUSD spreads from 0.0 pips</span>
                  </li>
                  <li style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ color: 'var(--accent-green)', fontWeight: 700 }}>[+]</span>
                    <span>100% Segregated client funds</span>
                  </li>
                  <li style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ color: 'var(--accent-green)', fontWeight: 700 }}>[+]</span>
                    <span>Instant deposits &amp; fast local withdrawals</span>
                  </li>
                  <li style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ color: 'var(--accent-green)', fontWeight: 700 }}>[+]</span>
                    <span>Direct MetaTrader 5 connectivity</span>
                  </li>
                </ul>
                <div style={{ marginTop: '18px', paddingTop: '14px', borderTop: '1px solid var(--border-default)', fontSize: '11px', color: 'var(--text-muted)' }}>
                  CFD trading carries capital risk. Velarion operates on non-custodial principles.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
