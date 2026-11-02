import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';

export const metadata: Metadata = {
  title: 'How It Works | Systematic 5-Step Member Funnel',
  description: 'See what the Velarion preview offers today and how its optional JustMarkets affiliate link works.',
};

export default function HowItWorksPage() {
  return (
    <div style={{ backgroundColor: 'var(--bg-base)', minHeight: '100vh', color: 'var(--text-primary)' }}>
      {/* Header Banner */}
      <section style={{ borderBottom: '1px solid var(--border-default)', padding: '56px 24px 48px', backgroundColor: 'var(--bg-surface-1)' }}>
        <div style={{ maxWidth: '1080px', margin: '0 auto' }}>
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
          <h1
            style={{
              fontSize: '32px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              marginTop: '6px',
              letterSpacing: '-0.5px',
            }}
          >
            How Velarion Works
          </h1>
          <p style={{ fontSize: '15px', color: 'var(--text-secondary)', maxWidth: '720px', marginTop: '8px', lineHeight: 1.6 }}>
            Start with the curriculum preview and disclosures. The JustMarkets affiliate link is optional; Velarion may receive compensation under the applicable partner agreement. Full lessons, assessments, account linking, and trading are unavailable in this release.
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
                  fontSize: '18px',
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
                MANDATORY BROKER REGISTRATION
              </span>
            </div>
            <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px' }}>
              Optional JustMarkets link
            </h2>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 16px' }}>
              If you choose to visit JustMarkets, use link/code <strong className="mono-nums" style={{ color: 'var(--accent-gold)' }}>{DEFAULT_PARTNER_CONFIG.primaryCode}</strong>. JustMarkets manages account registration and broker services. Using the link does not unlock Velarion trading.
            </p>
            <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' }}>
              <a
                href={DEFAULT_PARTNER_CONFIG.primaryLink}
                target="_blank"
                rel="noopener noreferrer sponsored"
                style={{
                  padding: '10px 20px',
                  fontSize: '13px',
                  fontWeight: 700,
                  backgroundColor: 'var(--accent-gold)',
                  color: '#000000',
                  borderRadius: '6px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                Create an account &rarr;
              </a>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono, monospace)' }}>
                Official Partner Code: {DEFAULT_PARTNER_CONFIG.primaryCode}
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
                  fontSize: '18px',
                  fontWeight: 800,
                  color: 'var(--accent-green)',
                  background: 'var(--accent-green-subtle)',
                  padding: '4px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--accent-green-border)',
                }}
              >
                STEP 02
              </span>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                NO BROKER LINKING IN THIS RELEASE
              </span>
            </div>
            <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px' }}>
              Explore Velarion
            </h2>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 16px' }}>
              Browse curriculum summaries and read the affiliate and risk disclosures. Velarion sign-in does not connect a broker account. Do not send broker passwords to Velarion.
            </p>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: '16px',
                marginBottom: '16px',
              }}
            >
              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '16px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-gold)', textTransform: 'uppercase' }}>BROKER ACCOUNT</span>
                <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0' }}>Not connected</div>
                <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: 0 }}>
                  Velarion does not currently link JustMarkets accounts.
                </p>
              </div>

              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '16px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase' }}>PREVIEW ACCESS</span>
                <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0' }}>No broker login needed</div>
                <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: 0 }}>
                  Use the public preview without linking or sharing broker credentials.
                </p>
              </div>

              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '8px', padding: '16px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase' }}>ACCOUNT ID</span>
                <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0' }}>Not requested</div>
                <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: 0 }}>
                  You do not need to provide an MT5 ID to view the current curriculum summaries.
                </p>
              </div>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
              Member account verification and broker linking are unavailable in this release.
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
                  fontSize: '18px',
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
                FUNDING CHECKPOINT AFTER LESSON 5
              </span>
            </div>
            <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px' }}>
              Full lessons are unavailable
            </h2>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 16px' }}>
              The current release offers curriculum summaries only. Full lessons and assessments are not available. Do not deposit money to unlock Velarion features.
            </p>
            <Link
              href="/school-preview"
              style={{
                fontSize: '13px',
                fontWeight: 600,
                color: 'var(--accent-gold)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <span>Preview School Curriculum Checkpoints</span>
              <span aria-hidden="true">&rarr;</span>
            </Link>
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
                  fontSize: '18px',
                  fontWeight: 800,
                  color: 'var(--accent-gold)',
                  background: 'var(--accent-gold-subtle)',
                  padding: '4px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-accent)',
                }}
              >
                STEP 04
              </span>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                ACCOUNT LINKING UNAVAILABLE
              </span>
            </div>
            <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px' }}>
              Member accounts are not linked
            </h2>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 16px' }}>
              Account linking is unavailable. Registration at JustMarkets or a Velarion login does not verify broker ownership, enroll you in full lessons, or authorize trading.
            </p>
            <div
              style={{
                background: 'var(--bg-surface-2)',
                border: '1px solid var(--border-default)',
                borderRadius: '8px',
                padding: '14px 18px',
                fontSize: '12.5px',
                color: 'var(--text-secondary)',
              }}
            >
              <strong style={{ color: 'var(--text-primary)' }}>Account security: </strong>
              Never share your broker password, investor password, PIN, or one-time code with Velarion.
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
                  fontSize: '18px',
                  fontWeight: 800,
                  color: '#0369A1',
                  background: 'rgba(3, 105, 161, 0.1)',
                  padding: '4px 12px',
                  borderRadius: '6px',
                  border: '1px solid rgba(3, 105, 161, 0.25)',
                }}
              >
                STEP 05
              </span>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                NOT AVAILABLE
              </span>
            </div>
            <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px' }}>
              Automated trading is unavailable
            </h2>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 16px' }}>
              Velarion does not currently connect member MT5 accounts or send broker orders. JustMarkets handles its own accounts, deposits, withdrawals, and trading. Trading involves risk; no results are promised.
            </p>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <Link
                href="/risk-and-performance"
                style={{
                  padding: '10px 18px',
                  fontSize: '13px',
                  fontWeight: 600,
                  border: '1px solid var(--border-default)',
                  backgroundColor: 'var(--bg-card)',
                  color: 'var(--text-primary)',
                  borderRadius: '6px',
                }}
              >
                Review Risk &amp; Performance Audit &rarr;
              </Link>
              <Link
                href="/login"
                style={{
                  padding: '10px 20px',
                  fontSize: '13px',
                  fontWeight: 700,
                  backgroundColor: 'var(--accent-gold)',
                  color: '#000000',
                  borderRadius: '6px',
                }}
              >
                Sign In to Member Portal &rarr;
              </Link>
            </div>
          </div>

        </div>
      </section>

      {/* Footer Risk Notice */}
      <section style={{ backgroundColor: 'var(--bg-surface-2)', borderTop: '1px solid var(--border-default)', padding: '28px 24px' }}>
        <div style={{ maxWidth: '1080px', margin: '0 auto', fontSize: '12px', color: 'var(--text-muted)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>Risk Disclosure: </strong>
          Trading leveraged products involves risk of loss. Velarion may receive compensation under the applicable JustMarkets partner agreement when you use our link or code; this may create a commercial incentive. <Link href="/legal/ib-disclosure">Read the affiliate disclosure</Link>.
        </div>
      </section>
    </div>
  );
}
