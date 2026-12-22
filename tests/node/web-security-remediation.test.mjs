import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isProductionOrLiveRuntime,
  resolveCanonicalOrigin,
  sanitizeInternalRedirectPath,
  verifyAdminOrInternalAuth,
} from '../../lib/admin.ts';
import {
  BoundedTtlCache,
  buildClientDailyContentDisposition,
  buildClientDailyUpstreamUrl,
  getTradingApiHeaders,
  parseReportDateParam,
  sanitizeTradingSettingsCookie,
  stripRiskPreviewFromSignal,
} from '../../lib/tradingApi.ts';
import {
  isValidUuid,
  loadAuthoritativeSchoolState,
  saveAuthoritativeSchoolState,
  signSchoolPayload,
} from '../../lib/server/school-cookie.ts';
import {
  __resetSecurityLimitersForTests,
  checkRateLimitDistributed,
  getClientIp,
  getTrustedClientIp,
} from '../../lib/server/rate-limit.ts';
import { getAnalyticsSummary, purgeAllAnalytics } from '../../lib/analytics.ts';

const ROOT = process.cwd();

function createMockCookieStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get(name) {
      const value = map.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
    set(opts) {
      map.set(opts.name, opts.value);
    },
    delete(name) {
      map.delete(name);
    },
    snapshot() {
      return Object.fromEntries(map.entries());
    },
  };
}

function createMockAcademyDb(initialRow = null) {
  let row = initialRow ? structuredClone(initialRow) : null;
  const queriedIds = [];
  const client = {
    from(table) {
      assert.equal(table, 'academy_progress');
      return {
        select() {
          return {
            eq(_col, value) {
              queriedIds.push(value);
              return {
                async maybeSingle() {
                  if (!row || row.user_id !== value) {
                    return { data: null, error: null };
                  }
                  return { data: structuredClone(row), error: null };
                },
              };
            },
          };
        },
        async upsert(payload) {
          row = structuredClone(payload);
          return { data: structuredClone(row), error: null };
        },
      };
    },
    getRow: () => (row ? structuredClone(row) : null),
    getQueriedIds: () => [...queriedIds],
  };
  return client;
}

test('SEC-005: sanitizeInternalRedirectPath blocks open redirects and control characters', () => {
  const origin = 'https://velarion.co.ke';
  const maliciousInputs = [
    null,
    '',
    'https://attacker.example/steal',
    'http://attacker.example/steal',
    '//attacker.example',
    '///attacker.example',
    '/\\attacker.example',
    '\\attacker.example',
    '/%5cattacker.example',
    '/onboarding\r\nSet-Cookie: evil=1',
    '/onboarding%0d%0aSet-Cookie: evil=1',
    '/onboarding\u0000',
    'javascript:alert(1)',
    '//@attacker.example',
  ];

  for (const input of maliciousInputs) {
    assert.equal(
      sanitizeInternalRedirectPath(input, origin),
      '/onboarding',
      `Expected /onboarding for input: ${String(input)}`,
    );
  }

  assert.equal(sanitizeInternalRedirectPath('/academy', origin), '/academy');
  assert.equal(sanitizeInternalRedirectPath('/accounts?step=2#link', origin), '/accounts?step=2#link');
});

test('SEC-005: resolveCanonicalOrigin enforces configured HTTPS origin in production', () => {
  const prevOrigin = process.env.VELARION_APP_ORIGIN;
  const prevSite = process.env.NEXT_PUBLIC_SITE_URL;
  const prevNodeEnv = process.env.NODE_ENV;
  const prevVercelEnv = process.env.VERCEL_ENV;

  try {
    process.env.VELARION_APP_ORIGIN = 'https://velarion.co.ke';
    process.env.NODE_ENV = 'production';
    assert.equal(
      resolveCanonicalOrigin(new URL('https://attacker.example/auth/callback')),
      'https://velarion.co.ke',
    );

    delete process.env.VELARION_APP_ORIGIN;
    delete process.env.NEXT_PUBLIC_SITE_URL;
    process.env.VERCEL_ENV = 'production';
    assert.equal(
      resolveCanonicalOrigin(new URL('https://attacker.example/auth/callback')),
      'https://velarion.co.ke',
    );
  } finally {
    if (prevOrigin !== undefined) process.env.VELARION_APP_ORIGIN = prevOrigin;
    else delete process.env.VELARION_APP_ORIGIN;
    if (prevSite !== undefined) process.env.NEXT_PUBLIC_SITE_URL = prevSite;
    else delete process.env.NEXT_PUBLIC_SITE_URL;
    if (prevNodeEnv !== undefined) process.env.NODE_ENV = prevNodeEnv;
    else delete process.env.NODE_ENV;
    if (prevVercelEnv !== undefined) process.env.VERCEL_ENV = prevVercelEnv;
    else delete process.env.VERCEL_ENV;
  }
});

test('SEC-006: authoritative academy_progress blocks stale cookie replay and handles non-UUID admin safely', async () => {
  const prevSecret = process.env.SCHOOL_COOKIE_SECRET;
  const prevVercelEnv = process.env.VERCEL_ENV;
  process.env.SCHOOL_COOKIE_SECRET = 'test-school-cookie-secret-only';

  try {
    const userUuid = '11111111-2222-4333-8444-555555555555';
    const futureLock = Date.now() + 300_000;
    const futureTimeout = Date.now() + 900_000;

    // User previously completed 1..4, timed out on lesson 4 -> reversed to [1], version advanced to 3, locked on lesson 2
    const db = createMockAcademyDb({
      user_id: userUuid,
      completed_lessons: [1],
      quiz_attempts: { '2': 2 },
      lockouts: { '2': { lockedUntil: futureLock, timeoutAt: futureTimeout } },
      state_version: 3,
      updated_at: new Date().toISOString(),
    });

    // Attacker replays an older valid signed progress cookie from stateVersion 1 with [1, 2, 3, 4] and deletes lockout cookies
    const staleSignedProgress = signSchoolPayload({ sub: userUuid, lessons: [1, 2, 3, 4], stateVersion: 1 });
    const cookieStore = createMockCookieStore({
      velarion_completed_lessons: staleSignedProgress,
    });

    const loaded = await loadAuthoritativeSchoolState({
      cookieStore,
      userKey: userUuid,
      serviceClient: db,
      isProduction: true,
      lessonNum: 2,
    });

    assert.equal(loaded.unavailableInProduction, false);
    assert.equal(loaded.state.source, 'database');
    assert.equal(loaded.state.stateVersion, 3);
    assert.deepEqual(loaded.state.completedLessons, [1]);
    assert.equal(loaded.state.quizAttempts['2'], 2);
    assert.equal(loaded.state.lockouts['2']?.lockedUntil, futureLock);

    // Saving increments stateVersion monotonically and re-syncs signed cookies
    const saved = await saveAuthoritativeSchoolState({
      cookieStore,
      userKey: userUuid,
      serviceClient: db,
      isProduction: true,
      lessonNum: 2,
      state: {
        ...loaded.state,
        completedLessons: [1, 2],
        quizAttempts: {},
        lockouts: {},
      },
    });
    assert.equal(saved.stateVersion, 4);
    assert.equal(db.getRow().state_version, 4);

    // Non-UUID cookie-only owner ('admin') never queries Postgres UUID columns
    assert.equal(isValidUuid('admin'), false);
    const adminSigned = signSchoolPayload({ sub: 'admin', lessons: [1, 2] });
    const adminCookies = createMockCookieStore({ velarion_completed_lessons: adminSigned });
    const adminLoaded = await loadAuthoritativeSchoolState({
      cookieStore: adminCookies,
      userKey: 'admin',
      serviceClient: db,
      isProduction: true,
      lessonNum: 3,
    });
    assert.equal(adminLoaded.unavailableInProduction, false);
    assert.equal(adminLoaded.state.source, 'admin');
    assert.deepEqual(adminLoaded.state.completedLessons, [1, 2]);
    assert.equal(db.getQueriedIds().includes('admin'), false);

    // Unconfigured serviceClient fails closed in production for UUID members, falls back in dev
    const prodMissingDb = await loadAuthoritativeSchoolState({
      cookieStore,
      userKey: userUuid,
      serviceClient: null,
      isProduction: true,
    });
    assert.equal(prodMissingDb.unavailableInProduction, true);
    assert.deepEqual(prodMissingDb.state.completedLessons, []);

    const devCookieStore = createMockCookieStore({
      velarion_completed_lessons: staleSignedProgress,
    });
    const devMissingDb = await loadAuthoritativeSchoolState({
      cookieStore: devCookieStore,
      userKey: userUuid,
      serviceClient: null,
      isProduction: false,
    });
    assert.equal(devMissingDb.unavailableInProduction, false);
    assert.equal(devMissingDb.state.source, 'cookie');
    assert.deepEqual(devMissingDb.state.completedLessons, [1, 2, 3, 4]);
  } finally {
    if (prevSecret !== undefined) process.env.SCHOOL_COOKIE_SECRET = prevSecret;
    else delete process.env.SCHOOL_COOKIE_SECRET;
    if (prevVercelEnv !== undefined) process.env.VERCEL_ENV = prevVercelEnv;
    else delete process.env.VERCEL_ENV;
  }
});

test('SEC-006: school-cookie.ts has zero references to SUPABASE_SERVICE_ROLE_KEY or ADMIN_MASTER_SECRET and escapes JSON-LD', () => {
  const schoolCookieSrc = fs.readFileSync(path.join(ROOT, 'lib', 'server', 'school-cookie.ts'), 'utf8');
  assert.doesNotMatch(schoolCookieSrc, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(schoolCookieSrc, /ADMIN_MASTER_SECRET/);
  assert.doesNotMatch(schoolCookieSrc, /VELARION_INTERNAL_API_KEY/);

  const lessonPageSrc = fs.readFileSync(path.join(ROOT, 'app', 'academy', '[lessonSlug]', 'page.tsx'), 'utf8');
  assert.match(lessonPageSrc, /\\u003c/);
  assert.match(lessonPageSrc, /\\u003e/);
  assert.match(lessonPageSrc, /\\u0026/);
  assert.match(lessonPageSrc, /loadAuthoritativeSchoolState/);
});

test('SEC-006: signSchoolPayload fails closed in production when SCHOOL_COOKIE_SECRET is unset', () => {
  const prevSchool = process.env.SCHOOL_COOKIE_SECRET;
  const prevAdmin = process.env.ADMIN_MASTER_SECRET;
  const prevService = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevNodeEnv = process.env.NODE_ENV;

  try {
    delete process.env.SCHOOL_COOKIE_SECRET;
    process.env.ADMIN_MASTER_SECRET = 'admin-secret-must-not-sign-school';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-must-not-sign-school';
    process.env.NODE_ENV = 'production';

    assert.throws(() => signSchoolPayload({ sub: 'u1', lessons: [1] }), /SCHOOL_COOKIE_SECRET/);
  } finally {
    if (prevSchool !== undefined) process.env.SCHOOL_COOKIE_SECRET = prevSchool;
    else delete process.env.SCHOOL_COOKIE_SECRET;
    if (prevAdmin !== undefined) process.env.ADMIN_MASTER_SECRET = prevAdmin;
    else delete process.env.ADMIN_MASTER_SECRET;
    if (prevService !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevService;
    else delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (prevNodeEnv !== undefined) process.env.NODE_ENV = prevNodeEnv;
    else delete process.env.NODE_ENV;
  }
});

test('SEC-008: strict secret separation between ADMIN_MASTER_SECRET and VELARION_INTERNAL_API_KEY in production/LIVE', async () => {
  const prevInternal = process.env.VELARION_INTERNAL_API_KEY;
  const prevTrading = process.env.TRADING_API_KEY;
  const prevMaster = process.env.ADMIN_MASTER_SECRET;
  const prevNodeEnv = process.env.NODE_ENV;
  const prevVercelEnv = process.env.VERCEL_ENV;
  const prevMode = process.env.TRADING_MODE;

  try {
    process.env.VELARION_INTERNAL_API_KEY = 'internal-service-key-only';
    delete process.env.TRADING_API_KEY;
    process.env.ADMIN_MASTER_SECRET = 'admin-master-cookie-only';
    process.env.NODE_ENV = 'production';
    process.env.TRADING_MODE = 'LIVE';

    assert.equal(isProductionOrLiveRuntime(), true);

    // Master secret in x-velarion-key or Bearer header MUST be rejected in production/LIVE
    assert.equal(
      await verifyAdminOrInternalAuth(
        new Request('https://velarion.co.ke/api/bridge/register', {
          headers: { 'x-velarion-key': 'admin-master-cookie-only' },
        }),
      ),
      false,
    );
    assert.equal(
      await verifyAdminOrInternalAuth(
        new Request('https://velarion.co.ke/api/bridge/register', {
          headers: { authorization: 'Bearer admin-master-cookie-only' },
        }),
      ),
      false,
    );

    // Internal key in x-velarion-key is accepted
    assert.equal(
      await verifyAdminOrInternalAuth(
        new Request('https://velarion.co.ke/api/bridge/register', {
          headers: { 'x-velarion-key': 'internal-service-key-only' },
        }),
      ),
      true,
    );

    // Master secret in velarion_admin_token cookie is accepted
    assert.equal(
      await verifyAdminOrInternalAuth(
        new Request('https://velarion.co.ke/api/admin/fleet/status', {
          headers: { cookie: 'velarion_admin_token=admin-master-cookie-only' },
        }),
      ),
      true,
    );

    // getTradingApiHeaders must NEVER emit ADMIN_MASTER_SECRET in production/LIVE when internal keys are unset
    delete process.env.VELARION_INTERNAL_API_KEY;
    delete process.env.TRADING_API_KEY;
    const headersWithoutInternal = getTradingApiHeaders();
    assert.equal(headersWithoutInternal['x-velarion-key'], undefined);
    assert.equal(headersWithoutInternal['Authorization'], undefined);

    const bridgeSrc = fs.readFileSync(path.join(ROOT, 'app', 'api', 'bridge', 'register', 'route.ts'), 'utf8');
    assert.match(bridgeSrc, /resolveBridgeInternalApiKey/);
  } finally {
    if (prevInternal !== undefined) process.env.VELARION_INTERNAL_API_KEY = prevInternal;
    else delete process.env.VELARION_INTERNAL_API_KEY;
    if (prevTrading !== undefined) process.env.TRADING_API_KEY = prevTrading;
    else delete process.env.TRADING_API_KEY;
    if (prevMaster !== undefined) process.env.ADMIN_MASTER_SECRET = prevMaster;
    else delete process.env.ADMIN_MASTER_SECRET;
    if (prevNodeEnv !== undefined) process.env.NODE_ENV = prevNodeEnv;
    else delete process.env.NODE_ENV;
    if (prevVercelEnv !== undefined) process.env.VERCEL_ENV = prevVercelEnv;
    else delete process.env.VERCEL_ENV;
    if (prevMode !== undefined) process.env.TRADING_MODE = prevMode;
    else delete process.env.TRADING_MODE;
  }
});

test('SEC-007: sql/009 hardens RLS policies and lib/analytics.ts fails closed without service role in production', async () => {
  const sql009 = fs.readFileSync(path.join(ROOT, 'sql', '009_rls_and_school_hardening.sql'), 'utf8');
  assert.match(sql009, /drop policy if exists "Allow select for reporting" on public\.website_analytics/i);
  assert.match(sql009, /drop policy if exists "support_tickets_insert_any" on public\.support_tickets/i);
  assert.match(sql009, /create table if not exists public\.academy_progress/i);
  assert.match(sql009, /profiles_mt5_account_id_unique_idx/i);

  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevService = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevNodeEnv = process.env.NODE_ENV;
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.NODE_ENV = 'production';

    await assert.rejects(() => getAnalyticsSummary('7d'), /SUPABASE_SERVICE_ROLE_KEY/);
    assert.throws(() => purgeAllAnalytics(), /SUPABASE_SERVICE_ROLE_KEY/);
  } finally {
    if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    else delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (prevService !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevService;
    else delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (prevNodeEnv !== undefined) process.env.NODE_ENV = prevNodeEnv;
    else delete process.env.NODE_ENV;
  }

  const supportSrc = fs.readFileSync(path.join(ROOT, 'app', 'api', 'assistant', 'support', 'route.ts'), 'utf8');
  assert.match(supportSrc, /MAX_SUPPORT_PAYLOAD_BYTES/);
  assert.match(supportSrc, /status:\s*413/);
  assert.match(supportSrc, /assistant:support:anon:/);
});

test('SEC-009, SEC-010, SEC-011: client-daily Content-Disposition & date coherence, fleet status .eq(), and TTS private cache + timeout', () => {
  // Empty or omitted date must not forward ?date= upstream and must emit safe Content-Disposition
  assert.deepEqual(parseReportDateParam(null), { valid: true, date: '' });
  assert.deepEqual(parseReportDateParam('   '), { valid: true, date: '' });
  assert.deepEqual(parseReportDateParam('2026-12-22'), { valid: true, date: '2026-12-22' });

  // Malformed or invalid calendar dates must be rejected
  for (const badDate of ['not-a-date', '2026-13-01', '2026-02-30', '2026-12-22;evil', '../2026-12-22']) {
    assert.equal(parseReportDateParam(badDate).valid, false, `Expected invalid date: ${badDate}`);
  }

  assert.equal(
    buildClientDailyUpstreamUrl('https://api.velarion.co.ke', '', 'csv'),
    'https://api.velarion.co.ke/api/reports/client-daily?format=csv',
  );
  assert.equal(
    buildClientDailyUpstreamUrl('https://api.velarion.co.ke', '2026-12-22', 'csv'),
    'https://api.velarion.co.ke/api/reports/client-daily?date=2026-12-22&format=csv',
  );
  assert.match(
    buildClientDailyContentDisposition(''),
    /^attachment; filename="velarion_daily_report_\d{4}-\d{2}-\d{2}\.csv"$/,
  );
  assert.equal(
    buildClientDailyContentDisposition('2026-12-22'),
    'attachment; filename="velarion_daily_report_2026-12-22.csv"',
  );

  const dailySrc = fs.readFileSync(path.join(ROOT, 'app', 'api', 'reports', 'client-daily', 'route.ts'), 'utf8');
  assert.match(dailySrc, /parseReportDateParam/);
  assert.match(dailySrc, /status:\s*400/);
  assert.match(dailySrc, /buildClientDailyUpstreamUrl/);
  assert.match(dailySrc, /buildClientDailyContentDisposition/);
  assert.doesNotMatch(dailySrc, /res\.headers\.get\(['"]Content-Disposition['"]\)/);

  const fleetSrc = fs.readFileSync(path.join(ROOT, 'app', 'api', 'admin', 'fleet', 'status', 'route.ts'), 'utf8');
  assert.doesNotMatch(fleetSrc, /\.or\(/);
  assert.match(fleetSrc, /\.eq\(column,\s*value\)/);

  const ttsSrc = fs.readFileSync(path.join(ROOT, 'app', 'api', 'voice', 'tts', 'route.ts'), 'utf8');
  assert.match(ttsSrc, /TTS_PROCESS_TIMEOUT_MS/);
  assert.match(ttsSrc, /child\.kill/);
  assert.match(ttsSrc, /status:\s*504/);
  assert.doesNotMatch(ttsSrc, /Cache-Control['"]:\s*['"]public/);
  assert.match(ttsSrc, /Cache-Control['"]:\s*['"]private/);
});

test('SEC-012: rate limiter handles Vercel edge IP headers, untrusted proxy guard, and distributed fallback', async () => {
  __resetSecurityLimitersForTests();
  const prevVercel = process.env.VERCEL;
  const prevTrust = process.env.VELARION_TRUST_PROXY_HEADERS;

  try {
    const req = new Request('https://velarion.co.ke/api/test', {
      headers: {
        'x-vercel-forwarded-for': '198.51.100.77',
        'x-real-ip': '203.0.113.5',
        'x-forwarded-for': '192.0.2.99',
      },
    });

    process.env.VERCEL = '1';
    assert.equal(getClientIp(req), '198.51.100.77');
    assert.equal(getTrustedClientIp(req), '198.51.100.77');

    delete process.env.VERCEL;
    delete process.env.VELARION_TRUST_PROXY_HEADERS;
    assert.equal(getClientIp(req), '203.0.113.5');
    assert.equal(getTrustedClientIp(req), '127.0.0.1');

    const r1 = await checkRateLimitDistributed('dist:test', 1, 60_000, 1_700_000_000_000);
    const r2 = await checkRateLimitDistributed('dist:test', 1, 60_000, 1_700_000_000_100);
    assert.equal(r1.allowed, true);
    assert.equal(r2.allowed, false);
  } finally {
    if (prevVercel !== undefined) process.env.VERCEL = prevVercel;
    else delete process.env.VERCEL;
    if (prevTrust !== undefined) process.env.VELARION_TRUST_PROXY_HEADERS = prevTrust;
    else delete process.env.VELARION_TRUST_PROXY_HEADERS;
  }
});

test('SEC-016: trades/live validates settings cookie, caps caches with TTL, and guards master telemetry', () => {
  // 1. Cookie schema validation
  const validCookie = encodeURIComponent(
    JSON.stringify({
      maxLots: 0.05,
      maxRiskPercent: 1.25,
      isAutomatedTradingAuthorized: true,
      isEmergencyPaused: false,
      role: 'admin',
      isAdmin: true,
      injectedScript: '<script>',
    }),
  );
  const sanitized = sanitizeTradingSettingsCookie(validCookie);
  assert.deepEqual(sanitized, {
    maxLots: 0.05,
    maxRiskPercent: 1.25,
    isAutomatedTradingAuthorized: true,
    isEmergencyPaused: false,
  });
  assert.equal('role' in sanitized, false);
  assert.equal('isAdmin' in sanitized, false);
  assert.equal(sanitizeTradingSettingsCookie('not-json'), null);
  assert.equal(sanitizeTradingSettingsCookie(encodeURIComponent(JSON.stringify([1, 2, 3]))), null);
  assert.equal(sanitizeTradingSettingsCookie('x'.repeat(5000)), null);

  // 2. Bounded TTL + LRU cache eviction
  const cache = new BoundedTtlCache(2, 1000);
  cache.set('a', 1, 100);
  cache.set('b', 2, 200);
  cache.set('c', 3, 300);
  assert.equal(cache.size(300), 2);
  assert.equal(cache.get('a', 300), undefined);
  assert.equal(cache.get('b', 300)?.value, 2);
  assert.equal(cache.get('c', 1500), undefined); // Expired past TTL

  // 3. Signal risk preview stripping
  const stripped = stripRiskPreviewFromSignal({
    strategy_id: 'XAU_ICT_SMC_CONFLUENCE',
    side: 'BUY',
    risk_preview: { lot_size: 1.2, risk_usd: 500 },
  });
  assert.equal(stripped.strategy_id, 'XAU_ICT_SMC_CONFLUENCE');
  assert.equal('risk_preview' in stripped, false);

  // 4. Route enforces tenant-guard & redacts master fields for non-owners
  const liveRouteSrc = fs.readFileSync(path.join(ROOT, 'app', 'api', 'trades', 'live', 'route.ts'), 'utf8');
  assert.match(liveRouteSrc, /resolveBrokerTelemetryAccess/);
  assert.match(liveRouteSrc, /canViewMasterBrokerAccount/);
  assert.match(liveRouteSrc, /sanitizeTradingSettingsCookie/);
  assert.match(liveRouteSrc, /BoundedTtlCache/);
  assert.match(liveRouteSrc, /riskPreview:\s*isOwnerViewingMaster\s*\?/);
  assert.match(liveRouteSrc, /orderFlow:\s*isOwnerViewingMaster\s*\?/);
  assert.match(liveRouteSrc, /fleetStatus:\s*isOwnerViewingMaster\s*\?/);
});
