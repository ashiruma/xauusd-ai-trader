import React from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Metadata } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { AUTH_COOKIE_NAME, verifySession } from '@/lib/auth';
import { resolveMt5AccountDisplay } from '@/lib/account-utils';
import TradingViewTerminal from '@/components/terminal/TradingViewTerminal';
import { RELEASE_POLICY } from '@/lib/release-policy';

export const metadata: Metadata = {
  title: 'XAUUSD Trading Terminal | Velarion Markets & JustMarkets',
  description: 'Full-scale TradingView real-time charting and JustMarkets ECN execution blotter.',
  robots: { index: false, follow: false },
};

export default async function TerminalPage() {
  const cookieStore = await cookies();

  // 1. Check Supabase Auth
  let supabaseUser: { id: string; email?: string } | null = null;
  let isApproved = false;
  let isAdmin = false;
  let isFunded = false;
  let mt5AccountFromProfile: string | null = null;

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) {
      supabaseUser = data.user;
      const { data: profile } = await supabase
        .from('profiles')
        .select('status, is_admin, mt5_account_id, is_funded')
        .eq('id', data.user.id)
        .maybeSingle();

      const ADMIN_EMAILS = ['ashirumaabala@gmail.com', 'rafnesttonny@gmail.com'];
      const isStaffEmail = data.user.email ? ADMIN_EMAILS.includes(data.user.email.toLowerCase()) : false;
      isAdmin = Boolean(profile?.is_admin) || isStaffEmail;
      isApproved = profile?.status === 'approved' || isAdmin;
      isFunded = Boolean(profile?.is_funded) || isAdmin;
      mt5AccountFromProfile = profile?.mt5_account_id || null;
    }
  } catch {
    // Supabase client fallback
  }

  // 2. Check Admin Master Token or Legacy Session
  const adminSecret = process.env.ADMIN_MASTER_SECRET;
  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  const legacyToken = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  const legacySession = legacyToken ? await verifySession(legacyToken) : null;

  const isOwner = Boolean(
    (adminSecret && adminToken === adminSecret) ||
    legacySession?.role === 'admin' ||
    isAdmin
  );

  const isAuthenticated = Boolean(isOwner || supabaseUser || legacySession);

  if (!isAuthenticated) {
    redirect('/login?redirect=/terminal');
  }

  const isTerminalUnlocked = isOwner || isFunded || isApproved || Boolean(mt5AccountFromProfile);

  const adminDefault = process.env.NEXT_PUBLIC_ADMIN_MT5_ACCOUNT || '1200533810';
  const rawCookieAcc = cookieStore.get('velarion_mt5_account')?.value;
  const mt5AccCandidate = rawCookieAcc;
  const resolved = resolveMt5AccountDisplay({
    mt5Account: mt5AccountFromProfile || legacySession?.mt5Account || mt5AccCandidate,
    accountId: legacySession?.accountId,
    isAdmin: isOwner,
  });
  const accountId = !resolved.accountNumber
    ? (isOwner ? adminDefault : 'UNLINKED')
    : resolved.accountNumber;

  // =========================================================================
  // Unlinked / Prospective Member Gate: Value proposition & Broker Connection
  // =========================================================================
  if (!isTerminalUnlocked) {
    return (
      <div
        className="terminal-workspace-wrapper"
        style={{
          minHeight: 'calc(100vh - 64px)',
          backgroundColor: 'var(--bg-base, #07130F)',
          color: 'var(--text-primary, #E7F0EB)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '48px 20px',
        }}
      >
        <div
          style={{
            maxWidth: '680px',
            width: '100%',
            background: 'var(--bg-card, #0E2119)',
            border: '1px solid var(--border-default, #203C30)',
            borderRadius: '12px',
            padding: '36px 32px',
            textAlign: 'center',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '4px 12px', background: 'rgba(214, 180, 106, 0.10)', border: '1px solid rgba(214, 180, 106, 0.30)', borderRadius: '6px', marginBottom: '18px' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--accent-gold, #D6B46A)', letterSpacing: '0.04em', textTransform: 'uppercase', fontFamily: 'var(--font-sans)' }}>
              Activation Required &bull; Live Trading Floor
            </span>
          </div>

          <h1 style={{ fontSize: '26px', fontWeight: 600, color: 'var(--text-primary, #E7F0EB)', margin: '0 0 12px', letterSpacing: '-0.02em' }}>
            Unlock Autonomous XAUUSD Live Terminal
          </h1>

          <p style={{ fontSize: '14px', color: 'var(--text-secondary, #A1B5AA)', lineHeight: 1.6, margin: '0 0 24px' }}>
            To activate autonomous algorithmic signals, institutional order block overlays, and real-time execution blotters, open and fund your live JustMarkets MT5 account with at least <strong>USD 50</strong>.
          </p>

          {/* 4 Compelling Value Drivers */}
          <div style={{ background: 'var(--bg-surface-1, #0B1C16)', border: '1px solid var(--border-default, #203C30)', borderRadius: '8px', padding: '20px', textAlign: 'left', marginBottom: '28px', display: 'grid', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '13.5px' }}>
              <span style={{ color: 'var(--accent-gold, #D6B46A)', fontWeight: 700, flexShrink: 0 }}>[+]</span>
              <span><strong>Autonomous AI Signals</strong>: Live London &amp; NY Overlap momentum triggers streamed directly onto your chart.</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '13.5px' }}>
              <span style={{ color: 'var(--accent-gold, #D6B46A)', fontWeight: 700, flexShrink: 0 }}>[+]</span>
              <span><strong>Institutional Order Flow Blotter</strong>: Real-time detection of Smart Money liquidity sweeps, traps, and imbalances.</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '13.5px' }}>
              <span style={{ color: 'var(--accent-gold, #D6B46A)', fontWeight: 700, flexShrink: 0 }}>[+]</span>
              <span><strong>Unlocks Advanced Lessons 6 to 30</strong>: Full access to the institutional SMC curriculum and the 200-pip growth matrix.</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '13.5px' }}>
              <span style={{ color: '#00B981', fontWeight: 700, flexShrink: 0 }}>[+]</span>
              <span><strong>100% Capital Custody</strong>: Zero platform subscription fees. Your funds stay in your own regulated broker account to trade or withdraw anytime.</span>
            </div>
          </div>

          {/* Action CTAs */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <a
              href="https://one.justmarkets.link/a/tohstb0d83"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
              style={{
                width: '100%',
                padding: '13px',
                fontSize: '14.5px',
                fontWeight: 600,
                backgroundColor: '#00B981',
                color: '#07130F',
                borderRadius: '6px',
                textDecoration: 'none',
                textAlign: 'center',
                display: 'block',
              }}
            >
              Open JustMarkets Account &rarr;
            </a>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginTop: '6px', flexWrap: 'wrap' }}>
              <Link
                href="/accounts"
                className="btn btn-secondary"
                style={{ padding: '8px 16px', fontSize: '13px', textDecoration: 'none' }}
              >
                Link MT5 Account ID &rarr;
              </Link>
              <Link
                href="/academy"
                className="btn btn-ghost"
                style={{ padding: '8px 16px', fontSize: '13px', color: 'var(--text-secondary, #A1B5AA)', textDecoration: 'none' }}
              >
                Explore Academy &rarr;
              </Link>
            </div>
          </div>

          <div style={{ marginTop: '22px', fontSize: '12px', color: 'var(--text-muted, #72877B)' }}>
            Already deposited? Link your MT5 Account ID on the accounts desk for automated verification. <Link href="/legal/ib-disclosure">Read partner disclosure.</Link>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // UNLOCKED VIEW: FULL INSTITUTIONAL TRADING TERMINAL
  // =========================================================================
  return (
    <div
      className="terminal-workspace-wrapper"
      style={{
        backgroundColor: 'var(--bg-base, #07130F)',
        minHeight: 'calc(100vh - 64px)',
        color: 'var(--text-primary, #E7F0EB)',
        padding: '24px 24px 56px',
      }}
    >
      <div style={{ maxWidth: '1720px', margin: '0 auto', width: '100%' }}>
        {/* Institutional Terminal Header */}
        <header
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            marginBottom: '20px',
            flexWrap: 'wrap',
            gap: '16px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <h1
                style={{
                  fontSize: '26px',
                  fontWeight: 600,
                  letterSpacing: '-0.02em',
                  lineHeight: 1.2,
                  color: 'var(--text-primary, #E7F0EB)',
                  margin: 0,
                  fontFamily: 'var(--font-sans)',
                }}
              >
                Trading Terminal
              </h1>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 500,
                  color: 'var(--accent-green, #18C784)',
                  background: 'rgba(24, 199, 132, 0.10)',
                  padding: '3px 10px',
                  borderRadius: '6px',
                  border: '1px solid rgba(24, 199, 132, 0.28)',
                  fontFamily: 'var(--font-sans)',
                  lineHeight: 1.3,
                }}
              >
                {isOwner ? 'Administrator' : 'Funded Live Trader'}
              </span>
              <span
                style={{
                  fontSize: '12px',
                  color: 'var(--text-secondary, #A1B5AA)',
                  background: 'var(--bg-surface-2, #12271E)',
                  border: '1px solid var(--border-default, #203C30)',
                  padding: '3px 10px',
                  borderRadius: '6px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span style={{ color: 'var(--text-muted, #72877B)', fontWeight: 500 }}>JustMarkets MT5</span>
                <strong
                  style={{
                    color: 'var(--accent-gold, #D6B46A)',
                    fontFamily: 'var(--font-mono, monospace)',
                    fontWeight: 600,
                  }}
                >
                  #{accountId}
                </strong>
              </span>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: '13px',
                color: 'var(--text-muted, #72877B)',
                fontFamily: 'var(--font-sans)',
              }}
            >
              Non-custodial quantitative execution connected directly to your JustMarkets brokerage account.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <Link
              href="/academy"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                height: '36px',
                padding: '0 14px',
                background: 'var(--bg-surface-2, #12271E)',
                color: 'var(--text-primary, #E7F0EB)',
                border: '1px solid var(--border-default, #203C30)',
                borderRadius: '6px',
                fontSize: '13px',
                fontWeight: 500,
                textDecoration: 'none',
                fontFamily: 'var(--font-sans)',
                transition: 'border-color 150ms ease, background-color 150ms ease',
              }}
            >
              <span>Forex School (30 Lessons)</span>
              <span aria-hidden="true" style={{ color: 'var(--text-muted, #72877B)' }}>&rarr;</span>
            </Link>
            {isOwner && (
              <Link
                href="/control"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  height: '36px',
                  padding: '0 14px',
                  background: 'rgba(214, 180, 106, 0.10)',
                  color: 'var(--accent-gold, #D6B46A)',
                  border: '1px solid rgba(214, 180, 106, 0.30)',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 600,
                  textDecoration: 'none',
                  fontFamily: 'var(--font-sans)',
                  transition: 'border-color 150ms ease, background-color 150ms ease',
                }}
              >
                <span>Admin Dashboard</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
            )}
          </div>
        </header>

        {/* Primary Full-Scale TradingView Terminal Component */}
        <TradingViewTerminal accountId={accountId} isOwner={isOwner} />
      </div>
    </div>
  );
}
