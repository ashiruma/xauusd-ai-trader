import 'server-only';
import crypto from 'crypto';
import type { ReadonlyRequestCookies } from 'next/dist/server/web/spec-extension/adapters/request-cookies';
import { COURSE_LESSON_COUNT } from '@/lib/courseProgress';
import { ATTEMPTS_COOKIE_PREFIX, LOCKOUT_COOKIE_PREFIX } from '@/lib/school-lockout';

export const SCHOOL_PROGRESS_COOKIE = 'velarion_completed_lessons';

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');

function getSchoolCookieSecret(): string | null {
  const configured =
    process.env.SCHOOL_COOKIE_SECRET ||
    process.env.ADMIN_MASTER_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.VELARION_INTERNAL_API_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (configured && configured.trim().length > 0) {
    return configured.trim();
  }
  if (process.env.NODE_ENV === 'production') {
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

interface SignedProgressEnvelope {
  sub: string;
  lessons: number[];
}

interface SignedLockoutEnvelope {
  sub: string;
  lesson: number;
  lockedUntil: number | null;
  timeoutAt: number | null;
}

interface SignedAttemptsEnvelope {
  sub: string;
  lesson: number;
  fails: number;
}

export function readSignedCompletedLessons(
  cookieStore: ReadonlyRequestCookies,
  userKey: string | null,
): number[] {
  if (!userKey) return [];
  const raw = cookieStore.get(SCHOOL_PROGRESS_COOKIE)?.value;
  const verified = verifySchoolPayload<SignedProgressEnvelope>(raw);
  if (!verified || verified.sub !== userKey || !Array.isArray(verified.lessons)) {
    return [];
  }
  return Array.from(
    new Set(
      verified.lessons.filter(
        (n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= COURSE_LESSON_COUNT,
      ),
    ),
  ).sort((a, b) => a - b);
}

export function writeSignedCompletedLessons(
  cookieStore: ReadonlyRequestCookies,
  userKey: string,
  lessons: number[],
): void {
  const clean = Array.from(
    new Set(
      lessons.filter(
        (n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= COURSE_LESSON_COUNT,
      ),
    ),
  ).sort((a, b) => a - b);

  const token = signSchoolPayload({ sub: userKey, lessons: clean } satisfies SignedProgressEnvelope);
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
): { lockedUntil: number | null; timeoutAt: number | null } {
  if (!userKey) return { lockedUntil: null, timeoutAt: null };
  const raw = cookieStore.get(`${LOCKOUT_COOKIE_PREFIX}${lessonNum}`)?.value;
  const verified = verifySchoolPayload<SignedLockoutEnvelope>(raw);
  if (!verified || verified.sub !== userKey || verified.lesson !== lessonNum) {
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
): void {
  const token = signSchoolPayload({
    sub: userKey,
    lesson: lessonNum,
    lockedUntil,
    timeoutAt,
  } satisfies SignedLockoutEnvelope);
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
): number {
  if (!userKey) return 0;
  const raw = cookieStore.get(`${ATTEMPTS_COOKIE_PREFIX}${lessonNum}`)?.value;
  const verified = verifySchoolPayload<SignedAttemptsEnvelope>(raw);
  if (!verified || verified.sub !== userKey || verified.lesson !== lessonNum) {
    return 0;
  }
  return typeof verified.fails === 'number' && verified.fails > 0 ? Math.floor(verified.fails) : 0;
}

export function writeSignedLessonAttempts(
  cookieStore: ReadonlyRequestCookies,
  userKey: string,
  lessonNum: number,
  fails: number,
): void {
  const token = signSchoolPayload({
    sub: userKey,
    lesson: lessonNum,
    fails: Math.max(0, Math.floor(fails)),
  } satisfies SignedAttemptsEnvelope);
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
