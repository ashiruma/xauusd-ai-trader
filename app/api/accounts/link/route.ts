import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    const body = await req.json();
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

    // If user is authenticated via Supabase, update their profile
    let isLiveGraduated = false;
    if (user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('status, is_admin, mt5_account_id, is_funded')
        .eq('id', user.id)
        .maybeSingle();

      // Enforce One-Way Progression: once live, cannot downgrade back to demo
      if (profile?.is_funded && environment === 'DEMO') {
        return NextResponse.json({
          success: false,
          error: 'One-Way Protocol Enforced: Your account has already graduated to Live Capital execution. Demo connections are permanently deactivated.',
        }, { status: 400 });
      }

      const isLive = environment === 'LIVE';
      isLiveGraduated = isLive || Boolean(profile?.is_funded);

      await supabase
        .from('profiles')
        .update({
          mt5_account_id: cleanAccountId,
          status: 'approved',
          is_funded: isLiveGraduated,
        })
        .eq('id', user.id);
    }

    const response = NextResponse.json({
      success: true,
      message: environment === 'LIVE'
        ? 'Account successfully graduated to Live Capital execution. Demo connection deactivated.'
        : 'JustMarkets demo account linked successfully.',
      accountId: cleanAccountId,
      server,
      environment: isLiveGraduated ? 'LIVE' : (environment || 'DEMO'),
      isGraduated: isLiveGraduated,
    });

    // Persist cookies for fast client-side synchronization
    response.cookies.set('velarion_mt5_account', cleanAccountId, {
      path: '/',
      maxAge: 60 * 60 * 24 * 30, // 30 days
      sameSite: 'lax',
    });

    response.cookies.set('velarion_account_env', isLiveGraduated ? 'LIVE' : (environment || 'DEMO'), {
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
      sameSite: 'lax',
    });

    return response;
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to link account' }, { status: 500 });
  }
}
