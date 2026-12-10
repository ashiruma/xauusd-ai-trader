import React from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Metadata } from 'next';
import { AUTH_COOKIE_NAME, verifySession } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getConfiguredAdminAccountId, hasAdminMasterCookie } from '@/lib/admin';
import { loadMemberProfile } from '@/lib/server/member-profile';
import MemberNav from '@/components/MemberNav';
import SettingsClientPanel from '@/components/settings/SettingsClientPanel';
import { getPartnerRotationState } from '@/lib/server/partner-store';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Settings & Support | Velarion Member Portal',
  description: 'Member display preferences and Velarion account information.',
  robots: { index: false, follow: false },
};

export default async function SettingsPage() {
  const cookieStore = await cookies();
  let supabaseUser: { id: string; email?: string } | null = null;
  let profileMt5Id: string | null = null;
  let isAdmin = false;
  let isApproved = false;

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) {
      supabaseUser = data.user;
      const profile = await loadMemberProfile(supabase, data.user);
      profileMt5Id = profile.mt5AccountId;
      isAdmin = profile.isAdmin;
      isApproved = profile.isApproved;
    }
  } catch {
    // Supabase fallback
  }

  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  const session = token ? await verifySession(token) : null;

  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  const isOwner = Boolean(
    hasAdminMasterCookie(adminToken) ||
    session?.role === 'admin' ||
    isAdmin
  );

  if (!supabaseUser && !session && !isOwner) {
    redirect('/login?redirect=/settings');
  }

  const partnerState = await getPartnerRotationState();
  const userEmail = supabaseUser?.email || session?.email || (isOwner ? 'coordinator@velarion.internal' : 'trader@velarion.internal');
  const accountId = profileMt5Id || session?.mt5Account || session?.accountId || (isOwner ? (getConfiguredAdminAccountId() || 'UNLINKED') : 'UNLINKED');

  return (
    <div style={{ backgroundColor: 'var(--bg-base)', minHeight: '100vh', color: 'var(--text-primary)' }}>
      <MemberNav
        accountId={accountId}
        environment="DEMO"
        automationStatus={session?.tradingActivated ? 'ACTIVE_DEMO' : 'OFF'}
      />

      <main style={{ maxWidth: '1080px', margin: '0 auto', padding: '32px 24px 64px' }}>
        <div style={{ marginBottom: '28px' }}>
          <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--accent-gold)', fontWeight: 700, textTransform: 'uppercase' }}>
            MEMBER CONFIGURATION &amp; SUPPORT
          </span>
          <h1 style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '4px', letterSpacing: '-0.4px' }}>
            Settings &amp; Support Desk
          </h1>
          <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', maxWidth: '680px', marginTop: '6px', lineHeight: 1.6 }}>
            Manage your display preferences and review the current platform status.
          </p>
        </div>

        {/* Client Interactive Settings Panel */}
        <SettingsClientPanel
          accountId={accountId}
          userEmail={userEmail}
          isOwner={isOwner}
          isVerified={Boolean(isOwner || isApproved || session?.verified)}
          partnerCode={session?.partnerCode || partnerState.activeCode}
        />
      </main>
    </div>
  );
}
