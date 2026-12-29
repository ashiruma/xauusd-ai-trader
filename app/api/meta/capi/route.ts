import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/server/rate-limit';
import {
  dispatchMetaCapiEvent,
  extractFacebookBrowserCookies,
  isAllowedMetaEventName,
} from '@/lib/server/meta-capi';

const MAX_CAPI_BODY_BYTES = 4096;

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`meta_capi:${ip}`, 40, 5 * 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { ok: false, error: 'Rate limit exceeded.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } },
      );
    }

    const contentLength = Number(request.headers.get('content-length') || '0');
    if (Number.isFinite(contentLength) && contentLength > MAX_CAPI_BODY_BYTES) {
      return NextResponse.json(
        { ok: false, error: 'Payload too large.' },
        { status: 413 },
      );
    }

    const rawText = await request.text();
    if (rawText.length > MAX_CAPI_BODY_BYTES) {
      return NextResponse.json(
        { ok: false, error: 'Payload too large.' },
        { status: 413 },
      );
    }

    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawText || '{}');
      body = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return NextResponse.json(
        { ok: false, error: 'Invalid JSON payload.' },
        { status: 400 },
      );
    }

    if (body.consent === 'essential') {
      return NextResponse.json({ ok: true, forwarded: false, reason: 'consent_essential' });
    }

    const eventName = String(body.eventName || '').trim();
    if (!isAllowedMetaEventName(eventName)) {
      return NextResponse.json(
        { ok: false, error: 'Unsupported Meta event name.' },
        { status: 400 },
      );
    }

    const fbclid = typeof body.fbclid === 'string' ? body.fbclid : null;
    const { fbp, fbc } = extractFacebookBrowserCookies(
      request.headers.get('cookie'),
      fbclid,
    );

    const result = await dispatchMetaCapiEvent({
      eventName,
      eventId: typeof body.eventId === 'string' ? body.eventId : undefined,
      eventSourceUrl:
        typeof body.eventSourceUrl === 'string'
          ? body.eventSourceUrl
          : request.headers.get('referer'),
      clientIp: ip,
      clientUserAgent: request.headers.get('user-agent'),
      fbp,
      fbc,
      customData:
        body.customData && typeof body.customData === 'object' && !Array.isArray(body.customData)
          ? (body.customData as Record<string, unknown>)
          : undefined,
    });

    return NextResponse.json({
      ok: true,
      forwarded: result.sent,
      eventId: result.eventId,
      reason: result.reason,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Failed to process Meta CAPI event.' },
      { status: 500 },
    );
  }
}
