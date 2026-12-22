'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useActivePartner } from '@/components/providers/PartnerProvider';

export default function Footer() {
  const pathname = usePathname();
  const partner = useActivePartner();
  const isMemberApp =
    pathname.startsWith('/overview') ||
    pathname.startsWith('/accounts') ||
    pathname.startsWith('/automation') ||
    pathname.startsWith('/activity') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/control');

  if (isMemberApp) return null;

  const partnerLink = partner.link;
  const partnerCode = partner.code;

  return (
    <footer className="footer rd-footer" role="contentinfo">
      <div className="rd-container">
        <div className="rd-footer-top">
          {/* Brand Column */}
          <div>
            <Link href="/" className="rd-footer-brand-row" style={{ display: 'inline-flex', alignItems: 'center', gap: '12px' }}>
              <picture>
                <source srcSet="/velarion_brand_dark.webp" type="image/webp" />
                <img
                  src="/velarion_brand_dark.png"
                  alt="Velarion Academy"
                  width={152}
                  height={40}
                  style={{ height: '36px', width: 'auto', display: 'block', objectFit: 'contain' }}
                />
              </picture>
            </Link>
            <div style={{ marginTop: '-6px', marginBottom: '12px' }}>
              <span className="rd-footer-brand-sub">Forex Education &amp; Trading Development</span>
            </div>

            <p className="rd-footer-desc">
              A structured Forex education and trading development platform helping individuals understand financial markets, develop analytical skills, and approach trading with discipline.
            </p>

            <div>
              <div className="rd-footer-custody-badge">
                <span>Funds remain with regulated broker &bull; Non-custodial</span>
              </div>
            </div>

            <div>
              <a
                href={partnerLink}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="rd-footer-partner-btn"
              >
                <span>Broker Partner Details</span>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </a>
            </div>
          </div>

          {/* Column 1: Forex Academy */}
          <div>
            <h3 className="rd-footer-col-title">Forex Academy</h3>
            <ul className="rd-footer-links">
              <li>
                <Link href="/academy">48-Lesson Curriculum</Link>
              </li>
              <li>
                <Link href="/academy/syllabus">Syllabus at a Glance</Link>
              </li>
              <li>
                <Link href="/academy/glossary">Trading Glossary</Link>
              </li>
              <li>
                <Link href="/academy/lesson-1">01. Forex Fundamentals</Link>
              </li>
              <li>
                <Link href="/academy/lesson-10">02. Technical Analysis</Link>
              </li>
              <li>
                <Link href="/academy/lesson-19">03. Smart Money Concepts</Link>
              </li>
              <li>
                <Link href="/academy/lesson-27">04. Trading Strategies</Link>
              </li>
              <li>
                <Link href="/academy/lesson-34">05. Risk &amp; Psychology</Link>
              </li>
              <li>
                <Link href="/academy/lesson-41">06. Order Flow &amp; GEX</Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Platform & Tools */}
          <div>
            <h3 className="rd-footer-col-title">Platform &amp; Tools</h3>
            <ul className="rd-footer-links">
              <li>
                <Link href="/strategies">Trading Strategies</Link>
              </li>
              <li>
                <Link href="/technology">Trading Technology</Link>
              </li>
              <li>
                <Link href="/connect">Connect Free &amp; EA Download</Link>
              </li>
              <li>
                <Link href="/terminal">Trading Terminal</Link>
              </li>
              <li>
                <Link href="/how-it-works">How Velarion Works</Link>
              </li>
              <li>
                <Link href="/about">About Velarion</Link>
              </li>
              <li>
                <Link href="/risk-and-performance">Risk &amp; Performance Audit</Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Transparency & Legal */}
          <div>
            <h3 className="rd-footer-col-title">Transparency &amp; Legal</h3>
            <ul className="rd-footer-links">
              <li>
                <Link href="/legal/terms">Terms of Service</Link>
              </li>
              <li>
                <Link href="/legal/privacy">Privacy Policy</Link>
              </li>
              <li>
                <Link href="/legal/risk-disclosure">Risk Disclosure</Link>
              </li>
              <li>
                <Link href="/legal/ib-disclosure">Affiliate Disclosure</Link>
              </li>
              <li>
                <Link href="/legal/complaints">Support &amp; Inquiries</Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Two-column Risk Warning + Broker Disclosure */}
        <div className="rd-footer-disclosures">
          <p style={{ margin: 0 }}>
            <strong>Risk Warning:</strong> Leveraged Forex and CFD trading carries high risk of capital loss. Educational materials and analytical tools are provided strictly for training purposes and do not constitute financial advice.
          </p>
          <p style={{ margin: 0 }}>
            <strong>Broker Disclosure:</strong> Velarion is an independent educational platform, not a broker or financial custodian. We maintain an affiliate referral relationship with JustMarkets (Partner Code: <code className="mono-nums" style={{ color: 'var(--rd-gold)', fontWeight: 700 }}>{partnerCode}</code>) and may receive compensation from qualifying account activity. All broker accounts, deposits, and orders are managed directly by JustMarkets.
          </p>
        </div>

        {/* Bottom Copyright & Links */}
        <div className="rd-footer-bottom">
          <span>&copy; {new Date().getFullYear()} Velarion Academy. All rights reserved.</span>
          <div className="rd-footer-bottom-links">
            <Link href="/legal/risk-disclosure">Risk Disclosure</Link>
            <Link href="/legal/ib-disclosure">Affiliate Disclosure</Link>
            <span className="mono-nums">Affiliate Code: {partnerCode}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
