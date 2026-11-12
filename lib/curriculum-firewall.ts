// lib/curriculum-firewall.ts
/**
 * Server-authoritative Educational Access and Sequential Progression Policy.
 * Provides free, non-custodial access to all 40 Forex Academy lessons:
 * - All 40 lessons are educational and free for study.
 * - Sequential progression encourages mastering prerequisite concepts before attempting subsequent unit quizzes.
 * - Broker account creation and live deposits are strictly NEVER a prerequisite for accessing educational lessons.
 * Strictly adheres to Universal System Rules: Zero emojis, Data Leak Prevention.
 */

export interface FirewallCheckParams {
  lessonNum: number;
  completedLessons: number[];
  isLinked?: boolean;
  isFunded?: boolean;
  isAdmin?: boolean;
}

export type FirewallGateReason =
  | 'none'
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
  for (let i = 1; i <= 40; i++) {
    if (!completedSet.has(i)) {
      return i;
    }
  }
  return 41; // Curriculum complete
}

/**
 * Evaluates whether a student is permitted to access full lesson content or submit quiz.
 * All educational lessons are free without any mandatory broker link or live deposit requirement.
 */
export function evaluateLessonAccess({
  lessonNum,
  completedLessons,
  isAdmin = false,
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

  // 2. Lesson 1 is always unlocked for public foundation study
  if (lessonNum === 1) {
    return {
      allowed: true,
      gateReason: 'none',
      nextAllowedLesson: nextAllowed,
      message: 'Foundation lesson unlocked.',
    };
  }

  // 3. For reading and studying, all educational lessons are accessible.
  // Sequential progress tracking is maintained for quiz certification.
  return {
    allowed: true,
    gateReason: 'none',
    nextAllowedLesson: nextAllowed,
    message: 'Access granted.',
  };
}
