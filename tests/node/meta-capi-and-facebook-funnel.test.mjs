import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import nextConfig from '../../next.config.mjs';
import {
  buildMetaCapiPayload,
  extractFacebookBrowserCookies,
  isAllowedMetaEventName,
  normalizeAndHashEmail,
  sanitizeCustomData,
} from '../../lib/server/meta-capi.ts';
import {
  buildDiagnosticShareUrl,
  buildFacebookGroupChallengePost,
  buildFacebookSharerUrl,
} from '../../lib/diagnostic-share.ts';

const ROOT = process.cwd();

test('Meta CAPI hashes email with SHA-256 and strips forbidden PII from custom_data', () => {
  const hashed = normalizeAndHashEmail('  Trader@Example.COM ');
  assert.ok(hashed);
  assert.equal(hashed.length, 64);
  assert.match(hashed, /^[a-f0-9]{64}$/);
  assert.equal(normalizeAndHashEmail('not-an-email'), undefined);

  const clean = sanitizeCustomData({
    content_name: 'XAUUSD Diagnostic',
    discipline_score: 90,
    firewall_approved: true,
    email: 'leak@example.com',
    password: 'secret',
    'bad-key': 'ignored',
  });
  assert.deepEqual(clean, {
    content_name: 'XAUUSD Diagnostic',
    discipline_score: 90,
    firewall_approved: true,
  });

  const { eventId, payload } = buildMetaCapiPayload(
    {
      eventName: 'Lead',
      eventId: 'lead_test_123456',
      eventSourceUrl: 'https://www.velarion.co.ke/diagnostic?utm_source=facebook',
      clientIp: '198.51.100.42',
      clientUserAgent: 'Mozilla/5.0 Test',
      fbp: 'fb.1.1700000000.123456789',
      fbc: 'fb.1.1700000000.AbCdEf123456',
      email: 'Trader@Example.COM',
      customData: {
        content_category: 'STAGE 06',
        email: 'must-not-appear',
      },
    },
    'TEST999',
  );

  assert.equal(eventId, 'lead_test_123456');
  assert.equal(payload.test_event_code, 'TEST999');
  const serialized = JSON.stringify(payload);
  assert.equal(serialized.includes('Trader@Example.COM'), false);
  assert.equal(serialized.includes('must-not-appear'), false);
  assert.ok(serialized.includes(hashed));
});

test('Meta CAPI extracts _fbp/_fbc cookies and synthesizes _fbc from fbclid when absent', () => {
  const fromCookies = extractFacebookBrowserCookies(
    'foo=bar; _fbp=fb.1.1700000000.987654321; _fbc=fb.1.1700000001.IwAR0xyz123',
    'IGNORED_FBCLID',
    1700009999000,
  );
  assert.equal(fromCookies.fbp, 'fb.1.1700000000.987654321');
  assert.equal(fromCookies.fbc, 'fb.1.1700000001.IwAR0xyz123');

  const synthesized = extractFacebookBrowserCookies(
    '_fbp=fb.1.1700000000.987654321',
    'IwAR0NewClickId999',
    1700009999000,
  );
  assert.equal(synthesized.fbc, 'fb.1.1700009999000.IwAR0NewClickId999');

  assert.equal(isAllowedMetaEventName('Lead'), true);
  assert.equal(isAllowedMetaEventName('DiagnosticScorecardShared'), true);
  assert.equal(isAllowedMetaEventName('ArbitraryEvilEvent'), false);
});

test('CSP allows Meta Pixel script and beacon endpoints while preserving strict directives', async () => {
  const rules = await nextConfig.headers();
  const globalRule = rules.find((r) => r.source === '/(.*)');
  const cspHeader = globalRule?.headers.find((h) => h.key === 'Content-Security-Policy')?.value || '';
  assert.match(cspHeader, /script-src[^;]*https:\/\/connect\.facebook\.net/);
  assert.match(cspHeader, /connect-src[^;]*https:\/\/www\.facebook\.com/);
});

test('Facebook Open Graph cover assets exist on disk and are wired into routes', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets', 'og-cover.jpg')), true);
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets', 'og-diagnostic.jpg')), true);

  const homeSrc = fs.readFileSync(path.join(ROOT, 'app', 'page.tsx'), 'utf8');
  assert.match(homeSrc, /\/assets\/og-cover\.jpg/);

  const diagSrc = fs.readFileSync(path.join(ROOT, 'app', 'diagnostic', 'page.tsx'), 'utf8');
  assert.match(diagSrc, /\/assets\/og-diagnostic\.jpg/);
});

test('Diagnostic share helpers build UTM-tagged Facebook links and clean group challenge posts', () => {
  const url = buildDiagnosticShareUrl('group_share', 85);
  assert.equal(
    url,
    'https://www.velarion.co.ke/diagnostic?utm_source=facebook&utm_medium=group_share&utm_campaign=diagnostic_scorecard&utm_content=score_85',
  );

  const sharer = buildFacebookSharerUrl(url);
  assert.ok(sharer.startsWith('https://www.facebook.com/sharer/sharer.php?u='));

  const post = buildFacebookGroupChallengePost({
    totalScore: 85,
    structurePassed: true,
    passedGateCount: 4,
    stageLabel: 'STAGE 06',
    stageTitle: 'Order Flow, Microstructure & GEX',
    effectiveLots: 0.02,
    rrRatio: 2,
    badge: 'INSTITUTIONAL READY TRACK',
  });
  assert.match(post, /Discipline Index: 85\/100/);
  assert.match(post, /4\/4 Core Gates Passed/);
  assert.match(post, /utm_campaign=diagnostic_scorecard/);
});
