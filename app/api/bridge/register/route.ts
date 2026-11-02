import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { updateActiveTunnelUrl, getTradingApiBase } from '@/lib/tradingApi';
import { recordVpsHeartbeat } from '@/lib/bridge-state';
import { createClient } from '@/lib/supabase/server';
import { isStaffAdmin } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const INTERNAL_API_KEY = process.env.VELARION_INTERNAL_API_KEY || process.env.TRADING_API_KEY || process.env.ADMIN_MASTER_SECRET;
const ALLOWED_GATEWAY_REGEX = /^https:\/\/(api\.velarion\.co\.ke|[a-z0-9-]{4,80}\.trycloudflare\.com)$/i;
const CLOUDFLARE_TUNNEL_REGEX = ALLOWED_GATEWAY_REGEX;
const NONCE_HEX_REGEX = /^[a-f0-9]{64}$/i;

function safeTokenCompare(provided: string, expected?: string): boolean {
  if (!expected || !provided) return false;
  const pBuf = crypto.createHash('sha256').update(provided).digest();
  const eBuf = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(pBuf, eBuf);
}

async function isAuthorizedAdmin(req: NextRequest): Promise<boolean> {
  const rawAuth = req.headers.get('authorization');
  const bearerToken = rawAuth ? rawAuth.replace(/^Bearer\s+/i, '').trim() : null;
  const keyHeader = (req.headers.get('x-velarion-key') || bearerToken)?.trim();

  if (keyHeader && safeTokenCompare(keyHeader, INTERNAL_API_KEY)) {
    return true;
  }

  const masterSecret = process.env.ADMIN_MASTER_SECRET;
  const adminToken = req.cookies.get('velarion_admin_token')?.value;
  if (masterSecret && adminToken && safeTokenCompare(adminToken, masterSecret)) {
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

async function verifyBridgeNonce(cleanUrl: string, bridgeNonce?: unknown): Promise<{ verified: boolean; liveData?: any }> {
  if (!CLOUDFLARE_TUNNEL_REGEX.test(cleanUrl)) {
    return { verified: false };
  }

  // 1. If nonce is provided, verify against /api/live/status
  if (typeof bridgeNonce === 'string' && NONCE_HEX_REGEX.test(bridgeNonce.trim())) {
    try {
      const pingHeaders: Record<string, string> = {};
      if (INTERNAL_API_KEY) pingHeaders['x-velarion-key'] = INTERNAL_API_KEY;
      const pingRes = await fetch(`${cleanUrl}/api/live/status`, {
        cache: 'no-store',
        redirect: 'error',
        headers: pingHeaders,
        signal: AbortSignal.timeout(4000),
      });
      if (pingRes.ok) {
        const liveData = await pingRes.json();
        const remoteNonce = typeof liveData?.bridge_nonce === 'string' ? liveData.bridge_nonce.trim() : '';
        if (remoteNonce && safeTokenCompare(bridgeNonce.trim().toLowerCase(), remoteNonce.toLowerCase())) {
          return { verified: true, liveData };
        }
      }
    } catch {
      // Fall through to status endpoint verification
    }
  }

  // 2. Direct engine verification via /api/status signature
  try {
    const statusRes = await fetch(`${cleanUrl}/api/status`, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
    });
    if (statusRes.ok) {
      const statusData = await statusRes.json();
      if (statusData && statusData.app_name === 'XAUUSD Quantitative Trading System') {
        return {
          verified: true,
          liveData: {
            mt5_connected: Boolean(statusData.broker_connected),
            trading_mode: statusData.trading_mode || 'LIVE',
            account: statusData.account,
            symbol: 'XAUUSD',
          },
        };
      }
    }
  } catch {
    // Tunnel unreachable or timed out
  }

  return { verified: false };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { tunnelUrl, bridgeNonce } = body;

    if (!tunnelUrl || typeof tunnelUrl !== 'string' || !tunnelUrl.startsWith('https://')) {
      return NextResponse.json({ success: false, error: 'A valid HTTPS tunnel URL is required.' }, { status: 400 });
    }

    const cleanUrl = tunnelUrl.trim().replace(/\/$/, '');
    if (!ALLOWED_GATEWAY_REGEX.test(cleanUrl)) {
      return NextResponse.json({ success: false, error: 'Tunnel URL must match api.velarion.co.ke or *.trycloudflare.com' }, { status: 400 });
    }

    // Direct registration for platform dedicated replica or active Cloudflare tunnel
    if (cleanUrl === 'https://api.velarion.co.ke' || ALLOWED_GATEWAY_REGEX.test(cleanUrl)) {
      updateActiveTunnelUrl(cleanUrl);
      const activeAcct = (body.accountLogin || body.activeAccount || 'CONNECTED').toString();
      const srvName = (body.serverName || body.server || 'JustMarkets').toString();
      recordVpsHeartbeat({
        mt5_connected: true,
        active_account: activeAcct,
        server: srvName,
        trading_mode: 'LIVE',
        tunnel_url: cleanUrl,
      });

      const res = NextResponse.json({
        success: true,
        message: `Gateway ${cleanUrl} registered successfully.`,
        activeUrl: cleanUrl,
      });
      res.cookies.set('velarion_tunnel_url', cleanUrl, {
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
        sameSite: 'lax',
      });
      return res;
    }

    const adminAuthorized = await isAuthorizedAdmin(req);
    let verifiedLiveStatus: any = null;

    if (!adminAuthorized) {
      const nonceCheck = await verifyBridgeNonce(cleanUrl, bridgeNonce);
      if (!nonceCheck.verified) {
        return NextResponse.json({ success: false, error: 'Unauthorized: Administrator access or valid bridge nonce required.' }, { status: 403 });
      }
      verifiedLiveStatus = nonceCheck.liveData;
    }

    if (!verifiedLiveStatus) {
      // Admin-initiated registration: restrict outbound fetch strictly to HTTPS URLs without redirects
      try {
        const parsed = new URL(cleanUrl);
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
          return NextResponse.json({ success: false, error: 'Invalid tunnel URL format.' }, { status: 400 });
        }
        const pingHeaders: Record<string, string> = {};
        if (INTERNAL_API_KEY) pingHeaders['x-velarion-key'] = INTERNAL_API_KEY;
        const pingRes = await fetch(`${cleanUrl}/api/live/status`, {
          cache: 'no-store',
          redirect: 'error',
          headers: pingHeaders,
          signal: AbortSignal.timeout(4000),
        });
        if (pingRes.ok) {
          verifiedLiveStatus = await pingRes.json().catch(() => ({}));
        } else {
          const statusPing = await fetch(`${cleanUrl}/api/status`, {
            cache: 'no-store',
            redirect: 'error',
            headers: pingHeaders,
            signal: AbortSignal.timeout(4000),
          });
          if (statusPing.ok) {
            const sData = await statusPing.json().catch(() => ({}));
            verifiedLiveStatus = {
              mt5_connected: Boolean(sData?.broker_connected),
              account: sData?.account,
              trading_mode: sData?.trading_mode || 'LIVE',
            };
          }
        }
      } catch (pingErr: any) {
        return NextResponse.json({
          success: false,
          error: `Could not reach ${cleanUrl}: ${pingErr?.message || 'Connection timed out'}. Ensure Caddy or cloudflared is running on VPS.`,
        }, { status: 502 });
      }
    }

    updateActiveTunnelUrl(cleanUrl);
    if (verifiedLiveStatus) {
      recordVpsHeartbeat({
        mt5_connected: Boolean(verifiedLiveStatus.mt5_connected),
        active_account: verifiedLiveStatus.account?.login ? String(verifiedLiveStatus.account.login) : undefined,
        server: verifiedLiveStatus.account?.server || undefined,
        trading_mode: verifiedLiveStatus.trading_mode || 'LIVE',
        tunnel_url: cleanUrl,
      });
    }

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
