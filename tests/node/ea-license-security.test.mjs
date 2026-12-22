import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import {
  createOrUpdateEaLicense,
  getMemberEaLicenses,
  handleAccountsLinkPost,
  handleEaLicenseGet,
  handleEaLicensePost,
  verifyRuntimeEaLicense,
} from '../../lib/server/ea-license-store.ts';
import { evaluateRuntimeLicenseCheck } from '../../lib/ea-license-engine.ts';
import { GET as verifyGet, POST as verifyPost } from '../../app/api/ea/verify/route.ts';
import { __resetSecurityLimitersForTests } from '../../lib/server/rate-limit.ts';

function withIsolatedLicenseStore(fn) {
  return async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'velarion-ea-sec-'));
    const storePath = path.join(tmpDir, 'ea_licenses.json');
    const prevStore = process.env.VELARION_EA_LICENSE_STORE_FILE;
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const prevVercelEnv = process.env.VERCEL_ENV;

    process.env.VELARION_EA_LICENSE_STORE_FILE = storePath;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.VERCEL_ENV;
    __resetSecurityLimitersForTests();

    try {
      await fn(storePath);
    } finally {
      if (prevStore !== undefined) process.env.VELARION_EA_LICENSE_STORE_FILE = prevStore;
      else delete process.env.VELARION_EA_LICENSE_STORE_FILE;
      if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      if (prevKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
      if (prevVercelEnv !== undefined) process.env.VERCEL_ENV = prevVercelEnv;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  };
}

const defaultPartnerState = async () => ({
  activeCode: 'tohstb0d83',
  activeLink: 'https://one.justmarkets.link/a/tohstb0d83',
});

test(
  'GET and POST /api/ea/license fail closed with 401 when unauthenticated',
  withIsolatedLicenseStore(async (storePath) => {
    const unauthDeps = {
      resolveIdentity: async () => ({
        authenticated: false,
        userId: null,
        email: null,
        profileMt5Id: null,
        isApproved: false,
        isOwner: false,
      }),
      getPartnerState: defaultPartnerState,
    };

    const getRes = await handleEaLicenseGet(unauthDeps);
    assert.equal(getRes.status, 401);
    const getBody = await getRes.json();
    assert.equal(getBody.success, false);
    assert.equal(getBody.code, 'UNAUTHORIZED');

    const postReq = new Request('https://www.velarion.co.ke/api/ea/license', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mt5AccountId: '12345678',
        email: 'victim@example.com',
      }),
    });
    const postRes = await handleEaLicensePost(postReq, unauthDeps);
    assert.equal(postRes.status, 401);
    const postBody = await postRes.json();
    assert.equal(postBody.success, false);
    assert.equal(fs.existsSync(storePath), false);
  }),
);

test(
  'identity.isOwner (userId === null) admin session resolves GET and POST /api/ea/license cleanly',
  withIsolatedLicenseStore(async () => {
    const ownerDeps = {
      resolveIdentity: async () => ({
        authenticated: true,
        userId: null,
        email: null,
        profileMt5Id: null,
        isApproved: true,
        isOwner: true,
      }),
      getPartnerState: defaultPartnerState,
    };

    const postReq = new Request('https://www.velarion.co.ke/api/ea/license', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mt5AccountId: '55112233',
        email: 'owner@velarion.co.ke',
        environment: 'LIVE',
      }),
    });
    const postRes = await handleEaLicensePost(postReq, ownerDeps);
    assert.equal(postRes.status, 200);
    const postBody = await postRes.json();
    assert.equal(postBody.success, true);
    assert.equal(postBody.license.status, 'active');
    assert.equal(postBody.license.userId, null);
    assert.deepEqual(postBody.license.boundAccounts, ['55112233']);

    const getRes = await handleEaLicenseGet(ownerDeps);
    assert.equal(getRes.status, 200);
    const getBody = await getRes.json();
    assert.equal(getBody.success, true);
    assert.equal(getBody.licenses.length, 1);
    assert.equal(getBody.activeLicense.licenseKey, postBody.license.licenseKey);
  }),
);

test(
  'cross-user email spoofing and MT5 account hijacking are blocked across /api/ea/license and getMemberEaLicenses',
  withIsolatedLicenseStore(async () => {
    // User B provisions their own license
    const userBDeps = {
      resolveIdentity: async () => ({
        authenticated: true,
        userId: 'user-b-uuid',
        email: 'userb@example.com',
        profileMt5Id: '99887766',
        isApproved: true,
        isOwner: false,
      }),
      getPartnerState: defaultPartnerState,
    };

    const userBRes = await handleEaLicensePost(
      new Request('https://www.velarion.co.ke/api/ea/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mt5AccountId: '99887766',
          email: 'userb@example.com',
        }),
      }),
      userBDeps,
    );
    assert.equal(userBRes.status, 200);
    const userBData = await userBRes.json();
    const userBKey = userBData.license.licenseKey;

    // User A attempts to supply User B's email in POST /api/ea/license with User A's own account ID
    const userADeps = {
      resolveIdentity: async () => ({
        authenticated: true,
        userId: 'user-a-uuid',
        email: 'usera@example.com',
        profileMt5Id: null,
        isApproved: false,
        isOwner: false,
      }),
      getPartnerState: defaultPartnerState,
    };

    const spoofEmailRes = await handleEaLicensePost(
      new Request('https://www.velarion.co.ke/api/ea/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mt5AccountId: '11223344',
          email: 'userb@example.com',
        }),
      }),
      userADeps,
    );
    assert.equal(spoofEmailRes.status, 200);
    const spoofEmailData = await spoofEmailRes.json();
    // Server ignores caller-supplied email and binds to User A's verified email & distinct key
    assert.equal(spoofEmailData.license.email, 'usera@example.com');
    assert.equal(spoofEmailData.license.userId, 'user-a-uuid');
    assert.notEqual(spoofEmailData.license.licenseKey, userBKey);

    // User A attempts to bind User B's MT5 Account ID -> 409 Conflict
    const stealAccountRes = await handleEaLicensePost(
      new Request('https://www.velarion.co.ke/api/ea/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mt5AccountId: '99887766',
          email: 'usera@example.com',
        }),
      }),
      userADeps,
    );
    assert.equal(stealAccountRes.status, 409);
    const stealAccountData = await stealAccountRes.json();
    assert.equal(stealAccountData.success, false);
    assert.equal(stealAccountData.code, 'ACCOUNT_ALREADY_BOUND');

    // User A querying getMemberEaLicenses even with User B's mt5AccountId/email never receives User B's licenseKey
    const userALookup = await getMemberEaLicenses({
      userId: 'user-a-uuid',
      email: 'userb@example.com',
      mt5AccountId: '99887766',
    });
    assert.equal(userALookup.some((rec) => rec.licenseKey === userBKey), false);
    assert.equal(userALookup.every((rec) => rec.userId === 'user-a-uuid'), true);
  }),
);

test(
  'POST /api/accounts/link maps Postgres 23505 unique constraint to 409 Conflict and blocks bound account claims',
  withIsolatedLicenseStore(async () => {
    await createOrUpdateEaLicense({
      mt5AccountId: '77665544',
      email: 'ownerb@example.com',
      userId: 'user-b-uuid',
      autoActivate: true,
    });

    // Claiming an MT5 account ID already bound to User B's license -> 409
    const licenseConflictRes = await handleAccountsLinkPost(
      new Request('https://www.velarion.co.ke/api/accounts/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: '77665544', environment: 'DEMO' }),
      }),
      {
        connected: true,
        getUser: async () => ({ id: 'user-a-uuid', email: 'usera@example.com' }),
        updateProfileMt5Account: async () => ({ data: null, error: null }),
      },
    );
    assert.equal(licenseConflictRes.status, 409);

    // Postgres 23505 unique index violation on profiles.mt5_account_id -> 409
    const pg23505Res = await handleAccountsLinkPost(
      new Request('https://www.velarion.co.ke/api/accounts/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: '44556677', environment: 'DEMO' }),
      }),
      {
        connected: true,
        getUser: async () => ({ id: 'user-a-uuid', email: 'usera@example.com' }),
        updateProfileMt5Account: async () => ({
          data: null,
          error: {
            code: '23505',
            message: 'duplicate key value violates unique constraint "profiles_mt5_account_id_unique_idx"',
          },
        }),
      },
    );
    assert.equal(pg23505Res.status, 409);
    const pg23505Body = await pg23505Res.json();
    assert.equal(pg23505Body.success, false);
    assert.equal(pg23505Body.code, 'ACCOUNT_ALREADY_LINKED');

    // Broker trading password rejection text preserved
    const pwRes = await handleAccountsLinkPost(
      new Request('https://www.velarion.co.ke/api/accounts/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: '44556677', masterPassword: 'secret-password' }),
      }),
      {
        connected: true,
        getUser: async () => ({ id: 'user-a-uuid', email: 'usera@example.com' }),
        updateProfileMt5Account: async () => ({ data: null, error: null }),
      },
    );
    assert.equal(pwRes.status, 400);
    const pwBody = await pwRes.json();
    assert.match(pwBody.error, /Broker trading passwords are strictly prohibited/);
  }),
);

test(
  'free_ib runtime verification rejects missing and non-JustMarkets brokers with BROKER_MISMATCH (403)',
  withIsolatedLicenseStore(async () => {
    const { record } = await createOrUpdateEaLicense({
      mt5AccountId: '33445566',
      email: 'ibmember@example.com',
      userId: 'user-ib-uuid',
      tier: 'free_ib',
      broker: 'JustMarkets',
      autoActivate: true,
    });

    // Pure engine check with empty/omitted broker
    const missingBrokerPure = evaluateRuntimeLicenseCheck([record], {
      licenseKey: record.licenseKey,
      accountId: '33445566',
    });
    assert.equal(missingBrokerPure.result.valid, false);
    assert.equal(missingBrokerPure.result.httpStatus, 403);
    assert.equal(missingBrokerPure.result.code, 'BROKER_MISMATCH');

    // HTTP POST /api/ea/verify with missing broker
    const postMissingBroker = await verifyPost(
      new NextRequest('https://www.velarion.co.ke/api/ea/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-License-Key': record.licenseKey,
          'x-real-ip': '198.51.100.10',
        },
        body: JSON.stringify({ account_id: '33445566' }),
      }),
    );
    assert.equal(postMissingBroker.status, 403);
    const postMissingBody = await postMissingBroker.json();
    assert.equal(postMissingBody.valid, false);
    assert.equal(postMissingBody.code, 'BROKER_MISMATCH');

    // HTTP POST /api/ea/verify with non-JustMarkets broker
    const postWrongBroker = await verifyPost(
      new NextRequest('https://www.velarion.co.ke/api/ea/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-License-Key': record.licenseKey,
          'x-real-ip': '198.51.100.11',
        },
        body: JSON.stringify({ account_id: '33445566', broker: 'OtherBroker-Live' }),
      }),
    );
    assert.equal(postWrongBroker.status, 403);
    assert.equal((await postWrongBroker.json()).code, 'BROKER_MISMATCH');

    // HTTP POST /api/ea/verify with X-License-Key header and JustMarkets broker succeeds
    const postOk = await verifyPost(
      new NextRequest('https://www.velarion.co.ke/api/ea/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-License-Key': record.licenseKey,
          'x-real-ip': '198.51.100.12',
        },
        body: JSON.stringify({ account_id: '33445566', broker: 'JustMarkets-Live' }),
      }),
    );
    assert.equal(postOk.status, 200);
    assert.equal((await postOk.json()).code, 'AUTHORIZED');

    // Legacy GET query-param verification emits Deprecation: true
    const getLegacy = await verifyGet(
      new NextRequest(
        `https://www.velarion.co.ke/api/ea/verify?key=${encodeURIComponent(record.licenseKey)}&account=33445566&broker=JustMarkets`,
        { headers: { 'x-real-ip': '198.51.100.13' } },
      ),
    );
    assert.equal(getLegacy.status, 200);
    assert.equal(getLegacy.headers.get('deprecation'), 'true');
  }),
);

test(
  'concurrent verifyRuntimeEaLicense calls against a 1-slot license bind at most 1 unique account ID',
  withIsolatedLicenseStore(async () => {
    const { record } = await createOrUpdateEaLicense({
      mt5AccountId: '10000001',
      email: 'race@example.com',
      userId: 'user-race-uuid',
      tier: 'free_ib',
      broker: 'JustMarkets',
      autoActivate: true,
    });

    // Clear boundAccounts on stored record to simulate first-time concurrent binding race for 2 accounts
    const storePath = process.env.VELARION_EA_LICENSE_STORE_FILE;
    const saved = JSON.parse(fs.readFileSync(storePath, 'utf8'));
    saved[0].boundAccounts = [];
    fs.writeFileSync(storePath, JSON.stringify(saved, null, 2), 'utf8');

    const [res1, res2] = await Promise.all([
      verifyRuntimeEaLicense({
        licenseKey: record.licenseKey,
        accountId: '20000001',
        broker: 'JustMarkets-Live',
      }),
      verifyRuntimeEaLicense({
        licenseKey: record.licenseKey,
        accountId: '20000002',
        broker: 'JustMarkets-Live',
      }),
    ]);

    const outcomes = [res1, res2];
    const authorized = outcomes.filter((r) => r.valid === true);
    const rejected = outcomes.filter((r) => r.valid === false && r.code === 'ACCOUNT_LIMIT_REACHED');
    assert.equal(authorized.length, 1);
    assert.equal(rejected.length, 1);

    const after = JSON.parse(fs.readFileSync(storePath, 'utf8'));
    assert.equal(after[0].boundAccounts.length, 1);
  }),
);

test(
  '/api/ea/verify enforces IP and key-prefix rate limits returning 429 with Retry-After',
  withIsolatedLicenseStore(async () => {
    let hit429 = false;
    for (let i = 0; i < 25; i += 1) {
      const res = await verifyPost(
        new NextRequest('https://www.velarion.co.ke/api/ea/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-real-ip': '203.0.113.99',
          },
          body: JSON.stringify({
            license_key: 'VLR-AAAA-BBBB-CCCC',
            account_id: '12345678',
            broker: 'JustMarkets',
          }),
        }),
      );
      if (res.status === 429) {
        hit429 = true;
        const body = await res.json();
        assert.equal(body.valid, false);
        assert.equal(body.code, 'RATE_LIMITED');
        assert.ok(Number(res.headers.get('retry-after')) >= 1);
        break;
      }
    }
    assert.equal(hit429, true);

    __resetSecurityLimitersForTests();
    let getHit429 = false;
    for (let i = 0; i < 25; i += 1) {
      const res = await verifyGet(
        new NextRequest(
          'https://www.velarion.co.ke/api/ea/verify?key=VLR-DDDD-EEEE-FFFF&account=12345678&broker=JustMarkets',
          { headers: { 'x-real-ip': '203.0.113.100' } },
        ),
      );
      if (res.status === 429) {
        getHit429 = true;
        assert.ok(Number(res.headers.get('retry-after')) >= 1);
        break;
      }
    }
    assert.equal(getHit429, true);
  }),
);

test('static security invariants for ea-license-store, connect UI guest gate, and accounts/link', () => {
  const root = process.cwd();

  const storeSrc = fs.readFileSync(path.join(root, 'lib', 'server', 'ea-license-store.ts'), 'utf8');
  assert.doesNotMatch(storeSrc, /@\/lib\/supabase\/server/);
  assert.match(storeSrc, /VERCEL_ENV === 'production'/);

  const linkSrc = fs.readFileSync(path.join(root, 'app', 'api', 'accounts', 'link', 'route.ts'), 'utf8');
  assert.match(linkSrc, /Broker trading passwords are strictly prohibited/);
  assert.doesNotMatch(linkSrc, /status:\s*['"]approved['"]/);

  const flowSrc = fs.readFileSync(
    path.join(root, 'components', 'connection', 'FourStepConnectionFlow.tsx'),
    'utf8',
  );
  assert.match(flowSrc, /!isAuthenticated/);
  assert.match(flowSrc, /\/login\?mode=signup/);
  assert.doesNotMatch(flowSrc, /\$299|\$990|\$3,499|\$18,500|USDT|TRC20/);

  const connectPageSrc = fs.readFileSync(path.join(root, 'app', 'connect', 'page.tsx'), 'utf8');
  const emojiRegex = /\p{Extended_Pictographic}/u;
  assert.equal(emojiRegex.test(flowSrc), false);
  assert.equal(emojiRegex.test(connectPageSrc), false);
});
