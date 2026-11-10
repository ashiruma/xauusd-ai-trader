import crypto from 'crypto';
import { createClient } from '@/lib/supabase/server';

/**
 * Admin emails loaded from environment configuration.
 * Avoids hardcoding personal contact information in application source code.
 */
export function getAdminEmails(): string[] {
  const envAdmins = process.env.ADMIN_EMAILS || '';
  return envAdmins
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isStaffAdmin(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  const configured = getAdminEmails();
  return configured.includes(clean);
}

function safeTokenCompare(provided: string, expected?: string): boolean {
  if (!expected || !provided) return false;
  const pBuf = crypto.createHash('sha256').update(provided).digest();
  const eBuf = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(pBuf, eBuf);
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
  const match = cookieHeader.match(/velarion_admin_token=([^;]+)/);
  if (match && masterSecret) {
    const adminToken = decodeURIComponent(match[1].trim());
    if (safeTokenCompare(adminToken, masterSecret)) return true;
  }

  // 3. Check Supabase authenticated admin
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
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

