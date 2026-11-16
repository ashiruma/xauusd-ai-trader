import { NextResponse } from 'next/server';
import { purgeAllAnalytics } from '@/lib/analytics';
import { verifyAdminOrInternalAuth } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!await verifyAdminOrInternalAuth(req)) {
    return NextResponse.json({ success: false, error: 'Administrator authorization required.' }, { status: 401 });
  }

  try {
    purgeAllAnalytics();
    return NextResponse.json({
      success: true,
      message: 'All analytics storage purged. System is now logging purely live hits from zero.',
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: (err as Error)?.message || 'Failed to purge analytics' },
      { status: 500 }
    );
  }
}
