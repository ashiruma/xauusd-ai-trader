import { isStaffAdmin } from './admin-helpers';

export interface SupabaseProfileLikeClient {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        maybeSingle: () => Promise<{
          data: Record<string, unknown> | null;
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  };
}

export interface ResolvedMemberProfile {
  status: string | null;
  mt5AccountId: string | null;
  isAdmin: boolean;
  isApproved: boolean;
  isFunded: boolean;
  hasFundedColumn: boolean;
}

export function normalizeProfileMt5Id(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const cleaned = String(value).trim().replace(/^#/, '');
  return /^\d{5,15}$/.test(cleaned) ? cleaned : null;
}

export function isMissingColumnError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === '42703' || error.code === 'PGRST204') return true;
  const msg = String(error.message || '').toLowerCase();
  return msg.includes('does not exist') || msg.includes('could not find the');
}

/**
 * Loads a member's profile from Supabase `public.profiles` with graceful fallback
 * if optional migration columns (such as `is_funded` from sql/004_add_is_funded.sql
 * or `is_admin` from sql/002_admin.sql) have not been applied yet.
 *
 * Without this fallback, PostgREST returns HTTP 400 (code 42703) and `{ data: null }`,
 * which silently erases `is_admin` and `mt5_account_id` and blocks owners, admins,
 * and linked members at Lesson 3 and on the Accounts Desk.
 */
export async function loadMemberProfile(
  supabase: unknown,
  user: { id: string; email?: string | null },
): Promise<ResolvedMemberProfile> {
  const staffAdmin = isStaffAdmin(user.email);
  const client = supabase as SupabaseProfileLikeClient;

  let row: Record<string, unknown> | null = null;
  let hasFundedColumn = true;

  try {
    const fullRes = await client
      .from('profiles')
      .select('status, is_admin, mt5_account_id, is_funded')
      .eq('id', user.id)
      .maybeSingle();

    if (!fullRes.error) {
      row = fullRes.data;
    } else if (isMissingColumnError(fullRes.error)) {
      hasFundedColumn = false;
      const baseRes = await client
        .from('profiles')
        .select('status, is_admin, mt5_account_id')
        .eq('id', user.id)
        .maybeSingle();

      if (!baseRes.error) {
        row = baseRes.data;
      } else if (isMissingColumnError(baseRes.error)) {
        const minimalRes = await client
          .from('profiles')
          .select('status, mt5_account_id')
          .eq('id', user.id)
          .maybeSingle();
        if (!minimalRes.error) {
          row = minimalRes.data;
        }
      }
    }
  } catch {
    // Preserve staffAdmin status even if Supabase profile lookup throws
  }

  const isAdmin = Boolean(row?.is_admin) || staffAdmin;
  const status = typeof row?.status === 'string' ? row.status : null;
  const mt5AccountId = normalizeProfileMt5Id(row?.mt5_account_id);
  const isApproved = status === 'approved' || isAdmin;
  const isFunded = hasFundedColumn
    ? Boolean(row?.is_funded) || isAdmin
    : Boolean(isAdmin || (isApproved && Boolean(mt5AccountId)));

  return {
    status,
    mt5AccountId,
    isAdmin,
    isApproved,
    isFunded,
    hasFundedColumn,
  };
}
