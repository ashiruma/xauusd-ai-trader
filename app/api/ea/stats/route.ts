import { NextResponse } from 'next/server';
import { getEaLicenseActivityStats } from '@/lib/server/ea-license-store';
import { getVpsHeartbeatStatus } from '@/lib/bridge-state';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const [stats, bridge] = await Promise.all([
    getEaLicenseActivityStats(),
    Promise.resolve(getVpsHeartbeatStatus()),
  ]);

  const bridgeAccountsCount = bridge.heartbeat?.accounts?.length
    ? bridge.heartbeat.accounts.length
    : bridge.is_online && bridge.heartbeat?.mt5_connected
    ? 1
    : 0;

  return NextResponse.json(
    {
      success: true,
      issuedToday: stats.issuedToday,
      activeLicenses: stats.activeLicenses,
      totalLicenses: stats.totalLicenses,
      verifiedToday: stats.verifiedToday,
      bridgeOnline: bridge.is_online,
      activeTerminals: Math.max(stats.verifiedToday, bridgeAccountsCount),
      supportedPlatform: 'MetaTrader 5',
      timestamp: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
