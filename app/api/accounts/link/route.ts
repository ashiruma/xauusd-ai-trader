import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';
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

    // Update user profile in Supabase for verified user
    const isLive = environment === 'LIVE';
    await supabase
      .from('profiles')
      .update({
        mt5_account_id: cleanAccountId,
        status: 'approved',
        is_funded: isLive,
      })
      .eq('id', user.id);

    // Auto-enroll account in autonomous engine fleet roster
    try {
      const apiBase = getTradingApiBase(req);
      if (apiBase) {
        await fetch(`${apiBase}/api/admin/fleet/enroll`, {
          method: 'POST',
          headers: {
            ...getTradingApiHeaders(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            account_id: cleanAccountId,
            name: user?.email ? user.email.split('@')[0] : `Trader #${cleanAccountId}`,
            equity: isLive ? 100.0 : 1000.0,
            server: server || (isLive ? 'JustMarkets-Live' : 'JustMarkets-Demo3'),
            email: user?.email || undefined,
          }),
          signal: AbortSignal.timeout(3000),
        });
      }
    } catch {
      // Non-blocking if engine is temporarily offline during link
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

    // Persist cookies for server-side synchronization
    const secureCookie = process.env.NODE_ENV === 'production';
    response.cookies.set('velarion_mt5_account', cleanAccountId, {
      path: '/',
      maxAge: 60 * 60 * 24 * 30, // 30 days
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
