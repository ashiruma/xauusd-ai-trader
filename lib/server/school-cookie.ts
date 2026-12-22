import crypto from 'crypto';
import type { ReadonlyRequestCookies } from 'next/dist/server/web/spec-extension/adapters/request-cookies';
import { COURSE_LESSON_COUNT } from '@/lib/courseProgress';
import { ATTEMPTS_COOKIE_PREFIX, LOCKOUT_COOKIE_PREFIX } from '@/lib/school-lockout';

export const SCHOOL_PROGRESS_COOKIE = 'velarion_completed_lessons';

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

function getSchoolCookieSecret(): string | null {
  const configured = process.env.SCHOOL_COOKIE_SECRET;
  if (configured && configured.trim().length > 0) {
    return configured.trim();
  }
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production') {
    return null;
  }
  return EPHEMERAL_DEV_SECRET;
}

export function signSchoolPayload(payload: unknown): string {
  const secret = getSchoolCookieSecret();
  if (!secret) {
    throw new Error('SCHOOL_COOKIE_SECRET is not configured in production.');
  }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySchoolPayload<T>(raw?: string | null): T | null {
  if (!raw || typeof raw !== 'string') return null;
  const dotIdx = raw.indexOf('.');
  if (dotIdx <= 0) return null;
  const secret = getSchoolCookieSecret();
  if (!secret) return null;

  const encoded = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

export interface SignedProgressEnvelope {
  sub: string;
  lessons: number[];
  stateVersion?: number;
}

export interface SignedLockoutEnvelope {
  sub: string;
  lesson: number;
  lockedUntil: number | null;
  timeoutAt: number | null;
  stateVersion?: number;
}

export interface SignedAttemptsEnvelope {
  sub: string;
  lesson: number;
  fails: number;
  stateVersion?: number;
}

export interface LessonLockoutRecord {
  lockedUntil: number | null;
  timeoutAt: number | null;
}

export interface AuthoritativeSchoolState {
  completedLessons: number[];
  quizAttempts: Record<string, number>;
  lockouts: Record<string, LessonLockoutRecord>;
  stateVersion: number;
  source: 'database' | 'cookie' | 'admin';
}

export interface SchoolProgressDbClient {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from: (table: string) => any;
}

export function sanitizeCompletedLessons(lessons: unknown): number[] {
  if (!Array.isArray(lessons)) return [];
  return Array.from(
    new Set(
      lessons.filter(
        (n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= COURSE_LESSON_COUNT,
      ),
    ),
  ).sort((a, b) => a - b);
}

function sanitizeQuizAttempts(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const lessonNum = Number(k);
    if (Number.isInteger(lessonNum) && lessonNum >= 1 && lessonNum <= COURSE_LESSON_COUNT && typeof v === 'number' && Number.isFinite(v) && v > 0) {
      out[String(lessonNum)] = Math.floor(v);
    }
  }
  return out;
}

function sanitizeLockouts(raw: unknown): Record<string, LessonLockoutRecord> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, LessonLockoutRecord> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const lessonNum = Number(k);
    if (!Number.isInteger(lessonNum) || lessonNum < 1 || lessonNum > COURSE_LESSON_COUNT || !v || typeof v !== 'object') {
      continue;
    }
    const rec = v as Record<string, unknown>;
    const lockedUntil = typeof rec.lockedUntil === 'number' && Number.isFinite(rec.lockedUntil) ? rec.lockedUntil : null;
    const timeoutAt = typeof rec.timeoutAt === 'number' && Number.isFinite(rec.timeoutAt) ? rec.timeoutAt : null;
    if (lockedUntil !== null || timeoutAt !== null) {
      out[String(lessonNum)] = { lockedUntil, timeoutAt };
    }
  }
  return out;
}

export function isCookieStateStale(cookieStateVersion: unknown, authoritativeStateVersion: number): boolean {
  if (typeof cookieStateVersion !== 'number' || !Number.isFinite(cookieStateVersion)) {
    return true;
  }
  return Math.floor(cookieStateVersion) < Math.floor(authoritativeStateVersion);
}

export function readSignedCompletedLessons(
  cookieStore: ReadonlyRequestCookies,
  userKey: string | null,
  minStateVersion?: number,
): number[] {
  if (!userKey) return [];
  const raw = cookieStore.get(SCHOOL_PROGRESS_COOKIE)?.value;
  const verified = verifySchoolPayload<SignedProgressEnvelope>(raw);
  if (!verified || verified.sub !== userKey || !Array.isArray(verified.lessons)) {
    return [];
  }
  if (typeof minStateVersion === 'number' && isCookieStateStale(verified.stateVersion, minStateVersion)) {
    return [];
  }
  return sanitizeCompletedLessons(verified.lessons);
}

export function writeSignedCompletedLessons(
  cookieStore: ReadonlyRequestCookies,
  userKey: string,
  lessons: number[],
  stateVersion?: number,
): void {
  const clean = sanitizeCompletedLessons(lessons);
  const envelope: SignedProgressEnvelope =
    typeof stateVersion === 'number'
      ? { sub: userKey, lessons: clean, stateVersion }
      : { sub: userKey, lessons: clean };

  const token = signSchoolPayload(envelope);
  cookieStore.set({
    name: SCHOOL_PROGRESS_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 365,
    path: '/',
  });
}

export function readSignedLessonLockout(
  cookieStore: ReadonlyRequestCookies,
  userKey: string | null,
  lessonNum: number,
  minStateVersion?: number,
): { lockedUntil: number | null; timeoutAt: number | null } {
  if (!userKey) return { lockedUntil: null, timeoutAt: null };
  const raw = cookieStore.get(`${LOCKOUT_COOKIE_PREFIX}${lessonNum}`)?.value;
  const verified = verifySchoolPayload<SignedLockoutEnvelope>(raw);
  if (!verified || verified.sub !== userKey || verified.lesson !== lessonNum) {
    return { lockedUntil: null, timeoutAt: null };
  }
  if (typeof minStateVersion === 'number' && isCookieStateStale(verified.stateVersion, minStateVersion)) {
    return { lockedUntil: null, timeoutAt: null };
  }
  return {
    lockedUntil: typeof verified.lockedUntil === 'number' ? verified.lockedUntil : null,
    timeoutAt: typeof verified.timeoutAt === 'number' ? verified.timeoutAt : null,
  };
}

export function writeSignedLessonLockout(
  cookieStore: ReadonlyRequestCookies,
  userKey: string,
  lessonNum: number,
  lockedUntil: number | null,
  timeoutAt: number | null,
  stateVersion?: number,
): void {
  const envelope: SignedLockoutEnvelope =
    typeof stateVersion === 'number'
      ? { sub: userKey, lesson: lessonNum, lockedUntil, timeoutAt, stateVersion }
      : { sub: userKey, lesson: lessonNum, lockedUntil, timeoutAt };
  const token = signSchoolPayload(envelope);
  cookieStore.set({
    name: `${LOCKOUT_COOKIE_PREFIX}${lessonNum}`,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24,
    path: '/',
  });
}

export function readSignedLessonAttempts(
  cookieStore: ReadonlyRequestCookies,
  userKey: string | null,
  lessonNum: number,
  minStateVersion?: number,
): number {
  if (!userKey) return 0;
  const raw = cookieStore.get(`${ATTEMPTS_COOKIE_PREFIX}${lessonNum}`)?.value;
  const verified = verifySchoolPayload<SignedAttemptsEnvelope>(raw);
  if (!verified || verified.sub !== userKey || verified.lesson !== lessonNum) {
    return 0;
  }
  if (typeof minStateVersion === 'number' && isCookieStateStale(verified.stateVersion, minStateVersion)) {
    return 0;
  }
  return typeof verified.fails === 'number' && verified.fails > 0 ? Math.floor(verified.fails) : 0;
}

export function writeSignedLessonAttempts(
  cookieStore: ReadonlyRequestCookies,
  userKey: string,
  lessonNum: number,
  fails: number,
  stateVersion?: number,
): void {
  const envelope: SignedAttemptsEnvelope =
    typeof stateVersion === 'number'
      ? { sub: userKey, lesson: lessonNum, fails: Math.max(0, Math.floor(fails)), stateVersion }
      : { sub: userKey, lesson: lessonNum, fails: Math.max(0, Math.floor(fails)) };
  const token = signSchoolPayload(envelope);
  cookieStore.set({
    name: `${ATTEMPTS_COOKIE_PREFIX}${lessonNum}`,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24,
    path: '/',
  });
}

export async function loadAuthoritativeSchoolState(params: {
  cookieStore: ReadonlyRequestCookies;
  userKey: string | null;
  serviceClient: SchoolProgressDbClient | null;
  isProduction?: boolean;
  lessonNum?: number;
}): Promise<{ state: AuthoritativeSchoolState; unavailableInProduction: boolean }> {
  const { cookieStore, userKey, serviceClient, lessonNum } = params;
  const isProd = params.isProduction ?? process.env.VERCEL_ENV === 'production';

  if (!userKey) {
    return {
      state: {
        completedLessons: [],
        quizAttempts: {},
        lockouts: {},
        stateVersion: 1,
        source: 'cookie',
      },
      unavailableInProduction: false,
    };
  }

  // Non-UUID cookie-only admin/owner ('admin') never queries Postgres uuid columns.
  if (!isValidUuid(userKey)) {
    const completedLessons = readSignedCompletedLessons(cookieStore, userKey);
    const quizAttempts: Record<string, number> = {};
    const lockouts: Record<string, LessonLockoutRecord> = {};
    if (typeof lessonNum === 'number') {
      const fails = readSignedLessonAttempts(cookieStore, userKey, lessonNum);
      if (fails > 0) quizAttempts[String(lessonNum)] = fails;
      const lock = readSignedLessonLockout(cookieStore, userKey, lessonNum);
      if (lock.lockedUntil !== null || lock.timeoutAt !== null) {
        lockouts[String(lessonNum)] = lock;
      }
    }
    return {
      state: {
        completedLessons,
        quizAttempts,
        lockouts,
        stateVersion: 1,
        source: 'admin',
      },
      unavailableInProduction: false,
    };
  }

  if (serviceClient) {
    try {
      const { data, error } = await serviceClient
        .from('academy_progress')
        .select('completed_lessons, quiz_attempts, lockouts, state_version')
        .eq('user_id', userKey)
        .maybeSingle();

      if (!error) {
        if (!data) {
          return {
            state: {
              completedLessons: [],
              quizAttempts: {},
              lockouts: {},
              stateVersion: 1,
              source: 'database',
            },
            unavailableInProduction: false,
          };
        }
        const row = data as Record<string, unknown>;
        const stateVersion =
          typeof row.state_version === 'number' && Number.isFinite(row.state_version) && row.state_version >= 1
            ? Math.floor(row.state_version)
            : 1;
        return {
          state: {
            completedLessons: sanitizeCompletedLessons(row.completed_lessons),
            quizAttempts: sanitizeQuizAttempts(row.quiz_attempts),
            lockouts: sanitizeLockouts(row.lockouts),
            stateVersion,
            source: 'database',
          },
          unavailableInProduction: false,
        };
      }
    } catch {
      // Fall through to production fail-closed / dev cookie handling
    }

    if (isProd) {
      return {
        state: {
          completedLessons: [],
          quizAttempts: {},
          lockouts: {},
          stateVersion: 0,
          source: 'database',
        },
        unavailableInProduction: true,
      };
    }
  } else if (isProd) {
    return {
      state: {
        completedLessons: [],
        quizAttempts: {},
        lockouts: {},
        stateVersion: 0,
        source: 'database',
      },
      unavailableInProduction: true,
    };
  }

  // Local dev/test fallback when service-role persistence is unconfigured
  const completedLessons = readSignedCompletedLessons(cookieStore, userKey);
  const quizAttempts: Record<string, number> = {};
  const lockouts: Record<string, LessonLockoutRecord> = {};
  if (typeof lessonNum === 'number') {
    const fails = readSignedLessonAttempts(cookieStore, userKey, lessonNum);
    if (fails > 0) quizAttempts[String(lessonNum)] = fails;
    const lock = readSignedLessonLockout(cookieStore, userKey, lessonNum);
    if (lock.lockedUntil !== null || lock.timeoutAt !== null) {
      lockouts[String(lessonNum)] = lock;
    }
  }
  return {
    state: {
      completedLessons,
      quizAttempts,
      lockouts,
      stateVersion: 1,
      source: 'cookie',
    },
    unavailableInProduction: false,
  };
}

export async function saveAuthoritativeSchoolState(params: {
  cookieStore: ReadonlyRequestCookies;
  userKey: string;
  state: AuthoritativeSchoolState;
  serviceClient: SchoolProgressDbClient | null;
  isProduction?: boolean;
  lessonNum?: number;
}): Promise<AuthoritativeSchoolState> {
  const { cookieStore, userKey, state, serviceClient, lessonNum } = params;
  const isProd = params.isProduction ?? process.env.VERCEL_ENV === 'production';

  const cleanCompleted = sanitizeCompletedLessons(state.completedLessons);
  const cleanAttempts = sanitizeQuizAttempts(state.quizAttempts);
  const cleanLockouts = sanitizeLockouts(state.lockouts);
  const nextVersion = Math.max(1, Math.floor(state.stateVersion || 1)) + 1;

  if (isValidUuid(userKey)) {
    if (!serviceClient) {
      if (isProd) {
        throw new Error('Authoritative school progress store is unavailable in production.');
      }
    } else {
      const { error } = await serviceClient.from('academy_progress').upsert(
        {
          user_id: userKey,
          completed_lessons: cleanCompleted,
          quiz_attempts: cleanAttempts,
          lockouts: cleanLockouts,
          state_version: nextVersion,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );

      if (error && isProd) {
        throw new Error('Failed to persist authoritative school progress.');
      }
    }
  }

  // Synchronize signed cookies strictly as a transport view
  try {
    writeSignedCompletedLessons(cookieStore, userKey, cleanCompleted, nextVersion);
    if (typeof lessonNum === 'number') {
      const key = String(lessonNum);
      const fails = cleanAttempts[key] || 0;
      const lock = cleanLockouts[key];

      if (fails > 0) {
        writeSignedLessonAttempts(cookieStore, userKey, lessonNum, fails, nextVersion);
      } else {
        cookieStore.delete(`${ATTEMPTS_COOKIE_PREFIX}${lessonNum}`);
      }

      if (lock && (lock.lockedUntil !== null || lock.timeoutAt !== null)) {
        writeSignedLessonLockout(cookieStore, userKey, lessonNum, lock.lockedUntil, lock.timeoutAt, nextVersion);
      } else {
        cookieStore.delete(`${LOCKOUT_COOKIE_PREFIX}${lessonNum}`);
      }
    }
  } catch {
    // Ignore cookie mutation errors if secret is unset in non-cookie test contexts
  }

  return {
    completedLessons: cleanCompleted,
    quizAttempts: cleanAttempts,
    lockouts: cleanLockouts,
    stateVersion: nextVersion,
    source: isValidUuid(userKey) && serviceClient ? 'database' : state.source,
  };
}
