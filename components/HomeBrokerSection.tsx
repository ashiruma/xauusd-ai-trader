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
              JUSTMARKETS AFFILIATE LINK
            </span>
            <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px', letterSpacing: '-0.3px' }}>
              Learn first. Choose your broker separately.
            </h2>
            <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '20px' }}>
              Velarion is an independent education and affiliate platform. If you use our JustMarkets link or code, we may receive compensation under the applicable partner agreement. JustMarkets sets the terms and manages its own accounts, deposits, withdrawals, and orders. Trading involves risk; no account or trading access is unlocked here.
            </p>
            <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
              <a
                href={DEFAULT_PARTNER_CONFIG.primaryLink}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                style={{ padding: '12px 24px', fontSize: '13.5px' }}
              >
                <span>{isSignedIn ? 'JustMarkets Portal' : 'Create an account'}</span>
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
                  Signed in
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  <div>Use the School to preview the available lessons.</div>
                  <div>Partner code: <code className="mono-nums" style={{ color: 'var(--accent-gold)' }}>{DEFAULT_PARTNER_CONFIG.primaryCode}</code></div>
                  <div>Broker registration and account services are handled by JustMarkets.</div>
                </div>
                <div style={{ marginTop: '16px' }}>
                  <Link
                    href="/school-preview"
                    className="btn btn-secondary"
                    style={{ width: '100%', fontSize: '12px', padding: '8px 12px' }}
                  >
                    Preview the School &rarr;
                  </Link>
                </div>
              </div>
            ) : (
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Start here
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                  <div>1. Preview the available education.</div>
                  <div>2. Review the affiliate disclosure and broker terms.</div>
                  <div>3. If you choose, visit JustMarkets using the link and code <strong className="mono-nums" style={{ color: 'var(--accent-gold)' }}>{DEFAULT_PARTNER_CONFIG.primaryCode}</strong>.</div>
                  <div>JustMarkets handles account opening, funding, and trading.</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
