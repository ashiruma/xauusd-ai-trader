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

    // Update user profile in Supabase if authenticated
    const isLive = environment === 'LIVE';
    if (user) {
      await supabase
        .from('profiles')
        .update({
          mt5_account_id: cleanAccountId,
          status: 'approved',
          is_funded: isLive,
        })
        .eq('id', user.id);
    }

    const response = NextResponse.json({
      success: true,
      message: isLive
        ? 'Account successfully linked for Live Capital execution.'
        : 'JustMarkets demo account linked successfully. Safe practice mode active.',
      accountId: cleanAccountId,
      server,
      environment: isLive ? 'LIVE' : 'DEMO',
      isGraduated: isLive,
    });

    // Persist cookies for fast client-side synchronization
    response.cookies.set('velarion_mt5_account', cleanAccountId, {
      path: '/',
      maxAge: 60 * 60 * 24 * 30, // 30 days
      sameSite: 'lax',
    });

    response.cookies.set('velarion_account_env', isLive ? 'LIVE' : 'DEMO', {
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
      sameSite: 'lax',
    });

    return response;
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to link account' }, { status: 500 });
  }
}
