import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of Service | Velarion Markets',
  description: 'Terms for using Velarion’s education and affiliate platform.',
};

export default function TermsPage() {
  return (
    <div style={{ maxWidth: '880px', margin: '48px auto 80px', padding: '0 24px' }}>
      <nav aria-label="Breadcrumb" style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '20px' }}>
        <Link href="/" style={{ color: 'var(--text-secondary)' }}>Home</Link>
        <span style={{ margin: '0 8px' }}>/</span>
        <span style={{ color: 'var(--text-primary)' }}>Terms of Service</span>
      </nav>

      <span className="section-eyebrow">Legal Agreement</span>
      <h1 style={{ fontSize: '32px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '16px', letterSpacing: '-0.5px' }}>
        Terms of Service
      </h1>
      <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '32px' }}>
        Local review draft: October 21, 2026 &bull; Not published
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '28px', color: 'var(--text-secondary)', lineHeight: 1.7, fontSize: '14px' }}>
        <section>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '10px' }}>
            1. Nature of the Service
          </h2>
          <p>
            Velarion is an independent education and quantitative trading technology platform. Members can access educational materials, analyze market data, and synchronize with regulated partner brokers such as JustMarkets. Brokerage services, order execution, deposits, and account custody are provided directly and exclusively by JustMarkets under its own client agreements.
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '10px' }}>
            2. Affiliate Relationship
          </h2>
          <p>
            Use of the JustMarkets link is optional. Velarion may receive compensation under the applicable partner agreement when you use the link or partner code. Terms, qualifying activity, and any payment are determined by that agreement. This relationship may create a commercial incentive. <Link href="/legal/ib-disclosure">Read the affiliate disclosure.</Link>
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '10px' }}>
            3. Independent Account Custody &amp; Withdrawal Authority
          </h2>
          <p>
            JustMarkets handles its own client accounts, deposits, withdrawals, and orders. Do not share your broker password, investor password, or withdrawal credentials with Velarion.
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '10px' }}>
            4. Automated Trading Activation &amp; Risk Governance
          </h2>
          <p>
            Linking, funding or completing School does not initiate trading. Future automation requires independent execution-account ownership verification, separate account-scoped explicit consent, confirmed risk settings, operational approval and exact authenticated worker acknowledgement. Demo testing, automation and live trading remain disabled here. No income while studying or future profitability is guaranteed; automation may lose the entire deposit. Financial control over deposits and withdrawals remains with you directly at the broker.
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '10px' }}>
            5. No Financial or Investment Advice
          </h2>
          <p>
            All quantitative signals, market analyses, diagrams, and educational lessons are provided strictly for informational and educational purposes. Past performance, backtest simulations, and hypothetical compounding models do not guarantee future performance. You acknowledge that trading leveraged contracts involves high risk of loss.
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '10px' }}>
            6. Availability and Local Requirements
          </h2>
          <p>
            Velarion provides education and platform features as made available. Features may differ by location. You are responsible for checking the requirements that apply where you live before using any broker service. JustMarkets provides its own brokerage services under its client agreements; Velarion does not manage broker accounts or funds.
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '10px' }}>
            7. Limitation of Liability
          </h2>
          <p>
            Velarion Markets and its operators shall not be liable for any direct, indirect, incidental, or consequential losses resulting from trading execution, broker slippage, internet disconnections, software bugs, or market volatility.
          </p>
        </section>
      </div>
    </div>
  );
}
