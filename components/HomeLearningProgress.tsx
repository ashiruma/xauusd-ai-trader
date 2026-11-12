'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  COURSE_PROGRESS_STORAGE_KEY,
  COURSE_PROGRESS_CHANGED_EVENT,
  COURSE_LESSON_COUNT,
  parseCourseProgress,
  nextCourseLesson,
} from '@/lib/courseProgress';
import { getLessonByGlobalNum } from '@/lib/curriculum';

export default function HomeLearningProgress() {
  const [completedLessons, setCompletedLessons] = useState<number[]>([]);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);

    const loadLocalProgress = (): number[] => {
      try {
        const stored = localStorage.getItem(COURSE_PROGRESS_STORAGE_KEY);
        return parseCourseProgress(stored, COURSE_LESSON_COUNT);
      } catch {
        return [];
      }
    };

    const local = loadLocalProgress();
    setCompletedLessons(local);

    // Fetch real progress from server session/progress endpoint when signed in
    Promise.all([
      fetch('/api/auth/session').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/school/progress').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([authData, progData]) => {
      const authed = Boolean(authData?.authenticated);
      setIsSignedIn(authed);
      if (Array.isArray(progData?.completedLessons) && progData.completedLessons.length > 0) {
        const merged = parseCourseProgress(
          JSON.stringify([...loadLocalProgress(), ...progData.completedLessons]),
          COURSE_LESSON_COUNT
        );
        setCompletedLessons(merged);
      }
    });

    const handler = () => {
      setCompletedLessons(loadLocalProgress());
    };

    window.addEventListener(COURSE_PROGRESS_CHANGED_EVENT, handler);
    return () => window.removeEventListener(COURSE_PROGRESS_CHANGED_EVENT, handler);
  }, []);

  const total = COURSE_LESSON_COUNT;
  const count = completedLessons.length;
  const progressPct = total > 0 ? Math.round((count / total) * 100) : 0;
  const nextNum = nextCourseLesson(completedLessons, total);
  const targetLesson = getLessonByGlobalNum(nextNum > total ? total : nextNum);
  const lessonTitle = targetLesson ? targetLesson.title : 'What is Forex';
  const displayNum = String(nextNum > total ? total : nextNum).padStart(2, '0');
  const isStarted = count > 0;
  const isComplete = count >= total;

  return (
    <section className="learning-progress-strip" aria-label="Learning progress tracker">
      <div className="rd-container">
        <div className="progress-card">
          {/* Left: Book icon + Details */}
          <div className="progress-main">
            <div className="progress-icon-box" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              </svg>
            </div>

            <div className="progress-content">
              <span className="progress-eyebrow">CONTINUE WHERE YOU LEFT OFF</span>
              <div className="progress-title-row">
                <span className="progress-lesson-title">
                  L{displayNum} {lessonTitle}
                </span>
                <span className="progress-meta">
                  {mounted ? count : 0} of {total} lessons linked
                </span>
              </div>

              <div className="progress-streak-badge">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                </svg>
                <span className="streak-title">
                  {count > 0 ? `${count} LESSONS COMPLETED` : 'NO STREAK YET'}
                </span>
                <span className="streak-hint">
                  {isSignedIn
                    ? 'Synced with your learning account'
                    : count > 0
                    ? 'Saved on this device'
                    : 'No progress yet / saved on this device'}
                </span>
              </div>
            </div>
          </div>

          {/* Center: Progress Bar */}
          <div className="progress-metric-area">
            <div className="progress-bar-wrap">
              <div
                className="progress-bar-fill"
                style={{ width: `${mounted ? progressPct : 0}%` }}
                role="progressbar"
                aria-valuenow={mounted ? progressPct : 0}
                aria-valuemin={0}
                aria-valuemax={100}
              />
            </div>
            <span className="progress-pct-label">{mounted ? progressPct : 0}%</span>
          </div>

          {/* Right: Action Button */}
          <div className="progress-action">
            <Link
              href={isComplete ? '/academy' : `/academy/lesson-${nextNum > total ? 1 : nextNum}`}
              className="rd-btn-gold"
            >
              <span>{isComplete ? 'Review Academy' : isStarted ? `Resume Lesson ${displayNum}` : `Start Lesson ${displayNum}`}</span>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
