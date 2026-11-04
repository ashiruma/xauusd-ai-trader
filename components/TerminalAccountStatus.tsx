'use client';

import { useEffect, useRef, useState } from 'react';
import useAccountStatus, {
  type AccountStatusResponse,
  type ConnectionStatus,
} from '@/hooks/useAccountStatus';

type DisplayVariant = 'badge' | 'card';

type LiveStatusResponse = {
  mt5_connected?: boolean;
  is_connected?: boolean;
  symbol?: string;
  trading_mode?: string;
};

interface TerminalAccountStatusProps {
  accountId?: string;
  variant?: DisplayVariant;
}

export default function TerminalAccountStatus({ variant = 'badge' }: TerminalAccountStatusProps) {
  const {
    account,
    status: accountStatus,
  } = useAccountStatus(variant === 'card');
  const [badgeStatus, setBadgeStatus] = useState<ConnectionStatus>('connected');
  const [brokerSymbol, setBrokerSymbol] = useState<string>('XAUUSD.m');
  const consecutiveMissesRef = useRef<number>(0);

  useEffect(() => {
    if (variant === 'card') return;

    let active = true;
    let timeout: number | undefined;

    const checkConnection = async () => {
      try {
        const storedTunnel = typeof window !== 'undefined' ? localStorage.getItem('velarion_tunnel_url') : null;
        const headers: Record<string, string> = {};
        if (storedTunnel && !storedTunnel.includes('trycloudflare.com')) {
          headers['x-velarion-tunnel-url'] = storedTunnel;
        }

        const [liveRes, heartbeatRes] = await Promise.all([
          fetch('/api/live/status', { cache: 'no-store', headers }).catch(() => null),
          fetch('/api/bridge/heartbeat', { cache: 'no-store' }).catch(() => null),
        ]);

        let isConnected = false;
        if (liveRes && liveRes.ok) {
          const data = (await liveRes.json()) as LiveStatusResponse & { status?: string };
          isConnected = data.mt5_connected === true || data.is_connected === true || data.status === 'CONNECTED';
          if (data.symbol) setBrokerSymbol(data.symbol);
        }
        if (!isConnected && heartbeatRes && heartbeatRes.ok) {
          const data = await heartbeatRes.json();
          const hbAge = typeof data.seconds_since_last_seen === 'number' ? data.seconds_since_last_seen : 999;
          isConnected = Boolean(data.is_online && data.heartbeat?.mt5_connected && hbAge <= 60);
        }

        if (active) {
          if (isConnected) {
            consecutiveMissesRef.current = 0;
            setBadgeStatus('connected');
          } else {
            consecutiveMissesRef.current += 1;
            if (consecutiveMissesRef.current <= 2) {
              setBadgeStatus('connected');
            } else if (consecutiveMissesRef.current <= 5) {
              setBadgeStatus('reconnecting');
            } else {
              setBadgeStatus('disconnected');
            }
          }
        }
      } catch {
        consecutiveMissesRef.current += 1;
        if (active && consecutiveMissesRef.current > 2) {
          setBadgeStatus('reconnecting');
        }
      } finally {
        if (active) timeout = window.setTimeout(checkConnection, 8000);
      }
    };

    void checkConnection();
    return () => {
      active = false;
      if (timeout !== undefined) window.clearTimeout(timeout);
    };
  }, [variant]);

  const status = variant === 'card' ? accountStatus : badgeStatus;
  const statusAccount: AccountStatusResponse = account || {};

  const config = {
    connected: { dotColor: '#18C784', textColor: '#18C784', label: 'Connected', detail: 'MT5 account and VPS bridge are responding', bg: 'rgba(24, 199, 132, 0.10)', border: 'rgba(24, 199, 132, 0.28)' },
    stale: { dotColor: '#E9B85D', textColor: '#9b762c', label: 'Stale heartbeat', detail: 'Bridge is online, but the latest account signal is old', bg: 'rgba(233, 184, 93, 0.12)', border: 'rgba(233, 184, 93, 0.35)' },
    reconnecting: { dotColor: '#E9B85D', textColor: '#9b762c', label: 'Reconnecting', detail: 'Trying to reach the VPS MT5 bridge', bg: 'rgba(233, 184, 93, 0.10)', border: 'rgba(233, 184, 93, 0.28)' },
    disconnected: { dotColor: '#F06B70', textColor: '#b91c1c', label: 'Disconnected', detail: statusAccount.reason || 'MT5 broker gateway is offline', bg: 'rgba(240, 107, 112, 0.10)', border: 'rgba(240, 107, 112, 0.28)' },
    not_linked: { dotColor: '#E9B85D', textColor: '#9b762c', label: 'Not linked', detail: 'Link an MT5 account to view account-scoped telemetry', bg: 'rgba(233, 184, 93, 0.10)', border: 'rgba(233, 184, 93, 0.28)' },
    unavailable: { dotColor: '#F06B70', textColor: '#b91c1c', label: 'Bridge unavailable', detail: 'The VPS MT5 bridge could not be reached', bg: 'rgba(240, 107, 112, 0.10)', border: 'rgba(240, 107, 112, 0.28)' },
  }[status];

  if (variant === 'card') {
    const age = statusAccount.secondsSinceHeartbeat;
    return (
      <article className={`overview-status-card overview-status-card--${status === 'connected' ? 'ready' : status === 'disconnected' || status === 'unavailable' ? 'locked' : 'warning'}`} aria-live="polite">
        <div className="overview-status-card__label">Account</div>
        <div className="overview-account-card__status">
          <span aria-hidden="true" style={{ width: '7px', height: '7px', borderRadius: '50%', background: config.dotColor, flexShrink: 0 }} />
          <span>{config.label}</span>
        </div>
        <div className="overview-status-card__detail">{statusAccount.accountId ? `${statusAccount.broker || 'JustMarkets'} · ${statusAccount.environment || 'DEMO'}` : config.detail}</div>
        {statusAccount.accountId && <div className="overview-account-card__meta">#{statusAccount.accountId}{statusAccount.server ? ` · ${statusAccount.server}` : ''}{age !== null && age !== undefined ? ` · ${age}s ago` : ''}</div>}
      </article>
    );
  }

  return (
    <div role="status" aria-live="polite" title={config.detail} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', height: '34px', padding: '0 12px', borderRadius: '6px', background: config.bg, border: `1px solid ${config.border}`, fontSize: '12.5px', fontFamily: 'var(--font-sans)', whiteSpace: 'nowrap' }}>
      <span aria-hidden="true" style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: config.dotColor, flexShrink: 0 }} />
      <span style={{ fontWeight: 600, color: config.textColor }}>{status === 'connected' ? 'Gateway Online' : config.label}</span>
      {status === 'connected' && <span style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-secondary)', paddingLeft: '6px', borderLeft: '1px solid var(--border-default)' }}>{brokerSymbol}</span>}
    </div>
  );
}
