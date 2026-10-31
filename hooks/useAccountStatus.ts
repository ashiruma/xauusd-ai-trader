'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type ConnectionStatus =
  | 'connected'
  | 'disconnected'
  | 'reconnecting'
  | 'stale'
  | 'not_linked'
  | 'unavailable';

export type AccountStatusResponse = {
  status?: string;
  accountId?: string | null;
  environment?: string;
  mt5Connected?: boolean;
  broker?: string;
  server?: string | null;
  symbol?: string;
  secondsSinceHeartbeat?: number | null;
  reason?: string;
};

export type UseAccountStatusResult = {
  account: AccountStatusResponse | null;
  status: ConnectionStatus;
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

const POLL_INTERVAL_MS = 8_000;

export function mapAccountStatus(value?: string): ConnectionStatus {
  switch (value) {
    case 'CONNECTED': return 'connected';
    case 'STALE': return 'stale';
    case 'NOT_LINKED': return 'not_linked';
    case 'RECONNECTING': return 'reconnecting';
    case 'UNAVAILABLE': return 'unavailable';
    default: return 'disconnected';
  }
}

export default function useAccountStatus(enabled = true): UseAccountStatusResult {
  const [account, setAccount] = useState<AccountStatusResponse | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('reconnecting');
  const [isLoading, setIsLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const accountRef = useRef<AccountStatusResponse | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const mountedRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!enabled || !mountedRef.current) return;

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    try {
      const activeTunnelDefault = 'https://morning-exchange-identical-groundwater.trycloudflare.com';
      const storedTunnel = (typeof window !== 'undefined' ? localStorage.getItem('velarion_tunnel_url') : null) || activeTunnelDefault;
      const headers: Record<string, string> = {
        'x-velarion-tunnel-url': storedTunnel,
      };

      if (mountedRef.current) {
        setIsLoading((previous) => previous && !accountRef.current);
      }

      const response = await fetch('/api/accounts/status', {
        cache: 'no-store',
        headers,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Account status returned ${response.status}`);
      }

      const data = await response.json() as AccountStatusResponse;

      if (!mountedRef.current || controller.signal.aborted) return;

      accountRef.current = data;
      setAccount(data);
      setStatus(mapAccountStatus(data.status));
      setError(null);
    } catch (err) {
      if (controller.signal.aborted || !mountedRef.current) return;

      setStatus('reconnecting');
      setError(err instanceof Error ? err.message : 'Unable to refresh account status.');
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }

      if (mountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [enabled]);

  useEffect(() => {
    mountedRef.current = true;

    if (!enabled) {
      setIsLoading(false);
      return () => {
        mountedRef.current = false;
      };
    }

    const scheduleNextPoll = () => {
      clearTimer();
      timerRef.current = window.setTimeout(async () => {
        await refresh();
        if (mountedRef.current && document.visibilityState === 'visible') {
          scheduleNextPoll();
        }
      }, POLL_INTERVAL_MS);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
        scheduleNextPoll();
      } else {
        clearTimer();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    void refresh().finally(scheduleNextPoll);

    return () => {
      mountedRef.current = false;
      clearTimer();
      controllerRef.current?.abort();
      controllerRef.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [clearTimer, enabled, refresh]);

  return { account, status, isLoading, error, refresh };
}
