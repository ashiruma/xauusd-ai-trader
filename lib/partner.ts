export interface PartnerConfig {
  primaryCode: string;
  primaryLink: string;
  primaryLimit: number;
  secondaryCode: string;
  secondaryLink: string;
  primaryCount: number;
  secondaryCount: number;
  isDripActive: boolean;
  activeCode: string;
  activeLink: string;
}

export type PartnerSlotStatus = 'active' | 'queued' | 'full' | 'paused';

export interface PartnerSlot {
  code: string;
  link: string;
  label: string;
  priority: number;
  maxMembers: number;
  verifiedCount: number;
  status: PartnerSlotStatus;
  updatedAt?: string;
}

export interface PartnerRotationState {
  activeCode: string;
  activeLink: string;
  activeSlot: PartnerSlot;
  nextSlot: PartnerSlot | null;
  slots: PartnerSlot[];
  validCodes: string[];
  allCapped: boolean;
  primaryCode: string;
  primaryLink: string;
  primaryLimit: number;
  primaryCount: number;
  secondaryCode: string;
  secondaryLink: string;
  secondaryCount: number;
  isDripActive: boolean;
  source: 'supabase' | 'local' | 'default';
  updatedAt: string;
}

export const DEFAULT_PARTNER_CONFIG: PartnerConfig = {
  primaryCode: 'tohstb0d83',
  primaryLink: 'https://one.justmarkets.link/a/tohstb0d83',
  primaryLimit: 10,
  secondaryCode: 'p4cui0wkfz',
  secondaryLink: 'https://one.justmarkets.link/a/p4cui0wkfz',
  primaryCount: 0,
  secondaryCount: 0,
  isDripActive: false,
  activeCode: 'tohstb0d83',
  activeLink: 'https://one.justmarkets.link/a/tohstb0d83',
};

export const DEFAULT_PARTNER_SLOTS: PartnerSlot[] = [
  {
    code: DEFAULT_PARTNER_CONFIG.primaryCode,
    link: DEFAULT_PARTNER_CONFIG.primaryLink,
    label: 'Primary Partner Slot 01',
    priority: 1,
    maxMembers: DEFAULT_PARTNER_CONFIG.primaryLimit,
    verifiedCount: 0,
    status: 'active',
  },
  {
    code: DEFAULT_PARTNER_CONFIG.secondaryCode,
    link: DEFAULT_PARTNER_CONFIG.secondaryLink,
    label: 'Spillover Partner Slot 02',
    priority: 2,
    maxMembers: 10,
    verifiedCount: 0,
    status: 'queued',
  },
];

export function buildJustMarketsPartnerLink(code: string): string {
  const clean = code.trim();
  return `https://one.justmarkets.link/a/${clean}`;
}

export function normalizePartnerSlot(raw: Partial<PartnerSlot>, index: number): PartnerSlot {
  const code = String(raw.code || '').trim();
  const link = String(raw.link || '').trim() || buildJustMarketsPartnerLink(code);
  const maxMembers = Math.max(1, Math.min(1000, Number.isFinite(Number(raw.maxMembers)) ? Math.floor(Number(raw.maxMembers)) : 10));
  const verifiedCount = Math.max(0, Number.isFinite(Number(raw.verifiedCount)) ? Math.floor(Number(raw.verifiedCount)) : 0);
  const priority = Number.isFinite(Number(raw.priority)) ? Math.max(1, Math.floor(Number(raw.priority))) : index + 1;
  const rawStatus = raw.status;
  const status: PartnerSlotStatus =
    rawStatus === 'paused'
      ? 'paused'
      : verifiedCount >= maxMembers
      ? 'full'
      : rawStatus === 'active'
      ? 'active'
      : 'queued';

  return {
    code,
    link,
    label: String(raw.label || '').trim() || `Partner Slot ${String(priority).padStart(2, '0')}`,
    priority,
    maxMembers,
    verifiedCount,
    status,
    updatedAt: raw.updatedAt,
  };
}

/**
 * Resolves the ordered partner code queue into an active referral target.
 * Automatically promotes the first non-paused slot below its member cap (default 10),
 * while retaining every configured and historical code in `validCodes`.
 */
export function resolvePartnerRotation(
  rawSlots: Partial<PartnerSlot>[],
  source: 'supabase' | 'local' | 'default' = 'default',
  updatedAt?: string,
): PartnerRotationState {
  const baseList = rawSlots.length > 0 ? rawSlots : DEFAULT_PARTNER_SLOTS;
  const sorted = baseList
    .map((s, idx) => normalizePartnerSlot(s, idx))
    .filter((s) => s.code.length > 0)
    .sort((a, b) => a.priority - b.priority || a.code.localeCompare(b.code));

  const slotsSource = sorted.length > 0 ? sorted : DEFAULT_PARTNER_SLOTS.map((s, i) => normalizePartnerSlot(s, i));

  // Find first non-paused slot with verifiedCount < maxMembers
  const activeIdx = slotsSource.findIndex((s) => s.status !== 'paused' && s.verifiedCount < s.maxMembers);
  const nonPausedIndices = slotsSource
    .map((s, idx) => (s.status !== 'paused' ? idx : -1))
    .filter((idx) => idx >= 0);

  const allCapped = activeIdx === -1;
  const effectiveActiveIdx =
    activeIdx >= 0
      ? activeIdx
      : nonPausedIndices.length > 0
      ? nonPausedIndices[nonPausedIndices.length - 1]
      : 0;

  const computedSlots: PartnerSlot[] = slotsSource.map((slot, idx) => {
    if (slot.status === 'paused') {
      return { ...slot, status: 'paused' };
    }
    if (idx === effectiveActiveIdx) {
      return { ...slot, status: slot.verifiedCount >= slot.maxMembers ? 'full' : 'active' };
    }
    if (slot.verifiedCount >= slot.maxMembers) {
      return { ...slot, status: 'full' };
    }
    return { ...slot, status: 'queued' };
  });

  const activeSlot = computedSlots[effectiveActiveIdx] ?? computedSlots[0];
  const nextSlot =
    computedSlots.find(
      (s, idx) => idx !== effectiveActiveIdx && s.status !== 'paused' && s.verifiedCount < s.maxMembers,
    ) ?? null;

  const validCodeSet = new Set<string>([
    DEFAULT_PARTNER_CONFIG.primaryCode.toLowerCase(),
    DEFAULT_PARTNER_CONFIG.secondaryCode.toLowerCase(),
  ]);
  for (const s of computedSlots) {
    validCodeSet.add(s.code.toLowerCase());
  }

  const headSlot = computedSlots[0];
  const secondSlot = nextSlot ?? computedSlots[1] ?? headSlot;
  const isDripActive = activeSlot.code !== headSlot.code;

  return {
    activeCode: activeSlot.code,
    activeLink: activeSlot.link,
    activeSlot,
    nextSlot,
    slots: computedSlots,
    validCodes: Array.from(validCodeSet),
    allCapped,
    primaryCode: headSlot.code,
    primaryLink: headSlot.link,
    primaryLimit: headSlot.maxMembers,
    primaryCount: headSlot.verifiedCount,
    secondaryCode: secondSlot.code,
    secondaryLink: secondSlot.link,
    secondaryCount: secondSlot.verifiedCount,
    isDripActive,
    source,
    updatedAt: updatedAt || activeSlot.updatedAt || new Date().toISOString(),
  };
}

export function isValidPartnerCode(code?: string | null, validCodes?: string[]): boolean {
  if (!code) return false;
  const clean = code.trim().toLowerCase();
  if (clean === 'admin') return true;
  if (Array.isArray(validCodes) && validCodes.length > 0) {
    return validCodes.some((item) => item.trim().toLowerCase() === clean);
  }
  return (
    clean === DEFAULT_PARTNER_CONFIG.primaryCode.toLowerCase() ||
    clean === DEFAULT_PARTNER_CONFIG.secondaryCode.toLowerCase()
  );
}

export function getActivePartnerLink(primaryCount: number = 0, limit: number = 10): { code: string; link: string } {
  if (primaryCount >= limit) {
    return {
      code: DEFAULT_PARTNER_CONFIG.secondaryCode,
      link: DEFAULT_PARTNER_CONFIG.secondaryLink,
    };
  }
  return {
    code: DEFAULT_PARTNER_CONFIG.primaryCode,
    link: DEFAULT_PARTNER_CONFIG.primaryLink,
  };
}
