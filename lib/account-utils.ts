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
  adminDefault?: string | null;
}): Mt5DisplayResult {
  const cleanMt5 = params.mt5Account?.trim().replace(/^[#]/, '') || '';
  if (cleanMt5 && !isUuid(cleanMt5) && cleanMt5 !== 'UNLINKED') {
    return {
      display: `#${cleanMt5}`,
      accountNumber: cleanMt5,
      isLinked: true,
    };
  }

  const cleanAccount = params.accountId?.trim().replace(/^[#]/, '') || '';
  if (cleanAccount && !isUuid(cleanAccount) && cleanAccount !== 'UNLINKED') {
    return {
      display: `#${cleanAccount}`,
      accountNumber: cleanAccount,
      isLinked: true,
    };
  }

  if (params.isAdmin) {
    const adminAcc = params.adminDefault?.trim().replace(/^[#]/, '') || '';
    if (adminAcc) {
      return {
        display: `#${adminAcc}`,
        accountNumber: adminAcc,
        isLinked: true,
      };
    }
    return {
      display: 'OWNER',
      accountNumber: '',
      isLinked: true,
    };
  }

  return {
    display: 'UNLINKED',
    accountNumber: '',
    isLinked: false,
  };
}
