import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';

export const metadata: Metadata = {
  title: 'How It Works | The 6-Step Learner Journey | Velarion Markets',
  description: 'Understand the Velarion Markets pathway: from free foundational Forex education and demo practice to disciplined market analysis and broker options.',
};

const steps = [
  {
    num: '01',
    stage: 'DISCOVER',
    title: 'Understand Forex Trading and What Velarion Offers',
    summary: 'Explore our educational framework and discover how financial markets operate. Understand currency pairs, exchange mechanics, and how disciplined traders approach market analysis without emotional bias.',
    details: [
      'Learn what the foreign exchange market is and who participates in global currency flows.',
      'Understand the difference between speculative gambling and structured, probability-based trading.',
      'Explore Velarion’s educational philosophy: clarity before capital.'
    ],
    actionText: 'Explore Platform Overview',
    actionHref: '/about'
  },
  {
    num: '02',
    stage: 'REGISTER',
    title: 'Create Your Free Velarion Learning Account',
    summary: 'Register for a free Velarion student account with your email. No broker registration, credit card, or financial deposit is required to access our educational curriculum.',
    details: [
      'Quick registration requiring only your email and a secure password.',
      'Instant access to all 30 lessons across five progressive stages.',
      'Personal progress tracking saved across devices.'
    ],
    actionText: 'Create Free Account',
    actionHref: '/login?mode=signup'
  },
  {
    num: '03',
    stage: 'LEARN',
    title: 'Follow Structured Lessons and Develop Your Understanding',
    summary: 'Progress through our 30-lesson syllabus. Start with absolute fundamentals &mdash; pips, spreads, lot sizing, and margin &mdash; and advance to candlestick patterns, Smart Money Concepts, and risk-to-reward ratios.',
    details: [
      'Stage 01: Forex Fundamentals (Lessons 1-7)',
      'Stage 02: Technical Analysis & Order Execution (Lessons 8-14)',
      'Stage 03: Market Structure & Smart Money Concepts (Lessons 15-20)',
      'Stage 04: Trading Strategies & Risk Architecture (Lessons 21-25)',
      'Stage 05: Psychology & System Evaluation (Lessons 26-30)'
    ],
    actionText: 'Start Forex Academy',
    actionHref: '/academy'
  },
  {
    num: '04',
    stage: 'PRACTISE',
    title: 'Practise in Simulated Demo Environments Without Risking Capital',
    summary: 'Before risking a single dollar of real financial capital, apply your analytical skills using simulated demo trading accounts. Test order entry, stop-loss placement, and risk governors in live market conditions without financial risk.',
    details: [
      'Learn to navigate MetaTrader 5 order tickets with virtual funds.',
      'Test trading plan rules across different market sessions (London & New York).',
      'Track trade outcomes in an objective journal to measure analytical consistency.'
    ],
    actionText: 'Study Demo Trading (Lesson 12)',
    actionHref: '/academy/lesson-12'
  },
  {
    num: '05',
    stage: 'EXPLORE YOUR OPTIONS',
    title: 'Explore Broker Options and Review Our JustMarkets Partnership',
    summary: 'When learners feel ready to transition from demo practice to live markets, they can explore suitable broker options. Velarion maintains an affiliate partnership with JustMarkets.',
    details: [
      'JustMarkets provides independent brokerage services, MT5 connectivity, and segregated client fund custody.',
      'Registering via our partner link (Code: tohstb0d83) helps support the ongoing development of Velarion education.',
      'Velarion never holds deposits or manages accounts &mdash; 100% of capital custody remains with your regulated broker.'
    ],
    actionText: 'Read Partner Disclosure',
    actionHref: '/legal/ib-disclosure'
  },
  {
    num: '06',
    stage: 'CONTINUE DEVELOPING',
    title: 'Refine Your Discipline and Maintain Long-Term Risk Governors',
    summary: 'Trading development is a continuous craft. Keep reviewing lessons, analyzing market structure, adhering to strict mathematical position sizing, and managing drawdown limits.',
    details: [
      'Enforce strict risk-to-reward ratios on every trade idea.',
      'Review historical performance audits to understand why win rate alone does not ensure profitability.',
      'Utilize analytical tools and the AI Learning Assistant to sharpen market comprehension.'
    ],
    actionText: 'Review Risk Audit',
    actionHref: '/risk-and-performance'
  }
];

export default function HowItWorksPage() {
  return (
    <div style={{ backgroundColor: 'var(--bg-base)', minHeight: '100vh', color: 'var(--text-primary)' }}>
      {/* Header Banner */}
      <section style={{ borderBottom: '1px solid var(--border-default)', padding: '64px 24px 56px', backgroundColor: 'var(--bg-surface-1)' }}>
        <div style={{ maxWidth: '1080px', margin: '0 auto' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '4px 12px', background: 'var(--accent-gold-subtle)', border: '1px solid var(--border-accent)', borderRadius: '6px', marginBottom: '16px' }}>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--accent-gold)', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase' }}>
              THE LEARNER PATHWAY
            </span>
          </div>
          <h1 style={{ fontSize: '36px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.5px', marginBottom: '14px' }}>
            How Velarion Works
          </h1>
          <p style={{ fontSize: '16px', color: 'var(--text-secondary)', maxWidth: '780px', lineHeight: 1.7, margin: 0 }}>
            Our structured 6-step framework prioritizes comprehensive education, simulated demo practice, and disciplined risk management before any capital decision.
          </p>
        </div>
      </section>

      {/* Main 6-Step Pathway */}
      <section style={{ padding: '64px 24px 96px', maxWidth: '1080px', margin: '0 auto' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
          {steps.map((step) => (
            <article
              key={step.num}
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-default)',
                borderRadius: '12px',
                padding: '36px 32px',
                boxShadow: '0 4px 15px rgba(0, 0, 0, 0.03)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
                <span
                  className="mono-nums"
                  style={{
                    fontSize: '13px',
                    fontWeight: 800,
                    color: 'var(--accent-gold)',
                    background: 'var(--accent-gold-subtle)',
                    padding: '4px 12px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-accent)',
                  }}
                >
                  STEP {step.num}
                </span>
                <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  {step.stage}
                </span>
              </div>

              <h2 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 12px', lineHeight: 1.3 }}>
                {step.title}
              </h2>

              <p style={{ fontSize: '15px', color: 'var(--text-secondary)', lineHeight: 1.65, margin: '0 0 20px' }}>
                {step.summary}
              </p>

              <div
                style={{
                  background: 'var(--bg-surface-1)',
                  border: '1px solid var(--border-default)',
                  borderRadius: '8px',
                  padding: '20px 24px',
                  marginBottom: '24px',
                }}
              >
                <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-gold)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '10px' }}>
                  Key Milestones &amp; Focus Areas
                </div>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13.5px', color: 'var(--text-primary)', display: 'flex', flexDirection: 'column', gap: '8px', lineHeight: 1.55 }}>
                  {step.details.map((detail, idx) => (
                    <li key={idx}>{detail}</li>
                  ))}
                </ul>
              </div>

              <div>
                <Link
                  href={step.actionHref}
                  className="btn btn-secondary"
                  style={{
                    padding: '10px 20px',
                    fontSize: '13px',
                    fontWeight: 600,
                    borderRadius: '6px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    textDecoration: 'none',
                  }}
                >
                  {step.actionText} &rarr;
                </Link>
              </div>
            </article>
          ))}
        </div>

        {/* Broker Partnership Transparency Note */}
        <div
          style={{
            marginTop: '48px',
            background: 'var(--bg-surface-1)',
            border: '1px solid var(--border-accent)',
            borderRadius: '12px',
            padding: '32px',
          }}
        >
          <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700, color: 'var(--accent-gold)', textTransform: 'uppercase', marginBottom: '8px' }}>
            BROKER PARTNERSHIP &amp; CUSTODY DISCLOSURE
          </div>
          <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 12px' }}>
            Transparent Affiliate Relationship with JustMarkets
          </h3>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.7, margin: '0 0 16px' }}>
            Velarion Markets has an affiliate partnership with JustMarkets. Individuals who choose to open an account through our referral link (Partner Code: <code className="mono-nums" style={{ color: 'var(--accent-gold)' }}>{DEFAULT_PARTNER_CONFIG.primaryCode}</code>) may help support the development and maintenance of our educational platform. Velarion may receive compensation based on qualifying referral activity.
          </p>
          <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', lineHeight: 1.6, margin: '0 0 24px' }}>
            Velarion is an independent education provider, not a broker or financial custodian. We never accept customer deposits, never manage trading accounts, and never request broker master passwords. Your broker account, deposits, withdrawals, and trade executions are handled directly by JustMarkets under its applicable terms and regulatory licenses.
          </p>

          <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
            <Link href="/academy" className="btn btn-primary" style={{ padding: '12px 24px', fontSize: '13.5px', fontWeight: 700 }}>
              Start Learning Free &rarr;
            </Link>
            <Link href="/legal/ib-disclosure" className="btn btn-ghost" style={{ border: '1px solid var(--border-default)', fontSize: '13px' }}>
              Read Full Partner Disclosure
            </Link>
            <Link href="/legal/risk-disclosure" className="btn btn-ghost" style={{ border: '1px solid var(--border-default)', fontSize: '13px' }}>
              Review Trading Risks
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
