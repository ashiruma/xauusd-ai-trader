export const COURSE_PROGRESS_STORAGE_KEY = 'velarion_completed_lessons';
export const COURSE_PROGRESS_CHANGED_EVENT = 'velarion:course-progress-changed';
export const SAVED_STAGES_STORAGE_KEY = 'velarion_saved_stages';
export const SAVED_STAGES_CHANGED_EVENT = 'velarion:saved-stages-changed';
export const COURSE_LESSON_COUNT = 48;
export const COURSE_STAGE_COUNT = 6;

function toLessonNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^(?:lesson[-_ ]?)?(\d+)$/i);
  return match ? Number(match[1]) : null;
}

export function normalizeCourseProgress(values: unknown[], lessonCount = COURSE_LESSON_COUNT): number[] {
  return [...new Set(values.map(toLessonNumber).filter((value): value is number => value !== null && value >= 1 && value <= lessonCount))]
    .sort((a, b) => a - b);
}

export function parseCourseProgress(raw: string | null, lessonCount = COURSE_LESSON_COUNT): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return normalizeCourseProgress(parsed, lessonCount);
  } catch {
    const parts = raw.split(',').map((s) => Number(s.trim())).filter((n) => !isNaN(n));
    return normalizeCourseProgress(parts, lessonCount);
  }
  return [];
}

export function nextCourseLesson(completed: readonly number[], lessonCount = COURSE_LESSON_COUNT): number {
  const completedSet = new Set(completed);
  for (let lesson = 1; lesson <= lessonCount; lesson += 1) {
    if (!completedSet.has(lesson)) return lesson;
  }
  return lessonCount + 1;
}

export function saveCourseProgress(completed: readonly number[], lessonCount = COURSE_LESSON_COUNT): number[] {
  const normalized = normalizeCourseProgress(completed as number[], lessonCount);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(COURSE_PROGRESS_STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent(COURSE_PROGRESS_CHANGED_EVENT, { detail: normalized }));
    } catch {
      // ignore
    }
  }
  return normalized;
}

export function parseSavedStages(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return [...new Set(parsed.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= COURSE_STAGE_COUNT))].sort((a, b) => a - b);
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveBookmarkedStages(stages: readonly number[]): number[] {
  const normalized = [...new Set(stages.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= COURSE_STAGE_COUNT))].sort((a, b) => a - b);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(SAVED_STAGES_STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent(SAVED_STAGES_CHANGED_EVENT, { detail: normalized }));
    } catch {
      // ignore
    }
  }
  return normalized;
}
