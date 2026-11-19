import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isStaffAdmin } from '@/lib/admin';
import { sendEmail } from '@/lib/resend';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Admin login required.' }, { status: 401 });
    }

    const { data: me } = await supabase.from('profiles').select('is_admin').eq('id', user.id).maybeSingle();
    const isAdmin = Boolean(me?.is_admin) || isStaffAdmin(user.email);
    if (!isAdmin) {
      return NextResponse.json({ success: false, error: 'Forbidden: Admin access required.' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const rawEmail = typeof body.email === 'string' ? body.email.trim() : user.email;
    const targetEmail = typeof rawEmail === 'string' ? rawEmail.trim() : '';

    if (!targetEmail || targetEmail.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(targetEmail)) {
      return NextResponse.json({ success: false, error: 'A valid recipient email is required.' }, { status: 400 });
    }

    const escapedTarget = targetEmail
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

    const result = await sendEmail({
      to: targetEmail,
      subject: 'Velarion Platform: Resend Integration Test',
      text: [
        'Velarion Quantitative Trading Platform',
        '-------------------------------------------------------',
        'This is a test notification confirming that Resend email delivery is actively connected and functioning properly.',
        '',
        `Target: ${targetEmail}`,
        `Timestamp: ${new Date().toISOString()}`,
        '',
        'Velarion Operations',
      ].join('\n'),
      html: `
        <div style="font-family: sans-serif; max-width: 500px; padding: 24px; background: #0f172a; color: #f8fafc; border-radius: 8px;">
          <h2 style="color: #d4af37; margin: 0 0 12px;">Resend Integration Active</h2>
          <p style="font-size: 14px; color: #94a3b8; line-height: 1.5;">This message confirms that your Resend API connection is active and sending transactional emails for Velarion.</p>
          <div style="margin-top: 16px; font-size: 12px; color: #64748b;">Delivered to: ${escapedTarget}</div>
        </div>
      `,
    });

    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: `Test email sent successfully to ${targetEmail} via Resend.`,
      emailId: result.id,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to dispatch test email' }, { status: 500 });
  }
}
