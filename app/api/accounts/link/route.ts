import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { RELEASE_POLICY } from '@/lib/release-policy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    if (!RELEASE_POLICY.connected) {
      return NextResponse.json({
        success: false,
        error: 'Account linking is not available in this release.',
      }, { status: 503 });
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ success: false, error: 'Authentication required to link an MT5 account.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { accountId, server, environment, masterPassword } = body;

    // Reject master password if submitted
    if (masterPassword && String(masterPassword).trim()) {
      return NextResponse.json({
        success: false,
        error: 'Master trading passwords are prohibited. Velarion operates strictly on non-custodial least-privilege principles.'
      }, { status: 400 });
    }

    if (!accountId || !/^\d{5,12}$/.test(String(accountId).trim())) {
      return NextResponse.json({ success: false, error: 'Please enter a valid 5 to 12 digit JustMarkets MT5 account ID.' }, { status: 400 });
    }

    const cleanAccountId = String(accountId).trim();
    const isLive = environment === 'LIVE';

    // Record only the member-submitted MT5 ID. Never self-approve, self-fund,
    // or auto-enroll into the privileged VPS fleet without administrator verification.
    const { data: updatedProfile, error: updateError } = await supabase
      .from('profiles')
      .update({
        mt5_account_id: cleanAccountId,
      })
      .eq('id', user.id)
      .select('id, mt5_account_id')
      .maybeSingle();

    if (updateError) {
      return NextResponse.json(
        { success: false, error: 'Unable to save MT5 account ID to your profile. Please retry or contact support.' },
        { status: 500 },
      );
    }

    if (!updatedProfile) {
      return NextResponse.json(
        { success: false, error: 'Member profile record not found. Please sign out and sign in again or contact support.' },
        { status: 404 },
      );
    }

    const response = NextResponse.json({
      success: true,
      status: 'PENDING_VERIFICATION',
      message: 'JustMarkets MT5 Account ID saved. Pending administrator partner attribution verification.',
      accountId: cleanAccountId,
      server,
      environment: isLive ? 'LIVE' : 'DEMO',
      isGraduated: false,
    });

    // Persist non-authoritative display hint cookies
    const secureCookie = process.env.NODE_ENV === 'production';
    response.cookies.set('velarion_mt5_account', cleanAccountId, {
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
      sameSite: 'lax',
      httpOnly: true,
      secure: secureCookie,
    });

    response.cookies.set('velarion_account_env', isLive ? 'LIVE' : 'DEMO', {
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
      sameSite: 'lax',
      httpOnly: true,
      secure: secureCookie,
    });

    return response;
  } catch {
    return NextResponse.json({ success: false, error: 'Failed to link account' }, { status: 500 });
  }
}
