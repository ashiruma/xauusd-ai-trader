import { NextResponse } from 'next/server';
import {
  buildClientDailyContentDisposition,
  buildClientDailyUpstreamUrl,
  getTradingApiBase,
  getTradingApiHeaders,
  parseReportDateParam,
} from '@/lib/tradingApi';
import { canViewMasterBrokerAccount, resolveBrokerTelemetryAccess } from '@/lib/server/tenant-guard';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function emptyReportJson(date: string) {
  return {
    report_date: date || new Date().toISOString().split('T')[0],
    generated_at: new Date().toISOString(),
    account_info: {
      login: null,
      server: 'JustMarkets-MT5',
      currency: 'USD',
      starting_equity: 0,
      ending_equity: 0,
    },
    summary: {
      total_trades: 0,
      winning_trades: 0,
      losing_trades: 0,
      win_rate_pct: 0.0,
      total_pips: 0.0,
      gross_profit_usd: 0.0,
      gross_loss_usd: 0.0,
      net_pnl_usd: 0.0,
      profit_factor: 0.0,
      return_pct: 0.0,
      daily_profit_target_pips: 200.0,
      daily_profit_goal_reached: false,
      daily_profit_lock_active: false,
    },
    trades: [],
  };
}

export async function GET(req: Request) {
  const access = await resolveBrokerTelemetryAccess(req);
  if (!access.authenticated) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(req.url);
  const parsedDate = parseReportDateParam(url.searchParams.get('date'));
  if (!parsedDate.valid) {
    return NextResponse.json(
      { success: false, error: 'Invalid date format. Expected YYYY-MM-DD.' },
      { status: 400, headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
    );
  }
  const date = parsedDate.date;
  const rawFormat = (url.searchParams.get('format') || 'json').toLowerCase();
  const format = rawFormat === 'csv' ? 'csv' : 'json';

  const apiBase = getTradingApiBase(req);

  if (!apiBase) {
    if (format === 'csv') {
      const csvHeader = 'Date,Ticket,Symbol,Side,Lots,EntryPrice,ExitPrice,Pips,PnL_USD,ExitReason,Strategy,Session\n';
      return new Response(csvHeader, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename=velarion_daily_report_disconnected.csv',
        },
      });
    }
    return NextResponse.json(emptyReportJson(date));
  }

  try {
    const headers = getTradingApiHeaders();
    const statusRes = await fetch(`${apiBase}/api/status`, {
      cache: 'no-store',
      headers,
      signal: AbortSignal.timeout(4000),
    }).catch(() => null);
    const statusData = statusRes && statusRes.ok ? await statusRes.json().catch(() => null) : null;
    const connectedLogin = statusData?.account?.login ?? statusData?.active_account ?? null;

    if (!canViewMasterBrokerAccount(access, connectedLogin)) {
      if (format === 'csv') {
        return new Response('Date,Ticket,Symbol,Side,Lots,EntryPrice,ExitPrice,Pips,PnL_USD,ExitReason,Strategy,Session\n', {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename=velarion_daily_report_unprovisioned.csv',
          },
        });
      }
      return NextResponse.json(emptyReportJson(date));
    }

    const upstreamUrl = buildClientDailyUpstreamUrl(apiBase, date, format);
    const res = await fetch(upstreamUrl, {
      cache: 'no-store',
      headers,
    });

    if (res.ok) {
      if (format === 'csv') {
        const csvData = await res.text();
        return new Response(csvData, {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': buildClientDailyContentDisposition(date),
            'Cache-Control': 'private, no-store, max-age=0',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }
      const data = await res.json();
      return NextResponse.json(data, {
        headers: { 'Cache-Control': 'private, no-store, max-age=0' },
      });
    }
  } catch {
    // Upstream fallback
  }

  if (format === 'csv') {
    return new Response('Date,Ticket,Symbol,Side,Lots,EntryPrice,ExitPrice,Pips,PnL_USD,ExitReason,Strategy,Session\n', {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename=velarion_daily_report_fallback.csv',
      },
    });
  }

  return NextResponse.json(emptyReportJson(date));
}
