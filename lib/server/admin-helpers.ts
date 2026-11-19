import crypto from 'crypto';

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
  return getAdminEmails().includes(clean);
}

export function safeTokenCompare(provided: string, expected?: string): boolean {
  if (!expected || !provided) return false;
  const pBuf = crypto.createHash('sha256').update(provided).digest();
  const eBuf = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(pBuf, eBuf);
}

export function hasAdminMasterCookie(adminToken?: string | null): boolean {
  const masterSecret = process.env.ADMIN_MASTER_SECRET;
  if (!masterSecret || !adminToken) return false;
  return safeTokenCompare(adminToken.trim(), masterSecret);
}

export function getConfiguredAdminAccountId(): string | null {
  const raw =
    process.env.ADMIN_MT5_ACCOUNT ||
    process.env.MT5__LOGIN ||
    process.env.NEXT_PUBLIC_ADMIN_MT5_ACCOUNT ||
    '';
  const cleaned = raw.trim().replace(/[^0-9]/g, '');
  return /^\d{5,15}$/.test(cleaned) ? cleaned : null;
}
