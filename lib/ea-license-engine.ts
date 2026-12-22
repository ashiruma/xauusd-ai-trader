import crypto from 'crypto';
import {
  EaLicenseRecord,
  EaLicenseStatus,
  EaLicenseTier,
  normalizeLicenseKey,
  normalizeMt5AccountId,
} from './ea-connection';

// Unambiguous Base32-like alphabet (excludes 0, O, 1, I, L)
const KEY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateLicenseKey(): string {
  const bytes = crypto.randomBytes(12);
  let chars = '';
  for (let i = 0; i < 12; i += 1) {
    chars += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
  }
  return `VLR-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface RuntimeVerificationResult {
  valid: boolean;
  httpStatus: number;
  code:
    | 'AUTHORIZED'
    | 'INVALID_PARAMETERS'
    | 'LICENSE_NOT_FOUND'
    | 'PENDING_VERIFICATION'
    | 'LICENSE_INACTIVE'
    | 'LICENSE_EXPIRED'
    | 'BROKER_MISMATCH'
    | 'ACCOUNT_LIMIT_REACHED';
  message: string;
  status?: EaLicenseStatus;
  tier?: EaLicenseTier;
  accountId?: string;
  maxAccounts?: number;
  boundAccountsCount?: number;
  serverTime: string;
}

/**
 * Pure verification evaluator for runtime MT5 WebRequest license checks.
 */
export function evaluateRuntimeLicenseCheck(
  records: EaLicenseRecord[],
  input: {
    licenseKey: unknown;
    accountId: unknown;
    broker?: unknown;
    eaVersion?: unknown;
    now?: Date;
  },
): { result: RuntimeVerificationResult; mutatedRecord: EaLicenseRecord | null } {
  const now = input.now || new Date();
  const serverTime = now.toISOString();
  const cleanKey = normalizeLicenseKey(input.licenseKey);
  const cleanAccount = normalizeMt5AccountId(input.accountId);
  const brokerStr = typeof input.broker === 'string' ? input.broker.trim() : '';
  const versionStr = typeof input.eaVersion === 'string' ? input.eaVersion.trim().slice(0, 32) : '';

  if (!cleanKey || !cleanAccount) {
    return {
      result: {
        valid: false,
        httpStatus: 400,
        code: 'INVALID_PARAMETERS',
        message: 'Valid license_key (VLR-XXXX-XXXX-XXXX) and numeric mt5_account_id are required.',
        serverTime,
      },
      mutatedRecord: null,
    };
  }

  const matched = records.find((rec) => constantTimeEquals(rec.licenseKey.toUpperCase(), cleanKey));
  if (!matched) {
    return {
      result: {
        valid: false,
        httpStatus: 401,
        code: 'LICENSE_NOT_FOUND',
        message: 'License key not recognized.',
        serverTime,
      },
      mutatedRecord: null,
    };
  }

  if (matched.status === 'pending_verification') {
    return {
      result: {
        valid: false,
        httpStatus: 403,
        code: 'PENDING_VERIFICATION',
        message: 'License is pending JustMarkets IB attribution verification.',
        status: matched.status,
        tier: matched.tier,
        accountId: cleanAccount,
        maxAccounts: matched.maxAccounts,
        boundAccountsCount: matched.boundAccounts.length,
        serverTime,
      },
      mutatedRecord: null,
    };
  }

  if (matched.status !== 'active') {
    return {
      result: {
        valid: false,
        httpStatus: 403,
        code: 'LICENSE_INACTIVE',
        message: `License status is ${matched.status}.`,
        status: matched.status,
        tier: matched.tier,
        accountId: cleanAccount,
        maxAccounts: matched.maxAccounts,
        boundAccountsCount: matched.boundAccounts.length,
        serverTime,
      },
      mutatedRecord: null,
    };
  }

  if (matched.expiresAt) {
    const expiryMs = Date.parse(matched.expiresAt);
    if (Number.isFinite(expiryMs) && expiryMs <= now.getTime()) {
      return {
        result: {
          valid: false,
          httpStatus: 403,
          code: 'LICENSE_EXPIRED',
          message: 'License key has expired.',
          status: 'expired',
          tier: matched.tier,
          accountId: cleanAccount,
          maxAccounts: matched.maxAccounts,
          boundAccountsCount: matched.boundAccounts.length,
          serverTime,
        },
        mutatedRecord: null,
      };
    }
  }

  if (matched.tier === 'free_ib') {
    if (!brokerStr || !brokerStr.toLowerCase().includes('justmarkets')) {
      return {
        result: {
          valid: false,
          httpStatus: 403,
          code: 'BROKER_MISMATCH',
          message: 'Free IB license is restricted to JustMarkets MT5 accounts.',
          status: matched.status,
          tier: matched.tier,
          accountId: cleanAccount,
          maxAccounts: matched.maxAccounts,
          boundAccountsCount: matched.boundAccounts.length,
          serverTime,
        },
        mutatedRecord: null,
      };
    }
  }

  const alreadyBound = matched.boundAccounts.includes(cleanAccount);
  let nextBound = matched.boundAccounts;
  if (!alreadyBound) {
    if (matched.boundAccounts.length >= matched.maxAccounts) {
      return {
        result: {
          valid: false,
          httpStatus: 403,
          code: 'ACCOUNT_LIMIT_REACHED',
          message: `Account limit reached (${matched.boundAccounts.length}/${matched.maxAccounts} accounts bound).`,
          status: matched.status,
          tier: matched.tier,
          accountId: cleanAccount,
          maxAccounts: matched.maxAccounts,
          boundAccountsCount: matched.boundAccounts.length,
          serverTime,
        },
        mutatedRecord: null,
      };
    }
    nextBound = [...matched.boundAccounts, cleanAccount];
  }

  const mutatedRecord: EaLicenseRecord = {
    ...matched,
    boundAccounts: nextBound,
    lastVerifiedAt: serverTime,
    lastVerifiedAccount: cleanAccount,
    lastVerifiedVersion: versionStr || matched.lastVerifiedVersion || null,
    verificationCount: matched.verificationCount + 1,
    updatedAt: serverTime,
  };

  return {
    result: {
      valid: true,
      httpStatus: 200,
      code: 'AUTHORIZED',
      message: 'Runtime license authorized.',
      status: mutatedRecord.status,
      tier: mutatedRecord.tier,
      accountId: cleanAccount,
      maxAccounts: mutatedRecord.maxAccounts,
      boundAccountsCount: mutatedRecord.boundAccounts.length,
      serverTime,
    },
    mutatedRecord,
  };
}
