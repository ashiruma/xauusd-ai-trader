import React from 'react';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { hasAdminMasterCookie } from '@/lib/admin';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';
import { getPartnerRotationState } from '@/lib/server/partner-store';
import { loadMemberProfile } from '@/lib/server/member-profile';
import { getMemberEaLicenses } from '@/lib/server/ea-license-store';
import ConnectionHub from '@/components/connection/ConnectionHub';
import type { EaLicenseRecord } from '@/lib/ea-connection';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Connect Free | JustMarkets IB Setup & Optional MT5 EA Download',
  description:
    'Connect to Velarion 100% free through our official JustMarkets IB partnership with zero downloads required, or download the optional compiled MT5 .ex5 EA and .set presets.',
};

export default async function ConnectPage() {
  const partnerState = await getPartnerRotationState();
  const activeCode = partnerState.activeCode || DEFAULT_PARTNER_CONFIG.primaryCode;
  const activeLink = partnerState.activeLink || DEFAULT_PARTNER_CONFIG.primaryLink;

  let isAuthenticated = false;
  let initialEmail = '';
  let initialAccountId = '';
  let initialLicense: EaLicenseRecord | null = null;

  try {
    const cookieStore = await cookies();
    const adminToken = cookieStore.get('velarion_admin_token')?.value;
    const isCookieOwner = hasAdminMasterCookie(adminToken);

    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) {
      isAuthenticated = true;
      initialEmail = data.user.email || '';
      const profile = await loadMemberProfile(supabase, data.user);
      initialAccountId = profile.mt5AccountId || '';
      const licenses = await getMemberEaLicenses({
        userId: data.user.id,
        email: initialEmail,
        mt5AccountId: initialAccountId,
        isOwner: Boolean(profile.isAdmin || isCookieOwner),
      });
      initialLicense = licenses[0] ?? null;
    } else if (isCookieOwner) {
      isAuthenticated = true;
      const licenses = await getMemberEaLicenses({
        userId: null,
        isOwner: true,
      });
      initialLicense = licenses[0] ?? null;
      initialAccountId = initialLicense?.boundAccounts?.[0] || '';
      initialEmail = initialLicense?.email || '';
    }
  } catch {
    // Public guest browsing remains available; unauthenticated guests are prompted to sign in before issuing licenses
  }

  return (
    <main>
      <ConnectionHub
        initialPartnerCode={activeCode}
        initialPartnerLink={activeLink}
        initialAccountId={initialAccountId}
        initialEmail={initialEmail}
        initialLicense={initialLicense}
        isAuthenticated={isAuthenticated}
      />
    </main>
  );
}
