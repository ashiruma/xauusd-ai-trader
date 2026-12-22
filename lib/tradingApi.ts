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

  // Ignore untrusted request headers or cookies as outbound fetch destinations
  // so callers can never redirect server-side internal API credentials.
  void req;

  // 3. In local development without a configured remote gateway, use loopback
  if (
    process.env.VERCEL !== '1' &&
    process.env.NODE_ENV !== 'production' &&
    !process.env.ACTIVE_TUNNEL_URL &&
    !process.env.TRADING_API_URL
  ) {
    return 'http://127.0.0.1:8000';
  }

  // 4. Check explicitly configured stable hostname in environment or default to dedicated gateway
  const configuredUrl = process.env.TRADING_API_URL || process.env.ACTIVE_TUNNEL_URL || 'https://api.velarion.co.ke';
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

export interface ValidatedTradingSettings {
  maxLots?: number;
  maxRiskPercent?: number;
  maxDailyLossUsd?: number;
  maxDrawdownPercent?: number;
  isAutomatedTradingAuthorized?: boolean;
  isEmergencyPaused?: boolean;
  authorizationTimestamp?: string | null;
  tradeNotificationAlerts?: boolean;
}

export function sanitizeTradingSettingsCookie(rawCookie: string | null | undefined): ValidatedTradingSettings | null {
  if (!rawCookie || typeof rawCookie !== 'string' || rawCookie.length > 4096) {
    return null;
  }

  try {
    const decoded = decodeURIComponent(rawCookie);
    const parsed = JSON.parse(decoded);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }

    const input = parsed as Record<string, unknown>;
    const sanitized: ValidatedTradingSettings = {};
    let hasAnyValidField = false;

    if (typeof input.maxLots === 'number' && Number.isFinite(input.maxLots) && input.maxLots > 0 && input.maxLots <= 100) {
      sanitized.maxLots = Number(input.maxLots.toFixed(2));
      hasAnyValidField = true;
    }
    if (
      typeof input.maxRiskPercent === 'number' &&
      Number.isFinite(input.maxRiskPercent) &&
      input.maxRiskPercent >= 0 &&
      input.maxRiskPercent <= 100
    ) {
      sanitized.maxRiskPercent = Number(input.maxRiskPercent.toFixed(2));
      hasAnyValidField = true;
    }
    if (
      typeof input.maxDailyLossUsd === 'number' &&
      Number.isFinite(input.maxDailyLossUsd) &&
      input.maxDailyLossUsd >= 0 &&
      input.maxDailyLossUsd <= 1_000_000
    ) {
      sanitized.maxDailyLossUsd = Number(input.maxDailyLossUsd.toFixed(2));
      hasAnyValidField = true;
    }
    if (
      typeof input.maxDrawdownPercent === 'number' &&
      Number.isFinite(input.maxDrawdownPercent) &&
      input.maxDrawdownPercent >= 0 &&
      input.maxDrawdownPercent <= 100
    ) {
      sanitized.maxDrawdownPercent = Number(input.maxDrawdownPercent.toFixed(2));
      hasAnyValidField = true;
    }
    if (typeof input.isAutomatedTradingAuthorized === 'boolean') {
      sanitized.isAutomatedTradingAuthorized = input.isAutomatedTradingAuthorized;
      hasAnyValidField = true;
    }
    if (typeof input.isEmergencyPaused === 'boolean') {
      sanitized.isEmergencyPaused = input.isEmergencyPaused;
      hasAnyValidField = true;
    }
    if (input.authorizationTimestamp === null) {
      sanitized.authorizationTimestamp = null;
      hasAnyValidField = true;
    } else if (
      typeof input.authorizationTimestamp === 'string' &&
      input.authorizationTimestamp.length <= 64 &&
      /^[0-9T:\-.Z+]+$/.test(input.authorizationTimestamp)
    ) {
      sanitized.authorizationTimestamp = input.authorizationTimestamp;
      hasAnyValidField = true;
    }
    if (typeof input.tradeNotificationAlerts === 'boolean') {
      sanitized.tradeNotificationAlerts = input.tradeNotificationAlerts;
      hasAnyValidField = true;
    }

    return hasAnyValidField ? sanitized : null;
  } catch {
    return null;
  }
}

export class BoundedTtlCache<V> {
  private readonly store = new Map<string, { ts: number; value: V }>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(maxEntries: number, ttlMs: number) {
    this.maxEntries = Math.max(1, Math.floor(maxEntries));
    this.ttlMs = Math.max(1, Math.floor(ttlMs));
  }

  private pruneExpired(nowMs: number): void {
    for (const [k, entry] of this.store.entries()) {
      if (nowMs - entry.ts >= this.ttlMs) {
        this.store.delete(k);
      }
    }
  }

  get(key: string, nowMs: number = Date.now()): { ts: number; value: V } | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (nowMs - entry.ts >= this.ttlMs) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh recency for LRU eviction
    this.store.delete(key);
    this.store.set(key, entry);
    return entry;
  }

  set(key: string, value: V, nowMs: number = Date.now()): void {
    this.pruneExpired(nowMs);
    if (this.store.has(key)) {
      this.store.delete(key);
    }
    this.store.set(key, { ts: nowMs, value });
    while (this.store.size > this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
  }

  size(nowMs: number = Date.now()): number {
    this.pruneExpired(nowMs);
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }
}

export function stripRiskPreviewFromSignal<T>(signal: T): T {
  if (!signal || typeof signal !== 'object' || Array.isArray(signal)) {
    return signal;
  }
  const clone = { ...(signal as Record<string, unknown>) };
  delete clone.risk_preview;
  delete clone.riskPreview;
  return clone as T;
}

export function parseReportDateParam(rawDate: string | null | undefined): { valid: boolean; date: string } {
  const trimmed = (rawDate ?? '').trim();
  if (!trimmed) {
    return { valid: true, date: '' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return { valid: false, date: '' };
  }
  const [year, month, day] = trimmed.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return { valid: false, date: '' };
  }
  return { valid: true, date: trimmed };
}

export function buildClientDailyUpstreamUrl(apiBase: string, date: string, format: 'json' | 'csv'): string {
  const params = new URLSearchParams();
  if (date) {
    params.set('date', date);
  }
  params.set('format', format);
  return `${apiBase.replace(/\/$/, '')}/api/reports/client-daily?${params.toString()}`;
}

export function buildClientDailyContentDisposition(date: string): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10);
  return `attachment; filename="velarion_daily_report_${safeDate}.csv"`;
}

export function getTradingApiHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Accept': 'application/json',
  };

  const isProdOrLive =
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL_ENV === 'production' ||
    process.env.VELARION_ENV === 'production' ||
    String(process.env.TRADING_MODE || '').toUpperCase() === 'LIVE';

  const internalKey = isProdOrLive
    ? (process.env.VELARION_INTERNAL_API_KEY || process.env.TRADING_API_KEY)
    : (process.env.VELARION_INTERNAL_API_KEY || process.env.TRADING_API_KEY || process.env.ADMIN_MASTER_SECRET);

  if (internalKey && internalKey.trim().length > 0) {
    headers['x-velarion-key'] = internalKey.trim();
    headers['Authorization'] = `Bearer ${internalKey.trim()}`;
  }

  return headers;
}
