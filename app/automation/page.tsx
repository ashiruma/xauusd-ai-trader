import React from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Metadata } from 'next';
import { AUTH_COOKIE_NAME, verifySession } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getConfiguredAdminAccountId, hasAdminMasterCookie } from '@/lib/admin';
import { loadMemberProfile } from '@/lib/server/member-profile';
import { readSignedCompletedLessons } from '@/lib/server/school-cookie';
import MemberNav from '@/components/MemberNav';
import AutomationClientDesk from '@/components/automation/AutomationClientDesk';
import ConnectionPending from '@/components/ConnectionPending';
import { RELEASE_POLICY } from '@/lib/release-policy';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Trading Status | Velarion',
  description: 'Automated trading is not available in the current Velarion release.',
  robots: { index: false, follow: false },
};

export default async function AutomationPage() {
  if (!RELEASE_POLICY.automationEligible) {
    return <ConnectionPending title="Automated trading is not available" />;
  }

  const cookieStore = await cookies();
  let supabaseUser: { id: string; email?: string } | null = null;
  let profileMt5Id: string | null = null;
  let isAdmin = false;

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) {
      supabaseUser = data.user;
      const profile = await loadMemberProfile(supabase, data.user);
      profileMt5Id = profile.mt5AccountId;
      isAdmin = profile.isAdmin;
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
    redirect('/login?redirect=/automation');
  }

  const accountId = profileMt5Id || session?.mt5Account || session?.accountId || (isOwner ? (getConfiguredAdminAccountId() || 'UNLINKED') : 'UNLINKED');
  const userKey = supabaseUser?.id || (isOwner ? 'admin' : null);
  const completedLessons = readSignedCompletedLessons(cookieStore, userKey);

  let sequentialCount = 0;
  for (let i = 1; i <= 5; i++) {
    if (completedLessons.includes(i)) sequentialCount++;
    else break;
  }
  const isSchoolComplete = isOwner || sequentialCount >= 5;
  const isAccountLinked = isOwner || Boolean(profileMt5Id || (session?.accountLinked && session?.mt5Account));

  return (
    <div style={{ backgroundColor: 'var(--bg-base)', minHeight: '100vh', color: 'var(--text-primary)' }}>
      <MemberNav
        accountId={accountId}
        environment="DEMO"
        automationStatus={session?.tradingActivated ? 'ACTIVE_DEMO' : 'OFF'}
      />

      <main style={{ maxWidth: '1280px', margin: '0 auto', padding: '32px 24px 64px' }}>
        <div style={{ marginBottom: '28px' }}>
          <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--accent-gold)', fontWeight: 700, textTransform: 'uppercase' }}>
            RELEASE BOUNDARY: DEMO-FIRST STAGE
          </span>
          <h1 style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '4px', letterSpacing: '-0.4px' }}>
            Automated Trading Control Desk
          </h1>
          <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', maxWidth: '720px', marginTop: '6px', lineHeight: 1.6 }}>
            Automation is OFF by default. Our initial release boundary is strictly DEMO-FIRST, enabling members to validate systematic XAUUSD quantitative strategies with virtual capital before live deployment.
          </p>
        </div>

        {/* Client Interactive Automation Desk */}
        <AutomationClientDesk
          accountId={accountId}
          isSchoolComplete={isSchoolComplete}
          isAccountLinked={isAccountLinked}
          isOwner={isOwner}
          userEmail={supabaseUser?.email || session?.email || (isOwner ? 'coordinator@velarion.internal' : '')}
        />
      </main>
    </div>
  );
}
