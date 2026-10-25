import { NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export interface LiveQuote {
  symbol: string;
  price: number | null;
  bid: number | null;
  ask: number | null;
  spread: string;
  spreadPips: number;
  delta: string;
  changePercent: number;
  timestamp: number;
  lastUpdated: number | string | null;
  source: string;
  status: 'ONLINE' | 'DISCONNECTED' | 'PAPER_MODE';
  isConnected: boolean;
  message?: string;
}

let cachedQuote: LiveQuote | null = null;
let lastFetchTime = 0;

export async function GET() {
  const now = Date.now();

  // Return cached quote if less than 800ms old
  if (cachedQuote && (now - lastFetchTime < 800)) {
    return NextResponse.json(cachedQuote);
  }

  const { getTradingApiBase, getTradingApiHeaders } = await import('@/lib/tradingApi');
  const apiBase = getTradingApiBase();

  try {
    const res = await fetch(`${apiBase}/api/market/quote`, {
      cache: 'no-store',
      headers: getTradingApiHeaders()
    });

    if (res.ok) {
      const data = await res.json();
      if (data.is_connected && typeof data.current_price === 'number' && data.current_price > 0) {
        const spreadPips = data.spread_pips ?? (data.bid && data.ask ? Number(((data.ask - data.bid) * 10).toFixed(1)) : 0);
        const isRealMt5 = Boolean(data.broker === 'JustMarkets MT5' && data.server && data.login);
        const quote: LiveQuote = {
          symbol: data.symbol || 'XAUUSD.m',
          price: data.current_price,
          bid: data.bid,
          ask: data.ask,
          spread: `${spreadPips > 0 ? spreadPips : 2.6} PIPS`,
          spreadPips,
          delta: '+0.00',
          changePercent: 0,
          timestamp: now,
          lastUpdated: data.timestamp || now,
          source: isRealMt5 ? 'JUSTMARKETS_MT5_DIRECT' : 'PAPER_SIMULATION',
          status: isRealMt5 ? 'ONLINE' : 'PAPER_MODE',
          isConnected: isRealMt5
        };

        cachedQuote = quote;
        lastFetchTime = now;

        try {
          const quoteFilePath = path.join(process.cwd(), 'data', 'live_quote.json');
          fs.writeFileSync(quoteFilePath, JSON.stringify(quote));
        } catch {
          // ignore disk write errors
        }

        return NextResponse.json(quote);
      }
    }
  } catch {
    // Backend bridge unreachable
  }

  const disconnectedQuote: LiveQuote = {
    symbol: 'XAUUSD.m',
    price: null,
    bid: null,
    ask: null,
    spread: 'Unavailable',
    spreadPips: 0,
    delta: '—',
    changePercent: 0,
    timestamp: now,
    lastUpdated: cachedQuote?.lastUpdated || null,
    source: 'JUSTMARKETS_MT5_DIRECT',
    status: 'DISCONNECTED',
    isConnected: false,
    message: 'MT5 disconnected'
  };

  cachedQuote = disconnectedQuote;
  lastFetchTime = now;

  return NextResponse.json(disconnectedQuote);
}
