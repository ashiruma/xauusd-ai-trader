import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';

export const metadata: Metadata = {
  title: 'How It Works | Systematic 5-Step Member Funnel | Velarion',
  description: 'Discover how Velarion pairs institutional SMC trading education with live algorithmic execution and raw-spread broker connectivity.',
};

export default function HowItWorksPage() {
  return (
    <div style={{ backgroundColor: 'var(--bg-base)', minHeight: '100vh', color: 'var(--text-primary)' }}>
      {/* Header Banner */}
      <section style={{ borderBottom: '1px solid var(--border-default)', padding: '56px 24px 48px', backgroundColor: 'var(--bg-surface-1)' }}>
        <div style={{ maxWidth: '1080px', margin: '0 auto' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '4px 12px', background: 'var(--accent-gold-subtle)', border: '1px solid var(--border-accent)', borderRadius: '6px', marginBottom: '14px' }}>
            <span
              style={{
                fontSize: '11px',
                fontFamily: 'var(--font-mono, monospace)',
                color: 'var(--accent-gold)',
                fontWeight: 700,
                letterSpacing: '1px',
                textTransform: 'uppercase',
              }}
            >
              Systematic Onboarding Architecture
            </span>
          </div>
          <h1
            style={{
              fontSize: '34px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              marginTop: '4px',
              letterSpacing: '-0.5px',
            }}
          >
            How Velarion Works
          </h1>
          <p style={{ fontSize: '15.5px', color: 'var(--text-secondary)', maxWidth: '740px', marginTop: '10px', lineHeight: 1.65 }}>
            Follow our proven 5-step member pathway from foundational market mechanics to institutional SMC mastery and autonomous AI-assisted execution on MetaTrader 5.
          </p>
        </div>
      </section>

      {/* Main 5-Step Funnel Walkthrough */}
      <section style={{ padding: '64px 24px', maxWidth: '1080px', margin: '0 auto' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>

          {/* Step 1 */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-default)',
              borderRadius: '12px',
              padding: '32px',
              boxShadow: '0 4px 15px rgba(0, 0, 0, 0.04)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
              <span
                className="mono-nums"
                style={{
                  fontSize: '15px',
                  fontWeight: 800,
                  color: 'var(--accent-gold)',
                  background: 'var(--accent-gold-subtle)',
                  padding: '4px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-accent)',
                }}
              >
                STEP 01
              </span>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                BROKER REGISTRATION &bull; ZERO SPREAD INFRASTRUCTURE
              </span>
            </div>
            <h2 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px' }}>
              Open Your JustMarkets MT5 Account
            </h2>
            <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', lineHeight: 1.65, margin: '0 0 18px' }}>
              Create your MetaTrader 5 trading account through our official partner link with partner code <strong className="mono-nums" style={{ color: 'var(--accent-gold)' }}>{DEFAULT_PARTNER_CONFIG.primaryCode}</strong>. This links your account to our institutional group with raw 0.0 pip spreads, ultra-fast STP execution, and seamless integration with our signal blotter.
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '14px',
                marginBottom: '20px',
              }}
            >
              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '14px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-gold)', textTransform: 'uppercase' }}>SPREAD PRICING</span>
                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0' }}>Raw 0.0 Pips</div>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0 }}>Institutional pricing on XAUUSD and major forex pairs.</p>
              </div>

              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '14px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#18C784', textTransform: 'uppercase' }}>REGULATION</span>
                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0' }}>Segregated Custody</div>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0 }}>Client capital held safely in Tier-1 banking partners.</p>
              </div>

              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '14px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase' }}>LEVERAGE</span>
                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0' }}>Up to 1:3000</div>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0 }}>Flexible leverage optimized for precise micro-lot risk control.</p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' }}>
              <a
                href={DEFAULT_PARTNER_CONFIG.primaryLink}
                target="_blank"
                rel="noopener noreferrer sponsored"
                style={{
                  padding: '12px 24px',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  backgroundColor: 'var(--accent-gold)',
                  color: '#000000',
                  borderRadius: '6px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  textDecoration: 'none',
                }}
              >
                Register with JustMarkets &rarr;
              </a>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono, monospace)' }}>
                Official Partner Code: <strong>{DEFAULT_PARTNER_CONFIG.primaryCode}</strong>
              </span>
            </div>
          </div>

          {/* Step 2 */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-default)',
              borderRadius: '12px',
              padding: '32px',
              boxShadow: '0 4px 15px rgba(0, 0, 0, 0.04)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
              <span
                className="mono-nums"
                style={{
                  fontSize: '15px',
                  fontWeight: 800,
                  color: '#18C784',
                  background: 'rgba(24, 199, 132, 0.1)',
                  padding: '4px 12px',
                  borderRadius: '6px',
                  border: '1px solid rgba(24, 199, 132, 0.25)',
                }}
              >
                STEP 02
              </span>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                FOREX SCHOOL &bull; FREE FOUNDATION ACCESS
              </span>
            </div>
            <h2 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px' }}>
              Master Lessons 1 to 5 for Free
            </h2>
            <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', lineHeight: 1.65, margin: '0 0 18px' }}>
              Explore the Velarion Forex School with immediate free access to Module 1 (Lessons 1 through 5). Learn the fundamentals of institutional order flow, how market makers engineer liquidity, and how to spot high-probability supply and demand structures.
            </p>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: '16px',
                marginBottom: '20px',
              }}
            >
              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '16px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-gold)', textTransform: 'uppercase' }}>MODULE 1 LESSONS</span>
                <div style={{ fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0' }}>Lessons 1 &ndash; 5 Included</div>
                <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: 0 }}>
                  Market structure, pip valuation, lot sizing mechanics, and candlestick anatomy.
                </p>
              </div>

              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '16px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#18C784', textTransform: 'uppercase' }}>INTERACTIVE DRILLS</span>
                <div style={{ fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0' }}>Knowledge Verification</div>
                <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: 0 }}>
                  Reinforce every concept with interactive quiz assessments before progressing.
                </p>
              </div>
            </div>
            <div>
              <Link
                href="/school"
                style={{
                  padding: '11px 22px',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  backgroundColor: '#18C784',
                  color: '#07130F',
                  borderRadius: '6px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  textDecoration: 'none',
                }}
              >
                Start Lesson 1 Free &rarr;
              </Link>
            </div>
          </div>

          {/* Step 3 */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-default)',
              borderRadius: '12px',
              padding: '32px',
              boxShadow: '0 4px 15px rgba(0, 0, 0, 0.04)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
              <span
                className="mono-nums"
                style={{
                  fontSize: '15px',
                  fontWeight: 800,
                  color: 'var(--accent-gold)',
                  background: 'var(--accent-gold-subtle)',
                  padding: '4px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-accent)',
                }}
              >
                STEP 03
              </span>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                NON-CUSTODIAL ACCOUNT CAPITALIZATION
              </span>
            </div>
            <h2 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px' }}>
              Fund Minimum USD 50 in Your Own Account
            </h2>
            <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', lineHeight: 1.65, margin: '0 0 18px' }}>
              Fund your JustMarkets MT5 account with at least USD 50. Velarion never charges software subscriptions or takes custody of your funds. 100% of your capital remains safely in your own regulated broker account, ready to execute trades or be withdrawn at any time.
            </p>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: '14px',
                marginBottom: '20px',
              }}
            >
              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '16px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-gold)', textTransform: 'uppercase' }}>ZERO SUBSCRIPTIONS</span>
                <div style={{ fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0' }}>$0 Platform Fee</div>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0 }}>No monthly membership charges, upfront fees, or paywalls.</p>
              </div>

              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '16px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#18C784', textTransform: 'uppercase' }}>CAPITAL CONTROL</span>
                <div style={{ fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0' }}>100% Client Custody</div>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0 }}>Withdraw your deposit and profits anytime without restrictions.</p>
              </div>

              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '16px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase' }}>MICRO-LOT SIZING</span>
                <div style={{ fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0' }}>0.01 Lot Protection</div>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0 }}>Conservative risk sizing allows safe growth on $50 accounts.</p>
              </div>
            </div>

            <a
              href={DEFAULT_PARTNER_CONFIG.primaryLink}
              target="_blank"
              rel="noopener noreferrer sponsored"
              style={{
                padding: '11px 22px',
                fontSize: '13.5px',
                fontWeight: 700,
                backgroundColor: 'var(--accent-gold)',
                color: '#000000',
                borderRadius: '6px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                textDecoration: 'none',
              }}
            >
              Deposit Directly on JustMarkets &rarr;
            </a>
          </div>

          {/* Step 4 */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-default)',
              borderRadius: '12px',
              padding: '32px',
              boxShadow: '0 4px 15px rgba(0, 0, 0, 0.04)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
              <span
                className="mono-nums"
                style={{
                  fontSize: '15px',
                  fontWeight: 800,
                  color: '#18C784',
                  background: 'rgba(24, 199, 132, 0.1)',
                  padding: '4px 12px',
                  borderRadius: '6px',
                  border: '1px solid rgba(24, 199, 132, 0.25)',
                }}
              >
                STEP 04
              </span>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                ACCOUNT SYNCHRONIZATION &bull; ADVANCED CURRICULUM UNLOCK
              </span>
            </div>
            <h2 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px' }}>
              Link Account &amp; Unlock Lessons 6 to 30
            </h2>
            <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', lineHeight: 1.65, margin: '0 0 18px' }}>
              Enter your JustMarkets MT5 Account Number in your member dashboard. Once verified under partner code <strong>{DEFAULT_PARTNER_CONFIG.primaryCode}</strong>, all remaining 25 institutional lessons (Lessons 6 through 30) unlock immediately, granting you full access to advanced Smart Money Concepts and the 200-pip compounding roadmap.
            </p>
            <div
              style={{
                background: 'var(--bg-surface-2)',
                border: '1px solid var(--border-default)',
                borderRadius: '8px',
                padding: '16px 20px',
                fontSize: '13px',
                color: 'var(--text-secondary)',
                marginBottom: '20px',
                lineHeight: 1.6,
              }}
            >
              <strong style={{ color: 'var(--text-primary)' }}>Full Security Guarantee: </strong>
              You only enter your public MT5 Account Number. Velarion never asks for or stores your broker trading password or withdrawal credentials. Your account security remains 100% uncompromised.
            </div>
            <div>
              <Link
                href="/accounts"
                style={{
                  padding: '11px 22px',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  backgroundColor: '#18C784',
                  color: '#07130F',
                  borderRadius: '6px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  textDecoration: 'none',
                }}
              >
                Link MT5 Account on Accounts Desk &rarr;
              </Link>
            </div>
          </div>

          {/* Step 5 */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-default)',
              borderRadius: '12px',
              padding: '32px',
              boxShadow: '0 4px 15px rgba(0, 0, 0, 0.04)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
              <span
                className="mono-nums"
                style={{
                  fontSize: '15px',
                  fontWeight: 800,
                  color: 'var(--accent-gold)',
                  background: 'var(--accent-gold-subtle)',
                  padding: '4px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-accent)',
                }}
              >
                STEP 05
              </span>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                LIVE AI EXECUTION &bull; INSTITUTIONAL TRADING FLOOR
              </span>
            </div>
            <h2 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px' }}>
              Activate the Autonomous AI Live Trading Terminal
            </h2>
            <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', lineHeight: 1.65, margin: '0 0 18px' }}>
              Experience the full institutional trading floor. Monitor real-time London &amp; NY session overlap momentum, inspect liquidity sweep blotters, track Smart Money order blocks, and activate autonomous trade execution with hardcoded risk governors.
            </p>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: '14px',
                marginBottom: '22px',
              }}
            >
              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '14px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-gold)', textTransform: 'uppercase' }}>AI QUANT SIGNALS</span>
                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0' }}>Institutional Overlays</div>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0 }}>High-confluence momentum signals with predefined SL/TP targets.</p>
              </div>

              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '14px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#18C784', textTransform: 'uppercase' }}>RISK GOVERNORS</span>
                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0' }}>Max 2% Risk Per Trade</div>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0 }}>Automated daily loss limits and zero martingale or grid sizing.</p>
              </div>

              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '14px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase' }}>EXECUTION BLOTTER</span>
                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0' }}>Live MT5 Synchronization</div>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0 }}>Real-time positions, floating PnL, and live tick quotes.</p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <Link
                href="/terminal"
                style={{
                  padding: '12px 24px',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  backgroundColor: '#18C784',
                  color: '#07130F',
                  borderRadius: '6px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  textDecoration: 'none',
                }}
              >
                Launch Live Terminal &rarr;
              </Link>
              <Link
                href="/strategies"
                style={{
                  padding: '11px 20px',
                  fontSize: '13.5px',
                  fontWeight: 600,
                  border: '1px solid var(--border-default)',
                  backgroundColor: 'var(--bg-card)',
                  color: 'var(--text-primary)',
                  borderRadius: '6px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  textDecoration: 'none',
                }}
              >
                Explore Trading Strategies &rarr;
              </Link>
            </div>
          </div>

        </div>
      </section>

      {/* Footer Risk Notice */}
      <section style={{ backgroundColor: 'var(--bg-surface-2)', borderTop: '1px solid var(--border-default)', padding: '28px 24px' }}>
        <div style={{ maxWidth: '1080px', margin: '0 auto', fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: 1.6 }}>
          <strong style={{ color: 'var(--text-primary)' }}>Institutional Risk Notice: </strong>
          Trading spot gold (XAUUSD) and leveraged contracts carries substantial risk of capital loss. Past algorithmic performance does not guarantee future results. Velarion operates as an independent education, research, and algorithmic trading technology provider affiliated with JustMarkets. <Link href="/legal/ib-disclosure" style={{ color: 'var(--accent-gold)' }}>Read the Partner Disclosure</Link> and <Link href="/legal/risk-disclosure" style={{ color: 'var(--accent-gold)' }}>Risk Disclaimers</Link>.
        </div>
      </section>
    </div>
  );
}
