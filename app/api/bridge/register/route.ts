import { NextRequest, NextResponse } from 'next/server';
import { updateActiveTunnelUrl, getTradingApiBase } from '@/lib/tradingApi';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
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
  return NextResponse.json({
    activeUrl: getTradingApiBase(req),
  });
}
