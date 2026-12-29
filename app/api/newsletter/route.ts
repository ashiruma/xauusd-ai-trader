import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/server/rate-limit';
import {
  dispatchMetaCapiEvent,
  extractFacebookBrowserCookies,
  sanitizeEventId,
} from '@/lib/server/meta-capi';

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`newsletter:${ip}`, 5, 10 * 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many subscription attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } },
      );
    }

    const body = await request.json().catch(() => ({}));
    const email = String(body.email || '').trim().toLowerCase();
    const consent = Boolean(body.consent);
    const utmSource = String(body.utmSource || body.utm_source || '').trim().slice(0, 80);
    const utmCampaign = String(body.utmCampaign || body.utm_campaign || '').trim().slice(0, 80);
    const ref = String(body.ref || '').trim().slice(0, 80);
    const fbclid = typeof body.fbclid === 'string' ? body.fbclid.trim().slice(0, 120) : null;
    const eventId = sanitizeEventId(typeof body.eventId === 'string' ? body.eventId : undefined);
    const eventSourceUrl =
      typeof body.eventSourceUrl === 'string'
        ? body.eventSourceUrl
        : request.headers.get('referer');

    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: 'Valid email address is required.' },
        { status: 400 }
      );
    }

    if (!consent) {
      return NextResponse.json(
        { error: 'Affirmative consent is required to receive market intelligence updates.' },
        { status: 400 }
      );
    }

    const maskedEmail = email.replace(/(.{2})(.*)(@.*)/, '$1***$3');
    // Log sanitized subscriber event without exposing full personal email in plaintext logs
    const subscriberRecord = {
      email: maskedEmail,
      subscribedAt: new Date().toISOString(),
      source: 'web_briefing_optin',
      attribution: {
        utmSource: utmSource || 'organic',
        utmCampaign: utmCampaign || 'none',
        ref: ref || 'direct'
      }
    };

    console.log('[Newsletter Subscription Record]', JSON.stringify(subscriberRecord));

    const { fbp, fbc } = extractFacebookBrowserCookies(
      request.headers.get('cookie'),
      fbclid,
    );

    // Fire server-side Meta Conversions API Lead event with SHA-256 hashed email and shared event_id
    void dispatchMetaCapiEvent({
      eventName: 'Lead',
      eventId,
      eventSourceUrl,
      clientIp: ip,
      clientUserAgent: request.headers.get('user-agent'),
      fbp,
      fbc,
      email,
      customData: {
        content_name: 'Velarion Quantitative Daily Briefing',
        content_category: ref || 'web_briefing_optin',
        utm_source: utmSource || 'organic',
        utm_campaign: utmCampaign || 'none',
      },
    });

    return NextResponse.json({
      success: true,
      message: 'Subscribed to Velarion Quantitative Daily Briefing.',
      email,
      eventId,
      subscribedAt: subscriberRecord.subscribedAt
    });
  } catch {
    return NextResponse.json(
      { error: 'Failed to process subscription request.' },
      { status: 500 }
    );
  }
}
