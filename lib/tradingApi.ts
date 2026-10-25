/**
 * Trading API client helper for server-side Next.js route handlers.
 * Resolves the backend base URL and attaches authentication headers.
 */

const ACTIVE_DEFAULT_TUNNEL_URL = 'https://labs-per-mortgage-spa.trycloudflare.com';

export function getTradingApiBase(): string {
  let url = process.env.TRADING_API_URL || process.env.NEXT_PUBLIC_TRADING_API_URL;

  // Filter out dead/stale test tunnels and fallback to active Cloudflare tunnel
  if (!url || url.includes('jaxen-postaxial-latia') || url.includes('ngrok-free.dev') || url === 'http://localhost:8000') {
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
