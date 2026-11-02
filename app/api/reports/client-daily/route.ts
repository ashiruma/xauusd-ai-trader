import { NextResponse } from 'next/server';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const date = url.searchParams.get('date') || '';
  const format = url.searchParams.get('format') || 'json';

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
        login: 1200533810,
        server: 'JustMarkets-Demo3',
        currency: 'USD',
        starting_equity: 50.0,
        ending_equity: 50.0,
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
      login: 1200533810,
      server: 'JustMarkets-Demo3',
      currency: 'USD',
      starting_equity: 50.0,
      ending_equity: 50.0,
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
