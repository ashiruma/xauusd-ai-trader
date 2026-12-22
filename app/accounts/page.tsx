import React from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { AUTH_COOKIE_NAME, verifySession } from '@/lib/auth';
import { getConfiguredAdminAccountId, hasAdminMasterCookie } from '@/lib/admin';
import { loadMemberProfile } from '@/lib/server/member-profile';
import { getPartnerRotationState } from '@/lib/server/partner-store';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';
import { getMemberEaLicenses } from '@/lib/server/ea-license-store';
import type { EaLicenseRecord } from '@/lib/ea-connection';
import MemberNav from '@/components/MemberNav';
import AccountsClientDesk from '@/components/accounts/AccountsClientDesk';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Accounts Desk | MT5 Connection & Runtime EA License',
  description:
    'Connect your JustMarkets MT5 account via the 4-step IB flow, manage your Velarion runtime EA license key, and download compiled MT5 builds without sharing master passwords.',
  robots: { index: false, follow: false },
};

export default async function AccountsPage() {
  const cookieStore = await cookies();

  // 1. Check Supabase Auth
  let supabaseUser: { id: string; email?: string } | null = null;
  let profileMt5Id: string | null = null;
  let isAdmin = false;
  let isFunded = false;

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) {
      supabaseUser = data.user;
      const profile = await loadMemberProfile(supabase, data.user);
      profileMt5Id = profile.mt5AccountId;
      isAdmin = profile.isAdmin;
      isFunded = profile.isFunded;
    }
  } catch {
    // Supabase fallback
  }

  // 2. Check Legacy / Admin Session
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  const session = token ? await verifySession(token) : null;
  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  const isOwner = Boolean(
    hasAdminMasterCookie(adminToken) ||
      session?.role === 'admin' ||
      isAdmin,
  );

  if (!supabaseUser && !session && !isOwner) {
    redirect('/login?redirect=/accounts');
  }

  const envCookie = cookieStore.get('velarion_account_env')?.value;
  const activeEnvironment: 'DEMO' | 'LIVE' = envCookie
    ? envCookie === 'LIVE'
      ? 'LIVE'
      : 'DEMO'
    : isFunded
    ? 'LIVE'
    : 'DEMO';

  const adminAccount = isOwner ? getConfiguredAdminAccountId() : null;
  const accountId =
    profileMt5Id ||
    session?.mt5Account ||
    session?.accountId ||
    adminAccount ||
    '';

  const userEmail =
    supabaseUser?.email ||
    session?.email ||
    (isOwner ? 'coordinator@velarion.internal' : '');

  const isLinked = Boolean(
    profileMt5Id || (session?.accountLinked && accountId) || (isOwner && accountId),
  );

  const [partnerState, memberLicenses] = await Promise.all([
    getPartnerRotationState(),
    getMemberEaLicenses({
      userId: supabaseUser?.id ?? null,
      email: userEmail || null,
      mt5AccountId: accountId || null,
    }),
  ]);

  const initialLicense: EaLicenseRecord | null = memberLicenses[0] ?? null;

  return (
    <div style={{ backgroundColor: 'var(--bg-base)', minHeight: '100vh', color: 'var(--text-primary)' }}>
      <MemberNav
        accountId={accountId || 'UNLINKED'}
        environment={activeEnvironment}
        automationStatus={
          session?.tradingActivated
            ? activeEnvironment === 'LIVE'
              ? 'ACTIVE_LIVE'
              : 'ACTIVE_DEMO'
            : 'OFF'
        }
      />

      <main style={{ maxWidth: '1080px', margin: '0 auto', padding: '32px 24px 72px' }}>
        <div style={{ marginBottom: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <span
              style={{
                fontSize: '11px',
                fontFamily: 'var(--font-code, monospace)',
                color: 'var(--text-gold)',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.12em',
              }}
            >
              MT5 CONNECTION &amp; RUNTIME EA LICENSE
            </span>
            <h1
              style={{
                fontFamily: 'var(--font-heading)',
                fontSize: '30px',
                fontWeight: 700,
                color: 'var(--text-primary)',
                marginTop: '4px',
                letterSpacing: '-0.02em',
              }}
            >
              Account Connection Desk
            </h1>
            <p
              style={{
                fontSize: '14px',
                color: 'var(--text-secondary)',
                maxWidth: '680px',
                marginTop: '6px',
                lineHeight: 1.6,
              }}
            >
              Connect your JustMarkets MT5 account through the 4-step IB verification flow, manage your runtime license key, and install the compiled Velarion EA locally with WebRequest verification. Master trading passwords are never requested.
            </p>
          </div>

          <a
            href="/connect#downloads"
            style={{
              padding: '9px 16px',
              borderRadius: '8px',
              border: '1px solid var(--border-accent)',
              background: 'var(--accent-gold-subtle)',
              color: 'var(--text-gold)',
              fontSize: '12.5px',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            Free Connection Guide &amp; EA Download &rarr;
          </a>
        </div>

        <AccountsClientDesk
          currentAccountId={accountId}
          isInitiallyLinked={isLinked}
          userEmail={userEmail}
          initialEnvironment={activeEnvironment}
          initialPartnerCode={partnerState.activeCode || DEFAULT_PARTNER_CONFIG.primaryCode}
          initialPartnerLink={partnerState.activeLink || DEFAULT_PARTNER_CONFIG.primaryLink}
          initialLicense={initialLicense}
        />
      </main>
    </div>
  );
}
