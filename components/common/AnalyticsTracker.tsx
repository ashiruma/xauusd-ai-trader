'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

export default function AnalyticsTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastTrackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname) return;

    const fullPath = searchParams && searchParams.toString()
      ? `${pathname}?${searchParams.toString()}`
      : pathname;

    // Prevent duplicate firing for the exact same path
    if (lastTrackedRef.current === fullPath) {
      return;
    }
    lastTrackedRef.current = fullPath;

    // Do not track internal Next.js assets
    if (fullPath.startsWith('/_next') || fullPath.startsWith('/favicon')) {
      return;
    }

    try {
      const utmSource = searchParams?.get('utm_source')?.trim();
      const utmCampaign = searchParams?.get('utm_campaign')?.trim();
      const fbclid = searchParams?.get('fbclid')?.trim();
      const rawReferrer = typeof document !== 'undefined' ? document.referrer : '';
      const attributedReferrer =
        rawReferrer ||
        (utmSource
          ? `utm://${utmSource}${utmCampaign ? `/${utmCampaign}` : ''}`
          : fbclid
            ? 'https://www.facebook.com/'
            : '');

      const payload = {
        path: pathname,
        referrer: attributedReferrer,
        screenWidth: typeof window !== 'undefined' ? window.innerWidth : 1280,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Nairobi',
        language: typeof navigator !== 'undefined' ? navigator.language : 'en-US',
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      };

      const endpoint = '/api/analytics/track';

      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
        const sent = navigator.sendBeacon(endpoint, blob);
        if (!sent) {
          fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            keepalive: true,
          }).catch(() => {});
        }
      } else {
        fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          keepalive: true,
        }).catch(() => {});
      }
    } catch {
      // Telemetry should never interrupt browsing experience
    }
  }, [pathname, searchParams]);

  return null;
}
