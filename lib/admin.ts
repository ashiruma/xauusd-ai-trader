import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import {
  getAdminEmails,
  getConfiguredAdminAccountId,
  hasAdminMasterCookie,
  isStaffAdmin,
  safeTokenCompare,
} from '@/lib/server/admin-helpers';

export {
  getAdminEmails,
  getConfiguredAdminAccountId,
  hasAdminMasterCookie,
  isStaffAdmin,
  safeTokenCompare,
};

async function isSupabaseSessionAdmin(): Promise<boolean> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return false;

    if (isStaffAdmin(user.email)) return true;

    const { data: profile } = await supabase
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .maybeSingle();

    return Boolean(profile?.is_admin);
  } catch {
    return false;
  }
}

/**
 * Server-component and Server-Action admin check via Next.js cookies + Supabase user.
 */
export async function verifyAdminSession(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const adminToken = cookieStore.get('velarion_admin_token')?.value;
    if (hasAdminMasterCookie(adminToken)) return true;
  } catch {
    // Ignore outside request cookie context
  }
  return isSupabaseSessionAdmin();
}

/**
 * Robust server-side verification: checks internal key, admin token cookie, or authenticated Supabase admin.
 */
export async function verifyAdminOrInternalAuth(req: Request): Promise<boolean> {
  const internalKey = process.env.VELARION_INTERNAL_API_KEY || process.env.TRADING_API_KEY;
  const masterSecret = process.env.ADMIN_MASTER_SECRET;

  // 1. Check header keys
  const authHeader = req.headers.get('authorization');
  const bearerToken = authHeader?.replace(/^Bearer\s+/i, '').trim();
  const keyHeader = (req.headers.get('x-velarion-key') || bearerToken)?.trim();

  if (keyHeader) {
    if (internalKey && safeTokenCompare(keyHeader, internalKey)) return true;
    if (masterSecret && safeTokenCompare(keyHeader, masterSecret)) return true;
  }

  // 2. Check admin token in cookies
  const cookieHeader = req.headers.get('cookie') || '';
  const match = cookieHeader.match(/(?:^|;\s*)velarion_admin_token=([^;]+)/);
  if (match && masterSecret) {
    try {
      const adminToken = decodeURIComponent(match[1].trim());
      if (safeTokenCompare(adminToken, masterSecret)) return true;
    } catch {
      // Ignore malformed cookie percent-encoding
    }
  }

  // 3. Check Supabase authenticated admin
  return isSupabaseSessionAdmin();
}

/**
 * Verifies an authenticated member (Supabase user) OR an internal/admin caller.
 * Rejects anonymous callers and ignores forged client cookies.
 */
export async function verifyMemberOrAdminAuth(req: Request): Promise<boolean> {
  if (await verifyAdminOrInternalAuth(req)) {
    return true;
  }
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return Boolean(user);
  } catch {
    return false;
  }
}

