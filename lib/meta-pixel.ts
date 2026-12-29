'use client';

export type MetaStandardEvent =
  | 'PageView'
  | 'ViewContent'
  | 'Lead'
  | 'CompleteRegistration'
  | 'StartTrial';

export interface AttributionParams {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  fbclid?: string;
  landing_path?: string;
  captured_at?: string;
}

const ATTRIBUTION_STORAGE_KEY = 'velarion_fb_attribution_v1';
const CONSENT_STORAGE_KEY = 'velarion_cookie_consent';

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
  }
}

export function getSanitizedMetaPixelId(): string | null {
  const raw = (process.env.NEXT_PUBLIC_META_PIXEL_ID || '').trim();
  return /^\d{6,25}$/.test(raw) ? raw : null;
}

export function getStoredCookieConsentLevel(): 'all' | 'essential' | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.level === 'all' || parsed?.level === 'essential') {
      return parsed.level;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function captureAttributionFromUrl(
  searchParams: Pick<URLSearchParams, 'get'> | null,
  pathname?: string
): AttributionParams | null {
  if (typeof window === 'undefined' || !searchParams) return null;

  const keys = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term',
    'fbclid',
  ] as const;

  const incoming: AttributionParams = {};
  let hasAny = false;

  for (const key of keys) {
    const val = searchParams.get(key)?.trim();
    if (val) {
      incoming[key] = val.slice(0, 120);
      hasAny = true;
    }
  }

  if (!hasAny) {
    return getStoredAttribution();
  }

  const existing = getStoredAttribution() || {};
  const merged: AttributionParams = {
    ...existing,
    ...incoming,
    landing_path: existing.landing_path || pathname || window.location.pathname,
    captured_at: new Date().toISOString(),
  };

  try {
    window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage write errors in restricted browsing modes
  }

  return merged;
}

export function getStoredAttribution(): AttributionParams | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as AttributionParams;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function buildAttributionQueryString(
  searchParams?: Pick<URLSearchParams, 'get'> | null
): string {
  const stored = getStoredAttribution() || {};
  const keys = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term',
    'fbclid',
  ] as const;

  const out = new URLSearchParams();
  for (const key of keys) {
    const liveVal = searchParams?.get(key)?.trim();
    const val = liveVal || stored[key];
    if (val) out.set(key, val);
  }
  const str = out.toString();
  return str ? `?${str}` : '';
}

function canFirePixel(): boolean {
  if (typeof window === 'undefined') return false;
  if (!getSanitizedMetaPixelId()) return false;
  if (typeof window.fbq !== 'function') return false;
  return getStoredCookieConsentLevel() !== 'essential';
}

function attachNonPiiAttribution(
  params?: Record<string, string | number | boolean | undefined>
): Record<string, string | number | boolean> {
  const stored = getStoredAttribution();
  const payload: Record<string, string | number | boolean> = {};

  if (stored?.utm_source) payload.utm_source = stored.utm_source;
  if (stored?.utm_campaign) payload.utm_campaign = stored.utm_campaign;
  if (stored?.utm_content) payload.utm_content = stored.utm_content;

  if (params) {
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== '') {
        payload[key] = val;
      }
    }
  }
  return payload;
}

export function syncMetaPixelConsent(level: 'all' | 'essential'): void {
  if (typeof window === 'undefined' || typeof window.fbq !== 'function') return;
  try {
    window.fbq('consent', level === 'essential' ? 'revoke' : 'grant');
  } catch {
    // Never break UI on analytics failure
  }
}

export function generateMetaEventId(prefix = 'vel'): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'vel';
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${safePrefix}_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `${safePrefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function mirrorEventToServerCapi(
  eventName: string,
  eventId: string,
  customData?: Record<string, string | number | boolean>,
): void {
  if (typeof window === 'undefined') return;
  if (getStoredCookieConsentLevel() === 'essential') return;

  const stored = getStoredAttribution();
  const payload = JSON.stringify({
    eventName,
    eventId,
    eventSourceUrl: window.location.href,
    fbclid: stored?.fbclid,
    customData,
  });

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      if (navigator.sendBeacon('/api/meta/capi', blob)) {
        return;
      }
    }
    void fetch('/api/meta/capi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {
      // Non-fatal analytics transport failure
    });
  } catch {
    // Non-fatal
  }
}

export function trackMetaPageView(): string | null {
  if (typeof window === 'undefined') return null;
  if (getStoredCookieConsentLevel() === 'essential') return null;

  const eventId = generateMetaEventId('pv');
  if (canFirePixel()) {
    try {
      window.fbq?.('track', 'PageView', {}, { eventID: eventId });
    } catch {
      // Non-fatal
    }
  }
  mirrorEventToServerCapi('PageView', eventId);
  return eventId;
}

export function trackMetaEvent(
  eventName: MetaStandardEvent,
  params?: Record<string, string | number | boolean | undefined>,
  options?: { eventId?: string; skipServerMirror?: boolean },
): string | null {
  if (typeof window === 'undefined') return null;
  if (getStoredCookieConsentLevel() === 'essential') return null;

  const eventId = options?.eventId || generateMetaEventId(eventName.toLowerCase());
  const cleanParams = attachNonPiiAttribution(params);

  if (canFirePixel()) {
    try {
      if (Object.keys(cleanParams).length > 0) {
        window.fbq?.('track', eventName, cleanParams, { eventID: eventId });
      } else {
        window.fbq?.('track', eventName, {}, { eventID: eventId });
      }
    } catch {
      // Non-fatal
    }
  }

  if (!options?.skipServerMirror) {
    mirrorEventToServerCapi(
      eventName,
      eventId,
      Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
    );
  }
  return eventId;
}

export function trackMetaCustomEvent(
  eventName: string,
  params?: Record<string, string | number | boolean | undefined>,
  options?: { eventId?: string; skipServerMirror?: boolean },
): string | null {
  if (typeof window === 'undefined') return null;
  if (getStoredCookieConsentLevel() === 'essential') return null;

  const eventId = options?.eventId || generateMetaEventId('evt');
  const cleanParams = attachNonPiiAttribution(params);

  if (canFirePixel()) {
    try {
      window.fbq?.('trackCustom', eventName, cleanParams, { eventID: eventId });
    } catch {
      // Non-fatal
    }
  }

  if (!options?.skipServerMirror) {
    mirrorEventToServerCapi(
      eventName,
      eventId,
      Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
    );
  }
  return eventId;
}
