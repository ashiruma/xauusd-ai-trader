import { NextRequest } from 'next/server';

interface RateWindowEntry {
  count: number;
  resetAt: number;
}

interface DailyBudgetEntry {
  dayKey: string;
  count: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  retryAfterSeconds: number;
  resetAt: number;
}

export interface DailyBudgetResult {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  dayKey: string;
}

const RATE_STORE_KEY = '__velarion_rate_limit_store__';
const BUDGET_STORE_KEY = '__velarion_daily_budget_store__';

function getRateStore(): Map<string, RateWindowEntry> {
  const g = globalThis as Record<string, unknown>;
  if (!(g[RATE_STORE_KEY] instanceof Map)) {
    g[RATE_STORE_KEY] = new Map<string, RateWindowEntry>();
  }
  return g[RATE_STORE_KEY] as Map<string, RateWindowEntry>;
}

function getBudgetStore(): Map<string, DailyBudgetEntry> {
  const g = globalThis as Record<string, unknown>;
  if (!(g[BUDGET_STORE_KEY] instanceof Map)) {
    g[BUDGET_STORE_KEY] = new Map<string, DailyBudgetEntry>();
  }
  return g[BUDGET_STORE_KEY] as Map<string, DailyBudgetEntry>;
}

export function getClientIp(req: NextRequest | Request): string {
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);

  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp.slice(0, 64);

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }

  return '127.0.0.1';
}

export function checkRateLimit(
  bucketKey: string,
  limit: number,
  windowMs: number,
  nowMs: number = Date.now(),
): RateLimitResult {
  const store = getRateStore();

  // Bound in-memory map size during noisy scans without dropping active keys blindly
  if (store.size > 4096) {
    for (const [k, v] of store.entries()) {
      if (v.resetAt <= nowMs) {
        store.delete(k);
      }
    }
    if (store.size > 4096) {
      store.clear();
    }
  }

  const current = store.get(bucketKey);
  if (!current || current.resetAt <= nowMs) {
    const resetAt = nowMs + windowMs;
    store.set(bucketKey, { count: 1, resetAt });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      limit,
      retryAfterSeconds: Math.ceil(windowMs / 1000),
      resetAt,
    };
  }

  if (current.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      limit,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - nowMs) / 1000)),
      resetAt: current.resetAt,
    };
  }

  current.count += 1;
  store.set(bucketKey, current);
  return {
    allowed: true,
    remaining: Math.max(0, limit - current.count),
    limit,
    retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - nowMs) / 1000)),
    resetAt: current.resetAt,
  };
}

export function consumeDailyBudget(
  budgetKey: string,
  maxPerDay: number,
  nowMs: number = Date.now(),
): DailyBudgetResult {
  const store = getBudgetStore();
  const dayKey = new Date(nowMs).toISOString().slice(0, 10);
  const safeMax = Math.max(0, Math.floor(maxPerDay));
  const current = store.get(budgetKey);

  if (!current || current.dayKey !== dayKey) {
    if (safeMax <= 0) {
      return { allowed: false, used: 0, limit: 0, remaining: 0, dayKey };
    }
    store.set(budgetKey, { dayKey, count: 1 });
    return {
      allowed: true,
      used: 1,
      limit: safeMax,
      remaining: safeMax - 1,
      dayKey,
    };
  }

  if (current.count >= safeMax) {
    return {
      allowed: false,
      used: current.count,
      limit: safeMax,
      remaining: 0,
      dayKey,
    };
  }

  current.count += 1;
  store.set(budgetKey, current);
  return {
    allowed: true,
    used: current.count,
    limit: safeMax,
    remaining: Math.max(0, safeMax - current.count),
    dayKey,
  };
}

export function __resetSecurityLimitersForTests(): void {
  getRateStore().clear();
  getBudgetStore().clear();
}
