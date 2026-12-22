'use client';

import React, { useEffect, useRef } from 'react';
import Script from 'next/script';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  captureAttributionFromUrl,
  getSanitizedMetaPixelId,
  getStoredCookieConsentLevel,
  syncMetaPixelConsent,
  trackMetaEvent,
  trackMetaPageView,
} from '@/lib/meta-pixel';

function resolveViewContentMeta(pathname: string): { content_name: string; content_category: string } | null {
  if (pathname === '/diagnostic') {
    return { content_name: 'XAUUSD Interactive Diagnostic', content_category: 'funnel_diagnostic' };
  }
  if (pathname === '/academy') {
    return { content_name: 'Velarion Academy Hub', content_category: 'education' };
  }
  if (pathname.startsWith('/academy/lesson-')) {
    return { content_name: pathname.replace('/academy/', ''), content_category: 'academy_lesson' };
  }
  if (pathname === '/strategies') {
    return { content_name: 'Documented XAUUSD Models', content_category: 'methodology' };
  }
  if (pathname === '/connect') {
    return { content_name: 'Free MT5 IB Connection Hub', content_category: 'mt5_connection' };
  }
  return null;
}

export default function MetaPixel() {
  const pixelId = getSanitizedMetaPixelId();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const lastTrackedPathRef = useRef<string | null>(null);
  const pixelBootedRef = useRef<boolean>(false);

  // Always capture UTM & fbclid parameters even if Pixel ID is not yet set
  useEffect(() => {
    captureAttributionFromUrl(searchParams, pathname || '/');
  }, [pathname, searchParams]);

  // Listen for live cookie consent updates from CookieConsent banner
  useEffect(() => {
    if (!pixelId) return;
    const handleConsentChange = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ level?: 'all' | 'essential' }>;
      const level = customEvt.detail?.level || getStoredCookieConsentLevel();
      if (level) {
        syncMetaPixelConsent(level);
      }
    };
    window.addEventListener('velarion:consent-updated', handleConsentChange);
    return () => window.removeEventListener('velarion:consent-updated', handleConsentChange);
  }, [pixelId]);

  // Fire SPA PageView and high-intent ViewContent on route navigation
  useEffect(() => {
    if (!pixelId || !pathname) return;
    const fullKey = `${pathname}${searchParams?.toString() ? `?${searchParams.toString()}` : ''}`;
    if (lastTrackedPathRef.current === fullKey) return;
    lastTrackedPathRef.current = fullKey;

    if (pixelBootedRef.current) {
      trackMetaPageView();
    }

    const vc = resolveViewContentMeta(pathname);
    if (vc && pixelBootedRef.current) {
      trackMetaEvent('ViewContent', vc);
    }
  }, [pixelId, pathname, searchParams]);

  if (!pixelId) {
    return null;
  }

  return (
    <Script
      id="velarion-meta-pixel"
      strategy="afterInteractive"
      onReady={() => {
        if (pixelBootedRef.current) return;
        pixelBootedRef.current = true;
        const consent = getStoredCookieConsentLevel();
        if (consent === 'essential') {
          syncMetaPixelConsent('essential');
          return;
        }
        const vc = pathname ? resolveViewContentMeta(pathname) : null;
        if (vc) {
          trackMetaEvent('ViewContent', vc);
        }
      }}
      dangerouslySetInnerHTML={{
        __html: `
          !function(f,b,e,v,n,t,s)
          {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
          n.callMethod.apply(n,arguments):n.queue.push(arguments)};
          if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
          n.queue=[];t=b.createElement(e);t.async=!0;
          t.src=v;s=b.getElementsByTagName(e)[0];
          s.parentNode.insertBefore(t,s)}(window, document,'script',
          'https://connect.facebook.net/en_US/fbevents.js');
          try {
            var c = JSON.parse(localStorage.getItem('velarion_cookie_consent') || 'null');
            if (c && c.level === 'essential') { fbq('consent', 'revoke'); }
          } catch (e) {}
          fbq('init', '${pixelId}');
          fbq('track', 'PageView');
        `,
      }}
    />
  );
}
