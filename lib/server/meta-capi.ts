import { createHash, randomUUID } from 'node:crypto';

export const ALLOWED_META_CAPI_EVENTS = new Set<string>([
  'PageView',
  'ViewContent',
  'Lead',
  'CompleteRegistration',
  'StartTrial',
  'DiagnosticStepCompleted',
  'DiagnosticFirewallCompleted',
  'DiagnosticScorecardShared',
  'DiagnosticScorecardDownloaded',
]);

const FORBIDDEN_CUSTOM_DATA_KEYS = new Set<string>([
  'email',
  'phone',
  'name',
  'first_name',
  'last_name',
  'password',
  'token',
  'secret',
  'ip',
]);

export interface MetaCapiConfig {
  pixelId: string | null;
  accessToken: string | null;
  testEventCode: string | null;
  graphVersion: string;
}

export interface MetaCapiEventInput {
  eventName: string;
  eventId?: string | null;
  eventSourceUrl?: string | null;
  eventTime?: number;
  clientIp?: string | null;
  clientUserAgent?: string | null;
  fbp?: string | null;
  fbc?: string | null;
  fbclid?: string | null;
  email?: string | null;
  customData?: Record<string, unknown>;
}

export interface MetaCapiDispatchResult {
  sent: boolean;
  reason?: string;
  status?: number;
  eventId: string;
}

export function getMetaCapiConfig(): MetaCapiConfig {
  const rawPixel = (
    process.env.META_PIXEL_ID ||
    process.env.NEXT_PUBLIC_META_PIXEL_ID ||
    ''
  ).trim();
  const pixelId = /^\d{6,25}$/.test(rawPixel) ? rawPixel : null;
  const rawToken = (process.env.META_CAPI_ACCESS_TOKEN || '').trim();
  const accessToken = rawToken.length >= 20 ? rawToken : null;
  const rawTestCode = (process.env.META_CAPI_TEST_EVENT_CODE || '').trim();
  const testEventCode = /^[A-Za-z0-9_-]{4,64}$/.test(rawTestCode) ? rawTestCode : null;

  return {
    pixelId,
    accessToken,
    testEventCode,
    graphVersion: 'v21.0',
  };
}

export function isAllowedMetaEventName(eventName: string): boolean {
  return ALLOWED_META_CAPI_EVENTS.has(eventName);
}

export function sanitizeEventId(raw?: string | null): string {
  const candidate = String(raw || '').trim();
  if (/^[A-Za-z0-9_.-]{8,80}$/.test(candidate)) {
    return candidate;
  }
  return `vel_${randomUUID().replace(/-/g, '')}`;
}

export function sanitizeEventSourceUrl(raw?: string | null): string | undefined {
  const candidate = String(raw || '').trim();
  if (!candidate || candidate.length > 512) return undefined;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function hashSha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function normalizeAndHashEmail(raw?: string | null): string | undefined {
  const normalized = String(raw || '').trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return undefined;
  }
  return hashSha256(normalized);
}

export function extractFacebookBrowserCookies(
  cookieHeader?: string | null,
  fbclid?: string | null,
  nowMs: number = Date.now(),
): { fbp?: string; fbc?: string } {
  let fbp: string | undefined;
  let fbc: string | undefined;

  if (cookieHeader && typeof cookieHeader === 'string') {
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (key === '_fbp' && /^fb\.\d+\.\d+\.\d{1,30}$/.test(val)) {
        fbp = val;
      } else if (key === '_fbc' && /^fb\.\d+\.\d+\.[A-Za-z0-9._-]{4,180}$/.test(val)) {
        fbc = val;
      }
    }
  }

  if (!fbc && fbclid && /^[A-Za-z0-9._-]{4,180}$/.test(fbclid.trim())) {
    fbc = `fb.1.${Math.floor(nowMs)}.${fbclid.trim()}`;
  }

  return { fbp, fbc };
}

export function sanitizeCustomData(
  raw?: Record<string, unknown>,
): Record<string, string | number | boolean> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }

  const out: Record<string, string | number | boolean> = {};
  let count = 0;
  for (const [key, val] of Object.entries(raw)) {
    if (count >= 12) break;
    const cleanKey = key.trim().slice(0, 48);
    if (!cleanKey || !/^[a-zA-Z0-9_]+$/.test(cleanKey)) continue;
    if (FORBIDDEN_CUSTOM_DATA_KEYS.has(cleanKey.toLowerCase())) continue;

    if (typeof val === 'string') {
      const trimmed = val.trim().slice(0, 120);
      if (trimmed) {
        out[cleanKey] = trimmed;
        count += 1;
      }
    } else if (typeof val === 'number' && Number.isFinite(val)) {
      out[cleanKey] = val;
      count += 1;
    } else if (typeof val === 'boolean') {
      out[cleanKey] = val;
      count += 1;
    }
  }

  return count > 0 ? out : undefined;
}

export function buildMetaCapiPayload(
  input: MetaCapiEventInput,
  testEventCode?: string | null,
): { eventId: string; payload: Record<string, unknown> } {
  const eventId = sanitizeEventId(input.eventId);
  const eventTime =
    typeof input.eventTime === 'number' && Number.isFinite(input.eventTime)
      ? Math.floor(input.eventTime)
      : Math.floor(Date.now() / 1000);

  const userData: Record<string, unknown> = {};
  if (input.clientIp && input.clientIp !== '127.0.0.1') {
    userData.client_ip_address = input.clientIp.slice(0, 64);
  }
  if (input.clientUserAgent) {
    userData.client_user_agent = input.clientUserAgent.slice(0, 320);
  }
  if (input.fbp) {
    userData.fbp = input.fbp;
  }
  if (input.fbc) {
    userData.fbc = input.fbc;
  }
  const hashedEmail = normalizeAndHashEmail(input.email);
  if (hashedEmail) {
    userData.em = [hashedEmail];
  }

  const eventObj: Record<string, unknown> = {
    event_name: input.eventName,
    event_time: eventTime,
    event_id: eventId,
    action_source: 'website',
    user_data: userData,
  };

  const sourceUrl = sanitizeEventSourceUrl(input.eventSourceUrl);
  if (sourceUrl) {
    eventObj.event_source_url = sourceUrl;
  }

  const customData = sanitizeCustomData(input.customData);
  if (customData) {
    eventObj.custom_data = customData;
  }

  const payload: Record<string, unknown> = {
    data: [eventObj],
  };

  if (testEventCode) {
    payload.test_event_code = testEventCode;
  }

  return { eventId, payload };
}

export async function dispatchMetaCapiEvent(
  input: MetaCapiEventInput,
): Promise<MetaCapiDispatchResult> {
  const eventId = sanitizeEventId(input.eventId);

  if (!isAllowedMetaEventName(input.eventName)) {
    return { sent: false, reason: 'disallowed_event', eventId };
  }

  const config = getMetaCapiConfig();
  if (!config.pixelId || !config.accessToken) {
    return { sent: false, reason: 'unconfigured', eventId };
  }

  const { payload } = buildMetaCapiPayload(
    { ...input, eventId },
    config.testEventCode,
  );

  const endpoint = `https://graph.facebook.com/${config.graphVersion}/${config.pixelId}/events`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.accessToken}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { sent: false, reason: 'graph_error', status: res.status, eventId };
    }

    return { sent: true, status: res.status, eventId };
  } catch {
    return { sent: false, reason: 'network_error', eventId };
  } finally {
    clearTimeout(timeout);
  }
}
