import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { RELEASE_POLICY } from '@/lib/release-policy';
import { handleAccountsLinkPost } from '@/lib/server/ea-license-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!RELEASE_POLICY.connected) {
    return NextResponse.json(
      {
        success: false,
        error: 'Account linking is not available in this release.',
      },
      { status: 503, headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { success: false, error: 'Authentication required to link an MT5 account.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
    );
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const { masterPassword, brokerPassword, password } = body;

  // Reject broker master password if submitted
  if (
    (typeof masterPassword === 'string' && masterPassword.trim()) ||
    (typeof brokerPassword === 'string' && brokerPassword.trim()) ||
    (typeof password === 'string' && password.trim())
  ) {
    return NextResponse.json(
      {
        success: false,
        error:
          'Broker trading passwords are strictly prohibited. Velarion operates strictly on non-custodial least-privilege principles.',
      },
      { status: 400, headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
    );
  }

  const replayReq = new Request(req.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  return handleAccountsLinkPost(replayReq, {
    connected: RELEASE_POLICY.connected,
    getUser: async () => user,
    updateProfileMt5Account: async (userId, cleanAccountId) => {
      // Record only the member-submitted MT5 ID. Never self-approve, self-fund,
      // or auto-enroll into the privileged VPS fleet without administrator verification.
      const { data, error } = await supabase
        .from('profiles')
        .update({ mt5_account_id: cleanAccountId })
        .eq('id', userId)
        .select('id, mt5_account_id')
        .maybeSingle();

      return {
        data: data
          ? {
              id: String((data as { id: string }).id),
              mt5_account_id: (data as { mt5_account_id?: string | null }).mt5_account_id ?? null,
            }
          : null,
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
  });
}
