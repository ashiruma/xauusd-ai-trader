/**
 * Trading API client helper for server-side Next.js route handlers.
 * Resolves the backend base URL and attaches authentication headers.
 */

let dynamicTunnelUrl: string | null = null;
const ACTIVE_DEFAULT_TUNNEL_URL = 'https://illustrated-outlined-jimmy-belly.trycloudflare.com';

export function updateActiveTunnelUrl(newUrl: string) {
  if (newUrl && newUrl.startsWith('https://')) {
    dynamicTunnelUrl = newUrl.trim().replace(/\/$/, '');
  }
}

export function getTradingApiBase(req?: Request | { headers?: any } | null): string {
  // 1. Check incoming request header if passed
  if (req) {
    let headerUrl: string | null = null;
    try {
      if (typeof (req as any).headers?.get === 'function') {
        headerUrl = (req as any).headers.get('x-velarion-tunnel-url');
      } else if ((req as any).headers && typeof (req as any).headers === 'object') {
        headerUrl = (req as any).headers['x-velarion-tunnel-url'];
      }
    } catch {
      // Ignore header access error
    }

    if (
      headerUrl &&
      headerUrl.startsWith('https://') &&
      !headerUrl.includes('salvador-ecological-quarters-islamic') &&
      !headerUrl.includes('labs-per-mortgage-spa') &&
      !headerUrl.includes('jaxen-postaxial-latia')
    ) {
      return headerUrl.trim().replace(/\/$/, '');
    }
  }

  // 2. Check dynamic runtime tunnel registered by bridge
  if (dynamicTunnelUrl) {
    return dynamicTunnelUrl;
  }

  // 3. Check environment variables
  let url = process.env.TRADING_API_URL || process.env.NEXT_PUBLIC_TRADING_API_URL;

  // Filter out dead/stale test tunnels and fallback to active Cloudflare tunnel
  if (
    !url ||
    url.includes('labs-per-mortgage-spa') ||
    url.includes('salvador-ecological-quarters-islamic') ||
    url.includes('jaxen-postaxial-latia') ||
    url.includes('ngrok-free.dev') ||
    url === 'http://localhost:8000'
  ) {
    url = ACTIVE_DEFAULT_TUNNEL_URL;
  }

  return url.replace(/\/$/, '');
}

export function getTradingApiHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Accept': 'application/json',
    'ngrok-skip-browser-warning': 'true',
  };

  const internalKey = process.env.VELARION_INTERNAL_API_KEY || process.env.TRADING_API_KEY;
  if (internalKey) {
    headers['x-velarion-key'] = internalKey;
    headers['Authorization'] = `Bearer ${internalKey}`;
  }

  return headers;
}
