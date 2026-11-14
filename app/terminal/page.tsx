import React from 'react';
import { cookies } from 'next/headers';
import { Metadata } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { AUTH_COOKIE_NAME, verifySession } from '@/lib/auth';
import { resolveMt5AccountDisplay } from '@/lib/account-utils';
import TradingViewTerminal from '@/components/terminal/TradingViewTerminal';
import { isStaffAdmin } from '@/lib/admin';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Live Trading Terminal | Analytical Workspace & Charting | Velarion Markets',
  description:
    'Velarion live trading terminal and real-time analytical workspace with JustMarkets MT5 connectivity, telemetry, and execution safety governors.',
  alternates: {
    canonical: '/terminal',
  },
};

export default async function TerminalPage() {
  const cookieStore = await cookies();

  // 1. Check Supabase Auth
  let supabaseUser: { id: string; email?: string } | null = null;
  let isApproved = false;
  let isAdmin = false;
  let mt5AccountFromProfile: string | null = null;

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) {
      supabaseUser = data.user;
      isAdmin = isStaffAdmin(data.user.email);

      const { data: profile } = await supabase
        .from('profiles')
        .select('status, is_admin, mt5_account_id')
        .eq('id', data.user.id)
        .maybeSingle();

      isAdmin = Boolean(profile?.is_admin) || isAdmin;
      isApproved = profile?.status === 'approved' || isAdmin;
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

  const adminDefault = process.env.NEXT_PUBLIC_ADMIN_MT5_ACCOUNT || '1200533810';
  const rawCookieAcc = cookieStore.get('velarion_mt5_account')?.value;
  const resolved = resolveMt5AccountDisplay({
    mt5Account: mt5AccountFromProfile || legacySession?.mt5Account || rawCookieAcc,
    accountId: legacySession?.accountId,
    isAdmin: isOwner,
  });

  const isAuthenticated = Boolean(isOwner || supabaseUser || legacySession);

  const accountId = resolved.accountNumber || adminDefault;

  return (
    <div style={{ backgroundColor: 'var(--rd-bg-ivory, #FDFBF6)', color: 'var(--rd-text-dark, #141A16)' }}>
      {/* LIVE ANALYTICAL TERMINAL WORKSPACE (IMMEDIATELY VISIBLE ABOVE THE FOLD) */}
      <section
        id="analytical-workspace"
        style={
          {
            '--bg-base': '#F6F2EA',
            '--bg-card': '#FFFFFF',
            '--bg-surface-2': '#FFFFFF',
            '--border-default': '#E5DEC9',
            '--text-primary': '#141A16',
            '--text-secondary': '#3B443E',
            '--text-muted': '#6E7670',
            '--accent-gold': '#9A6F1A',
            '--accent-green': '#1E6B47',
            backgroundColor: '#F6F2EA',
            color: '#141A16',
            padding: '28px 24px 56px',
            borderBottom: '1px solid #E5DEC9',
          } as React.CSSProperties
        }
      >
        <div style={{ maxWidth: '1720px', margin: '0 auto', width: '100%' }}>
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
                    fontFamily: 'var(--font-serif)',
                  }}
                >
                  Trading Terminal
                </h1>
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: 500,
                    color: '#1E6B47',
                    background: '#EBF4EF',
                    padding: '3px 10px',
                    borderRadius: '4px',
                    border: '1px solid #BDD8C9',
                    fontFamily: 'var(--font-sans)',
                    lineHeight: 1.3,
                  }}
                >
                  {isOwner ? 'Administrator' : isAuthenticated ? 'Funded Live Trader' : 'Analytical Workspace'}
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
                  <span style={{ color: 'var(--text-muted, #72877B)', fontWeight: 500 }}>
                    JustMarkets MT5
                  </span>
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
                Non-custodial analytical charting and real-time XAUUSD telemetry. Automated execution functions are opt-in and disabled by default.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <Link
                href="/technology"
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
                }}
              >
                <span>Technology Documentation</span>
                <span aria-hidden="true" style={{ color: 'var(--text-muted, #72877B)' }}>
                  &rarr;
                </span>
              </Link>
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
                }}
              >
                <span>Forex Academy (40 Lessons)</span>
                <span aria-hidden="true" style={{ color: 'var(--text-muted, #72877B)' }}>
                  &rarr;
                </span>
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
                    background: '#F6EFE0',
                    color: '#9A6F1A',
                    border: '1px solid #DFC99B',
                    borderRadius: '4px',
                    fontSize: '13px',
                    fontWeight: 600,
                    textDecoration: 'none',
                    fontFamily: 'var(--font-sans)',
                  }}
                >
                  <span>Admin Dashboard</span>
                  <span aria-hidden="true">&rarr;</span>
                </Link>
              )}
            </div>
          </header>

          {isAuthenticated ? (
            <TradingViewTerminal accountId={accountId} isOwner={isOwner} />
          ) : (
            <div
              style={{
                maxWidth: '640px',
                margin: '24px auto',
                background: 'var(--bg-card, #0E2119)',
                border: '1px solid var(--border-default, #203C30)',
                borderRadius: '6px',
                padding: '32px 28px',
                textAlign: 'center',
              }}
            >
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '24px', fontWeight: 500, margin: '0 0 10px' }}>
                Sign in to open the live terminal
              </h2>
              <p style={{ fontSize: '14px', color: 'var(--text-secondary, #A1B5AA)', lineHeight: 1.6, margin: '0 0 20px' }}>
                Live MT5 telemetry is only shown to signed-in accounts. The 40-lesson academy stays free without an account.
              </p>
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
                <Link href="/login?redirect=/terminal" className="rd-btn rd-btn-gold" style={{ textDecoration: 'none' }}>
                  <span>Sign In to Launch Terminal</span>
                  <span aria-hidden="true">&rarr;</span>
                </Link>
                <Link href="/academy" className="rd-btn rd-btn-outline-light" style={{ textDecoration: 'none' }}>
                  <span>Explore the Academy</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
