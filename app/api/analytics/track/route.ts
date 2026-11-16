import { NextResponse } from 'next/server';
import { recordAnalyticsEvent } from '@/lib/analytics';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const headers = req.headers;

    // Detect Client IP
    const forwarded = headers.get('x-forwarded-for');
    const realIp = headers.get('x-real-ip');
    const cfConnectingIp = headers.get('cf-connecting-ip');
    const ip = cfConnectingIp || realIp || (forwarded ? forwarded.split(',')[0].trim() : '127.0.0.1');

    // Detect GEO Headers (Cloudflare, Vercel, AWS CloudFront)
    const country =
      headers.get('cf-ipcountry') ||
      headers.get('x-vercel-ip-country') ||
      headers.get('cloudfront-viewer-country') ||
      body.country ||
      null;

    const region =
      headers.get('x-vercel-ip-country-region') ||
      headers.get('cloudfront-viewer-country-region') ||
      body.region ||
      null;

    const city =
      headers.get('x-vercel-ip-city') ||
      body.city ||
      null;

    const userAgent = headers.get('user-agent') || body.userAgent || '';

    // Ignore internal admin API pings or preflight checks from polluting stats
    const path = typeof body.path === 'string' ? body.path : '/';
    if (path.startsWith('/api/') || path.startsWith('/_next/')) {
      return NextResponse.json({ success: true, ignored: true });
    }

    const recorded = await recordAnalyticsEvent({
      path,
      referrer: body.referrer || headers.get('referer') || '',
      userAgent,
      screenWidth: typeof body.screenWidth === 'number' ? body.screenWidth : undefined,
      timezone: body.timezone || null,
      language: body.language || headers.get('accept-language')?.split(',')[0] || null,
      ip,
      geoHeaders: { country, region, city },
      durationMs: typeof body.durationMs === 'number' ? body.durationMs : undefined,
    });

    return NextResponse.json({
      success: true,
      country: recorded.country,
      countryName: recorded.countryName,
      isAiCrawler: recorded.isAiCrawler,
      crawlerName: recorded.crawlerName,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: (err as Error)?.message || 'Telemetry failure' },
      { status: 500 }
    );
  }
}
