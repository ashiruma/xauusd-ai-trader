/**
 * Trading API client helper for server-side Next.js route handlers.
 * Resolves the backend base URL and attaches authentication headers.
 */

import { getVpsHeartbeatStatus } from '@/lib/bridge-state';

declare global {
  // eslint-disable-next-line no-var
  var __velarion_active_tunnel_url: string | undefined;
}

const ALLOWED_GATEWAY_REGEX = /^https:\/\/(api\.velarion\.co\.ke|[a-z0-9-]{4,80}\.trycloudflare\.com)$/i;

function isUsableTunnelUrl(candidate?: string | null): boolean {
  if (!candidate || typeof candidate !== 'string') return false;
  const trimmed = candidate.trim().replace(/\/$/, '');
  const isLocalDev = process.env.VERCEL !== '1' && (trimmed.startsWith('http://127.0.0.1:') || trimmed.startsWith('http://localhost:'));
  if (isLocalDev) return true;
  return ALLOWED_GATEWAY_REGEX.test(trimmed);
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

export function getTradingApiBase(req?: Request | { headers?: any; cookies?: any } | null): string | null {
  const isVercelProd = process.env.VERCEL === '1';

  // 1. Authoritative: Live VPS heartbeat reporting an online tunnel takes highest precedence
  const hbStatus = getVpsHeartbeatStatus();
  if (hbStatus.is_online && hbStatus.heartbeat?.tunnel_url && isUsableTunnelUrl(hbStatus.heartbeat.tunnel_url)) {
    const cleaned = hbStatus.heartbeat.tunnel_url.trim().replace(/\/$/, '');
    globalThis.__velarion_active_tunnel_url = cleaned;
    return cleaned;
  }

  // 2. Check dynamic runtime tunnel registered by bridge API (/api/bridge/register)
  if (globalThis.__velarion_active_tunnel_url && isUsableTunnelUrl(globalThis.__velarion_active_tunnel_url)) {
    const activeMem = globalThis.__velarion_active_tunnel_url.trim().replace(/\/$/, '');
    if (!isVercelProd || !activeMem.includes('trycloudflare.com')) {
      return activeMem;
    }
  }

  // 3. Check incoming request header and cookie if passed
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
      if (!isVercelProd || !cleaned.includes('trycloudflare.com')) {
        globalThis.__velarion_active_tunnel_url = cleaned;
        return cleaned;
      }
    }

    if (cookieUrl && isUsableTunnelUrl(cookieUrl)) {
      const cleaned = cookieUrl.trim().replace(/\/$/, '');
      if (!isVercelProd || !cleaned.includes('trycloudflare.com')) {
        globalThis.__velarion_active_tunnel_url = cleaned;
        return cleaned;
      }
    }
  }

  // 4. In local development without tunnel header or configured remote gateway, use localhost
  if (
    process.env.VERCEL !== '1' &&
    process.env.NODE_ENV !== 'production' &&
    !process.env.ACTIVE_TUNNEL_URL &&
    !process.env.TRADING_API_URL &&
    !process.env.NEXT_PUBLIC_TRADING_API_URL
  ) {
    return 'http://127.0.0.1:8000';
  }

  // 5. Check explicitly configured stable hostname in environment or default to dedicated gateway
  const configuredUrl = process.env.TRADING_API_URL || process.env.ACTIVE_TUNNEL_URL || process.env.NEXT_PUBLIC_TRADING_API_URL || 'https://api.velarion.co.ke';
  if (configuredUrl && isUsableTunnelUrl(configuredUrl)) {
    const cleaned = configuredUrl.trim().replace(/\/$/, '');
    // In production on Vercel, never let a stale temporary quick-tunnel break the dedicated gateway
    if (process.env.VERCEL === '1' && cleaned.includes('trycloudflare.com')) {
      return 'https://api.velarion.co.ke';
    }
    return cleaned;
  }

  // Dedicated institutional fallback for Velarion production
  return 'https://api.velarion.co.ke';
}

export function getTradingApiHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Accept': 'application/json',
  };

  const internalKey = process.env.VELARION_INTERNAL_API_KEY ||
                      process.env.TRADING_API_KEY ||
                      process.env.ADMIN_MASTER_SECRET;
  if (internalKey) {
    headers['x-velarion-key'] = internalKey.trim();
    headers['Authorization'] = `Bearer ${internalKey.trim()}`;
  }

  return headers;
}
