'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  COURSE_PROGRESS_STORAGE_KEY,
  COURSE_PROGRESS_CHANGED_EVENT,
  parseCourseProgress,
} from '@/lib/courseProgress';

interface LessonBottomNavProps {
  currentLessonNum: number;
  prevLessonNum: number | null;
  nextLessonNum: number | null;
  initialCompleted?: number[];
  isAdmin?: boolean;
}

export default function LessonBottomNav({
  currentLessonNum,
  prevLessonNum,
  nextLessonNum,
  initialCompleted = [],
  isAdmin = false,
}: LessonBottomNavProps) {
  const [completed, setCompleted] = useState<number[]>(initialCompleted);

  useEffect(() => {
    const syncProgress = (evt?: Event) => {
      try {
        const detail = evt instanceof CustomEvent && Array.isArray(evt.detail) ? evt.detail : null;
        const local = parseCourseProgress(localStorage.getItem(COURSE_PROGRESS_STORAGE_KEY));
        const merged = Array.from(
          new Set([...initialCompleted, ...local, ...(detail || [])]),
        ).sort((a, b) => a - b);
        if (merged.length > 0) {
          setCompleted(merged);
        }
      } catch {
        // ignore
      }
    };

    syncProgress();
    window.addEventListener(COURSE_PROGRESS_CHANGED_EVENT, syncProgress);
    window.addEventListener('storage', syncProgress);

    return () => {
      window.removeEventListener(COURSE_PROGRESS_CHANGED_EVENT, syncProgress);
      window.removeEventListener('storage', syncProgress);
    };
  }, [initialCompleted]);

  const isCurrentPassed = isAdmin || completed.includes(currentLessonNum);

  const scrollToAssessment = () => {
    if (typeof window !== 'undefined') {
      const el = document.getElementById('lesson-assessment');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  return (
    <nav
      aria-label="Lesson Navigation"
      style={{
        marginTop: '40px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '14px',
        paddingTop: '24px',
        borderTop: '1px solid var(--rd-border, #E4DFD3)',
      }}
    >
      {/* Previous Lesson Button */}
      {prevLessonNum ? (
        <Link
          href={`/academy/lesson-${prevLessonNum}`}
          className="rd-btn-outline-light"
          style={{ fontSize: '13px', textDecoration: 'none' }}
        >
          &larr; Previous: Lesson {String(prevLessonNum).padStart(2, '0')}
        </Link>
      ) : (
        <Link
          href="/academy"
          className="rd-btn-outline-light"
          style={{ fontSize: '13px', textDecoration: 'none' }}
        >
          &larr; Back to Academy
        </Link>
      )}

      {/* Next Lesson Button — Strictly conditional on passing the exam */}
      {nextLessonNum ? (
        isCurrentPassed ? (
          <Link
            href={`/academy/lesson-${nextLessonNum}`}
            className="rd-btn-gold"
            style={{ fontSize: '13px', textDecoration: 'none' }}
          >
            <span>Next: Lesson {String(nextLessonNum).padStart(2, '0')}</span>
            <span aria-hidden="true">&rarr;</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={scrollToAssessment}
            className="rd-btn-outline-light"
            style={{
              fontSize: '12.5px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              border: '1px solid var(--rd-border, #E4DFD3)',
              backgroundColor: 'var(--rd-bg-subtle, #FAF7F0)',
              color: 'var(--rd-text-secondary, #4A5850)',
            }}
            title="You must pass the exam to unlock the next lesson"
          >
            <span
              style={{
                fontSize: '9.5px',
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                padding: '2px 7px',
                borderRadius: '3px',
                backgroundColor: 'var(--rd-badge-exp-bg, #F5ECD7)',
                color: 'var(--rd-badge-exp-color, #8A6218)',
                border: '1px solid var(--rd-badge-exp-border, #E2CA96)',
              }}
            >
              Locked
            </span>
            <span>Next: Lesson {String(nextLessonNum).padStart(2, '0')} (Pass Exam to Unlock)</span>
            <span aria-hidden="true">&darr;</span>
          </button>
        )
      ) : (
        <Link
          href="/academy/syllabus"
          className="rd-btn-gold"
          style={{ fontSize: '13px', textDecoration: 'none' }}
        >
          <span>View Complete Syllabus</span>
          <span aria-hidden="true">&rarr;</span>
        </Link>
      )}
    </nav>
  );
}
