import { NextResponse } from 'next/server';
import { recordAnalyticsEvent } from '@/lib/analytics';
import { checkRateLimit, getClientIp } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`analytics:track:${ip}`, 90, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: 'Too many analytics events' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } },
      );
    }

    const body = await req.json().catch(() => ({}));
    const headers = req.headers;

    // Detect GEO Headers from trusted reverse proxy / edge
    const country =
      headers.get('cf-ipcountry') ||
      headers.get('x-vercel-ip-country') ||
      headers.get('cloudfront-viewer-country') ||
      null;

    const region =
      headers.get('x-vercel-ip-country-region') ||
      headers.get('cloudfront-viewer-country-region') ||
      null;

    const city = headers.get('x-vercel-ip-city') || null;
    const userAgent = (headers.get('user-agent') || '').slice(0, 300);

    // Ignore internal admin API pings or preflight checks from polluting stats
    const rawPath = typeof body.path === 'string' ? body.path.trim() : '/';
    const path = rawPath.startsWith('/') ? rawPath.slice(0, 200) : '/';
    if (path.startsWith('/api/') || path.startsWith('/_next/')) {
      return NextResponse.json({ success: true, ignored: true });
    }

    const recorded = await recordAnalyticsEvent({
      path,
      referrer: (typeof body.referrer === 'string' ? body.referrer : headers.get('referer') || '').slice(0, 300),
      userAgent,
      screenWidth:
        typeof body.screenWidth === 'number' && Number.isFinite(body.screenWidth)
          ? Math.min(10000, Math.max(0, body.screenWidth))
          : undefined,
      timezone: typeof body.timezone === 'string' ? body.timezone.slice(0, 64) : null,
      language:
        (typeof body.language === 'string' ? body.language : headers.get('accept-language')?.split(',')[0] || null)?.slice(
          0,
          32,
        ) || null,
      ip,
      geoHeaders: { country, region, city },
      durationMs:
        typeof body.durationMs === 'number' && Number.isFinite(body.durationMs)
          ? Math.min(86_400_000, Math.max(0, body.durationMs))
          : undefined,
    });

    return NextResponse.json({
      success: true,
      country: recorded.country,
      countryName: recorded.countryName,
      isAiCrawler: recorded.isAiCrawler,
      crawlerName: recorded.crawlerName,
    });
  } catch {
    return NextResponse.json({ success: false, error: 'Telemetry failure' }, { status: 500 });
  }
}
