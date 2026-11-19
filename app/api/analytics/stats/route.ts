import { NextResponse } from 'next/server';
import { getAnalyticsSummary } from '@/lib/analytics';
import { verifyAdminOrInternalAuth } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';

export async function GET(req: Request) {
  if (!(await verifyAdminOrInternalAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const tfParam = searchParams.get('timeframe');
  const timeframe = (tfParam === '24h' || tfParam === '7d' || tfParam === '30d' || tfParam === 'all')
    ? tfParam
    : '7d';

  try {
    const summary = await getAnalyticsSummary(timeframe);
    return NextResponse.json({
      success: true,
      timeframe,
      data: summary,
      timestamp: new Date().toISOString(),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: (err as Error)?.message || 'Failed to calculate analytics summary' },
      { status: 500 }
    );
  }
}
