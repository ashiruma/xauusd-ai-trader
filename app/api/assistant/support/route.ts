import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { dispatchHumanSupport } from '@/lib/support-dispatch';
import { checkRateLimit, getClientIp } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_SUPPORT_PAYLOAD_BYTES = 16 * 1024;
const STRICT_EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

function sanitizeTextField(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const baseRate = checkRateLimit(`assistant:support:${ip}`, 5, 15 * 60_000);
    if (!baseRate.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: 'RATE_LIMITED',
          message: 'Too many support requests from this network. Please wait before submitting another ticket.',
        },
        { status: 429, headers: { 'Retry-After': String(baseRate.retryAfterSeconds), 'Cache-Control': 'private, no-store' } },
      );
    }

    const contentLengthHeader = req.headers.get('content-length');
    if (contentLengthHeader) {
      const parsedLen = Number(contentLengthHeader);
      if (Number.isFinite(parsedLen) && parsedLen > MAX_SUPPORT_PAYLOAD_BYTES) {
        return NextResponse.json(
          { success: false, error: 'PAYLOAD_TOO_LARGE', message: 'Support request payload exceeds maximum size.' },
          { status: 413 },
        );
      }
    }

    const rawBody = await req.text().catch(() => '');
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_SUPPORT_PAYLOAD_BYTES) {
      return NextResponse.json(
        { success: false, error: 'PAYLOAD_TOO_LARGE', message: 'Support request payload exceeds maximum size.' },
        { status: 413 },
      );
    }

    let body: Record<string, unknown> = {};
    try {
      const parsed = rawBody ? JSON.parse(rawBody) : {};
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      return NextResponse.json(
        { success: false, error: 'BAD_REQUEST', message: 'Invalid JSON payload.' },
        { status: 400 },
      );
    }

    const message = sanitizeTextField(body.message, 2000);
    const subject = sanitizeTextField(body.subject || 'Human Support Assistance', 120).replace(/[\r\n]+/g, ' ') || 'Human Support Assistance';
    const rawEmailInput = body.userEmail ?? body.email;
    const rawEmail = typeof rawEmailInput === 'string' ? rawEmailInput.replace(/[\r\n\u0000-\u001f\u007f]/g, '').trim() : '';
    let email: string | null =
      rawEmail && rawEmail.length <= 254 && STRICT_EMAIL_REGEX.test(rawEmail)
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

    // Bind verified identity & email strictly from Supabase session when authenticated
    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      if (data?.user) {
        userId = data.user.id;
        // Overwrite any caller-supplied email with the verified session email
        email = data.user.email ? data.user.email.trim().toLowerCase() : null;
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

    // Enforce stricter per-IP throttling for unauthenticated submissions
    if (!userId) {
      const anonRate = checkRateLimit(`assistant:support:anon:${ip}`, 2, 15 * 60_000);
      if (!anonRate.allowed) {
        return NextResponse.json(
          {
            success: false,
            error: 'RATE_LIMITED',
            message: 'Too many unauthenticated support requests. Please sign in or wait before retrying.',
          },
          { status: 429, headers: { 'Retry-After': String(anonRate.retryAfterSeconds), 'Cache-Control': 'private, no-store' } },
        );
      }
    }

    const result = await dispatchHumanSupport({
      userId,
      userEmail: email,
      accountId,
      subject,
      message,
      channel: 'AI Assistant Support Desk',
    });

    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'private, no-store, max-age=0' },
    });
  } catch {
    return NextResponse.json({ success: false, error: 'Unable to dispatch support request' }, { status: 500 });
  }
}
