import 'server-only';
import fs from 'fs';
import path from 'path';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import {
  DEFAULT_PARTNER_SLOTS,
  PartnerRotationState,
  PartnerSlot,
  PartnerSlotStatus,
  buildJustMarketsPartnerLink,
  normalizePartnerSlot,
  resolvePartnerRotation,
} from '@/lib/partner';
import { getTradingApiBase, getTradingApiHeaders } from '@/lib/tradingApi';

const PARTNER_STORE_FILE = process.env.VERCEL
  ? path.join('/tmp', 'partner_codes.json')
  : path.join(process.cwd(), 'data', 'partner_codes.json');

const PARTNER_CODE_REGEX = /^[a-zA-Z0-9_-]{4,32}$/;

function validatePartnerCode(rawCode: string): string {
  const clean = rawCode.trim();
  if (!PARTNER_CODE_REGEX.test(clean)) {
    throw new Error('Partner code must be 4-32 alphanumeric characters, hyphens, or underscores.');
  }
  return clean;
}

function validatePartnerLink(rawLink: string | undefined, code: string): string {
  const candidate = (rawLink || '').trim() || buildJustMarketsPartnerLink(code);
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Partner referral link must be a valid URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Partner referral link must use HTTPS.');
  }
  const host = parsed.hostname.toLowerCase();
  const allowedHost =
    host === 'one.justmarkets.link' ||
    host === 'justmarkets.link' ||
    host.endsWith('.justmarkets.link') ||
    host === 'justmarkets.com' ||
    host.endsWith('.justmarkets.com');
  if (!allowedHost) {
    throw new Error('Partner referral link must point to a valid JustMarkets domain.');
  }
  return candidate;
}

async function getSupabaseAdminOrServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && serviceKey) {
    return createSupabaseClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  try {
    return await createServerSupabase();
  } catch {
    return null;
  }
}

interface PartnerDbRow {
  code: string;
  link: string;
  label?: string;
  priority: number;
  max_members: number;
  verified_count: number;
  status: PartnerSlotStatus;
  updated_at?: string;
}

function rowToSlot(row: PartnerDbRow, idx: number): PartnerSlot {
  return normalizePartnerSlot(
    {
      code: row.code,
      link: row.link,
      label: row.label,
      priority: row.priority,
      maxMembers: row.max_members,
      verifiedCount: row.verified_count,
      status: row.status,
      updatedAt: row.updated_at,
    },
    idx,
  );
}

function slotToRow(slot: PartnerSlot): PartnerDbRow {
  return {
    code: slot.code,
    link: slot.link,
    label: slot.label,
    priority: slot.priority,
    max_members: slot.maxMembers,
    verified_count: slot.verifiedCount,
    status: slot.status,
    updated_at: slot.updatedAt || new Date().toISOString(),
  };
}

function readLocalSlots(): PartnerSlot[] | null {
  try {
    if (!fs.existsSync(PARTNER_STORE_FILE)) return null;
    const raw = fs.readFileSync(PARTNER_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((s, i) => normalizePartnerSlot(s, i));
    }
  } catch {
    // ignore corrupt local file
  }
  return null;
}

function writeLocalSlots(slots: PartnerSlot[]): void {
  try {
    const dir = path.dirname(PARTNER_STORE_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(PARTNER_STORE_FILE, JSON.stringify(slots, null, 2), 'utf8');
  } catch {
    // non-fatal on read-only environments
  }
}

async function loadSlots(): Promise<{ slots: PartnerSlot[]; source: 'supabase' | 'local' | 'default' }> {
  try {
    const supabase = await getSupabaseAdminOrServer();
    if (supabase) {
      const { data, error } = await supabase
        .from('partner_codes')
        .select('code, link, label, priority, max_members, verified_count, status, updated_at')
        .order('priority', { ascending: true });

      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped = data.map((row, idx) => rowToSlot(row as PartnerDbRow, idx));
        writeLocalSlots(mapped);
        return { slots: mapped, source: 'supabase' };
      }
    }
  } catch {
    // fall through to local store
  }

  const local = readLocalSlots();
  if (local && local.length > 0) {
    return { slots: local, source: 'local' };
  }

  const defaults = DEFAULT_PARTNER_SLOTS.map((s, idx) =>
    normalizePartnerSlot({ ...s, updatedAt: new Date().toISOString() }, idx),
  );
  return { slots: defaults, source: 'default' };
}

async function persistSlots(slots: PartnerSlot[]): Promise<'supabase' | 'local'> {
  const nowIso = new Date().toISOString();
  const normalized = slots
    .map((s, idx) => normalizePartnerSlot({ ...s, priority: idx + 1, updatedAt: nowIso }, idx));

  const resolved = resolvePartnerRotation(normalized, 'local', nowIso);
  writeLocalSlots(resolved.slots);

  let persistedSource: 'supabase' | 'local' = 'local';
  try {
    const supabase = await getSupabaseAdminOrServer();
    if (supabase) {
      const rows = resolved.slots.map(slotToRow);
      const { error } = await supabase.from('partner_codes').upsert(rows, { onConflict: 'code' });
      if (!error) {
        // Delete removed codes if any
        const activeCodes = resolved.slots.map((s) => s.code);
        const { data: existingRows } = await supabase.from('partner_codes').select('code');
        if (Array.isArray(existingRows)) {
          const toDelete = existingRows
            .map((r: { code: string }) => r.code)
            .filter((c: string) => !activeCodes.includes(c));
          if (toDelete.length > 0) {
            await supabase.from('partner_codes').delete().in('code', toDelete);
          }
        }
        persistedSource = 'supabase';
      }
    }
  } catch {
    // local store already written
  }

  await syncPartnerStateToVps(resolved);
  return persistedSource;
}

async function syncPartnerStateToVps(state: PartnerRotationState): Promise<void> {
  try {
    const apiBase = getTradingApiBase();
    if (!apiBase) return;
    const primary = state.activeSlot;
    const secondary = state.nextSlot ?? state.slots.find((s) => s.code !== primary.code) ?? primary;
    await fetch(`${apiBase}/api/partner/config`, {
      method: 'POST',
      headers: {
        ...getTradingApiHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        primary_code: primary.code,
        primary_link: primary.link,
        primary_limit: primary.maxMembers,
        secondary_code: secondary.code,
        secondary_link: secondary.link,
      }),
      signal: AbortSignal.timeout(2500),
    });
  } catch {
    // Best-effort sync; VPS may be offline during web-only management
  }
}

export async function getPartnerRotationState(): Promise<PartnerRotationState> {
  const { slots, source } = await loadSlots();
  return resolvePartnerRotation(slots, source);
}

export async function addPartnerSlot(input: {
  code: string;
  link?: string;
  label?: string;
  maxMembers?: number;
}): Promise<PartnerRotationState> {
  const cleanCode = validatePartnerCode(input.code);
  const cleanLink = validatePartnerLink(input.link, cleanCode);
  const maxMembers = Math.max(1, Math.min(1000, Math.floor(Number(input.maxMembers ?? 10) || 10)));
  const cleanLabel = String(input.label || '').trim().slice(0, 80);

  const { slots } = await loadSlots();
  if (slots.some((s) => s.code.toLowerCase() === cleanCode.toLowerCase())) {
    throw new Error(`Partner code "${cleanCode}" already exists in the rotation queue.`);
  }

  const nextPriority = slots.length + 1;
  const newSlot = normalizePartnerSlot(
    {
      code: cleanCode,
      link: cleanLink,
      label: cleanLabel || `Partner Slot ${String(nextPriority).padStart(2, '0')}`,
      priority: nextPriority,
      maxMembers,
      verifiedCount: 0,
      status: 'queued',
    },
    slots.length,
  );

  const updated = [...slots, newSlot];
  const source = await persistSlots(updated);
  return resolvePartnerRotation(updated, source);
}

export async function updatePartnerSlot(
  rawCode: string,
  patch: {
    label?: string;
    link?: string;
    maxMembers?: number;
    verifiedCount?: number;
    status?: PartnerSlotStatus;
    priority?: number;
  },
): Promise<PartnerRotationState> {
  const cleanCode = validatePartnerCode(rawCode);
  const { slots } = await loadSlots();
  const idx = slots.findIndex((s) => s.code.toLowerCase() === cleanCode.toLowerCase());
  if (idx === -1) {
    throw new Error(`Partner code "${cleanCode}" was not found.`);
  }

  const existing = slots[idx];
  const nextLink = patch.link !== undefined ? validatePartnerLink(patch.link, existing.code) : existing.link;
  const nextMax =
    patch.maxMembers !== undefined
      ? Math.max(1, Math.min(1000, Math.floor(Number(patch.maxMembers) || existing.maxMembers)))
      : existing.maxMembers;
  const nextCount =
    patch.verifiedCount !== undefined
      ? Math.max(0, Math.floor(Number(patch.verifiedCount)))
      : existing.verifiedCount;
  const nextLabel =
    patch.label !== undefined ? String(patch.label).trim().slice(0, 80) || existing.label : existing.label;

  let nextStatus: PartnerSlotStatus = existing.status;
  if (patch.status === 'paused') {
    nextStatus = 'paused';
  } else if (patch.status) {
    nextStatus = nextCount >= nextMax ? 'full' : 'queued';
  } else if (existing.status !== 'paused') {
    nextStatus = nextCount >= nextMax ? 'full' : 'queued';
  }

  const nextSlots = [...slots];
  nextSlots[idx] = normalizePartnerSlot(
    {
      ...existing,
      label: nextLabel,
      link: nextLink,
      maxMembers: nextMax,
      verifiedCount: nextCount,
      status: nextStatus,
      priority: patch.priority !== undefined ? patch.priority : existing.priority,
    },
    idx,
  );

  nextSlots.sort((a, b) => a.priority - b.priority);
  const source = await persistSlots(nextSlots);
  return resolvePartnerRotation(nextSlots, source);
}

export async function promotePartnerSlot(rawCode: string): Promise<PartnerRotationState> {
  const cleanCode = validatePartnerCode(rawCode);
  const { slots } = await loadSlots();
  const target = slots.find((s) => s.code.toLowerCase() === cleanCode.toLowerCase());
  if (!target) {
    throw new Error(`Partner code "${cleanCode}" was not found.`);
  }

  const others = slots.filter((s) => s.code.toLowerCase() !== cleanCode.toLowerCase());
  const promoted: PartnerSlot = normalizePartnerSlot(
    {
      ...target,
      priority: 1,
      status: target.verifiedCount >= target.maxMembers ? 'full' : 'active',
    },
    0,
  );
  const reordered = [
    promoted,
    ...others.map((s, i) =>
      normalizePartnerSlot({ ...s, priority: i + 2, status: s.status === 'paused' ? 'paused' : 'queued' }, i + 1),
    ),
  ];

  const source = await persistSlots(reordered);
  return resolvePartnerRotation(reordered, source);
}

export async function incrementPartnerSlotCount(rawCode: string, delta: number = 1): Promise<PartnerRotationState> {
  const cleanCode = validatePartnerCode(rawCode);
  const { slots } = await loadSlots();
  const target = slots.find((s) => s.code.toLowerCase() === cleanCode.toLowerCase());
  if (!target) {
    throw new Error(`Partner code "${cleanCode}" was not found.`);
  }
  const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 1;
  const nextCount = Math.max(0, target.verifiedCount + safeDelta);
  return updatePartnerSlot(cleanCode, { verifiedCount: nextCount });
}

export async function deletePartnerSlot(rawCode: string): Promise<PartnerRotationState> {
  const cleanCode = validatePartnerCode(rawCode);
  const { slots } = await loadSlots();
  if (slots.length <= 1) {
    throw new Error('At least one partner code must remain in the rotation queue.');
  }
  const remaining = slots.filter((s) => s.code.toLowerCase() !== cleanCode.toLowerCase());
  if (remaining.length === slots.length) {
    throw new Error(`Partner code "${cleanCode}" was not found.`);
  }
  const source = await persistSlots(remaining);
  return resolvePartnerRotation(remaining, source);
}
