import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';
import { getPartnerRotationState } from '@/lib/server/partner-store';

export const metadata: Metadata = {
  title: 'Affiliate & Conflict Disclosure | Velarion',
  description: 'How Velarion’s JustMarkets affiliate relationship may be compensated and what it means for visitors.',
};

export const dynamic = 'force-dynamic';

export default async function IbDisclosurePage() {
  const partnerState = await getPartnerRotationState();
  const activePartnerCode = partnerState.activeCode || DEFAULT_PARTNER_CONFIG.primaryCode;
  return (
    <div style={{ maxWidth: '880px', margin: '48px auto 80px', padding: '0 24px' }}>
      <nav aria-label="Breadcrumb" style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '20px' }}>
        <Link href="/" style={{ color: 'var(--text-secondary)' }}>Home</Link>
        <span style={{ margin: '0 8px' }}>/</span>
        <span style={{ color: 'var(--text-primary)' }}>Affiliate Disclosure</span>
      </nav>

      <span className="section-eyebrow">Affiliate &amp; Broker Transparency</span>
      <h1 style={{ fontSize: '32px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '16px', letterSpacing: '-0.5px' }}>
        Affiliate Relationship &amp; Conflict of Interest Disclosure
      </h1>
      <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '32px' }}>
        How the affiliate relationship works
      </p>

      {/* Primary Disclosure Callout */}
      <div style={{
        background: 'var(--accent-gold-subtle)',
        border: '1.5px solid var(--border-accent)',
        borderRadius: 'var(--radius-md)',
        padding: '24px',
        marginBottom: '36px'
      }}>
        <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--accent-gold)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
          Affiliate Relationship Summary
        </div>
        <p style={{ fontSize: '13.5px', color: 'var(--text-primary)', lineHeight: 1.6, margin: 0 }}>
          Velarion is an independent education and affiliate platform. <strong>JustMarkets</strong> provides brokerage services and manages client accounts, deposits, withdrawals, and trade execution. Velarion may receive affiliate compensation under the applicable partner agreement when visitors use our referral link or code <code className="mono-nums" style={{ color: 'var(--accent-gold)' }}>{activePartnerCode}</code>.
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '28px', color: 'var(--text-secondary)', lineHeight: 1.7, fontSize: '14px' }}>
        <section>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '10px' }}>
            1. Partner Compensation
          </h2>
          <p>
            The applicable JustMarkets partner agreement determines whether compensation is payable, how referrals qualify, and how any amount is calculated.
          </p>
          <ul style={{ paddingLeft: '20px', marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <li>
              <strong>Qualifying activity:</strong> Registration, identity checks, deposits, or trading activity do not by themselves guarantee a payment to Velarion. Any qualifying conditions are set by the partner agreement.
            </li>
            <li>
              <strong>Compensation model:</strong> The agreement may define referral, activity-based, or other compensation. This disclosure does not promise a specific payment type or amount.
            </li>
            <li>
              <strong>Rates:</strong> No percentage or fixed amount is stated here.
              <span style={{ display: 'block', marginTop: '4px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                Rates and qualifying activity depend on the applicable JustMarkets partner agreement and may change under its terms.
              </span>
            </li>
          </ul>
        </section>

        <section>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '10px' }}>
            2. Inherent Conflict of Interest
          </h2>
          <p>
            An affiliate relationship can create a commercial conflict of interest if compensation depends on referrals or trading activity:
          </p>
          <div style={{
            background: 'var(--bg-surface-1)',
            border: '1px solid var(--border-default)',
            borderRadius: '8px',
            padding: '16px 20px',
            marginTop: '8px'
          }}>
            <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.6 }}>
              If Velarion receives activity-based compensation, it could benefit when eligible referred clients trade, regardless of whether their trades are profitable. Trading frequency does not guarantee a benefit to the client. Visitors should make their own decisions and review the broker’s costs and risks.
            </p>
          </div>
          <p style={{ marginTop: '12px' }}>
            Velarion does not hold client funds or manage broker accounts. The current release does not provide automated order execution. JustMarkets manages account funding and orders, and clients retain control of their broker accounts.
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '10px' }}>
            3. Who Provides Brokerage Services
          </h2>
          <p>
            JustMarkets is responsible for its brokerage services and identifies the contracting legal entity in its client agreement and account-opening documents. Check those documents directly with JustMarkets before opening or funding an account. Velarion is not the broker. Brokerage, client-account, deposit, withdrawal, and order services are provided by JustMarkets under its own terms.
          </p>
        </section>
      </div>
    </div>
  );
}
