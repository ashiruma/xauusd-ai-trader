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

function normalizeIpCandidate(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const candidate = raw.trim().slice(0, 64);
  if (!candidate || !/^[0-9a-fA-F.:]+$/.test(candidate)) {
    return null;
  }
  return candidate;
}

export function getClientIp(req: NextRequest | Request): string {
  // On Vercel, x-vercel-forwarded-for is overwritten at the edge and cannot be spoofed by clients.
  if (process.env.VERCEL === '1') {
    const vercelForwarded = req.headers.get('x-vercel-forwarded-for');
    if (vercelForwarded) {
      const first = normalizeIpCandidate(vercelForwarded.split(',')[0]);
      if (first) return first;
    }
  }

  const realIp = normalizeIpCandidate(req.headers.get('x-real-ip'));
  if (realIp) return realIp;

  const cfIp = normalizeIpCandidate(req.headers.get('cf-connecting-ip'));
  if (cfIp) return cfIp;

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = normalizeIpCandidate(forwarded.split(',')[0]);
    if (first) return first;
  }

  return '127.0.0.1';
}

export function getTrustedClientIp(req: NextRequest | Request): string {
  if (process.env.VERCEL === '1') {
    const vercelForwarded = req.headers.get('x-vercel-forwarded-for');
    const first = normalizeIpCandidate(vercelForwarded?.split(',')[0]);
    if (first) return first;
    return normalizeIpCandidate(req.headers.get('x-real-ip')) || '127.0.0.1';
  }

  if (process.env.VELARION_TRUST_PROXY_HEADERS === 'true') {
    return getClientIp(req);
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

export function isDistributedRateLimitConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim(),
  );
}

export async function checkRateLimitDistributed(
  bucketKey: string,
  limit: number,
  windowMs: number,
  nowMs: number = Date.now(),
): Promise<RateLimitResult> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/, '');
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!redisUrl || !redisToken) {
    return checkRateLimit(bucketKey, limit, windowMs, nowMs);
  }

  const key = `velarion:rl:${bucketKey}`;
  try {
    const res = await fetch(`${redisUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redisToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', key],
        ['PTTL', key],
      ]),
      signal: AbortSignal.timeout(1500),
    });

    if (!res.ok) {
      return checkRateLimit(bucketKey, limit, windowMs, nowMs);
    }

    const data = (await res.json()) as Array<{ result?: unknown }>;
    const count = Number(data?.[0]?.result ?? 1);
    let pttl = Number(data?.[1]?.result ?? -1);

    if (pttl <= 0) {
      await fetch(`${redisUrl}/pexpire/${encodeURIComponent(key)}/${Math.max(1000, Math.floor(windowMs))}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${redisToken}` },
        signal: AbortSignal.timeout(1500),
      }).catch(() => null);
      pttl = windowMs;
    }

    if (count > limit) {
      return {
        allowed: false,
        remaining: 0,
        limit,
        retryAfterSeconds: Math.max(1, Math.ceil(pttl / 1000)),
        resetAt: nowMs + Math.max(0, pttl),
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, limit - count),
      limit,
      retryAfterSeconds: Math.max(1, Math.ceil(pttl / 1000)),
      resetAt: nowMs + Math.max(0, pttl),
    };
  } catch {
    return checkRateLimit(bucketKey, limit, windowMs, nowMs);
  }
}

export function __resetSecurityLimitersForTests(): void {
  getRateStore().clear();
  getBudgetStore().clear();
}
