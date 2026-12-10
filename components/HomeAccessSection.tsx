'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useActivePartner } from '@/components/providers/PartnerProvider';

interface HomeAccessSectionProps {
  initialSignedIn: boolean;
}

export default function HomeAccessSection({ initialSignedIn }: HomeAccessSectionProps) {
  const [isSignedIn, setIsSignedIn] = useState<boolean>(initialSignedIn);
  const partner = useActivePartner();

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
    /* AUTHENTICATED TRADER COMMAND CENTER                             */
    /* ============================================================== */
    return (
      <section style={{ padding: '56px 0', background: 'var(--bg-surface-1)', borderBottom: '1px solid var(--border-default)' }}>
        <div className="container-main">
          <div style={{ textAlign: 'center', marginBottom: '36px' }}>
            <span className="section-eyebrow">Member Command Floor</span>
            <h2 style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.4px', marginBottom: '10px' }}>
              Your Quantitative Trading Hub
            </h2>
            <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', maxWidth: '640px', margin: '0 auto', lineHeight: 1.6 }}>
              Direct access to live charting, autonomous AI execution, disciplined SMC education, and risk management tools.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px' }}>
            {/* Command Hub Card 1: Terminal */}
            <div className="feature-card-clean" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '24px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <span className="status-badge status-completed">ACTIVE FLOOR</span>
                  <span className="mono-nums" style={{ fontSize: '11px', color: 'var(--accent-gold)' }}>XAUUSD.M</span>
                </div>
                <h3 style={{ fontSize: '17px', fontWeight: 700, marginBottom: '8px', color: 'var(--text-primary)' }}>
                  Trading Terminal
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Access real-time XAUUSD TradingView charting, algorithmic signal fusion, live execution blotters, and position telemetry.
                </p>
              </div>
              <div style={{ marginTop: '20px' }}>
                <Link
                  href="/terminal"
                  className="btn btn-primary"
                  style={{ width: '100%', fontSize: '13px', padding: '10px 16px' }}
                >
                  Open Terminal &rarr;
                </Link>
              </div>
            </div>

            {/* Command Hub Card 2: Forex Academy */}
            <div className="feature-card-clean" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '24px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <span className="status-badge status-completed">48 LESSONS</span>
                  <span className="mono-nums" style={{ fontSize: '11px', color: 'var(--accent-gold)' }}>CURRICULUM</span>
                </div>
                <h3 style={{ fontSize: '17px', fontWeight: 700, marginBottom: '8px', color: 'var(--text-primary)' }}>
                  Forex School &amp; Academy
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Follow the structured 48-lesson Smart Money Concepts and Order Flow curriculum. Test your knowledge with server-verified quizzes.
                </p>
              </div>
              <div style={{ marginTop: '20px' }}>
                <Link
                  href="/school"
                  className="btn btn-secondary"
                  style={{ width: '100%', fontSize: '13px', padding: '10px 16px' }}
                >
                  Continue Learning &rarr;
                </Link>
              </div>
            </div>

            {/* Command Hub Card 3: Growth Calculator */}
            <div className="feature-card-clean" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '24px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <span className="status-badge status-completed">SIMULATOR</span>
                  <span className="mono-nums" style={{ fontSize: '11px', color: 'var(--accent-gold)' }}>200 PIPS</span>
                </div>
                <h3 style={{ fontSize: '17px', fontWeight: 700, marginBottom: '8px', color: 'var(--text-primary)' }}>
                  200-Pip Growth Matrix
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Simulate disciplined compounding models from micro-lots to advanced scale with daily target pips and loss caps.
                </p>
              </div>
              <div style={{ marginTop: '20px' }}>
                <Link
                  href="/tools/growth-calculator"
                  className="btn btn-outline-gold"
                  style={{ width: '100%', fontSize: '13px', padding: '10px 16px' }}
                >
                  Open Calculator &rarr;
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* ============================================================== */
  /* GUEST 3-STEP VALUE ROADMAP                                      */
  /* ============================================================== */
  return (
    <section style={{ padding: '64px 0 80px', background: 'var(--bg-surface-1)', borderBottom: '1px solid var(--border-default)' }}>
      <div className="container-main">
        <div style={{ textAlign: 'center', marginBottom: '44px' }}>
          <span className="section-eyebrow">Zero Subscription Fees</span>
          <h2 style={{ fontSize: '30px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.5px', marginBottom: '12px' }}>
            How Velarion Free Access Works
          </h2>
          <p style={{ fontSize: '15px', color: 'var(--text-secondary)', maxWidth: '640px', margin: '0 auto', lineHeight: 1.6 }}>
            Our platform is 100% free through our official broker partnership. Your funds remain under your custody in your own regulated JustMarkets trading account.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px' }}>
          {/* Step 1 */}
          <div className="feature-card-clean" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '28px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <span className="mono-nums" style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-gold)' }}>01</span>
                <span className="status-badge status-completed">PARTNER LINK</span>
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '10px', color: 'var(--text-primary)' }}>
                Register with JustMarkets
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Create your MT5 account through our official link using partner code <code className="mono-nums" style={{ color: 'var(--accent-gold)' }}>{partner.code}</code>. Enjoy tight broker spreads and full custody of your funds.
              </p>
            </div>
            <div style={{ marginTop: '24px' }}>
              <a
                href={partner.link}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="btn btn-primary"
                style={{ width: '100%', fontSize: '13px', padding: '11px 16px' }}
              >
                Open Broker Account &rarr;
              </a>
            </div>
          </div>

          {/* Step 2 */}
          <div className="feature-card-clean" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '28px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <span className="mono-nums" style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-gold)' }}>02</span>
                <span className="status-badge status-completed">START FREE</span>
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '10px', color: 'var(--text-primary)' }}>
                Master the Forex School
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Dive into the 48-lesson SMC and Order Flow curriculum. Complete Lessons 1 to 5 for free to master market structure, liquidity sweeps, and disciplined risk-to-reward ratios.
              </p>
            </div>
            <div style={{ marginTop: '24px' }}>
              <Link
                href="/school"
                className="btn btn-secondary"
                style={{ width: '100%', fontSize: '13px', padding: '11px 16px' }}
              >
                Start Learning (Free) &rarr;
              </Link>
            </div>
          </div>

          {/* Step 3 */}
          <div className="feature-card-clean" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '28px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <span className="mono-nums" style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-gold)' }}>03</span>
                <span className="status-badge status-completed">LIVE TRADING FLOOR</span>
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '10px', color: 'var(--text-primary)' }}>
                Activate Live AI Terminal
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Fund a minimum of USD 50 directly in your own JustMarkets account to unlock live autonomous signal streams, Smart Money overlays, and advanced Lessons 6 to 48.
              </p>
            </div>
            <div style={{ marginTop: '24px' }}>
              <Link
                href="/terminal"
                className="btn btn-outline-gold"
                style={{ width: '100%', fontSize: '13px', padding: '11px 16px' }}
              >
                Preview Live Terminal &rarr;
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
