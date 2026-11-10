'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';

export default function Footer() {
  const pathname = usePathname();
  // Do not render on member-only portal dashboards
  const isMemberApp =
    pathname.startsWith('/overview') ||
    pathname.startsWith('/accounts') ||
    pathname.startsWith('/automation') ||
    pathname.startsWith('/activity') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/control');

  if (isMemberApp) return null;

  const partnerLink = DEFAULT_PARTNER_CONFIG.primaryLink;

  return (
    <footer
      className="footer"
      style={{
        background: 'var(--bg-surface-1)',
        borderTop: '1px solid var(--border-default)',
        padding: '56px 24px 40px',
        marginTop: 'auto',
      }}
    >
      <div className="footer-container" style={{ maxWidth: '1240px', margin: '0 auto' }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '36px',
          marginBottom: '44px'
        }}>
          {/* Brand Column */}
          <div>
            <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', marginBottom: '14px', textDecoration: 'none' }}>
              <picture>
                <source srcSet="/velarion_emblem_dark.webp" type="image/webp" />
                <img
                  src="/velarion_emblem_dark.png"
                  alt="Velarion Emblem"
                  width={34}
                  height={34}
                  style={{ width: '34px', height: '34px', objectFit: 'contain', marginRight: '10px' }}
                />
              </picture>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '0.8px' }}>
                  VELARION MARKETS
                </span>
                <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.5px' }}>
                  FOREX EDUCATION &amp; TRADING DEVELOPMENT
                </span>
              </div>
            </Link>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.65, maxWidth: '340px' }}>
              A structured Forex education and trading development platform helping individuals understand financial markets, develop analytical skills, and approach trading with discipline.
            </p>
            <div style={{ marginTop: '16px' }}>
              <span className="status-badge status-neutral" style={{ fontSize: '10.5px' }}>
                FUNDS REMAIN WITH REGULATED BROKER &bull; NON-CUSTODIAL
              </span>
            </div>
          </div>

          {/* Forex Academy Column */}
          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-gold)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '14px' }}>
              Forex Academy
            </div>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <li>
                <Link href="/academy" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>30-Lesson Curriculum</Link>
              </li>
              <li>
                <Link href="/academy/lesson-1" style={{ color: 'var(--text-secondary)' }}>01. Forex Fundamentals</Link>
              </li>
              <li>
                <Link href="/academy/lesson-8" style={{ color: 'var(--text-secondary)' }}>02. Technical Analysis</Link>
              </li>
              <li>
                <Link href="/academy/lesson-15" style={{ color: 'var(--text-secondary)' }}>03. Smart Money Concepts</Link>
              </li>
              <li>
                <Link href="/academy/lesson-21" style={{ color: 'var(--text-secondary)' }}>04. Trading Strategies</Link>
              </li>
              <li>
                <Link href="/academy/lesson-26" style={{ color: 'var(--text-secondary)' }}>05. Risk &amp; Psychology</Link>
              </li>
            </ul>
          </div>

          {/* Platform & Methodology */}
          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '14px' }}>
              Platform &amp; Tools
            </div>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <li>
                <Link href="/strategies" style={{ color: 'var(--text-secondary)' }}>Trading Strategies</Link>
              </li>
              <li>
                <Link href="/terminal" style={{ color: 'var(--text-secondary)' }}>Trading Technology</Link>
              </li>
              <li>
                <Link href="/how-it-works" style={{ color: 'var(--text-secondary)' }}>How Velarion Works</Link>
              </li>
              <li>
                <Link href="/about" style={{ color: 'var(--text-secondary)' }}>About Velarion</Link>
              </li>
              <li>
                <Link href="/risk-and-performance" style={{ color: 'var(--text-secondary)' }}>Risk &amp; Performance Audit</Link>
              </li>
            </ul>
          </div>

          {/* Legal & Compliance Disclosures */}
          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '14px' }}>
              Transparency &amp; Legal
            </div>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <li>
                <Link href="/legal/terms" style={{ color: 'var(--text-secondary)' }}>Terms of Service</Link>
              </li>
              <li>
                <Link href="/legal/privacy" style={{ color: 'var(--text-secondary)' }}>Privacy Policy</Link>
              </li>
              <li>
                <Link href="/legal/risk-disclosure" style={{ color: 'var(--text-secondary)' }}>Risk Disclosure</Link>
              </li>
              <li>
                <Link href="/legal/ib-disclosure" style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Affiliate Disclosure</Link>
              </li>
              <li>
                <Link href="/legal/complaints" style={{ color: 'var(--text-secondary)' }}>Support &amp; Inquiries</Link>
              </li>
            </ul>
            <div style={{ marginTop: '16px' }}>
              <a
                href={partnerLink}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="btn btn-secondary"
                style={{ fontSize: '11.5px', padding: '6px 12px', display: 'inline-block' }}
              >
                Broker Partner Details &rarr;
              </a>
            </div>
          </div>
        </div>

        {/* Streamlined Regulatory & Affiliate Transparency */}
        <div style={{
          borderTop: '1px solid var(--border-default)',
          paddingTop: '18px',
          fontSize: '11px',
          color: 'var(--text-muted)',
          lineHeight: 1.55
        }}>
          <p style={{ marginBottom: '8px' }}>
            <strong>Risk Warning:</strong> Leveraged Forex and CFD trading carries high risk of capital loss. Educational materials and analytical tools are provided strictly for training purposes and do not constitute financial advice.
          </p>
          <p style={{ marginBottom: '12px' }}>
            <strong>Broker Disclosure:</strong> Velarion is an independent educational platform, not a broker or financial custodian. We maintain an affiliate referral relationship with JustMarkets (Partner Code: <code className="mono-nums" style={{ color: 'var(--accent-gold)' }}>{DEFAULT_PARTNER_CONFIG.primaryCode}</code>) and may receive compensation from qualifying account activity. All broker accounts, deposits, and orders are managed directly by JustMarkets.
          </p>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '11px' }}>
            <span>&copy; {new Date().getFullYear()} Velarion Markets. All rights reserved.</span>
            <span className="mono-nums">Affiliate Code: {DEFAULT_PARTNER_CONFIG.primaryCode}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
