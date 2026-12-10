import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { verifyAdminOrInternalAuth } from '@/lib/admin';
import { loadMemberProfile } from '@/lib/server/member-profile';

export interface BrokerTelemetryAccess {
  authenticated: boolean;
  isAdmin: boolean;
  userId: string | null;
  memberAccountId: string | null;
}

export function normalizeBrokerLogin(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const cleaned = String(value).trim().replace(/^[#]/, '');
  return /^\d{5,12}$/.test(cleaned) ? cleaned : null;
}

export async function resolveBrokerTelemetryAccess(req: Request): Promise<BrokerTelemetryAccess> {
  if (await verifyAdminOrInternalAuth(req)) {
    return {
      authenticated: true,
      isAdmin: true,
      userId: null,
      memberAccountId: null,
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return {
        authenticated: false,
        isAdmin: false,
        userId: null,
        memberAccountId: null,
      };
    }

    const profile = await loadMemberProfile(supabase, user);

    return {
      authenticated: true,
      isAdmin: profile.isAdmin,
      userId: user.id,
      memberAccountId: normalizeBrokerLogin(profile.mt5AccountId),
    };
  } catch {
    return {
      authenticated: false,
      isAdmin: false,
      userId: null,
      memberAccountId: null,
    };
  }
}

export function canViewMasterBrokerAccount(
  access: BrokerTelemetryAccess,
  connectedLogin?: string | number | null,
): boolean {
  if (!access.authenticated) return false;
  if (access.isAdmin) return true;
  if (!access.memberAccountId) return false;
  const normalizedConnected = normalizeBrokerLogin(connectedLogin);
  return Boolean(normalizedConnected && normalizedConnected === access.memberAccountId);
}
