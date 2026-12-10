import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  checkRateLimit,
  consumeDailyBudget,
  getClientIp,
  __resetSecurityLimitersForTests,
} from '../../lib/server/rate-limit.ts';
import { resolveMt5AccountDisplay } from '../../lib/account-utils.ts';
import { getAdminEmails, hasAdminMasterCookie, safeTokenCompare } from '../../lib/server/admin-helpers.ts';

const ROOT = process.cwd();

test('rate limiter enforces window cap and resets after window expires', () => {
  __resetSecurityLimitersForTests();
  const baseTime = 1_700_000_000_000;
  assert.equal(checkRateLimit('ip:1', 2, 60_000, baseTime).allowed, true);
  assert.equal(checkRateLimit('ip:1', 2, 60_000, baseTime + 100).allowed, true);
  const blocked = checkRateLimit('ip:1', 2, 60_000, baseTime + 200);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);
  assert.equal(checkRateLimit('ip:1', 2, 60_000, baseTime + 61_000).allowed, true);
});

test('daily budget enforces global spend cap per UTC day', () => {
  __resetSecurityLimitersForTests();
  const dayOne = Date.UTC(2026, 10, 19, 10, 0, 0);
  const dayTwo = Date.UTC(2026, 10, 20, 1, 0, 0);

  assert.equal(consumeDailyBudget('gemini', 2, dayOne).allowed, true);
  assert.equal(consumeDailyBudget('gemini', 2, dayOne + 1000).allowed, true);
  assert.equal(consumeDailyBudget('gemini', 2, dayOne + 2000).allowed, false);
  // Resets next UTC day
  assert.equal(consumeDailyBudget('gemini', 2, dayTwo).allowed, true);
});

test('getClientIp prefers trusted edge headers cleanly', () => {
  const req = new Request('https://example.test/api/test', {
    headers: { 'x-real-ip': '203.0.113.5', 'x-forwarded-for': '198.51.100.2, 203.0.113.5' },
  });
  assert.equal(getClientIp(req), '203.0.113.5');
});

test('getAdminEmails returns empty when ADMIN_EMAILS unset (no hardcoded personal Gmail)', () => {
  const prev = process.env.ADMIN_EMAILS;
  delete process.env.ADMIN_EMAILS;
  try {
    assert.deepEqual(getAdminEmails(), []);
  } finally {
    if (prev !== undefined) process.env.ADMIN_EMAILS = prev;
  }
});

test('safeTokenCompare and hasAdminMasterCookie fail closed cleanly', () => {
  const prev = process.env.ADMIN_MASTER_SECRET;
  process.env.ADMIN_MASTER_SECRET = 'super-strong-test-secret';
  try {
    assert.equal(safeTokenCompare('super-strong-test-secret', 'super-strong-test-secret'), true);
    assert.equal(safeTokenCompare('wrong', 'super-strong-test-secret'), false);
    assert.equal(hasAdminMasterCookie('super-strong-test-secret'), true);
    assert.equal(hasAdminMasterCookie('arbitrary'), false);
    delete process.env.ADMIN_MASTER_SECRET;
    assert.equal(hasAdminMasterCookie('super-strong-test-secret'), false);
  } finally {
    if (prev !== undefined) process.env.ADMIN_MASTER_SECRET = prev;
    else delete process.env.ADMIN_MASTER_SECRET;
  }
});

test('resolveMt5AccountDisplay does not expose hardcoded owner MT5 ID without adminDefault', () => {
  const res = resolveMt5AccountDisplay({ isAdmin: true });
  assert.equal(res.accountNumber, '');
  assert.notEqual(res.display, '#1200084818');
});

test('static security invariants across Next.js routes, pages, proxy, and docs', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'vps_update.zip')), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'dashboard', 'static', 'index.html.pre_velarion_bak')), false);

  const auditDoc = fs.readFileSync(path.join(ROOT, 'docs', 'TECHNICAL_AUDIT.md'), 'utf8');
  assert.doesNotMatch(auditDoc, /0c6b[0-9a-fA-F]{12,}/);

  const proxySrc = fs.readFileSync(path.join(ROOT, 'proxy.ts'), 'utf8');
  assert.match(proxySrc, /\.env|sqlite|bak/);
  assert.doesNotMatch(proxySrc, /ADMIN_MASTER_SECRET|x-forwarded-for/);

  const nextConfig = fs.readFileSync(path.join(ROOT, 'next.config.mjs'), 'utf8');
  assert.match(nextConfig, /X-Frame-Options/);
  assert.match(nextConfig, /Content-Security-Policy/);

  const debugProbe = fs.readFileSync(path.join(ROOT, 'app', 'api', 'debug', 'backend-check', 'route.ts'), 'utf8');
  assert.match(debugProbe, /verifyAdminOrInternalAuth/);
  assert.doesNotMatch(debugProbe, /searchParams\.get\(['"]target['"]\)/);

  const bridgeRegister = fs.readFileSync(path.join(ROOT, 'app', 'api', 'bridge', 'register', 'route.ts'), 'utf8');
  assert.match(bridgeRegister, /verifyAdminOrInternalAuth/);
  assert.doesNotMatch(bridgeRegister, /verifyBridgeNonce/);

  const bridgeHb = fs.readFileSync(path.join(ROOT, 'app', 'api', 'bridge', 'heartbeat', 'route.ts'), 'utf8');
  assert.match(bridgeHb, /verifyAdminOrInternalAuth/);
  assert.doesNotMatch(bridgeHb, /isAuthorizedViaTunnelNonce/);

  const tradingApi = fs.readFileSync(path.join(ROOT, 'lib', 'tradingApi.ts'), 'utf8');
  assert.doesNotMatch(tradingApi, /x-velarion-tunnel-url/);

  for (const adminPage of [
    path.join(ROOT, 'app', 'admin', 'page.tsx'),
    path.join(ROOT, 'app', 'admin', 'analytics', 'page.tsx'),
    path.join(ROOT, 'app', 'admin-secure-x9f8k2', 'page.tsx'),
    path.join(ROOT, 'app', 'admin-secure-x9f8k2', 'analytics', 'page.tsx'),
    path.join(ROOT, 'app', 'control', 'analytics', 'page.tsx'),
  ]) {
    const content = fs.readFileSync(adminPage, 'utf8');
    assert.match(content, /verifyAdminSession/);
    assert.match(content, /notFound\(/);
  }

  const chatRoute = fs.readFileSync(path.join(ROOT, 'app', 'api', 'assistant', 'chat', 'route.ts'), 'utf8');
  assert.match(chatRoute, /x-goog-api-key/);
  assert.doesNotMatch(chatRoute, /generateContent\?key=/);
  assert.match(chatRoute, /consumeDailyBudget/);

  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'launch_vps_bridge.ps1')), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'setup_caddy_gateway.ps1')), false);

  const sql003 = fs.readFileSync(path.join(ROOT, 'sql', '003_make_all_existing_admins.sql'), 'utf8');
  assert.match(sql003, /raise exception/i);

  for (const telemetryRoute of [
    path.join(ROOT, 'app', 'api', 'positions', 'route.ts'),
    path.join(ROOT, 'app', 'api', 'live', 'status', 'route.ts'),
    path.join(ROOT, 'app', 'api', 'trades', 'history', 'route.ts'),
    path.join(ROOT, 'app', 'api', 'reports', 'client-daily', 'route.ts'),
  ]) {
    const src = fs.readFileSync(telemetryRoute, 'utf8');
    assert.match(src, /canViewMasterBrokerAccount/);
  }

  const linkRoute = fs.readFileSync(path.join(ROOT, 'app', 'api', 'accounts', 'link', 'route.ts'), 'utf8');
  assert.doesNotMatch(linkRoute, /status:\s*['"]approved['"]/);
  assert.doesNotMatch(linkRoute, /is_funded/);
  assert.doesNotMatch(linkRoute, /\/api\/admin\/fleet\/enroll/);

  const timeoutRoute = fs.readFileSync(path.join(ROOT, 'app', 'api', 'school', 'quiz', 'timeout', 'route.ts'), 'utf8');
  assert.match(timeoutRoute, /status:\s*401/);
  assert.match(timeoutRoute, /school-cookie/);

  const ttsRoute = fs.readFileSync(path.join(ROOT, 'app', 'api', 'voice', 'tts', 'route.ts'), 'utf8');
  assert.match(ttsRoute, /verifyMemberOrAdminAuth/);
  assert.match(ttsRoute, /status:\s*401/);

  const submitRoute = fs.readFileSync(path.join(ROOT, 'app', 'api', 'school', 'quiz', 'submit', 'route.ts'), 'utf8');
  assert.match(submitRoute, /school-cookie/);

  const progressRoute = fs.readFileSync(path.join(ROOT, 'app', 'api', 'school', 'progress', 'route.ts'), 'utf8');
  assert.match(progressRoute, /school-cookie/);

  const lessonPage = fs.readFileSync(path.join(ROOT, 'app', 'academy', '[lessonSlug]', 'page.tsx'), 'utf8');
  assert.match(lessonPage, /evaluateLessonAccess/);
  assert.match(lessonPage, /toPublicQuizQuestions/);
});
