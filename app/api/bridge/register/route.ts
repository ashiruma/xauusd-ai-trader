import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { updateActiveTunnelUrl, getTradingApiBase } from '@/lib/tradingApi';
import { createClient } from '@/lib/supabase/server';
import { isStaffAdmin } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const INTERNAL_API_KEY = process.env.VELARION_INTERNAL_API_KEY || process.env.TRADING_API_KEY || process.env.ADMIN_MASTER_SECRET;

function safeTokenCompare(provided: string, expected?: string): boolean {
  if (!expected || !provided) return false;
  const providedBuf = Buffer.from(provided);
  const expectedBuf = Buffer.from(expected);
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

async function isAuthorizedAdmin(req: NextRequest): Promise<boolean> {
  const rawAuth = req.headers.get('authorization');
  const bearerToken = rawAuth ? rawAuth.replace(/^Bearer\s+/i, '').trim() : null;
  const keyHeader = (req.headers.get('x-velarion-key') || bearerToken)?.trim();

  if (keyHeader && safeTokenCompare(keyHeader, INTERNAL_API_KEY)) {
    return true;
  }

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const { data: me } = await supabase.from('profiles').select('is_admin').eq('id', user.id).maybeSingle();
    return Boolean(me?.is_admin) || isStaffAdmin(user.email);
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const authorized = await isAuthorizedAdmin(req);
    if (!authorized) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Administrator access required.' }, { status: 403 });
    }

    const body = await req.json();
    const { tunnelUrl } = body;

    if (!tunnelUrl || typeof tunnelUrl !== 'string' || !tunnelUrl.startsWith('https://')) {
      return NextResponse.json({ success: false, error: 'A valid HTTPS tunnel URL is required.' }, { status: 400 });
    }

    const cleanUrl = tunnelUrl.trim().replace(/\/$/, '');

    // Test pinging the supplied tunnel URL
    try {
      const pingRes = await fetch(`${cleanUrl}/api/live/status`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(4000),
      });

      if (pingRes.ok) {
        updateActiveTunnelUrl(cleanUrl);
        const res = NextResponse.json({
          success: true,
          message: 'Bridge connected successfully to VPS engine.',
          activeUrl: cleanUrl,
        });
        res.cookies.set('velarion_tunnel_url', cleanUrl, {
          path: '/',
          maxAge: 60 * 60 * 24 * 30,
          sameSite: 'lax',
        });
        return res;
      }
    } catch (pingErr: any) {
      return NextResponse.json({
        success: false,
        error: `Could not reach ${cleanUrl}: ${pingErr?.message || 'Connection timed out'}. Ensure cloudflared is running on VPS.`,
      }, { status: 502 });
    }

    updateActiveTunnelUrl(cleanUrl);
    const res = NextResponse.json({
      success: true,
      message: 'Tunnel URL registered.',
      activeUrl: cleanUrl,
    });
    res.cookies.set('velarion_tunnel_url', cleanUrl, {
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
      sameSite: 'lax',
    });
    return res;
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Internal server error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const authorized = await isAuthorizedAdmin(req);
  if (!authorized) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Administrator access required.' }, { status: 403 });
  }

  return NextResponse.json({
    activeUrl: getTradingApiBase(req),
  });
}
