import { NextResponse } from 'next/server';
import { safeTokenCompare, verifyAdminOrInternalAuth } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Dispatches or logs an administrative notification when a new member registers.
 * Requires authenticated admin/internal caller or configured Supabase webhook secret.
 */
export async function POST(req: Request) {
  try {
    const webhookSecret = process.env.SUPABASE_WEBHOOK_SECRET;
    const providedWebhookSecret =
      req.headers.get('x-supabase-webhook-secret')?.trim() ||
      req.headers.get('x-webhook-secret')?.trim();

    const webhookAuthorized = Boolean(
      webhookSecret && providedWebhookSecret && safeTokenCompare(providedWebhookSecret, webhookSecret),
    );
    const adminAuthorized = webhookAuthorized ? true : await verifyAdminOrInternalAuth(req);
    if (!adminAuthorized) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const email = typeof body.email === 'string' ? body.email : body.record?.email;
    const userId = body.userId || body.record?.id;

    const notificationPayload = {
      event: 'NEW_MEMBER_SIGNUP',
      timestamp: new Date().toISOString(),
      memberId: typeof userId === 'string' ? userId.slice(0, 64) : 'unknown',
      memberEmail:
        typeof email === 'string' ? email.replace(/(.{2})(.*)(@.*)/, '$1***$3').slice(0, 80) : 'pending',
      actionRequired: 'Verify member in Admin Dashboard: /control',
    };

    // Log administrative event
    console.log('[VELARION ADMIN ALERT]', JSON.stringify(notificationPayload));

    return NextResponse.json({
      success: true,
      notified: true,
      message: 'Admin notification dispatched for review.',
    });
  } catch {
    return NextResponse.json({ success: false, error: 'Notification error' }, { status: 500 });
  }
}
