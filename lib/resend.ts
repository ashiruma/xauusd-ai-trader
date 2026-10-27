/**
 * Resend Email Infrastructure for Velarion Platform
 * Direct REST API client for zero-dependency high-reliability email dispatch.
 */

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  from?: string;
}

export interface SendEmailResult {
  success: boolean;
  id?: string;
  error?: string;
}

const RESEND_API_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = process.env.RESEND_FROM_EMAIL || 'Velarion Platform <support@velarion.co.ke>';

export async function sendEmail({
  to,
  subject,
  text,
  html,
  from = DEFAULT_FROM,
}: SendEmailOptions): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return {
      success: false,
      error: 'RESEND_API_KEY is not configured in environment variables.',
    };
  }

  const recipients = Array.isArray(to) ? to : [to];
  const cleanRecipients = recipients.map((r) => r.trim()).filter(Boolean);

  if (cleanRecipients.length === 0) {
    return { success: false, error: 'No recipient email addresses provided.' };
  }

  try {
    const res = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from,
        to: cleanRecipients,
        subject,
        text,
        html,
      }),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const errDetail = data?.message || data?.error || `HTTP ${res.status}`;
      return { success: false, error: String(errDetail) };
    }

    return {
      success: true,
      id: data?.id,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error during Resend dispatch.',
    };
  }
}

/**
 * Send account confirmation link directly via Resend
 */
export async function sendConfirmationEmail(toEmail: string, confirmUrl: string): Promise<SendEmailResult> {
  const subject = 'Confirm your Velarion Platform account';
  const text = [
    'Welcome to Velarion Quantitative Trading Platform.',
    '',
    'Please verify your email address to complete your registration and connect your JustMarkets MT5 trading account:',
    confirmUrl,
    '',
    'If you did not create an account, you can safely ignore this email.',
    '',
    'Velarion Quantitative Operations',
    'https://www.velarion.co.ke',
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; background: #0b0e14; color: #e2e8f0; border-radius: 8px; border: 1px solid #1e293b;">
      <div style="font-size: 11px; font-weight: 800; letter-spacing: 0.1em; color: #d4af37; text-transform: uppercase; margin-bottom: 12px;">VELARION QUANTITATIVE GROUP</div>
      <h1 style="font-size: 22px; font-weight: 700; color: #f8fafc; margin: 0 0 16px;">Verify your email address</h1>
      <p style="font-size: 14.5px; line-height: 1.6; color: #94a3b8; margin: 0 0 24px;">Welcome to Velarion. Click the button below to confirm your email and complete your JustMarkets MT5 account onboarding.</p>
      <div style="margin: 28px 0;">
        <a href="${confirmUrl}" style="display: inline-block; background: #d4af37; color: #000000; font-size: 13.5px; font-weight: 700; text-decoration: none; padding: 12px 28px; border-radius: 6px; letter-spacing: 0.02em;">Confirm Email &rarr;</a>
      </div>
      <p style="font-size: 12px; color: #64748b; line-height: 1.5; margin-top: 24px;">Or copy and paste this link into your browser:<br/><a href="${confirmUrl}" style="color: #d4af37; word-break: break-all;">${confirmUrl}</a></p>
      <hr style="border: none; border-top: 1px solid #1e293b; margin: 32px 0 16px;" />
      <div style="font-size: 11px; color: #475569;">Velarion Platform | Non-custodial institutional algorithmic execution</div>
    </div>
  `;

  return sendEmail({ to: toEmail, subject, text, html });
}

/**
 * Send password reset email directly via Resend
 */
export async function sendPasswordResetEmail(toEmail: string, resetUrl: string): Promise<SendEmailResult> {
  const subject = 'Reset your Velarion account password';
  const text = [
    'A password reset request was received for your Velarion account.',
    '',
    'Click the following link to choose a new password:',
    resetUrl,
    '',
    'This link will expire in 1 hour. If you did not make this request, please disregard this message.',
    '',
    'Velarion Quantitative Operations',
    'https://www.velarion.co.ke',
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; background: #0b0e14; color: #e2e8f0; border-radius: 8px; border: 1px solid #1e293b;">
      <div style="font-size: 11px; font-weight: 800; letter-spacing: 0.1em; color: #d4af37; text-transform: uppercase; margin-bottom: 12px;">VELARION SECURITY DISPATCH</div>
      <h1 style="font-size: 22px; font-weight: 700; color: #f8fafc; margin: 0 0 16px;">Password Reset Request</h1>
      <p style="font-size: 14.5px; line-height: 1.6; color: #94a3b8; margin: 0 0 24px;">We received a request to reset your password. Click the button below to securely update your credentials.</p>
      <div style="margin: 28px 0;">
        <a href="${resetUrl}" style="display: inline-block; background: #d4af37; color: #000000; font-size: 13.5px; font-weight: 700; text-decoration: none; padding: 12px 28px; border-radius: 6px; letter-spacing: 0.02em;">Reset Password &rarr;</a>
      </div>
      <p style="font-size: 12px; color: #64748b; line-height: 1.5; margin-top: 24px;">Or copy and paste this link into your browser:<br/><a href="${resetUrl}" style="color: #d4af37; word-break: break-all;">${resetUrl}</a></p>
      <hr style="border: none; border-top: 1px solid #1e293b; margin: 32px 0 16px;" />
      <div style="font-size: 11px; color: #475569;">If you did not request this change, please ignore this email.</div>
    </div>
  `;

  return sendEmail({ to: toEmail, subject, text, html });
}

/**
 * Dispatch automated alert when VPS Live Bridge goes offline
 */
export async function sendVpsOfflineAlert(
  adminEmails: string[],
  lastSeenSeconds: number,
  tunnelUrl?: string
): Promise<SendEmailResult> {
  const lastSeenMin = Math.round(lastSeenSeconds / 60);
  const subject = `[Velarion Alert] Remote VPS Trading Node Offline (${lastSeenMin}m)`;
  const text = [
    'VELARION PLATFORM MONITOR: VPS NODE DISCONNECTED',
    '-------------------------------------------------------',
    `Status: OFFLINE`,
    `Last Heartbeat: ${lastSeenSeconds} seconds ago (~${lastSeenMin} minutes ago)`,
    `Active Tunnel: ${tunnelUrl || 'Unknown / Not Registered'}`,
    '',
    'Notice:',
    'The cloud VPS running MetaTrader 5 has stopped sending heartbeats.',
    'Automated trade execution is paused until the bridge reconnects.',
    '',
    'Troubleshooting steps:',
    '1. Check that the VPS is powered on and connected to the internet.',
    '2. Ensure MetaTrader 5 is running with Algo Trading enabled.',
    '3. Check cloudflared tunnel service.',
    '',
    'Admin Dashboard: https://www.velarion.co.ke/control',
  ].join('\n');

  return sendEmail({
    to: adminEmails,
    subject,
    text,
  });
}
