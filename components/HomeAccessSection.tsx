'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';

interface HomeAccessSectionProps {
  initialSignedIn: boolean;
}

export default function HomeAccessSection({ initialSignedIn }: HomeAccessSectionProps) {
  const [isSignedIn, setIsSignedIn] = useState<boolean>(initialSignedIn);

  useEffect(() => {
    fetch('/api/auth/session')
      .then((res) => res.json())
      .then((data) => {
        setIsSignedIn(Boolean(data.authenticated));
      })
      .catch(() => {
        // Fallback to initial
      });
  }, []);

  if (isSignedIn) {
    /* ============================================================== */
    /* AUTHENTICATED TRADER COMMAND CENTER (ZERO MARKETING ICONS)     */
    /* ============================================================== */
    return (
      <section style={{ padding: '56px 0', background: 'var(--bg-surface-1)', borderBottom: '1px solid var(--border-default)' }}>
        <div className="container-main">
          <div style={{ textAlign: 'center', marginBottom: '36px' }}>
            <span className="section-eyebrow">Member resources</span>
            <h2 style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.4px', marginBottom: '10px' }}>
              Your learning preview
            </h2>
            <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', maxWidth: '640px', margin: '0 auto', lineHeight: 1.6 }}>
              Curriculum summaries are available. Account linking, full lessons, and trading are not.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px' }}>
            {/* Command Hub Card 1: Terminal */}
            <div className="feature-card-clean" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '24px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <span className="status-badge status-warning">UNAVAILABLE</span>
                  <span className="mono-nums" style={{ fontSize: '11px', color: 'var(--accent-gold)' }}>NOT LINKED</span>
                </div>
                <h3 style={{ fontSize: '17px', fontWeight: 700, marginBottom: '8px', color: 'var(--text-primary)' }}>
                  Trading terminal
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Member MT5 connections and automated order execution are not available in this release.
                </p>
              </div>
              <div style={{ marginTop: '20px' }}>
                <Link
                  href="/terminal"
                  className="btn btn-primary"
                  style={{ width: '100%', fontSize: '13px', padding: '10px 16px' }}
                >
                  View availability &rarr;
                </Link>
              </div>
            </div>

            {/* Command Hub Card 2: Forex Academy */}
            <div className="feature-card-clean" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '24px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <span className="status-badge status-warning">PREVIEW ONLY</span>
                  <span className="mono-nums" style={{ fontSize: '11px', color: 'var(--accent-gold)' }}>SUMMARIES</span>
                </div>
                <h3 style={{ fontSize: '17px', fontWeight: 700, marginBottom: '8px', color: 'var(--text-primary)' }}>
                  School preview
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Browse the available curriculum summaries. Full lessons and quizzes are unavailable.
                </p>
              </div>
              <div style={{ marginTop: '20px' }}>
                <Link
                  href="/school-preview"
                  className="btn btn-secondary"
                  style={{ width: '100%', fontSize: '13px', padding: '10px 16px' }}
                >
                  Browse curriculum &rarr;
                </Link>
              </div>
            </div>

            {/* Command Hub Card 3: Growth Calculator */}
            <div className="feature-card-clean" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '24px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <span className="status-badge status-neutral">RISK ENGINE</span>
                  <span className="mono-nums" style={{ fontSize: '11px', color: 'var(--accent-green)' }}>2.0% LIMIT</span>
                </div>
                <h3 style={{ fontSize: '17px', fontWeight: 700, marginBottom: '8px', color: 'var(--text-primary)' }}>
                  200-Pip Growth Calculator
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Simulate mathematical account compounding with disciplined micro-lot sizing. Calculate risk parameters for $10 to $1,000+ balances.
                </p>
              </div>
              <div style={{ marginTop: '20px' }}>
                <Link
                  href="/tools/growth-calculator"
                  className="btn btn-outline-gold"
                  style={{ width: '100%', fontSize: '13px', padding: '10px 16px' }}
                >
                  Launch Calculator &rarr;
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* ============================================================== */
  /* GUEST PATH: PREVIEW, DISCLOSURE, OPTIONAL PARTNER LINK          */
  /* ============================================================== */
  return (
    <section id="how-to-get-access" style={{ padding: '64px 0', background: 'var(--bg-surface-1)', borderBottom: '1px solid var(--border-default)' }}>
      <div className="container-main">
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <span className="section-eyebrow">Getting started</span>
          <h2 style={{ fontSize: '30px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.4px', marginBottom: '12px' }}>
            Start with the preview
          </h2>
          <p style={{ fontSize: '15px', color: 'var(--text-secondary)', maxWidth: '640px', margin: '0 auto', lineHeight: 1.6 }}>
            Review the curriculum and risks first. The JustMarkets affiliate link is optional; account linking and trading are unavailable.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px' }}>
          {/* Step 1 */}
          <div className="feature-card-clean" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '28px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <span className="mono-nums" style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-gold)' }}>01</span>
                <span className="status-badge status-completed">OPTIONAL PARTNER LINK</span>
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '10px', color: 'var(--text-primary)' }}>
                Visit JustMarkets
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                If you choose to open an account, use our link and code <code className="mono-nums" style={{ color: 'var(--accent-gold)' }}>{DEFAULT_PARTNER_CONFIG.primaryCode}</code>. Velarion may receive compensation under the applicable partner agreement. Review the <Link href="/legal/ib-disclosure">affiliate disclosure</Link>.
              </p>
            </div>
            <div style={{ marginTop: '24px' }}>
              <a
                href={DEFAULT_PARTNER_CONFIG.primaryLink}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="btn btn-primary"
                style={{ width: '100%', fontSize: '13px', padding: '11px 16px' }}
              >
                Visit JustMarkets &rarr;
              </a>
            </div>
          </div>

          {/* Step 2 */}
          <div className="feature-card-clean" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '28px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <span className="mono-nums" style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-gold)' }}>02</span>
                <span className="status-badge status-completed">NO DEPOSIT TO PREVIEW</span>
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '10px', color: 'var(--text-primary)' }}>
                Preview the School
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Browse the available lesson summaries. Full lesson delivery and assessments are not enabled in this release.
              </p>
            </div>
            <div style={{ marginTop: '24px', padding: '12px 14px', background: 'var(--bg-surface-2)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              No deposit is needed to view the current preview.
            </div>
          </div>

          {/* Step 3 */}
          <div className="feature-card-clean" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '28px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <span className="mono-nums" style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-gold)' }}>03</span>
                <span className="status-badge status-completed">NOT AVAILABLE</span>
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '10px', color: 'var(--text-primary)' }}>
                Account linking and trading
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Member account verification and automated trading are not available. Do not send broker passwords to Velarion.
              </p>
            </div>
            <div style={{ marginTop: '24px' }}>
              <Link
                href="/legal/ib-disclosure"
                className="btn btn-outline-gold"
                style={{ width: '100%', fontSize: '13px', padding: '11px 16px' }}
              >
                Read affiliate disclosure &rarr;
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
