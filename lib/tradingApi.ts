/**
 * Trading API client helper for server-side Next.js route handlers.
 * Resolves the backend base URL and attaches authentication headers.
 */

import { getVpsHeartbeatStatus } from '@/lib/bridge-state';

declare global {
  // eslint-disable-next-line no-var
  var __velarion_active_tunnel_url: string | undefined;
}

const ACTIVE_DEFAULT_TUNNEL_URL = process.env.ACTIVE_TUNNEL_URL || 'https://morning-exchange-identical-groundwater.trycloudflare.com';
const ALLOWED_GATEWAY_REGEX = /^https:\/\/(api\.velarion\.co\.ke|[a-z0-9-]{4,80}\.trycloudflare\.com)$/i;

const STALE_TUNNEL_FRAGMENTS = [
  'tech-let-theology-bolt',
  'frost-buses-virtual-how',
  'salvador-ecological-quarters-islamic',
  'labs-per-mortgage-spa',
  'jaxen-postaxial-latia',
  'campus-strings-counted-assumed',
];

function isUsableTunnelUrl(candidate?: string | null): boolean {
  if (!candidate || typeof candidate !== 'string') return false;
  const trimmed = candidate.trim().replace(/\/$/, '');
  const isLocalDev = process.env.VERCEL !== '1' && (trimmed.startsWith('http://127.0.0.1:') || trimmed.startsWith('http://localhost:'));
  if (isLocalDev) return true;
  // If api.velarion.co.ke is passed, AWS EC2 security groups currently drop inbound TCP 80/443.
  // Treat as unusable to prevent hanging requests, falling back to active Cloudflare tunnel.
  if (trimmed.includes('api.velarion.co.ke') && process.env.FORCE_DIRECT_DOMAIN !== '1') {
    return false;
  }
  if (!ALLOWED_GATEWAY_REGEX.test(trimmed)) return false;
  return !STALE_TUNNEL_FRAGMENTS.some((frag) => trimmed.includes(frag));
}

function readCookieFromHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      const rawVal = part.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return null;
}

export function updateActiveTunnelUrl(newUrl: string) {
  if (isUsableTunnelUrl(newUrl)) {
    globalThis.__velarion_active_tunnel_url = newUrl.trim().replace(/\/$/, '');
  }
}

export function getTradingApiBase(req?: Request | { headers?: any; cookies?: any } | null): string {
  // 1. Authoritative: Live VPS heartbeat reporting an online tunnel takes highest precedence
  const hbStatus = getVpsHeartbeatStatus();
  if (hbStatus.is_online && hbStatus.heartbeat?.tunnel_url && isUsableTunnelUrl(hbStatus.heartbeat.tunnel_url)) {
    const cleaned = hbStatus.heartbeat.tunnel_url.trim().replace(/\/$/, '');
    globalThis.__velarion_active_tunnel_url = cleaned;
    return cleaned;
  }

  // 2. Check dynamic runtime tunnel registered by bridge API (/api/bridge/register)
  if (globalThis.__velarion_active_tunnel_url && isUsableTunnelUrl(globalThis.__velarion_active_tunnel_url)) {
    return globalThis.__velarion_active_tunnel_url;
  }

  // 3. Check incoming request header and cookie if passed (fallback if VPS heartbeat not active in this worker instance)
  if (req) {
    let headerUrl: string | null = null;
    let cookieUrl: string | null = null;
    try {
      const anyReq = req as any;
      if (typeof anyReq.headers?.get === 'function') {
        headerUrl = anyReq.headers.get('x-velarion-tunnel-url');
        cookieUrl = readCookieFromHeader(anyReq.headers.get('cookie'), 'velarion_tunnel_url');
      } else if (anyReq.headers && typeof anyReq.headers === 'object') {
        headerUrl = anyReq.headers['x-velarion-tunnel-url'] || null;
        cookieUrl = readCookieFromHeader(anyReq.headers['cookie'] || null, 'velarion_tunnel_url');
      }
      if (!cookieUrl && typeof anyReq.cookies?.get === 'function') {
        cookieUrl = anyReq.cookies.get('velarion_tunnel_url')?.value || null;
      }
    } catch {
      // Ignore header/cookie access error
    }

    if (headerUrl && isUsableTunnelUrl(headerUrl)) {
      const cleaned = headerUrl.trim().replace(/\/$/, '');
      globalThis.__velarion_active_tunnel_url = cleaned;
      return cleaned;
    }

    if (cookieUrl && isUsableTunnelUrl(cookieUrl)) {
      const cleaned = cookieUrl.trim().replace(/\/$/, '');
      globalThis.__velarion_active_tunnel_url = cleaned;
      return cleaned;
    }
  }

  // 4. In local development without tunnel header, use localhost
  if (process.env.VERCEL !== '1' && process.env.NODE_ENV !== 'production' && !process.env.ACTIVE_TUNNEL_URL) {
    return 'http://127.0.0.1:8000';
  }

  // 5. Check environment variables
  let url = process.env.ACTIVE_TUNNEL_URL || ACTIVE_DEFAULT_TUNNEL_URL || process.env.TRADING_API_URL || process.env.NEXT_PUBLIC_TRADING_API_URL;

  // Filter out dead/stale test tunnels and fallback to active default.
  // Note: If URL is api.velarion.co.ke, AWS EC2 security groups currently drop inbound TCP 80/443
  // causing timeouts. Fallback to active encrypted Cloudflare tunnel unless FORCE_DIRECT_DOMAIN=1.
  if (!url || !isUsableTunnelUrl(url) || url.includes('ngrok-free.dev') || (url.includes('api.velarion.co.ke') && process.env.FORCE_DIRECT_DOMAIN !== '1')) {
    url = ACTIVE_DEFAULT_TUNNEL_URL;
  }

  return url.replace(/\/$/, '');
}

export function getTradingApiHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Accept': 'application/json',
    'ngrok-skip-browser-warning': 'true',
  };

  const internalKey = process.env.VELARION_INTERNAL_API_KEY ||
                      process.env.TRADING_API_KEY ||
                      process.env.ADMIN_MASTER_SECRET ||
                      '0c6b7ba4ab5c2802c2dc21969a891f78de09fed04b6d5af7';
  if (internalKey) {
    headers['x-velarion-key'] = internalKey;
    headers['Authorization'] = `Bearer ${internalKey}`;
  }

  return headers;
}
