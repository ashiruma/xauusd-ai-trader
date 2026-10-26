/**
 * Account ID and MT5 display sanitization utilities.
 * Enforces zero leakage of internal database UUIDs into user-facing interfaces.
 */

export function isUuid(val?: string | null): boolean {
  if (!val) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
}

export function isValidMt5AccountId(val?: string | null): boolean {
  if (!val) return false;
  const clean = val.trim();
  if (isUuid(clean)) return false;
  return /^\d{5,12}$/.test(clean);
}

export interface Mt5DisplayResult {
  display: string;
  accountNumber: string;
  isLinked: boolean;
}

export function resolveMt5AccountDisplay(params: {
  mt5Account?: string | null;
  accountId?: string | null;
  isAdmin?: boolean;
}): Mt5DisplayResult {
  const adminDefault = process.env.NEXT_PUBLIC_ADMIN_MT5_ACCOUNT || '15295453';

  const cleanMt5 = params.mt5Account?.trim().replace(/^[#]/, '') || '';
  if (cleanMt5 && !isUuid(cleanMt5) && cleanMt5 !== 'UNLINKED' && cleanMt5 !== '1200533810') {
    return {
      display: `#${cleanMt5}`,
      accountNumber: cleanMt5,
      isLinked: true,
    };
  }

  const cleanAccount = params.accountId?.trim().replace(/^[#]/, '') || '';
  if (cleanAccount && !isUuid(cleanAccount) && cleanAccount !== 'UNLINKED' && cleanAccount !== '1200533810') {
    return {
      display: `#${cleanAccount}`,
      accountNumber: cleanAccount,
      isLinked: true,
    };
  }

  if (params.isAdmin) {
    return {
      display: `#${adminDefault} (ADMIN)`,
      accountNumber: adminDefault,
      isLinked: true,
    };
  }

  return {
    display: 'UNLINKED',
    accountNumber: '',
    isLinked: false,
  };
}
