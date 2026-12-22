import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  EA_CONNECTION_MODES,
  EA_DOWNLOAD_ARTIFACTS,
  FREE_ACCESS_STEPS,
  buildJustMarketsIbTransferTemplate,
  isValidEmail,
  normalizeLicenseKey,
  normalizeMt5AccountId,
  normalizeTelegramHandle,
} from '../../lib/ea-connection.ts';
import {
  evaluateRuntimeLicenseCheck,
  generateLicenseKey,
} from '../../lib/ea-license-engine.ts';

function makeLicense(overrides = {}) {
  const now = '2026-12-17T08:00:00.000Z';
  return {
    id: 'lic-1',
    licenseKey: 'VLR-ABCD-EFGH-2345',
    userId: 'user-1',
    email: 'trader@example.com',
    telegramHandle: '@trader',
    tier: 'free_ib',
    status: 'active',
    broker: 'JustMarkets',
    partnerCode: 'tohstb0d83',
    maxAccounts: 1,
    boundAccounts: ['12345678'],
    lastVerifiedAt: null,
    lastVerifiedAccount: null,
    lastVerifiedVersion: null,
    verificationCount: 0,
    expiresAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

test('generateLicenseKey produces valid unambiguous VLR-XXXX-XXXX-XXXX keys', () => {
  const seen = new Set();
  for (let i = 0; i < 20; i += 1) {
    const key = generateLicenseKey();
    assert.match(key, /^VLR-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    assert.equal(normalizeLicenseKey(key.toLowerCase()), key);
    seen.add(key);
  }
  assert.equal(seen.size, 20);
});

test('validators normalize account IDs, emails, telegram handles, and IB transfer templates', () => {
  assert.equal(normalizeMt5AccountId('#12345678'), '12345678');
  assert.equal(normalizeMt5AccountId('1234'), null);
  assert.equal(normalizeMt5AccountId('abc12345'), null);
  assert.equal(isValidEmail('member@velarion.co.ke'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(normalizeTelegramHandle('velarion_desk'), '@velarion_desk');
  assert.equal(normalizeTelegramHandle('@ab'), null);

  const template = buildJustMarketsIbTransferTemplate('tohstb0d83');
  assert.equal(template.to, 'support@justmarkets.com');
  assert.match(template.body, /tohstb0d83/);
  assert.equal(EA_CONNECTION_MODES.length, 2);
  assert.ok(EA_CONNECTION_MODES.every((m) => m.priceDisplay === 'FREE'));
  assert.equal(FREE_ACCESS_STEPS.length, 4);
  assert.ok(EA_DOWNLOAD_ARTIFACTS.some((a) => a.id === 'velarion-gold-m1' && a.available));
});

test('evaluateRuntimeLicenseCheck enforces invalid parameters and unknown keys', () => {
  const records = [makeLicense()];

  const badParams = evaluateRuntimeLicenseCheck(records, {
    licenseKey: 'BAD-KEY',
    accountId: '12345678',
  });
  assert.equal(badParams.result.valid, false);
  assert.equal(badParams.result.httpStatus, 400);
  assert.equal(badParams.result.code, 'INVALID_PARAMETERS');

  const notFound = evaluateRuntimeLicenseCheck(records, {
    licenseKey: 'VLR-ZZZZ-ZZZZ-ZZZZ',
    accountId: '12345678',
  });
  assert.equal(notFound.result.valid, false);
  assert.equal(notFound.result.httpStatus, 401);
  assert.equal(notFound.result.code, 'LICENSE_NOT_FOUND');
});

test('evaluateRuntimeLicenseCheck blocks pending, revoked, and expired licenses', () => {
  const pending = evaluateRuntimeLicenseCheck(
    [makeLicense({ status: 'pending_verification' })],
    { licenseKey: 'VLR-ABCD-EFGH-2345', accountId: '12345678', broker: 'JustMarkets-Live' },
  );
  assert.equal(pending.result.valid, false);
  assert.equal(pending.result.httpStatus, 403);
  assert.equal(pending.result.code, 'PENDING_VERIFICATION');

  const revoked = evaluateRuntimeLicenseCheck(
    [makeLicense({ status: 'revoked' })],
    { licenseKey: 'VLR-ABCD-EFGH-2345', accountId: '12345678', broker: 'JustMarkets-Live' },
  );
  assert.equal(revoked.result.valid, false);
  assert.equal(revoked.result.code, 'LICENSE_INACTIVE');

  const expired = evaluateRuntimeLicenseCheck(
    [makeLicense({ expiresAt: '2026-01-01T00:00:00.000Z' })],
    {
      licenseKey: 'VLR-ABCD-EFGH-2345',
      accountId: '12345678',
      broker: 'JustMarkets-Live',
      now: new Date('2026-12-17T08:00:00.000Z'),
    },
  );
  assert.equal(expired.result.valid, false);
  assert.equal(expired.result.code, 'LICENSE_EXPIRED');
});

test('evaluateRuntimeLicenseCheck enforces JustMarkets broker lock and 1-account limit on free_ib tier', () => {
  const records = [makeLicense()];

  const wrongBroker = evaluateRuntimeLicenseCheck(records, {
    licenseKey: 'VLR-ABCD-EFGH-2345',
    accountId: '12345678',
    broker: 'OtherBroker-Live',
  });
  assert.equal(wrongBroker.result.valid, false);
  assert.equal(wrongBroker.result.code, 'BROKER_MISMATCH');

  const ok = evaluateRuntimeLicenseCheck(records, {
    licenseKey: 'VLR-ABCD-EFGH-2345',
    accountId: '12345678',
    broker: 'JustMarkets-Live',
    eaVersion: '1.00',
  });
  assert.equal(ok.result.valid, true);
  assert.equal(ok.result.httpStatus, 200);
  assert.equal(ok.result.code, 'AUTHORIZED');
  assert.equal(ok.mutatedRecord?.verificationCount, 1);

  const secondAccount = evaluateRuntimeLicenseCheck(records, {
    licenseKey: 'VLR-ABCD-EFGH-2345',
    accountId: '87654321',
    broker: 'JustMarkets-Live',
  });
  assert.equal(secondAccount.result.valid, false);
  assert.equal(secondAccount.result.code, 'ACCOUNT_LIMIT_REACHED');
});

test('evaluateRuntimeLicenseCheck allows multi-broker binding up to slot cap on paid multi_5 tier', () => {
  const paidRecord = makeLicense({
    tier: 'multi_5',
    maxAccounts: 5,
    boundAccounts: ['10000001'],
  });

  const bindSecond = evaluateRuntimeLicenseCheck([paidRecord], {
    licenseKey: 'VLR-ABCD-EFGH-2345',
    accountId: '20000002',
    broker: 'ICMarkets-Live02',
  });
  assert.equal(bindSecond.result.valid, true);
  assert.equal(bindSecond.result.boundAccountsCount, 2);
  assert.deepEqual(bindSecond.mutatedRecord?.boundAccounts, ['10000001', '20000002']);

  const fullPaid = makeLicense({
    tier: 'multi_5',
    maxAccounts: 5,
    boundAccounts: ['10000001', '10000002', '10000003', '10000004', '10000005'],
  });
  const rejectSixth = evaluateRuntimeLicenseCheck([fullPaid], {
    licenseKey: 'VLR-ABCD-EFGH-2345',
    accountId: '10000006',
    broker: 'ICMarkets-Live02',
  });
  assert.equal(rejectSixth.result.valid, false);
  assert.equal(rejectSixth.result.code, 'ACCOUNT_LIMIT_REACHED');
});

test('license route rejects broker trading passwords and connection components contain zero emojis', async () => {
  const licenseRoute = await readFile(new URL('../../app/api/ea/license/route.ts', import.meta.url), 'utf8');
  assert.match(licenseRoute, /masterPassword/);
  assert.match(licenseRoute, /Broker trading passwords are strictly prohibited/);

  const uiFiles = [
    'components/connection/ConnectionHub.tsx',
    'components/connection/ConnectionModals.tsx',
    'components/connection/FourStepConnectionFlow.tsx',
    'components/connection/EaDownloadSection.tsx',
    'components/accounts/AccountsClientDesk.tsx',
    'components/onboarding/OnboardingAccountForm.tsx',
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const file of uiFiles) {
    const content = await readFile(new URL(`../../${file}`, import.meta.url), 'utf8');
    assert.equal(emojiRegex.test(content), false, `Unexpected emoji character found in ${file}`);
  }

  for (const file of ['lib/ea-connection.ts', 'components/connection/ConnectionHub.tsx', 'components/connection/ConnectionModals.tsx']) {
    const content = await readFile(new URL(`../../${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(content, /\$299|\$990|\$3,499|\$18,500|USDT|TRC20/, `Paid pricing text found in ${file}`);
  }
});
