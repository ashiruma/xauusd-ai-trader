import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import {
  EaLicenseRecord,
  EaLicenseStatus,
  EaLicenseTier,
  getEaVerifyEndpointUrl,
  getEaWebRequestWhitelistOrigin,
  isValidEmail,
  normalizeLicenseKey,
  normalizeMt5AccountId,
  normalizeTelegramHandle,
  tierMaxAccounts,
} from '../ea-connection';
import {
  RuntimeVerificationResult,
  evaluateRuntimeLicenseCheck,
  generateLicenseKey,
} from '../ea-license-engine';

export { generateLicenseKey, evaluateRuntimeLicenseCheck };
export type { RuntimeVerificationResult };

const PRIVATE_NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
};

export class EaLicenseConflictError extends Error {
  readonly statusCode = 409;
  readonly code = 'ACCOUNT_ALREADY_BOUND';

  constructor(message = 'This MT5 account ID is already bound to another Velarion license.') {
    super(message);
    this.name = 'EaLicenseConflictError';
  }
}

export class EaLicenseAuthError extends Error {
  readonly statusCode = 401;
  readonly code = 'UNAUTHORIZED';

  constructor(message = 'Authentication required to manage EA licenses.') {
    super(message);
    this.name = 'EaLicenseAuthError';
  }
}

function isProductionVercel(): boolean {
  return process.env.VERCEL_ENV === 'production';
}

function isSupabaseRequiredRuntime(): boolean {
  return (
    isProductionVercel() ||
    (process.env.VERCEL_ENV === 'preview' && Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL))
  );
}

function getLicenseStorePath(): string {
  if (process.env.NODE_ENV !== 'production' && process.env.VELARION_EA_LICENSE_STORE_FILE) {
    return process.env.VELARION_EA_LICENSE_STORE_FILE;
  }
  if (isProductionVercel()) {
    throw new Error('Local license JSON store is disabled in production.');
  }
  return process.env.VERCEL
    ? path.join('/tmp', 'velarion_ea_licenses.json')
    : path.join(process.cwd(), 'data', 'ea_licenses.json');
}

const MUTEX_KEY = '__velarion_ea_license_mutex__';

function getMutexMap(): Map<string, Promise<void>> {
  const g = globalThis as Record<string, unknown>;
  if (!(g[MUTEX_KEY] instanceof Map)) {
    g[MUTEX_KEY] = new Map<string, Promise<void>>();
  }
  return g[MUTEX_KEY] as Map<string, Promise<void>>;
}

async function withLicenseMutex<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const map = getMutexMap();
  const prev = map.get(key) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => next);
  map.set(key, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (map.get(key) === chained) {
      map.delete(key);
    }
  }
}

interface LicenseDbRow {
  id: string;
  license_key: string;
  user_id?: string | null;
  email: string;
  telegram_handle?: string | null;
  tier: EaLicenseTier;
  status: EaLicenseStatus;
  broker: string;
  partner_code?: string | null;
  max_accounts: number;
  bound_accounts: unknown;
  last_verified_at?: string | null;
  last_verified_account?: string | null;
  last_verified_version?: string | null;
  verification_count?: number | null;
  expires_at?: string | null;
  created_at: string;
  updated_at: string;
}

function normalizeBoundAccounts(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = normalizeMt5AccountId(item);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

function rowToRecord(row: LicenseDbRow): EaLicenseRecord {
  return {
    id: String(row.id),
    licenseKey: String(row.license_key).toUpperCase(),
    userId: row.user_id ?? null,
    email: String(row.email).toLowerCase(),
    telegramHandle: row.telegram_handle ?? null,
    tier: row.tier || 'free_ib',
    status: row.status || 'pending_verification',
    broker: row.broker || 'JustMarkets',
    partnerCode: row.partner_code ?? null,
    maxAccounts: Number.isFinite(Number(row.max_accounts)) ? Math.max(1, Number(row.max_accounts)) : 1,
    boundAccounts: normalizeBoundAccounts(row.bound_accounts),
    lastVerifiedAt: row.last_verified_at ?? null,
    lastVerifiedAccount: row.last_verified_account ?? null,
    lastVerifiedVersion: row.last_verified_version ?? null,
    verificationCount: Number.isFinite(Number(row.verification_count)) ? Math.max(0, Number(row.verification_count)) : 0,
    expiresAt: row.expires_at ?? null,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

function recordToRow(rec: EaLicenseRecord): LicenseDbRow {
  return {
    id: rec.id,
    license_key: rec.licenseKey,
    user_id: rec.userId ?? null,
    email: rec.email.toLowerCase(),
    telegram_handle: rec.telegramHandle ?? null,
    tier: rec.tier,
    status: rec.status,
    broker: rec.broker,
    partner_code: rec.partnerCode ?? null,
    max_accounts: rec.maxAccounts,
    bound_accounts: rec.boundAccounts,
    last_verified_at: rec.lastVerifiedAt ?? null,
    last_verified_account: rec.lastVerifiedAccount ?? null,
    last_verified_version: rec.lastVerifiedVersion ?? null,
    verification_count: rec.verificationCount,
    expires_at: rec.expiresAt ?? null,
    created_at: rec.createdAt,
    updated_at: rec.updatedAt,
  };
}

export function getSupabaseServiceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && serviceKey) {
    return createSupabaseClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return null;
}

function readLocalLicenses(storePath = getLicenseStorePath()): EaLicenseRecord[] {
  try {
    if (!fs.existsSync(storePath)) return [];
    const raw = fs.readFileSync(storePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.licenseKey === 'string')
      .map((item) => ({
        ...item,
        boundAccounts: normalizeBoundAccounts(item.boundAccounts),
      }));
  } catch {
    return [];
  }
}

function writeLocalLicenses(records: EaLicenseRecord[], storePath = getLicenseStorePath()): void {
  const dir = path.dirname(storePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(storePath, JSON.stringify(records, null, 2), 'utf8');
}

async function loadAllLicenses(): Promise<{ records: EaLicenseRecord[]; source: 'supabase' | 'local' }> {
  const supabase = getSupabaseServiceClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('ea_licenses')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error('Unable to load EA license records from service store.');
    }
    const mapped = Array.isArray(data) ? data.map((row) => rowToRecord(row as LicenseDbRow)) : [];
    return { records: mapped, source: 'supabase' };
  }

  if (isSupabaseRequiredRuntime()) {
    throw new Error('EA license service credentials are not configured.');
  }

  return { records: readLocalLicenses(), source: 'local' };
}

async function persistLicenseRecord(record: EaLicenseRecord): Promise<'supabase' | 'local'> {
  const supabase = getSupabaseServiceClient();
  if (supabase) {
    const { error } = await supabase
      .from('ea_licenses')
      .upsert(recordToRow(record), { onConflict: 'license_key' });
    if (error) {
      throw new Error('Unable to persist EA license record to service store.');
    }
    return 'supabase';
  }

  if (isSupabaseRequiredRuntime()) {
    throw new Error('EA license service credentials are not configured.');
  }

  const local = readLocalLicenses();
  const idx = local.findIndex((item) => item.id === record.id || item.licenseKey === record.licenseKey);
  if (idx >= 0) {
    local[idx] = record;
  } else {
    local.unshift(record);
  }
  writeLocalLicenses(local);
  return 'local';
}

function isConflictingLicenseOwner(
  rec: EaLicenseRecord,
  params: { userId?: string | null; email?: string | null; isOwner?: boolean },
): boolean {
  const cleanEmail = params.email ? params.email.trim().toLowerCase() : null;
  if (params.userId) {
    if (rec.userId && rec.userId !== params.userId) return true;
    if (!rec.userId && cleanEmail && rec.email.toLowerCase() !== cleanEmail) return true;
    if (!rec.userId && !cleanEmail) return true;
    return false;
  }
  if (params.isOwner) {
    if (rec.userId) return true;
    if (cleanEmail && rec.email.toLowerCase() !== cleanEmail) return true;
    return false;
  }
  return true;
}

export async function findAccountBindingConflict(params: {
  mt5AccountId: string;
  userId?: string | null;
  email?: string | null;
  isOwner?: boolean;
}): Promise<boolean> {
  const cleanAccount = normalizeMt5AccountId(params.mt5AccountId);
  if (!cleanAccount) return false;

  const supabase = getSupabaseServiceClient();
  if (supabase) {
    if (params.userId) {
      const { data: profileConflict, error: profileErr } = await supabase
        .from('profiles')
        .select('id')
        .eq('mt5_account_id', cleanAccount)
        .neq('id', params.userId)
        .limit(1);

      if (!profileErr && Array.isArray(profileConflict) && profileConflict.length > 0) {
        return true;
      }
    }

    const { data: licenseMatches, error: licenseErr } = await supabase
      .from('ea_licenses')
      .select('*')
      .contains('bound_accounts', [cleanAccount]);

    if (!licenseErr && Array.isArray(licenseMatches)) {
      return licenseMatches.some((row) =>
        isConflictingLicenseOwner(rowToRecord(row as LicenseDbRow), params),
      );
    }
    return false;
  }

  if (isSupabaseRequiredRuntime()) {
    throw new Error('EA license service credentials are not configured.');
  }

  const local = readLocalLicenses();
  return local.some(
    (rec) => rec.boundAccounts.includes(cleanAccount) && isConflictingLicenseOwner(rec, params),
  );
}

export interface CreateLicenseRequestInput {
  mt5AccountId: string;
  email: string;
  telegramHandle?: string | null;
  partnerCode?: string | null;
  userId?: string | null;
  isOwner?: boolean;
  tier?: EaLicenseTier;
  broker?: string;
  autoActivate?: boolean;
}

export async function createOrUpdateEaLicense(
  input: CreateLicenseRequestInput,
): Promise<{ record: EaLicenseRecord; created: boolean; source: 'supabase' | 'local' }> {
  if (!input.userId && !input.isOwner) {
    throw new EaLicenseAuthError('Authentication required to issue or update an EA license.');
  }

  const cleanAccount = normalizeMt5AccountId(input.mt5AccountId);
  if (!cleanAccount) {
    throw new Error('Please enter a valid 5 to 15 digit MT5 account ID.');
  }

  const cleanEmail = String(input.email || '').trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }

  const cleanTelegram = input.telegramHandle ? normalizeTelegramHandle(input.telegramHandle) : null;
  if (input.telegramHandle && input.telegramHandle.trim() && !cleanTelegram) {
    throw new Error('Telegram handle must be 3-32 letters, numbers, or underscores (e.g. @trader).');
  }

  const tier: EaLicenseTier = input.tier || 'free_ib';
  const maxAccounts = tierMaxAccounts(tier);
  const broker = String(input.broker || 'JustMarkets').trim().slice(0, 80) || 'JustMarkets';
  const partnerCode = input.partnerCode ? String(input.partnerCode).trim().slice(0, 32) : null;

  return withLicenseMutex('store', async () => {
    const nowIso = new Date().toISOString();
    const { records } = await loadAllLicenses();

    const accountConflict = records.find(
      (rec) =>
        rec.boundAccounts.includes(cleanAccount) &&
        isConflictingLicenseOwner(rec, {
          userId: input.userId,
          email: cleanEmail,
          isOwner: input.isOwner,
        }),
    );

    if (accountConflict) {
      throw new EaLicenseConflictError(
        'This MT5 account ID is already bound to another Velarion license.',
      );
    }

    const existing = records.find((rec) => {
      if (rec.tier !== tier) return false;
      if (input.userId) {
        if (rec.userId === input.userId) return true;
        // First-time legacy migration only if rec.userId is null AND verified email matches
        if (!rec.userId && rec.email.toLowerCase() === cleanEmail) return true;
        return false;
      }
      // Owner admin (userId === null)
      return !rec.userId && rec.email.toLowerCase() === cleanEmail;
    });

    if (existing) {
      const nextBound =
        tier === 'free_ib'
          ? [cleanAccount]
          : existing.boundAccounts.includes(cleanAccount)
          ? existing.boundAccounts
          : existing.boundAccounts.length < existing.maxAccounts
          ? [...existing.boundAccounts, cleanAccount]
          : existing.boundAccounts;

      const nextStatus: EaLicenseStatus =
        existing.status === 'revoked' || existing.status === 'suspended'
          ? existing.status
          : input.autoActivate
          ? 'active'
          : existing.status;

      const updated: EaLicenseRecord = {
        ...existing,
        userId: input.userId ?? existing.userId ?? null,
        email: cleanEmail,
        telegramHandle: cleanTelegram ?? existing.telegramHandle ?? null,
        partnerCode: partnerCode ?? existing.partnerCode ?? null,
        broker,
        boundAccounts: nextBound,
        status: nextStatus,
        updatedAt: nowIso,
      };

      const source = await persistLicenseRecord(updated);
      return { record: updated, created: false, source };
    }

    const newRecord: EaLicenseRecord = {
      id: crypto.randomUUID(),
      licenseKey: generateLicenseKey(),
      userId: input.userId ?? null,
      email: cleanEmail,
      telegramHandle: cleanTelegram,
      tier,
      status: input.autoActivate ? 'active' : 'pending_verification',
      broker,
      partnerCode,
      maxAccounts,
      boundAccounts: [cleanAccount],
      lastVerifiedAt: null,
      lastVerifiedAccount: null,
      lastVerifiedVersion: null,
      verificationCount: 0,
      expiresAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const source = await persistLicenseRecord(newRecord);
    return { record: newRecord, created: true, source };
  });
}

function recordMatchesOwnedMember(
  rec: EaLicenseRecord,
  params: {
    userId?: string | null;
    email?: string | null;
    mt5AccountId?: string | null;
    isOwner?: boolean;
  },
): boolean {
  const cleanEmail = params.email ? params.email.trim().toLowerCase() : null;
  const cleanAccount = normalizeMt5AccountId(params.mt5AccountId);
  const isOwner = Boolean(params.isOwner);

  if (params.userId) {
    if (rec.userId === params.userId) return true;
    // Legacy unowned record migration only when user_id is null AND verified email matches
    if (!rec.userId && cleanEmail && rec.email.toLowerCase() === cleanEmail) return true;
    if (isOwner && !rec.userId && cleanAccount && rec.boundAccounts.includes(cleanAccount)) {
      return true;
    }
    return false;
  }

  if (isOwner) {
    return !rec.userId;
  }

  // Compatibility with app/accounts/page.tsx cookie-only owner desk lookup
  if (cleanEmail === 'coordinator@velarion.internal') {
    if (rec.userId) return false;
    if (rec.email.toLowerCase() === 'coordinator@velarion.internal') return true;
    if (cleanAccount && rec.boundAccounts.includes(cleanAccount)) return true;
    return false;
  }

  return false;
}

export async function getMemberEaLicenses(params: {
  userId?: string | null;
  email?: string | null;
  mt5AccountId?: string | null;
  isOwner?: boolean;
}): Promise<EaLicenseRecord[]> {
  const cleanEmail = params.email ? params.email.trim().toLowerCase() : null;
  const isOwner = Boolean(params.isOwner);

  if (!params.userId && !isOwner && cleanEmail !== 'coordinator@velarion.internal') {
    return [];
  }

  const supabase = getSupabaseServiceClient();
  if (supabase) {
    const collected: EaLicenseRecord[] = [];
    const seen = new Set<string>();
    const addRows = (rows: unknown) => {
      if (!Array.isArray(rows)) return;
      for (const raw of rows) {
        const rec = rowToRecord(raw as LicenseDbRow);
        if (!seen.has(rec.id) && recordMatchesOwnedMember(rec, params)) {
          seen.add(rec.id);
          collected.push(rec);
        }
      }
    };

    if (params.userId) {
      const { data: byUser, error: userErr } = await supabase
        .from('ea_licenses')
        .select('*')
        .eq('user_id', params.userId)
        .order('created_at', { ascending: false });
      if (!userErr) addRows(byUser);

      if (cleanEmail) {
        const { data: legacyRows, error: legacyErr } = await supabase
          .from('ea_licenses')
          .select('*')
          .is('user_id', null)
          .eq('email', cleanEmail)
          .order('created_at', { ascending: false });
        if (!legacyErr) addRows(legacyRows);
      }

      return collected;
    }

    // Owner cookie-only session (userId === null)
    const { data: ownerRows, error: ownerErr } = await supabase
      .from('ea_licenses')
      .select('*')
      .is('user_id', null)
      .order('created_at', { ascending: false });
    if (!ownerErr) addRows(ownerRows);
    return collected;
  }

  if (isSupabaseRequiredRuntime()) {
    throw new Error('EA license service credentials are not configured.');
  }

  const records = readLocalLicenses();
  return records.filter((rec) => recordMatchesOwnedMember(rec, params));
}

export async function verifyRuntimeEaLicense(input: {
  licenseKey: unknown;
  accountId: unknown;
  broker?: unknown;
  eaVersion?: unknown;
}): Promise<RuntimeVerificationResult> {
  const cleanKey = normalizeLicenseKey(input.licenseKey);
  const cleanAccount = normalizeMt5AccountId(input.accountId);
  if (!cleanKey || !cleanAccount) {
    return evaluateRuntimeLicenseCheck([], input).result;
  }

  return withLicenseMutex(`verify:${cleanKey}`, async () => {
    const supabase = getSupabaseServiceClient();
    if (supabase) {
      const maxAttempts = 5;
      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        const { data: row, error: fetchError } = await supabase
          .from('ea_licenses')
          .select('*')
          .eq('license_key', cleanKey)
          .maybeSingle();

        if (fetchError) {
          return {
            valid: false,
            httpStatus: 503,
            code: 'LICENSE_NOT_FOUND',
            message: 'Unable to reach license store. Please retry.',
            serverTime: new Date().toISOString(),
          };
        }

        if (!row) {
          return evaluateRuntimeLicenseCheck([], input).result;
        }

        const dbRow = row as LicenseDbRow;
        const record = rowToRecord(dbRow);
        const { result, mutatedRecord } = evaluateRuntimeLicenseCheck([record], input);

        if (!mutatedRecord) {
          return result;
        }

        const { data: updatedRows, error: casError } = await supabase
          .from('ea_licenses')
          .update(recordToRow(mutatedRecord))
          .eq('id', dbRow.id)
          .eq('updated_at', dbRow.updated_at)
          .select('id');

        if (casError) {
          return {
            valid: false,
            httpStatus: 503,
            code: 'LICENSE_INACTIVE',
            message: 'Unable to persist verification state. Please retry.',
            serverTime: new Date().toISOString(),
          };
        }

        if (Array.isArray(updatedRows) && updatedRows.length === 1) {
          return result;
        }
      }

      return {
        valid: false,
        httpStatus: 409,
        code: 'ACCOUNT_LIMIT_REACHED',
        message: 'Concurrent verification conflict. Please retry.',
        serverTime: new Date().toISOString(),
      };
    }

    if (isSupabaseRequiredRuntime()) {
      throw new Error('EA license service credentials are not configured.');
    }

    return withLicenseMutex('store', async () => {
      const records = readLocalLicenses();
      const { result, mutatedRecord } = evaluateRuntimeLicenseCheck(records, input);
      if (mutatedRecord) {
        const idx = records.findIndex(
          (item) => item.id === mutatedRecord.id || item.licenseKey === mutatedRecord.licenseKey,
        );
        if (idx >= 0) {
          records[idx] = mutatedRecord;
        } else {
          records.unshift(mutatedRecord);
        }
        writeLocalLicenses(records);
      }
      return result;
    });
  });
}

export async function getEaLicenseActivityStats(): Promise<{
  totalLicenses: number;
  activeLicenses: number;
  issuedToday: number;
  verifiedToday: number;
}> {
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const dayStartMs = startOfDay.getTime();

  let rows: Array<{
    status: string;
    createdAt: string;
    lastVerifiedAt: string | null;
  }> = [];

  const supabase = getSupabaseServiceClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('ea_licenses')
      .select('status, created_at, last_verified_at');
    if (!error && Array.isArray(data)) {
      rows = data.map((r) => ({
        status: String((r as { status?: string }).status || ''),
        createdAt: String((r as { created_at?: string }).created_at || ''),
        lastVerifiedAt: (r as { last_verified_at?: string | null }).last_verified_at ?? null,
      }));
    }
  } else if (!isSupabaseRequiredRuntime()) {
    rows = readLocalLicenses().map((r) => ({
      status: r.status,
      createdAt: r.createdAt,
      lastVerifiedAt: r.lastVerifiedAt ?? null,
    }));
  }

  let activeLicenses = 0;
  let issuedToday = 0;
  let verifiedToday = 0;

  for (const rec of rows) {
    if (rec.status === 'active') activeLicenses += 1;
    const createdMs = Date.parse(rec.createdAt);
    if (Number.isFinite(createdMs) && createdMs >= dayStartMs) issuedToday += 1;
    const verifiedMs = rec.lastVerifiedAt ? Date.parse(rec.lastVerifiedAt) : NaN;
    if (Number.isFinite(verifiedMs) && verifiedMs >= dayStartMs) verifiedToday += 1;
  }

  return {
    totalLicenses: rows.length,
    activeLicenses,
    issuedToday,
    verifiedToday,
  };
}

export interface EaLicenseIdentity {
  authenticated: boolean;
  userId: string | null;
  email: string | null;
  profileMt5Id: string | null;
  isApproved: boolean;
  isOwner: boolean;
}

export interface EaLicenseRouteDeps {
  resolveIdentity: () => Promise<EaLicenseIdentity>;
  getPartnerState: () => Promise<{ activeCode: string; activeLink: string }>;
  syncProfileMt5Account?: (
    userId: string,
    cleanAccountId: string,
  ) => Promise<{ conflict?: boolean; error?: string | null }>;
}

export async function handleEaLicenseGet(deps: EaLicenseRouteDeps): Promise<NextResponse> {
  const identity = await deps.resolveIdentity();
  if (!identity.authenticated || (!identity.isOwner && !identity.userId)) {
    return NextResponse.json(
      {
        success: false,
        code: 'UNAUTHORIZED',
        error: 'Authentication required to view member EA licenses.',
      },
      { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  const [licenses, partnerState] = await Promise.all([
    getMemberEaLicenses({
      userId: identity.userId,
      email: identity.email,
      mt5AccountId: identity.profileMt5Id,
      isOwner: identity.isOwner,
    }),
    deps.getPartnerState(),
  ]);

  return NextResponse.json(
    {
      success: true,
      licenses,
      activeLicense: licenses[0] ?? null,
      webRequestOrigin: getEaWebRequestWhitelistOrigin(),
      verifyEndpoint: getEaVerifyEndpointUrl(),
      partnerCode: partnerState.activeCode,
      partnerLink: partnerState.activeLink,
    },
    { headers: PRIVATE_NO_STORE_HEADERS },
  );
}

export async function handleEaLicensePost(
  req: Request,
  deps: EaLicenseRouteDeps,
): Promise<NextResponse> {
  try {
    const identity = await deps.resolveIdentity();
    if (!identity.authenticated) {
      return NextResponse.json(
        {
          success: false,
          code: 'UNAUTHORIZED',
          error: 'Authentication required to issue or update EA licenses.',
        },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    if (!identity.isOwner && (!identity.userId || !isValidEmail(identity.email))) {
      return NextResponse.json(
        {
          success: false,
          code: 'UNAUTHORIZED',
          error: 'Authenticated member account with verified email is required.',
        },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    if (
      (typeof body.masterPassword === 'string' && body.masterPassword.trim()) ||
      (typeof body.brokerPassword === 'string' && body.brokerPassword.trim()) ||
      (typeof body.password === 'string' && body.password.trim())
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Broker trading passwords are strictly prohibited. Velarion operates on non-custodial runtime license verification.',
        },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const rawAccountId = body.mt5AccountId ?? body.accountId;
    const cleanAccountId = normalizeMt5AccountId(rawAccountId);
    if (!cleanAccountId) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid 5 to 15 digit JustMarkets MT5 Account ID.' },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    // Non-owner members must always bind to their verified session email (ignore body.email).
    const submittedEmail = identity.isOwner
      ? String(identity.email || body.email || '').trim().toLowerCase()
      : String(identity.email).trim().toLowerCase();

    if (!isValidEmail(submittedEmail)) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid registered email address.' },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const hasConflict = await findAccountBindingConflict({
      mt5AccountId: cleanAccountId,
      userId: identity.userId,
      email: submittedEmail,
      isOwner: identity.isOwner,
    });
    if (hasConflict) {
      return NextResponse.json(
        {
          success: false,
          code: 'ACCOUNT_ALREADY_BOUND',
          error: 'This MT5 account ID is already linked to another Velarion account.',
        },
        { status: 409, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const telegramHandle = typeof body.telegram === 'string' ? body.telegram.trim() : '';
    const environment = body.environment === 'LIVE' ? 'LIVE' : 'DEMO';
    const server =
      typeof body.server === 'string' && body.server.trim()
        ? body.server.trim().slice(0, 64)
        : environment === 'LIVE'
        ? 'JustMarkets-Live'
        : 'JustMarkets-Demo3';

    if (identity.userId && deps.syncProfileMt5Account) {
      const syncResult = await deps.syncProfileMt5Account(identity.userId, cleanAccountId);
      if (syncResult.conflict) {
        return NextResponse.json(
          {
            success: false,
            code: 'ACCOUNT_ALREADY_LINKED',
            error: 'This MT5 account ID is already linked to another Velarion account.',
          },
          { status: 409, headers: PRIVATE_NO_STORE_HEADERS },
        );
      }
    }

    const partnerState = await deps.getPartnerState();

    const { record, created } = await createOrUpdateEaLicense({
      mt5AccountId: cleanAccountId,
      email: submittedEmail,
      telegramHandle: telegramHandle || null,
      partnerCode: partnerState.activeCode,
      userId: identity.userId,
      isOwner: identity.isOwner,
      tier: 'free_ib',
      broker: 'JustMarkets',
      autoActivate: identity.isApproved,
    });

    const response = NextResponse.json(
      {
        success: true,
        created,
        license: record,
        webRequestOrigin: getEaWebRequestWhitelistOrigin(),
        verifyEndpoint: getEaVerifyEndpointUrl(),
        server,
        environment,
        message:
          record.status === 'active'
            ? `Runtime license key active for MT5 #${cleanAccountId}. Add ${getEaWebRequestWhitelistOrigin()} to MetaTrader WebRequest whitelist.`
            : `MT5 #${cleanAccountId} recorded under partner code ${partnerState.activeCode}. Your runtime license key activates automatically once IB verification completes.`,
      },
      { headers: PRIVATE_NO_STORE_HEADERS },
    );

    const secureCookie = process.env.NODE_ENV === 'production';
    response.cookies.set('velarion_mt5_account', cleanAccountId, {
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
      sameSite: 'lax',
      httpOnly: true,
      secure: secureCookie,
    });
    response.cookies.set('velarion_account_env', environment, {
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
      sameSite: 'lax',
      httpOnly: true,
      secure: secureCookie,
    });

    return response;
  } catch (err) {
    if (err instanceof EaLicenseConflictError) {
      return NextResponse.json(
        { success: false, code: err.code, error: err.message },
        { status: 409, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }
    if (err instanceof EaLicenseAuthError) {
      return NextResponse.json(
        { success: false, code: err.code, error: err.message },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }
    const message = err instanceof Error ? err.message : 'Unable to process EA license request.';
    return NextResponse.json(
      { success: false, error: message },
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}

export interface AccountsLinkDeps {
  connected: boolean;
  getUser: () => Promise<{ id: string; email?: string | null } | null>;
  updateProfileMt5Account: (
    userId: string,
    cleanAccountId: string,
  ) => Promise<{
    data: { id: string; mt5_account_id: string | null } | null;
    error: { code?: string; message?: string } | null;
  }>;
}

export function isUniqueViolationError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === '23505') return true;
  const msg = String(error.message || '').toLowerCase();
  return msg.includes('duplicate key') || msg.includes('profiles_mt5_account_id_unique_idx');
}

export async function handleAccountsLinkPost(
  req: Request,
  deps: AccountsLinkDeps,
): Promise<NextResponse> {
  try {
    if (!deps.connected) {
      return NextResponse.json(
        { success: false, error: 'Account linking is not available in this release.' },
        { status: 503, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const user = await deps.getUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Authentication required to link an MT5 account.' },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const { accountId, server, environment, masterPassword, brokerPassword, password } = body;

    if (
      (typeof masterPassword === 'string' && masterPassword.trim()) ||
      (typeof brokerPassword === 'string' && brokerPassword.trim()) ||
      (typeof password === 'string' && password.trim())
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Broker trading passwords are strictly prohibited. Velarion operates strictly on non-custodial least-privilege principles.',
        },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    if (!accountId || !/^\d{5,12}$/.test(String(accountId).trim())) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid 5 to 12 digit JustMarkets MT5 account ID.' },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const cleanAccountId = String(accountId).trim();
    const isLive = environment === 'LIVE';

    const hasConflict = await findAccountBindingConflict({
      mt5AccountId: cleanAccountId,
      userId: user.id,
      email: user.email ?? null,
    });
    if (hasConflict) {
      return NextResponse.json(
        {
          success: false,
          code: 'ACCOUNT_ALREADY_LINKED',
          error: 'This MT5 account ID is already linked to another Velarion account.',
        },
        { status: 409, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { data: updatedProfile, error: updateError } = await deps.updateProfileMt5Account(
      user.id,
      cleanAccountId,
    );

    if (updateError) {
      if (isUniqueViolationError(updateError)) {
        return NextResponse.json(
          {
            success: false,
            code: 'ACCOUNT_ALREADY_LINKED',
            error: 'This MT5 account ID is already linked to another Velarion account.',
          },
          { status: 409, headers: PRIVATE_NO_STORE_HEADERS },
        );
      }
      return NextResponse.json(
        {
          success: false,
          error: 'Unable to save MT5 account ID to your profile. Please retry or contact support.',
        },
        { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    if (!updatedProfile) {
      return NextResponse.json(
        {
          success: false,
          error: 'Member profile record not found. Please sign out and sign in again or contact support.',
        },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const response = NextResponse.json(
      {
        success: true,
        status: 'PENDING_VERIFICATION',
        message: 'JustMarkets MT5 Account ID saved. Pending administrator partner attribution verification.',
        accountId: cleanAccountId,
        server,
        environment: isLive ? 'LIVE' : 'DEMO',
        isGraduated: false,
      },
      { headers: PRIVATE_NO_STORE_HEADERS },
    );

    const secureCookie = process.env.NODE_ENV === 'production';
    response.cookies.set('velarion_mt5_account', cleanAccountId, {
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
      sameSite: 'lax',
      httpOnly: true,
      secure: secureCookie,
    });

    response.cookies.set('velarion_account_env', isLive ? 'LIVE' : 'DEMO', {
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
      sameSite: 'lax',
      httpOnly: true,
      secure: secureCookie,
    });

    return response;
  } catch {
    return NextResponse.json(
      { success: false, error: 'Failed to link account' },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
