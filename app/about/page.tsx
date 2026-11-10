import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';

export const metadata: Metadata = {
  title: 'About Velarion Markets | Forex Education & Trading Development',
  description: 'Learn about Velarion Markets: our mission to provide structured Forex education, risk management discipline, and transparent market development.',
};

export default function AboutPage() {
  return (
    <div style={{ backgroundColor: 'var(--bg-base)', minHeight: '100vh', color: 'var(--text-primary)' }}>
      {/* Header Banner */}
      <section style={{ borderBottom: '1px solid var(--border-default)', padding: '64px 24px 56px', backgroundColor: 'var(--bg-surface-1)' }}>
        <div style={{ maxWidth: '1080px', margin: '0 auto' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '4px 12px', background: 'var(--accent-gold-subtle)', border: '1px solid var(--border-accent)', borderRadius: '6px', marginBottom: '16px' }}>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--accent-gold)', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase' }}>
              ABOUT VELARION MARKETS
            </span>
          </div>
          <h1 style={{ fontSize: '36px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.5px', marginBottom: '16px' }}>
            Knowledge First. Skills Built. Disciplined Execution.
          </h1>
          <p style={{ fontSize: '16px', color: 'var(--text-secondary)', maxWidth: '780px', lineHeight: 1.7, margin: 0 }}>
            Velarion Markets is a Forex education and trading development platform created to help individuals understand financial markets, develop practical analytical skills, and approach trading with consistent discipline.
          </p>
        </div>
      </section>

      {/* Main Content */}
      <section style={{ padding: '64px 24px 96px', maxWidth: '1080px', margin: '0 auto' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '48px' }}>
          
          {/* Mission & Purpose */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-default)',
            borderRadius: '12px',
            padding: '36px 32px',
          }}>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--accent-gold)', fontWeight: 700, textTransform: 'uppercase' }}>
              OUR MISSION
            </span>
            <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', margin: '10px 0 16px' }}>
              Bridging the Gap Between Education and Practical Trading
            </h2>
            <p style={{ fontSize: '15px', color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: '16px' }}>
              Most retail traders enter the financial markets without a structured curriculum or an understanding of mathematical risk. The result is often rapid capital depletion and psychological frustration.
            </p>
            <p style={{ fontSize: '15px', color: 'var(--text-secondary)', lineHeight: 1.7, margin: 0 }}>
              Velarion was built on a different principle: <strong>clarity before capital</strong>. We provide a complete 30-lesson structured programme starting with absolute fundamentals &mdash; bid/ask spreads, pips, and order types &mdash; moving through technical analysis and Smart Money Concepts, and culminating in advanced risk management and trading psychology.
            </p>
          </div>

          {/* Core Values Grid */}
          <div>
            <div style={{ marginBottom: '24px' }}>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--accent-gold)', fontWeight: 700, textTransform: 'uppercase' }}>
                FOUNDATIONAL VALUES
              </span>
              <h2 style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-primary)', margin: '8px 0 0' }}>
                What Sets Velarion Apart
              </h2>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '10px', padding: '24px' }}>
                <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--accent-gold)', textTransform: 'uppercase', marginBottom: '8px' }}>
                  01. Structure Over Hype
                </div>
                <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px' }}>
                  Step-by-Step Learning
                </h3>
                <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
                  A syllabus sequenced from basic definitions to professional market mechanics. Each lesson includes clear objectives, visual diagrams, and comprehension checks.
                </p>
              </div>

              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '10px', padding: '24px' }}>
                <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--accent-gold)', textTransform: 'uppercase', marginBottom: '8px' }}>
                  02. 100% Non-Custodial
                </div>
                <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px' }}>
                  Your Capital Stays With Your Broker
                </h3>
                <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
                  Velarion never holds deposits, never manages trading funds, and never requests your broker master password. Your capital remains under your complete control with your chosen broker.
                </p>
              </div>

              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '10px', padding: '24px' }}>
                <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--accent-gold)', textTransform: 'uppercase', marginBottom: '8px' }}>
                  03. Mathematical Risk First
                </div>
                <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px' }}>
                  Strict Risk Governors
                </h3>
                <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
                  We teach that win rate alone does not ensure survival. We emphasize risk-to-reward asymmetry, position sizing formulas, drawdown limits, and psychological discipline.
                </p>
              </div>

              <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '10px', padding: '24px' }}>
                <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--accent-gold)', textTransform: 'uppercase', marginBottom: '8px' }}>
                  04. Transparent Partnership
                </div>
                <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px' }}>
                  Disclosed Broker Relationship
                </h3>
                <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
                  We disclose our affiliate partnership with JustMarkets openly. Using our link supports platform education, but is never required to access learning materials.
                </p>
              </div>
            </div>
          </div>

          {/* Three Integrated Offerings */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-default)',
            borderRadius: '12px',
            padding: '36px 32px',
          }}>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--accent-gold)', fontWeight: 700, textTransform: 'uppercase' }}>
              OUR PRODUCT SUITE
            </span>
            <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', margin: '10px 0 24px' }}>
              What Velarion Delivers
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                <span style={{ fontSize: '12px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 800, color: 'var(--accent-gold)', background: 'var(--accent-gold-subtle)', padding: '4px 10px', borderRadius: '4px' }}>
                  ACADEMY
                </span>
                <div>
                  <h3 style={{ fontSize: '17px', fontWeight: 700, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                    Forex School (30-Lesson Programme)
                  </h3>
                  <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
                    Structured courses for beginners and intermediate traders covering currency mechanics, chart analysis, order blocks, fair value gaps, session killzones, and trade journaling.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                <span style={{ fontSize: '12px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 800, color: 'var(--accent-gold)', background: 'var(--accent-gold-subtle)', padding: '4px 10px', borderRadius: '4px' }}>
                  STRATEGIES
                </span>
                <div>
                  <h3 style={{ fontSize: '17px', fontWeight: 700, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                    Systematic Trading Methodologies
                  </h3>
                  <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
                    Documented analytical frameworks including Trend Pullback, Session Breakout, Liquidity Sweep, and Mean Reversion models calibrated for spot gold (XAUUSD) and forex pairs.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                <span style={{ fontSize: '12px', fontFamily: 'var(--font-mono, monospace)', fontWeight: 800, color: 'var(--accent-gold)', background: 'var(--accent-gold-subtle)', padding: '4px 10px', borderRadius: '4px' }}>
                  TECHNOLOGY
                </span>
                <div>
                  <h3 style={{ fontSize: '17px', fontWeight: 700, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                    Analytical &amp; Charting Tools
                  </h3>
                  <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
                    TradingView charting integration, real-time market data streaming, and quantitative risk calculators designed to assist analysis rather than replace human judgment.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Broker Partnership Notice */}
          <div style={{
            background: 'var(--bg-surface-1)',
            border: '1px solid var(--border-accent)',
            borderRadius: '10px',
            padding: '28px 30px',
          }}>
            <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px' }}>
              Our Broker Partnership
            </h3>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.7, margin: '0 0 14px' }}>
              Velarion Markets maintains an affiliate partnership with JustMarkets. Individuals who choose to open an account through our referral link (Partner Code: <code className="mono-nums" style={{ color: 'var(--accent-gold)' }}>{DEFAULT_PARTNER_CONFIG.primaryCode}</code>) may help support the development and maintenance of our educational platform.
            </p>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.6, margin: 0 }}>
              Velarion is not a broker, does not take deposits, and does not execute trades for clients. Your broker account, deposits, and withdrawals are managed strictly by JustMarkets under its applicable terms and conditions.
            </p>
          </div>

          {/* Action CTAs */}
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
            <Link href="/academy" className="btn btn-primary" style={{ padding: '14px 28px', fontSize: '14.5px', fontWeight: 700 }}>
              Start Learning Free &rarr;
            </Link>
            <Link href="/strategies" className="btn btn-secondary" style={{ padding: '14px 24px', fontSize: '14.5px' }}>
              Explore Trading Strategies
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
