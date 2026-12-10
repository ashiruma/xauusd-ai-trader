'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';

export interface ActivePartnerContextValue {
  code: string;
  link: string;
  primaryLimit: number;
  primaryCount: number;
  remainingSlots: number;
  validCodes: string[];
}

const DEFAULT_CONTEXT: ActivePartnerContextValue = {
  code: DEFAULT_PARTNER_CONFIG.primaryCode,
  link: DEFAULT_PARTNER_CONFIG.primaryLink,
  primaryLimit: DEFAULT_PARTNER_CONFIG.primaryLimit,
  primaryCount: DEFAULT_PARTNER_CONFIG.primaryCount,
  remainingSlots: DEFAULT_PARTNER_CONFIG.primaryLimit,
  validCodes: [DEFAULT_PARTNER_CONFIG.primaryCode, DEFAULT_PARTNER_CONFIG.secondaryCode],
};

const PartnerContext = createContext<ActivePartnerContextValue>(DEFAULT_CONTEXT);

export const PARTNER_UPDATED_EVENT = 'velarion:partner-updated';

export function PartnerProvider({
  children,
  initialPartner,
}: {
  children: React.ReactNode;
  initialPartner?: Partial<ActivePartnerContextValue>;
}) {
  const [partner, setPartner] = useState<ActivePartnerContextValue>({
    ...DEFAULT_CONTEXT,
    ...initialPartner,
  });

  const refreshPartner = useCallback(async () => {
    try {
      const res = await fetch('/api/partner/active', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && typeof data.activeCode === 'string' && typeof data.activeLink === 'string') {
        setPartner({
          code: data.activeCode,
          link: data.activeLink,
          primaryLimit: Number(data.primaryLimit ?? 10),
          primaryCount: Number(data.primaryCount ?? 0),
          remainingSlots: Number(data.remainingSlots ?? 10),
          validCodes: Array.isArray(data.validCodes) ? data.validCodes : DEFAULT_CONTEXT.validCodes,
        });
      }
    } catch {
      // Keep default/initial fallback on transient failure
    }
  }, []);

  useEffect(() => {
    void refreshPartner();
    const onUpdated = () => {
      void refreshPartner();
    };
    window.addEventListener(PARTNER_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(PARTNER_UPDATED_EVENT, onUpdated);
  }, [refreshPartner]);

  return <PartnerContext.Provider value={partner}>{children}</PartnerContext.Provider>;
}

export function useActivePartner(): ActivePartnerContextValue {
  return useContext(PartnerContext);
}
