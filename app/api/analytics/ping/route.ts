import { NextResponse } from 'next/server';
import { recordAnalyticsEvent } from '@/lib/analytics';
import { verifyAdminOrInternalAuth } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!await verifyAdminOrInternalAuth(req)) {
    return NextResponse.json({ success: false, error: 'Administrator authorization required.' }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const targetPath = body.path || '/academy';
    const targetCountry = body.country || 'KE';
    const targetCity = body.city || (targetCountry === 'KE' ? 'Nairobi' : 'New York');
    const isBot = Boolean(body.isBot);
    const botName = body.botName || 'Diagnostic Telemetry Probe';

    const recorded = await recordAnalyticsEvent({
      path: targetPath,
      referrer: body.referrer || 'https://velarion.co.ke/control',
      userAgent: isBot ? `${botName} (Diagnostic)` : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0',
      screenWidth: 1920,
      timezone: targetCountry === 'KE' ? 'Africa/Nairobi' : 'America/New_York',
      ip: targetCountry === 'KE' ? '197.232.14.88' : '104.28.19.42',
      geoHeaders: {
        country: targetCountry,
        city: targetCity,
        region: targetCountry === 'KE' ? 'Nairobi' : 'NY',
      },
      durationMs: 4500,
    });

    return NextResponse.json({
      success: true,
      message: `Diagnostic telemetry ping successfully recorded for ${targetPath} (${recorded.countryName}).`,
      event: recorded,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: (err as Error)?.message || 'Diagnostic ping failed' },
      { status: 500 }
    );
  }
}
