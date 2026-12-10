'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import LiveSpotFeed, { QuoteResponse } from '@/components/LiveSpotFeed';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';
import { useActivePartner } from '@/components/providers/PartnerProvider';

interface HomeHeroProps {
  initialSignedIn: boolean;
  initialQuote?: QuoteResponse | null;
}

export default function HomeHero({ initialSignedIn, initialQuote }: HomeHeroProps) {
  const [isSignedIn, setIsSignedIn] = useState<boolean>(initialSignedIn);
  const [accountId, setAccountId] = useState<string>('');
  const partner = useActivePartner();
  const partnerCode = partner.code || DEFAULT_PARTNER_CONFIG.primaryCode;
  const partnerLink = partner.link || DEFAULT_PARTNER_CONFIG.primaryLink;

  useEffect(() => {
    fetch('/api/auth/session')
      .then((res) => res.json())
      .then((data) => {
        if (data.authenticated) {
          setIsSignedIn(true);
          const user = data.user || data.session;
          const candidate = user?.mt5Account || user?.accountId || '';
          if (candidate && !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(candidate)) {
            setAccountId(candidate);
          }
        } else {
          setIsSignedIn(false);
        }
      })
      .catch(() => {
        // Fallback to initial prop
      });
  }, []);

  return (
    <section className="hero-wrap">
      <div className="container-main">
        <div className="hero-grid">
          {/* Left Column: Dynamic Hero Content based on Auth State */}
          <div>
            {isSignedIn ? (
              /* ============================================================== */
              /* SIGNED-IN QUANTITATIVE TRADER HERO                             */
              /* ============================================================== */
              <div>
                <div className="section-eyebrow">
                  <span>Velarion / Quantitative Command Desk</span>
                </div>

                <h1 className="hero-heading" style={{ fontSize: '38px', lineHeight: 1.2 }}>
                  Autonomous XAUUSD Trading Floor
                </h1>

                <p className="hero-description">
                  Welcome back to your command floor. Monitor real-time spot gold momentum, AI signal fusion, and quantitative risk management across your connected MT5 accounts.
                </p>

                {/* Direct Command Actions */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', marginBottom: '32px' }}>
                  <Link
                    href="/terminal"
                    className="btn btn-primary"
                    style={{ padding: '12px 24px', fontSize: '14px' }}
                  >
                    Open Trading Terminal &rarr;
                  </Link>
                  <Link
                    href="/school"
                    className="btn btn-secondary"
                    style={{ padding: '12px 24px', fontSize: '14px' }}
                  >
                    Forex School &rarr;
                  </Link>
                  <Link
                    href="/tools/growth-calculator"
                    className="btn btn-outline-gold"
                    style={{ padding: '12px 20px', fontSize: '13px' }}
                  >
                    200-Pip Calculator
                  </Link>
                </div>

                {/* Authenticated Trader Status Bar */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '12px',
                  borderTop: '1px solid var(--border-subtle)',
                  paddingTop: '20px'
                }}>
                  <div style={{ padding: '10px 14px', background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-sm)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Active Account</div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-gold)', marginTop: '2px' }} className="mono-nums">
                      {accountId ? `#${accountId}` : 'UNLINKED'}
                    </div>
                  </div>

                  <div style={{ padding: '10px 14px', background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-sm)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Execution Engine</div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-green)', marginTop: '2px' }}>Online &amp; Active</div>
                  </div>

                  <div style={{ padding: '10px 14px', background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-sm)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Trading Symbol</div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>XAUUSD.c</div>
                  </div>
                </div>
              </div>
            ) : (
              /* ============================================================== */
              /* GUEST HERO: 3-STEP VALUE PROPOSITION & ACCESS PROMO            */
              /* ============================================================== */
              <div>
                <div className="section-eyebrow">
                  <span>Velarion / Quantitative Gold Trading &amp; Forex Academy</span>
                </div>

                <h1 className="hero-heading" style={{ fontSize: '38px', lineHeight: 1.2 }}>
                  Clarity Before Capital. Systematic Gold Execution.
                </h1>

                <p className="hero-description">
                  Master spot gold through our 48-lesson Smart Money Concepts curriculum and quantitative AI trading technology. Enjoy 100% free platform access when you register and trade with official broker partner JustMarkets using partner code <code className="mono-nums" style={{ color: 'var(--accent-gold)' }}>{partnerCode}</code>.
                </p>

                {/* CTAs */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', marginBottom: '18px' }}>
                  <Link
                    href="/school"
                    className="btn btn-primary"
                    style={{ padding: '12px 24px', fontSize: '14px' }}
                  >
                    Start Forex School (Free) &rarr;
                  </Link>
                  <a
                    href={partnerLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary"
                    style={{ padding: '12px 24px', fontSize: '14px' }}
                  >
                    Open Broker Account &rarr;
                  </a>
                  <Link
                    href="/tools/growth-calculator"
                    className="btn btn-outline-gold"
                    style={{ padding: '12px 20px', fontSize: '13px' }}
                  >
                    200-Pip Calculator
                  </Link>
                </div>

                {/* Partner Transparency Note */}
                <div style={{
                  padding: '10px 14px',
                  background: 'rgba(245, 158, 11, 0.05)',
                  border: '1px solid rgba(245, 158, 11, 0.2)',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '11.5px',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.5,
                  marginBottom: '28px'
                }}>
                  <strong style={{ color: 'var(--accent-gold)' }}>Partner-sponsored access:</strong> Free platform access is enabled through our official partner link with JustMarkets. Your capital stays in your own regulated broker account. <Link href="/legal/ib-disclosure" style={{ color: 'var(--accent-gold)', textDecoration: 'underline' }}>Read disclosure</Link>.
                </div>

                {/* 3 Trust Signals */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', borderTop: '1px solid var(--border-subtle)', paddingTop: '20px' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', fontSize: '13px' }}>
                    <div style={{
                      width: '18px',
                      height: '18px',
                      borderRadius: '50%',
                      background: 'var(--accent-green-subtle)',
                      color: 'var(--accent-green)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '11px',
                      fontWeight: 800,
                      flexShrink: 0,
                      marginTop: '2px'
                    }}>
                      &#10003;
                    </div>
                    <div>
                      <strong style={{ color: 'var(--text-primary)' }}>100% Capital Custody:</strong> Zero platform subscription fees. Trade in your own regulated broker account with full withdrawal rights.
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', fontSize: '13px' }}>
                    <div style={{
                      width: '18px',
                      height: '18px',
                      borderRadius: '50%',
                      background: 'var(--accent-green-subtle)',
                      color: 'var(--accent-green)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '11px',
                      fontWeight: 800,
                      flexShrink: 0,
                      marginTop: '2px'
                    }}>
                      &#10003;
                    </div>
                    <div>
                      <strong style={{ color: 'var(--text-primary)' }}>Automated Risk Governor:</strong> Strict 0.01 micro-lot sizing, 200-pip daily target, and hard emergency stop protections.
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', fontSize: '13px' }}>
                    <div style={{
                      width: '18px',
                      height: '18px',
                      borderRadius: '50%',
                      background: 'var(--accent-green-subtle)',
                      color: 'var(--accent-green)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '11px',
                      fontWeight: 800,
                      flexShrink: 0,
                      marginTop: '2px'
                    }}>
                      &#10003;
                    </div>
                    <div>
                      <strong style={{ color: 'var(--text-primary)' }}>Autonomous Signal Fusion:</strong> Real-time quantitative trend pullbacks, liquidity sweeps, and Gemini AI macro confirmation.
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Clean Market Information Panel */}
          <div>
            <LiveSpotFeed initialQuote={initialQuote} />
          </div>
        </div>
      </div>
    </section>
  );
}
