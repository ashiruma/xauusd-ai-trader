import { NextRequest, NextResponse } from 'next/server';
import { verifyRuntimeEaLicense } from '@/lib/server/ea-license-store';
import { checkRateLimit, getClientIp } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const IP_VERIFY_LIMIT = 20;
const KEY_PREFIX_VERIFY_LIMIT = 12;
const VERIFY_WINDOW_MS = 60_000;

function checkVerifyRateLimit(req: NextRequest | Request, rawKey: unknown): NextResponse | null {
  const ip = getClientIp(req);
  const ipLimit = checkRateLimit(`ea-verify:ip:${ip}`, IP_VERIFY_LIMIT, VERIFY_WINDOW_MS);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      {
        valid: false,
        code: 'RATE_LIMITED',
        status: null,
        tier: null,
        account_id: null,
        max_accounts: null,
        bound_accounts_count: null,
        message: 'Too many license verification attempts. Please retry shortly.',
        server_time: new Date().toISOString(),
      },
      {
        status: 429,
        headers: {
          'Cache-Control': 'no-store, max-age=0',
          'Retry-After': String(ipLimit.retryAfterSeconds),
        },
      },
    );
  }

  if (typeof rawKey === 'string' && rawKey.trim()) {
    const keyPrefix = rawKey.trim().toUpperCase().slice(0, 8);
    const keyLimit = checkRateLimit(
      `ea-verify:key:${ip}:${keyPrefix}`,
      KEY_PREFIX_VERIFY_LIMIT,
      VERIFY_WINDOW_MS,
    );
    if (!keyLimit.allowed) {
      return NextResponse.json(
        {
          valid: false,
          code: 'RATE_LIMITED',
          status: null,
          tier: null,
          account_id: null,
          max_accounts: null,
          bound_accounts_count: null,
          message: 'Too many license verification attempts for this key. Please retry shortly.',
          server_time: new Date().toISOString(),
        },
        {
          status: 429,
          headers: {
            'Cache-Control': 'no-store, max-age=0',
            'Retry-After': String(keyLimit.retryAfterSeconds),
          },
        },
      );
    }
  }

  return null;
}

function buildResponse(
  result: Awaited<ReturnType<typeof verifyRuntimeEaLicense>>,
  extraHeaders?: Record<string, string>,
) {
  return NextResponse.json(
    {
      valid: result.valid,
      code: result.code,
      status: result.status ?? null,
      tier: result.tier ?? null,
      account_id: result.accountId ?? null,
      max_accounts: result.maxAccounts ?? null,
      bound_accounts_count: result.boundAccountsCount ?? null,
      message: result.message,
      server_time: result.serverTime,
    },
    {
      status: result.httpStatus,
      headers: {
        'Cache-Control': 'no-store, max-age=0',
        ...extraHeaders,
      },
    },
  );
}

/**
 * MQL5 WebRequest GET verification endpoint:
 * GET /api/ea/verify?key=VLR-XXXX-XXXX-XXXX&account=12345678&broker=JustMarkets&version=1.00
 * Legacy query-param key transport emits Deprecation: true; prefer POST + X-License-Key.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const headerKey = req.headers.get('x-license-key')?.trim() || null;
  const queryKey =
    searchParams.get('key') || searchParams.get('license_key') || searchParams.get('licenseKey');
  const licenseKey = headerKey || queryKey;
  const accountId =
    searchParams.get('account') || searchParams.get('account_id') || searchParams.get('mt5_account_id');
  const broker = searchParams.get('broker') || undefined;
  const eaVersion = searchParams.get('version') || searchParams.get('ea_version') || undefined;

  const rateLimited = checkVerifyRateLimit(req, licenseKey);
  if (rateLimited) return rateLimited;

  const result = await verifyRuntimeEaLicense({
    licenseKey,
    accountId,
    broker,
    eaVersion,
  });

  const extraHeaders: Record<string, string> = queryKey ? { Deprecation: 'true' } : {};
  return buildResponse(result, extraHeaders);
}

/**
 * MQL5 WebRequest POST verification endpoint (supports JSON and application/x-www-form-urlencoded):
 * POST /api/ea/verify { "license_key": "VLR-XXXX-XXXX-XXXX", "account_id": "12345678", "broker": "JustMarkets", "version": "1.00" }
 * Also supports X-License-Key header.
 */
export async function POST(req: NextRequest) {
  let payload: Record<string, unknown> = {};
  const contentType = req.headers.get('content-type') || '';

  try {
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const formText = await req.text();
      const params = new URLSearchParams(formText);
      payload = Object.fromEntries(params.entries());
    } else {
      payload = (await req.json()) as Record<string, unknown>;
    }
  } catch {
    const rateLimited = checkVerifyRateLimit(req, req.headers.get('x-license-key'));
    if (rateLimited) return rateLimited;
    return NextResponse.json(
      {
        valid: false,
        code: 'INVALID_PARAMETERS',
        message: 'Malformed request body. Send JSON or form-urlencoded with license_key and account_id.',
        server_time: new Date().toISOString(),
      },
      {
        status: 400,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      },
    );
  }

  const headerKey = req.headers.get('x-license-key')?.trim() || undefined;
  const licenseKey = headerKey ?? payload.license_key ?? payload.licenseKey ?? payload.key;
  const accountId = payload.account_id ?? payload.accountId ?? payload.mt5_account_id ?? payload.account;
  const broker = payload.broker;
  const eaVersion = payload.version ?? payload.ea_version ?? payload.eaVersion;

  const rateLimited = checkVerifyRateLimit(req, licenseKey);
  if (rateLimited) return rateLimited;

  const result = await verifyRuntimeEaLicense({
    licenseKey,
    accountId,
    broker,
    eaVersion,
  });

  return buildResponse(result);
}
