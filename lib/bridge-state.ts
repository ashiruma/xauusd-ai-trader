/**
 * In-memory telemetry cache for VPS Live Bridge heartbeats and remote node detection.
 */

export interface VpsHeartbeat {
  timestamp: string;
  status: 'ONLINE' | 'OFFLINE';
  mt5_connected: boolean;
  active_account?: string;
  accounts?: Array<{
    account_id: string;
    server?: string;
    mt5_connected: boolean;
    is_connected?: boolean;
    status?: string;
    last_quote_at?: string;
    ping_ms?: number;
  }>;
  server?: string;
  trading_mode?: string;
  uptime_seconds?: number;
  ping_ms?: number;
  tunnel_url?: string;
  received_at: number; // Date.now() timestamp
}

// Global variable to survive HMR/serverless execution during warm instances
declare global {
  // eslint-disable-next-line no-var
  var __velarion_vps_heartbeat: VpsHeartbeat | undefined;
}

export function recordVpsHeartbeat(data: Partial<VpsHeartbeat>): VpsHeartbeat {
  const now = Date.now();
  const heartbeat: VpsHeartbeat = {
    timestamp: data.timestamp || new Date(now).toISOString(),
    status: 'ONLINE',
    mt5_connected: Boolean(data.mt5_connected),
    active_account: data.active_account || undefined,
    accounts: Array.isArray(data.accounts) ? data.accounts : undefined,
    server: data.server || undefined,
    trading_mode: data.trading_mode || 'DEMO',
    uptime_seconds: data.uptime_seconds || 0,
    ping_ms: data.ping_ms || 0,
    tunnel_url: data.tunnel_url || undefined,
    received_at: now,
  };

  globalThis.__velarion_vps_heartbeat = heartbeat;
  return heartbeat;
}

export function getVpsHeartbeatStatus(): {
  is_online: boolean;
  status: 'ONLINE' | 'OFFLINE';
  seconds_since_last_seen: number;
  heartbeat: VpsHeartbeat | null;
} {
  const current = globalThis.__velarion_vps_heartbeat;
  if (!current) {
    return {
      is_online: false,
      status: 'OFFLINE',
      seconds_since_last_seen: 999999,
      heartbeat: null,
    };
  }

  const elapsedSeconds = Math.round((Date.now() - current.received_at) / 1000);
  // Offline threshold: 45 seconds without heartbeat
  const isOnline = elapsedSeconds <= 45;

  return {
    is_online: isOnline,
    status: isOnline ? 'ONLINE' : 'OFFLINE',
    seconds_since_last_seen: elapsedSeconds,
    heartbeat: current,
  };
}
