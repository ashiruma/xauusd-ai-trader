import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import nextConfig from '../../next.config.mjs';
import CourseSchema from '../../components/CourseSchema.tsx';
import FinancialProductSchema from '../../components/FinancialProductSchema.tsx';
import InstitutionalGeoSchema from '../../components/InstitutionalGeoSchema.tsx';

const ROOT = process.cwd();

function parseCspDirectives(cspValue) {
  const map = new Map();
  for (const part of cspValue.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [name, ...tokens] = trimmed.split(/\s+/);
    map.set(name, tokens);
  }
  return map;
}

async function getGlobalHeadersForEnv(nodeEnv) {
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = nodeEnv;
  try {
    const rules = await nextConfig.headers();
    const globalRule = rules.find((r) => r.source === '/(.*)');
    assert.ok(globalRule, 'Expected global /(.*) header rule');
    return new Map(globalRule.headers.map((h) => [h.key, h.value]));
  } finally {
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
  }
}

test('next.config.mjs enforces hardened CSP and gates upgrade-insecure-requests on !isDev', async () => {
  const prodHeaders = await getGlobalHeadersForEnv('production');
  const devHeaders = await getGlobalHeadersForEnv('development');

  for (const headers of [prodHeaders, devHeaders]) {
    assert.equal(headers.get('X-Frame-Options'), 'DENY');
    assert.equal(headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
    assert.ok(headers.get('Permissions-Policy'));
    assert.match(headers.get('Strict-Transport-Security'), /max-age=63072000/);

    const csp = parseCspDirectives(headers.get('Content-Security-Policy'));
    assert.deepEqual(csp.get('base-uri'), ["'self'"]);
    assert.deepEqual(csp.get('form-action'), ["'self'"]);
    assert.deepEqual(csp.get('frame-ancestors'), ["'none'"]);
    assert.deepEqual(csp.get('object-src'), ["'none'"]);

    const imgSrc = csp.get('img-src') || [];
    assert.equal(imgSrc.includes('https:'), false, 'img-src must not allow wildcard https:');
    for (const requiredOrigin of [
      "'self'",
      'data:',
      'blob:',
      'https://www.facebook.com',
      'https://*.tradingview.com',
      'https://*.supabase.co',
      'https://pagead2.googlesyndication.com',
      'https://*.googlesyndication.com',
      'https://googleads.g.doubleclick.net',
      'https://www.googletagmanager.com',
    ]) {
      assert.ok(imgSrc.includes(requiredOrigin), `img-src missing ${requiredOrigin}`);
    }
  }

  const prodCsp = parseCspDirectives(prodHeaders.get('Content-Security-Policy'));
  assert.ok(prodCsp.has('upgrade-insecure-requests'), 'Production CSP must include upgrade-insecure-requests');
  assert.equal((prodCsp.get('script-src') || []).includes("'unsafe-eval'"), false);

  const devCsp = parseCspDirectives(devHeaders.get('Content-Security-Policy'));
  assert.equal(devCsp.has('upgrade-insecure-requests'), false, 'Dev CSP must omit upgrade-insecure-requests');
  assert.equal((devCsp.get('script-src') || []).includes("'unsafe-eval'"), true);
});

test('JSON-LD schema components escape <, >, and & inside script tags', () => {
  const prevSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = 'https://example.test/?a=1&b=<script>';
  try {
    for (const [name, Component] of [
      ['CourseSchema', CourseSchema],
      ['FinancialProductSchema', FinancialProductSchema],
      ['InstitutionalGeoSchema', InstitutionalGeoSchema],
    ]) {
      const html = renderToStaticMarkup(React.createElement(Component));
      const match = html.match(/^<script type="application\/ld\+json">([\s\S]*)<\/script>$/);
      assert.ok(match, `${name} must render a single JSON-LD script element`);

      const innerJson = match[1];
      assert.equal(innerJson.includes('<'), false, `${name} JSON-LD must not contain raw <`);
      assert.equal(innerJson.includes('>'), false, `${name} JSON-LD must not contain raw >`);
      assert.equal(innerJson.includes('&'), false, `${name} JSON-LD must not contain raw &`);
      assert.ok(innerJson.includes('\\u003cscript\\u003e'), `${name} must escape < and > as unicode`);
      assert.ok(innerJson.includes('\\u0026'), `${name} must escape & as unicode`);

      const parsed = JSON.parse(innerJson);
      assert.equal(parsed['@context'], 'https://schema.org');
    }
  } finally {
    if (prevSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = prevSiteUrl;
  }
});

test('Node dependency manifest and lockfile resolve semver >= 7.8.6', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.overrides?.semver, '>=7.8.6');

  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
  const semverEntries = Object.entries(lock.packages || {}).filter(([k]) => k === 'node_modules/semver' || k.endsWith('/node_modules/semver'));
  assert.ok(semverEntries.length > 0, 'Expected semver entry in package-lock.json');

  for (const [pkgPath, entry] of semverEntries) {
    const [major, minor, patch] = String(entry.version).split('.').map(Number);
    const isSafe = major > 7 || (major === 7 && (minor > 8 || (minor === 8 && patch >= 6)));
    assert.ok(isSafe, `Expected ${pkgPath} semver >= 7.8.6, got ${entry.version}`);
  }
});

test('Python requirements manifests specify upper bounds and requirements.lock pins versions', () => {
  for (const relPath of ['requirements.txt', path.join('deploy', 'vps', 'requirements-vps.txt')]) {
    const lines = fs
      .readFileSync(path.join(ROOT, relPath), 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));

    assert.ok(lines.length > 0, `${relPath} must not be empty`);
    for (const line of lines) {
      assert.match(line, /</, `${relPath} requirement must specify an upper bound (<): ${line}`);
    }
  }

  const lockLines = fs
    .readFileSync(path.join(ROOT, 'requirements.lock'), 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

  assert.ok(lockLines.length >= 10, 'requirements.lock must pin runtime dependencies');
  for (const line of lockLines) {
    assert.match(line, /==/, `requirements.lock entry must use exact == pin: ${line}`);
  }
});
