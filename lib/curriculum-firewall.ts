// lib/curriculum-firewall.ts
import { COURSE_LESSON_COUNT } from './courseProgress';

/**
 * Server-authoritative Educational Access and Sequential Progression Policy.
 * Enforces curriculum checkpoints:
 * - Gate 1: Account Required — Students must create a free account to enjoy the free education.
 * - Checkpoint 1 (Lessons 3-5): Requires linking JustMarkets MT5 account.
 * - Checkpoint 2 (Lessons 6-48): Students must fund their accounts to finish school.
 * Strictly adheres to Universal System Rules: Zero emojis, Data Leak Prevention.
 */

export interface FirewallCheckParams {
  lessonNum: number;
  completedLessons: number[];
  isAuthenticated?: boolean;
  isLinked?: boolean;
  isFunded?: boolean;
  isAdmin?: boolean;
  activePartnerCode?: string;
}

export type FirewallGateReason =
  | 'none'
  | 'account_required'
  | 'sequence_locked'
  | 'link_required'
  | 'deposit_required';

export interface FirewallResult {
  allowed: boolean;
  gateReason: FirewallGateReason;
  requiredLessonNum?: number;
  nextAllowedLesson: number;
  message: string;
}

/**
 * Calculates the next sequential lesson a student is qualified to attempt.
 */
export function getNextSequentialLesson(completedLessons: number[]): number {
  const completedSet = new Set(completedLessons);
  for (let i = 1; i <= COURSE_LESSON_COUNT; i++) {
    if (!completedSet.has(i)) {
      return i;
    }
  }
  return COURSE_LESSON_COUNT + 1; // Curriculum complete
}

/**
 * Evaluates whether a student is permitted to access full lesson content or submit quiz.
 */
export function evaluateLessonAccess({
  lessonNum,
  completedLessons,
  isAuthenticated = true,
  isLinked = false,
  isFunded = false,
  isAdmin = false,
  activePartnerCode = 'tohstb0d83',
}: FirewallCheckParams): FirewallResult {
  const nextAllowed = getNextSequentialLesson(completedLessons);

  // 1. True Admins have full inspection access
  if (isAdmin) {
    return {
      allowed: true,
      gateReason: 'none',
      nextAllowedLesson: nextAllowed,
      message: 'Administrative access active.',
    };
  }

  // 2. Account Required Gate: "People MUST create account to enjoy the free education"
  if (!isAuthenticated) {
    return {
      allowed: false,
      gateReason: 'account_required',
      nextAllowedLesson: 1,
      message: 'Account Required: Create a free account or log in to enjoy the free education.',
    };
  }

  // 3. Sequential Progress Check
  const isAlreadyCompleted = completedLessons.includes(lessonNum);
  const isNextInSequence = lessonNum === nextAllowed;

  if (lessonNum > 1 && !isAlreadyCompleted && !isNextInSequence) {
    return {
      allowed: false,
      gateReason: 'sequence_locked',
      requiredLessonNum: nextAllowed,
      nextAllowedLesson: nextAllowed,
      message: `Sequential Curriculum Firewall: Complete Lesson ${nextAllowed} before accessing Lesson ${lessonNum}.`,
    };
  }

  // 4. Milestone 1 Check: Lessons 3 to 5 require linked JustMarkets MT5 account
  if (lessonNum >= 3 && lessonNum <= 5) {
    if (!isLinked) {
      return {
        allowed: false,
        gateReason: 'link_required',
        nextAllowedLesson: nextAllowed,
        message: `Checkpoint 01 Firewall: Link your JustMarkets MT5 account under partner code ${activePartnerCode} to unlock Lessons 3 to 5.`,
      };
    }
  }

  // 5. Milestone 2 Check: Lessons 6 to 48 require funded JustMarkets account to finish school
  if (lessonNum >= 6) {
    const hasFoundationCompleted = [1, 2, 3, 4, 5].every((n) => completedLessons.includes(n));
    if (!hasFoundationCompleted && !isAlreadyCompleted) {
      return {
        allowed: false,
        gateReason: 'sequence_locked',
        requiredLessonNum: nextAllowed,
        nextAllowedLesson: nextAllowed,
        message: 'Foundation track incomplete. Pass Lessons 1 through 5 before entering advanced modules.',
      };
    }

    if (!isFunded) {
      return {
        allowed: false,
        gateReason: 'deposit_required',
        nextAllowedLesson: nextAllowed,
        message: 'Checkpoint 02 Firewall: A funded JustMarkets live or cent account is required to unlock advanced lessons and finish school.',
      };
    }
  }

  return {
    allowed: true,
    gateReason: 'none',
    nextAllowedLesson: nextAllowed,
    message: 'Access granted.',
  };
}
