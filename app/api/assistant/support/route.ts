import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { dispatchHumanSupport } from '@/lib/support-dispatch';
import { checkRateLimit, getClientIp } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`assistant:support:${ip}`, 3, 15 * 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: 'RATE_LIMITED',
          message: 'Too many support requests from this network. Please wait before submitting another ticket.',
        },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } },
      );
    }

    const body = await req.json().catch(() => ({}));
    const message = String(body.message || '').trim().slice(0, 2000);
    const subject = String(body.subject || 'Human Support Assistance').trim().slice(0, 120);
    const rawEmail = typeof (body.userEmail ?? body.email) === 'string' ? (body.userEmail ?? body.email).trim() : '';
    let email: string | null =
      rawEmail && rawEmail.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
        ? rawEmail.toLowerCase()
        : null;
    let accountId: string | null = null;
    let userId: string | null = null;

    if (!message) {
      return NextResponse.json(
        { success: false, error: 'BAD_REQUEST', message: 'Please describe the issue or question for support.' },
        { status: 400 }
      );
    }

    // Populate verified identity & linked account strictly from Supabase session
    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      if (data?.user) {
        userId = data.user.id;
        if (!email) email = data.user.email || null;
        const { data: profile } = await supabase
          .from('profiles')
          .select('mt5_account_id')
          .eq('id', data.user.id)
          .maybeSingle();

        if (profile?.mt5_account_id) {
          accountId = profile.mt5_account_id;
        }
      }
    } catch {
      // fallback
    }

    const result = await dispatchHumanSupport({
      userId,
      userEmail: email,
      accountId,
      subject,
      message,
      channel: 'AI Assistant Support Desk',
    });

    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ success: false, error: 'Unable to dispatch support request' }, { status: 500 });
  }
}
