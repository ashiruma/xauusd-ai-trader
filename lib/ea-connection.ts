export type EaLicenseTier = 'free_ib' | 'multi_5' | 'unlimited' | 'white_label' | 'source';

export type EaLicenseStatus =
  | 'pending_verification'
  | 'active'
  | 'suspended'
  | 'revoked'
  | 'expired';

export interface EaLicenseRecord {
  id: string;
  licenseKey: string;
  userId?: string | null;
  email: string;
  telegramHandle?: string | null;
  tier: EaLicenseTier;
  status: EaLicenseStatus;
  broker: string;
  partnerCode?: string | null;
  maxAccounts: number;
  boundAccounts: string[];
  lastVerifiedAt?: string | null;
  lastVerifiedAccount?: string | null;
  lastVerifiedVersion?: string | null;
  verificationCount: number;
  expiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConnectionModeDefinition {
  id: 'cloud_managed' | 'local_ea';
  eyebrow: string;
  badge?: string;
  title: string;
  priceDisplay: string;
  subtitle: string;
  ctaLabel: string;
  ctaTarget: 'free_flow' | 'downloads';
  accent: 'emerald' | 'gold';
  steps?: string[];
  features?: string[];
  calloutText: string;
  calloutTone: 'emerald' | 'gold';
}

export interface EaDownloadArtifact {
  id: string;
  title: string;
  subtitle: string;
  filename: string;
  platform: 'MT5' | 'MT4' | 'PRESET';
  version: string;
  badge: string;
  available: boolean;
  runtimeKeyRequired: boolean;
  description: string;
}

export const DEFAULT_WEBREQUEST_ORIGIN =
  typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SITE_URL
    ? process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '')
    : 'https://www.velarion.co.ke';

export function getEaWebRequestWhitelistOrigin(): string {
  const configured =
    typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_EA_VERIFY_ORIGIN
      ? process.env.NEXT_PUBLIC_EA_VERIFY_ORIGIN
      : DEFAULT_WEBREQUEST_ORIGIN;
  try {
    const parsed = new URL(configured);
    return parsed.origin;
  } catch {
    return 'https://www.velarion.co.ke';
  }
}

export function getEaVerifyEndpointUrl(): string {
  return `${getEaWebRequestWhitelistOrigin()}/api/ea/verify`;
}

export const EA_CONNECTION_MODES: ConnectionModeDefinition[] = [
  {
    id: 'cloud_managed',
    eyebrow: 'RECOMMENDED · ZERO DOWNLOAD',
    badge: 'SYSTEM-MANAGED',
    title: 'Free Managed Connection',
    priceDisplay: 'FREE',
    subtitle: 'Via JustMarkets IB registration · Let Velarion decide for you',
    ctaLabel: 'Start Free Connection',
    ctaTarget: 'free_flow',
    accent: 'emerald',
    steps: [
      'Register using our official JustMarkets partner link',
      'Complete identity verification (KYC) inside JustMarkets',
      'Open an MT5 Standard Cent ($10+) or Standard account',
      'Submit your MT5 Account ID + email to activate access',
    ],
    calloutText:
      '100% Free through our JustMarkets IB partnership. Zero subscription fees, no EA download required, and no VPS setup needed.',
    calloutTone: 'emerald',
  },
  {
    id: 'local_ea',
    eyebrow: 'OPTIONAL · SELF-HOSTED MT5',
    badge: 'DIRECT DOWNLOAD',
    title: 'Downloadable MT5 EA',
    priceDisplay: 'FREE',
    subtitle: 'Optional compiled .ex5 build for traders running their own MT5',
    ctaLabel: 'Download Free EA (.ex5)',
    ctaTarget: 'downloads',
    accent: 'gold',
    features: [
      'Direct compiled MetaTrader 5 binary (Velarion_Gold_M1_v1_00.ex5)',
      'Pre-calibrated Standard Cent ($10-$500) & Standard .set presets',
      'Online runtime license key check via MT5 WebRequest',
      'Fixed-lot sizing, spread ceiling filter & 3% daily loss lock',
      'Non-custodial: zero broker master passwords ever requested',
    ],
    calloutText:
      'Downloading is completely optional. Most members use the Free Managed Connection above so the system handles execution decisions automatically.',
    calloutTone: 'gold',
  },
];

export const EA_DOWNLOAD_ARTIFACTS: EaDownloadArtifact[] = [
  {
    id: 'velarion-gold-m1',
    title: 'Velarion Gold M1 EA',
    subtitle: 'MetaTrader 5 · XAUUSD M1 Execution Engine',
    filename: 'Velarion_Gold_M1_v1_00.ex5',
    platform: 'MT5',
    version: 'v1.00',
    badge: 'FREE DOWNLOAD',
    available: true,
    runtimeKeyRequired: false,
    description:
      'Compiled MT5 Expert Advisor with fixed-lot discipline, spread ceiling filter, 3% daily loss lock, and trailing profit protection.',
  },
  {
    id: 'velarion-mt4-bridge',
    title: 'MetaTrader 4 Edition',
    subtitle: 'MetaTrader 4 · XAUUSD Compiled Build',
    filename: 'Velarion_Gold_v1_00.ex4',
    platform: 'MT4',
    version: 'Planned',
    badge: 'COMING SOON',
    available: false,
    runtimeKeyRequired: false,
    description:
      'MT4 build planned after MT5 M1 validation lock. Use MetaTrader 5 or the zero-download Managed Connection today.',
  },
];

export const EA_PRESET_ARTIFACTS: EaDownloadArtifact[] = [
  {
    id: 'velarion-xauusd-cent-preset',
    title: 'Cent Account Conservative (.set)',
    subtitle: '0.01 fixed lot · 2.0% daily loss cap · 0.35 max spread',
    filename: 'Velarion_XAUUSD_Cent_Conservative.set',
    platform: 'PRESET',
    version: 'v1.00',
    badge: 'RECOMMENDED ($10-$500)',
    available: true,
    runtimeKeyRequired: false,
    description: 'Calibrated for JustMarkets Standard Cent accounts and demo validation.',
  },
  {
    id: 'velarion-xauusd-standard-preset',
    title: 'Standard Desk Preset (.set)',
    subtitle: '0.05 fixed lot · 3.0% daily loss cap · 0.35 max spread',
    filename: 'Velarion_XAUUSD_Standard_005.set',
    platform: 'PRESET',
    version: 'v1.00',
    badge: 'STANDARD ($1,000+)',
    available: true,
    runtimeKeyRequired: false,
    description: 'Matches baseline GoldM1VisualRebuild parameters for standard XAUUSD accounts.',
  },
];

export const FREE_ACCESS_STEPS = [
  {
    num: '01',
    shortLabel: 'Register via Partner Link',
    title: 'Register via Partner Link',
    description: 'Open a new JustMarkets profile through our active official IB referral link.',
  },
  {
    num: '02',
    shortLabel: 'Complete Verification (KYC)',
    title: 'Complete Verification (KYC)',
    description: 'Finish standard identity verification inside your JustMarkets client area.',
  },
  {
    num: '03',
    shortLabel: 'Open MT5 Trading Account',
    title: 'Open MT5 Trading Account',
    description: 'Create an MT5 Standard Cent (recommended for $10+) or Standard account.',
  },
  {
    num: '04',
    shortLabel: 'Submit ID & Activate Access',
    title: 'Submit ID & Activate Access',
    description: 'Enter your MT5 Account ID and registered email to activate free Velarion access.',
  },
] as const;

export function buildJustMarketsIbTransferTemplate(partnerCode: string): {
  to: string;
  subject: string;
  body: string;
} {
  const cleanCode = partnerCode.trim() || 'tohstb0d83';
  return {
    to: 'support@justmarkets.com',
    subject: 'Partner / IB Transfer Request - [Your Full Name]',
    body: [
      'Dear JustMarkets Support Team,',
      '',
      `Please assist in transferring my existing JustMarkets profile under Partner / IB Code: ${cleanCode}.`,
      '',
      'My registered email: [Your Registered Email]',
      'My MT5 Account ID: [Your MT5 Account Number]',
      '',
      'Thank you.',
    ].join('\n'),
  };
}

export function normalizeMt5AccountId(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const cleaned = String(value).trim().replace(/^#/, '').replace(/\s+/g, '');
  return /^\d{5,15}$/.test(cleaned) ? cleaned : null;
}

export function normalizeLicenseKey(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().toUpperCase();
  return /^VLR-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cleaned) ? cleaned : null;
}

export function isValidEmail(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length >= 5 && trimmed.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function normalizeTelegramHandle(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const cleaned = trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
  return /^@[a-zA-Z0-9_]{3,32}$/.test(cleaned) ? cleaned : null;
}

export function tierMaxAccounts(tier: EaLicenseTier): number {
  switch (tier) {
    case 'free_ib':
      return 1;
    case 'multi_5':
      return 5;
    case 'unlimited':
    case 'white_label':
    case 'source':
      return 9999;
    default:
      return 1;
  }
}

export function getTierLabel(tier: EaLicenseTier): string {
  switch (tier) {
    case 'free_ib':
      return 'Free Access (JustMarkets IB)';
    default:
      return 'Velarion Free Access';
  }
}

export function getLicenseStatusDisplay(status: EaLicenseStatus): {
  label: string;
  tone: 'active' | 'pending' | 'danger';
  description: string;
} {
  switch (status) {
    case 'active':
      return {
        label: 'ACTIVE',
        tone: 'active',
        description: 'Your free JustMarkets IB access and runtime license key are active.',
      };
    case 'pending_verification':
      return {
        label: 'PENDING IB VERIFICATION',
        tone: 'pending',
        description: 'MT5 account submitted. Access activates once JustMarkets partner attribution is confirmed.',
      };
    case 'suspended':
      return {
        label: 'SUSPENDED',
        tone: 'danger',
        description: 'Connection verification is paused. Contact the Velarion coordinator desk.',
      };
    case 'revoked':
      return {
        label: 'REVOKED',
        tone: 'danger',
        description: 'This runtime key has been revoked and cannot authorize terminal execution.',
      };
    case 'expired':
      return {
        label: 'EXPIRED',
        tone: 'danger',
        description: 'This runtime key has expired. Re-verify your account to continue.',
      };
  }
}
