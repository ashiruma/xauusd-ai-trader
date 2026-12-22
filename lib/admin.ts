import { cookies } from 'next/headers';
import { createClient as createSupabaseServiceClient, type SupabaseClient } from '@supabase/supabase-js';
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

export function isProductionOrLiveRuntime(): boolean {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL_ENV === 'production' ||
    process.env.VELARION_ENV === 'production' ||
    String(process.env.TRADING_MODE || '').toUpperCase() === 'LIVE'
  );
}

export function getSupabaseServiceClient(): SupabaseClient | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) return null;
  return createSupabaseServiceClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function resolveCanonicalOrigin(requestUrl: URL): string {
  const isProd = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
  const configured = (process.env.VELARION_APP_ORIGIN || process.env.NEXT_PUBLIC_SITE_URL || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (!isProd || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed configured origin and fall through safely
    }
  }
  if (!isProd) {
    return requestUrl.origin;
  }
  return 'https://velarion.co.ke';
}

export function sanitizeInternalRedirectPath(
  rawNext: string | null | undefined,
  canonicalOrigin: string = 'https://velarion.co.ke',
): string {
  const fallback = '/onboarding';
  if (!rawNext || typeof rawNext !== 'string') return fallback;

  // Reject ASCII control characters, backslashes, and encoded backslashes/control sequences
  if (/[\u0000-\u001f\u007f\\]/.test(rawNext) || /%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)/i.test(rawNext)) {
    return fallback;
  }

  if (!rawNext.startsWith('/') || rawNext.startsWith('//') || rawNext.startsWith('/\\')) {
    return fallback;
  }

  try {
    const decoded = decodeURIComponent(rawNext);
    if (/[\u0000-\u001f\u007f\\]/.test(decoded) || decoded.startsWith('//') || decoded.startsWith('/\\')) {
      return fallback;
    }
  } catch {
    return fallback;
  }

  try {
    const base = new URL(canonicalOrigin);
    const resolved = new URL(rawNext, base);
    if (
      resolved.origin !== base.origin ||
      resolved.username ||
      resolved.password ||
      !resolved.pathname.startsWith('/') ||
      resolved.pathname.startsWith('//')
    ) {
      return fallback;
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}

async function isSupabaseSessionAdmin(): Promise<boolean> {
  try {
    const { createClient } = await import('@/lib/supabase/server');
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
 * Enforces strict secret separation between VELARION_INTERNAL_API_KEY and ADMIN_MASTER_SECRET in production/LIVE.
 */
export async function verifyAdminOrInternalAuth(req: Request): Promise<boolean> {
  const internalKey = process.env.VELARION_INTERNAL_API_KEY || process.env.TRADING_API_KEY;
  const masterSecret = process.env.ADMIN_MASTER_SECRET;
  const strictSeparation = isProductionOrLiveRuntime();

  // 1. Check header keys (scoped to VELARION_INTERNAL_API_KEY / TRADING_API_KEY in prod/LIVE)
  const authHeader = req.headers.get('authorization');
  const bearerToken = authHeader?.replace(/^Bearer\s+/i, '').trim();
  const keyHeader = (req.headers.get('x-velarion-key') || bearerToken)?.trim();

  if (keyHeader) {
    if (internalKey && safeTokenCompare(keyHeader, internalKey)) return true;
    if (!strictSeparation && masterSecret && safeTokenCompare(keyHeader, masterSecret)) return true;
  }

  // 2. Check admin token in cookies (scoped strictly to ADMIN_MASTER_SECRET)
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
    const { createClient } = await import('@/lib/supabase/server');
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return Boolean(user);
  } catch {
    return false;
  }
}

