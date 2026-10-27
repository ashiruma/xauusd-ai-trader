'use client';

import { useEffect, useState } from 'react';

type ConnectionStatus = 'connected' | 'disconnected' | 'reconnecting';
type LiveStatusResponse = {
  mt5_connected?: boolean;
  is_connected?: boolean;
  symbol?: string;
  trading_mode?: string;
};

export default function TerminalAccountStatus() {
  const [status, setStatus] = useState<ConnectionStatus>('reconnecting');
  const [brokerSymbol, setBrokerSymbol] = useState<string>('XAUUSD.m');

  useEffect(() => {
    let active = true;
    let timeout: number | undefined;

    const checkConnection = async () => {
      try {
        const storedTunnel = typeof window !== 'undefined' ? localStorage.getItem('velarion_tunnel_url') : null;
        const headers: Record<string, string> = {};
        if (storedTunnel) {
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
        } else if (heartbeatRes && heartbeatRes.ok) {
          const hb = await heartbeatRes.json();
          isConnected = Boolean(hb.is_online && hb.heartbeat?.mt5_connected);
        }

        if (active) {
          setStatus(isConnected ? 'connected' : 'disconnected');
        }
      } catch {
        if (active) setStatus('reconnecting');
      } finally {
        if (active) timeout = window.setTimeout(checkConnection, 8000);
      }
    };

    void checkConnection();
    return () => {
      active = false;
      if (timeout !== undefined) window.clearTimeout(timeout);
    };
  }, []);

  const config = {
    connected: {
      dotColor: '#18C784',
      textColor: '#18C784',
      label: 'Gateway Online',
      shortMeta: brokerSymbol,
      detail: `Connected to JustMarkets MT5 (${brokerSymbol})`,
      bg: 'rgba(24, 199, 132, 0.10)',
      border: 'rgba(24, 199, 132, 0.28)',
    },
    reconnecting: {
      dotColor: '#E9B85D',
      textColor: '#E9B85D',
      label: 'Reconnecting',
      shortMeta: null,
      detail: 'Establishing secure JustMarkets MT5 bridge',
      bg: 'rgba(233, 184, 93, 0.10)',
      border: 'rgba(233, 184, 93, 0.28)',
    },
    disconnected: {
      dotColor: '#F06B70',
      textColor: '#F06B70',
      label: 'Gateway Offline',
      shortMeta: null,
      detail: 'MT5 broker bridge is currently offline',
      bg: 'rgba(240, 107, 112, 0.10)',
      border: 'rgba(240, 107, 112, 0.28)',
    },
  }[status];

  return (
    <div
      role="status"
      aria-live="polite"
      title={config.detail}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '8px',
        height: '34px',
        padding: '0 12px',
        borderRadius: '6px',
        background: config.bg,
        border: `1px solid ${config.border}`,
        fontSize: '12.5px',
        fontFamily: 'var(--font-sans)',
        whiteSpace: 'nowrap',
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: '7px',
          height: '7px',
          borderRadius: '50%',
          backgroundColor: config.dotColor,
          flexShrink: 0,
        }}
      />
      <span style={{ fontWeight: 600, color: config.textColor }}>
        {config.label}
      </span>
      {config.shortMeta && (
        <span
          style={{
            fontSize: '11.5px',
            fontFamily: 'var(--font-mono, monospace)',
            color: 'var(--text-secondary)',
            paddingLeft: '6px',
            borderLeft: '1px solid var(--border-default)',
          }}
        >
          {config.shortMeta}
        </span>
      )}
    </div>
  );
}
