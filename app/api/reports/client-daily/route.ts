import { NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';
import { verifyMemberOrAdminAuth } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request) {
  if (!(await verifyMemberOrAdminAuth(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(req.url);
  const rawDate = (url.searchParams.get('date') || '').trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '';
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
    return NextResponse.json({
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
    });
  }

  try {
    const upstreamUrl = `${apiBase}/api/reports/client-daily?date=${encodeURIComponent(date)}&format=${encodeURIComponent(format)}`;
    const res = await fetch(upstreamUrl, {
      cache: 'no-store',
      headers: getTradingApiHeaders(),
    });

    if (res.ok) {
      if (format === 'csv') {
        const csvData = await res.text();
        return new Response(csvData, {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': res.headers.get('Content-Disposition') || 'attachment; filename=velarion_daily_report.csv',
          },
        });
      }
      const data = await res.json();
      return NextResponse.json(data);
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

  return NextResponse.json({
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
  });
}
