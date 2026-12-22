import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { AUTH_COOKIE_NAME, verifySession } from '@/lib/auth';
import { hasAdminMasterCookie } from '@/lib/admin';
import { loadMemberProfile } from '@/lib/server/member-profile';
import { getPartnerRotationState } from '@/lib/server/partner-store';
import {
  type EaLicenseIdentity,
  handleEaLicenseGet,
  handleEaLicensePost,
  isUniqueViolationError,
} from '@/lib/server/ea-license-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function resolveSessionIdentity(): Promise<EaLicenseIdentity> {
  const cookieStore = await cookies();
  let userId: string | null = null;
  let email: string | null = null;
  let profileMt5Id: string | null = null;
  let isApproved = false;
  let isAdmin = false;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      userId = user.id;
      email = user.email ?? null;
      const profile = await loadMemberProfile(supabase, user);
      profileMt5Id = profile.mt5AccountId;
      isApproved = profile.isApproved;
      isAdmin = profile.isAdmin;
    }
  } catch {
    // Fallback to admin cookie check
  }

  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  const session = token ? await verifySession(token) : null;
  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  const isOwner = Boolean(hasAdminMasterCookie(adminToken) || session?.role === 'admin' || isAdmin);

  return {
    authenticated: Boolean(userId || session || isOwner),
    userId,
    email: email || session?.email || null,
    profileMt5Id: profileMt5Id || session?.mt5Account || session?.accountId || null,
    isApproved: Boolean(isApproved || isOwner),
    isOwner,
  };
}

async function syncProfileMt5Account(userId: string, cleanAccountId: string) {
  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from('profiles')
      .update({ mt5_account_id: cleanAccountId })
      .eq('id', userId);

    if (error && isUniqueViolationError(error)) {
      return { conflict: true, error: error.message ?? null };
    }
    return { conflict: false, error: error?.message ?? null };
  } catch {
    // Non-blocking if profile table is unreachable in local dev
    return { conflict: false, error: null };
  }
}

export async function GET() {
  return handleEaLicenseGet({
    resolveIdentity: resolveSessionIdentity,
    getPartnerState: getPartnerRotationState,
  });
}

export async function POST(req: NextRequest) {
  const identity = await resolveSessionIdentity();
  if (!identity.authenticated) {
    return NextResponse.json(
      {
        success: false,
        code: 'UNAUTHORIZED',
        error: 'Authentication required to issue or update EA licenses.',
      },
      { status: 401, headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
    );
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  // Strictly reject any broker master password
  if (
    (typeof body.masterPassword === 'string' && body.masterPassword.trim()) ||
    (typeof body.brokerPassword === 'string' && body.brokerPassword.trim()) ||
    (typeof body.password === 'string' && body.password.trim())
  ) {
    return NextResponse.json(
      {
        success: false,
        error:
          'Broker trading passwords are strictly prohibited. Velarion operates on non-custodial runtime license verification.',
      },
      { status: 400, headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
    );
  }

  const replayReq = new Request(req.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  return handleEaLicensePost(replayReq, {
    resolveIdentity: async () => identity,
    getPartnerState: getPartnerRotationState,
    syncProfileMt5Account,
  });
}
