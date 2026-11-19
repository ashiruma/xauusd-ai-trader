'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  COURSE_PROGRESS_STORAGE_KEY,
  COURSE_PROGRESS_CHANGED_EVENT,
  COURSE_LESSON_COUNT,
  parseCourseProgress,
  nextCourseLesson,
} from '@/lib/courseProgress';

interface CourseProgressGateProps {
  lessonNum: number;
  isAuthenticated?: boolean;
  isLinked?: boolean;
  isFunded?: boolean;
  isAdmin?: boolean;
  initialCompletedLessons?: number[];
  children: React.ReactNode;
}

export default function CourseProgressGate({
  lessonNum,
  isAuthenticated = false,
  isLinked = false,
  isFunded = false,
  isAdmin = false,
  initialCompletedLessons = [],
  children,
}: CourseProgressGateProps) {
  const [completed, setCompleted] = useState<number[]>(initialCompletedLessons);
  const [mounted, setMounted] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
    const syncProgress = () => {
      try {
        const local = parseCourseProgress(localStorage.getItem(COURSE_PROGRESS_STORAGE_KEY));
        if (local.length > 0) {
          setCompleted(local);
        }
      } catch {
        // storage fallback
      }
    };

    syncProgress();
    window.addEventListener(COURSE_PROGRESS_CHANGED_EVENT, syncProgress);
    window.addEventListener('storage', syncProgress);

    return () => {
      window.removeEventListener(COURSE_PROGRESS_CHANGED_EVENT, syncProgress);
      window.removeEventListener('storage', syncProgress);
    };
  }, []);

  // 1. Admin bypass: Full inspection access for platform administrators
  if (isAdmin) {
    return <>{children}</>;
  }

  // 2. Gate 1: Account Required ("People MUST create account to enjoy the free education")
  if (!isAuthenticated) {
    return (
      <div style={{ maxWidth: '820px', margin: '40px auto 80px', padding: '0 20px' }}>
        <div
          style={{
            background: 'var(--rd-bg-card, #FFFFFF)',
            border: '1px solid var(--rd-border, #E4DFD3)',
            borderRadius: '8px',
            padding: '44px 36px',
            textAlign: 'center',
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.08)',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 14px',
              background: 'var(--rd-badge-exp-bg, #F5ECD7)',
              border: '1px solid var(--rd-badge-exp-border, #E2CA96)',
              borderRadius: '4px',
              marginBottom: '20px',
            }}
          >
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                color: 'var(--rd-badge-exp-color, #8A6218)',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                fontFamily: 'var(--font-mono, monospace)',
              }}
            >
              Access Gate / Account Required
            </span>
          </div>

          <h2
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize: '28px',
              fontWeight: 700,
              color: 'var(--rd-text, #141E19)',
              marginBottom: '14px',
              lineHeight: 1.3,
            }}
          >
            Create Your Free Account to Enjoy Free Education
          </h2>

          <p
            style={{
              fontSize: '15px',
              color: 'var(--rd-text-secondary, #4A5850)',
              lineHeight: 1.65,
              maxWidth: '600px',
              margin: '0 auto 28px',
            }}
          >
            Velarion Academy provides a complete institutional Forex curriculum for free. You must create an account or sign in to track your learning journey, access structured lessons, and take certified assessments.
          </p>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '14px',
              flexWrap: 'wrap',
            }}
          >
            <Link
              href={`/login?mode=signup&redirect=/academy/lesson-${lessonNum}`}
              className="rd-btn-gold"
              style={{ padding: '12px 26px', fontSize: '14px', textDecoration: 'none' }}
            >
              Create Free Account &rarr;
            </Link>
            <Link
              href={`/login?redirect=/academy/lesson-${lessonNum}`}
              className="rd-btn-outline-light"
              style={{ padding: '12px 24px', fontSize: '14px', textDecoration: 'none' }}
            >
              Sign In &rarr;
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Calculate next allowed lesson in sequential progression
  const nextAllowed = nextCourseLesson(completed, COURSE_LESSON_COUNT);
  const isAlreadyCompleted = completed.includes(lessonNum);
  const isNextInSequence = lessonNum === nextAllowed;

  // 3. Gate 2: Sequential Progression Lock
  // Students can revisit any completed lesson, or proceed to the next available sequential lesson
  if (mounted && lessonNum > 1 && !isAlreadyCompleted && !isNextInSequence) {
    return (
      <div style={{ maxWidth: '820px', margin: '40px auto 80px', padding: '0 20px' }}>
        <div
          style={{
            background: 'var(--rd-bg-card, #FFFFFF)',
            border: '1px solid var(--rd-border, #E4DFD3)',
            borderRadius: '8px',
            padding: '44px 36px',
            textAlign: 'center',
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.08)',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 14px',
              background: 'var(--rd-gold-subtle, rgba(212, 160, 60, 0.14))',
              border: '1px solid var(--rd-gold, #D4A03C)',
              borderRadius: '4px',
              marginBottom: '20px',
            }}
          >
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                color: 'var(--rd-badge-exp-color, #8A6218)',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                fontFamily: 'var(--font-mono, monospace)',
              }}
            >
              Curriculum Firewall / Exam Required to Advance
            </span>
          </div>

          <h2
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize: '28px',
              fontWeight: 700,
              color: 'var(--rd-text, #141E19)',
              marginBottom: '14px',
              lineHeight: 1.3,
            }}
          >
            Pass Lesson {nextAllowed} Exam to Unlock Lesson {lessonNum}
          </h2>

          <p
            style={{
              fontSize: '15px',
              color: 'var(--rd-text-secondary, #4A5850)',
              lineHeight: 1.65,
              maxWidth: '600px',
              margin: '0 auto 28px',
            }}
          >
            You cannot advance to the next lesson without passing the certified exam. Velarion Academy strictly enforces sequential exam mastery to build your foundational knowledge and protect your trading capital. Complete and pass the <strong>Lesson {nextAllowed}</strong> exam before this unit unlocks.
          </p>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '14px',
              flexWrap: 'wrap',
            }}
          >
            <Link
              href={`/academy/lesson-${nextAllowed}#lesson-assessment`}
              className="rd-btn-gold"
              style={{ padding: '12px 26px', fontSize: '14px', textDecoration: 'none' }}
            >
              Take Lesson {nextAllowed} Exam &rarr;
            </Link>
            <Link
              href="/academy/syllabus"
              className="rd-btn-outline-light"
              style={{ padding: '12px 24px', fontSize: '14px', textDecoration: 'none' }}
            >
              View Complete Syllabus &rarr;
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // 4. Checkpoint 01: Lessons 3 to 5 require linked JustMarkets MT5 Account
  if (lessonNum >= 3 && lessonNum <= 5 && !isLinked) {
    return (
      <div style={{ maxWidth: '820px', margin: '40px auto 80px', padding: '0 20px' }}>
        <div
          style={{
            background: 'var(--rd-bg-card, #FFFFFF)',
            border: '1px solid var(--rd-gold, #D4A03C)',
            borderRadius: '8px',
            padding: '44px 36px',
            textAlign: 'center',
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.08)',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 14px',
              background: 'var(--rd-gold-subtle, rgba(212, 160, 60, 0.14))',
              border: '1px solid var(--rd-gold, #D4A03C)',
              borderRadius: '4px',
              marginBottom: '20px',
            }}
          >
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                color: 'var(--rd-gold-text, #9A6F1B)',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                fontFamily: 'var(--font-mono, monospace)',
              }}
            >
              Checkpoint 01 / MT5 Account Link Required
            </span>
          </div>

          <h2
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize: '28px',
              fontWeight: 700,
              color: 'var(--rd-text, #141E19)',
              marginBottom: '14px',
              lineHeight: 1.3,
            }}
          >
            Link Your JustMarkets Account to Unlock Lessons 3 to 5
          </h2>

          <p
            style={{
              fontSize: '15px',
              color: 'var(--rd-text-secondary, #4A5850)',
              lineHeight: 1.65,
              maxWidth: '600px',
              margin: '0 auto 24px',
            }}
          >
            Link your JustMarkets MT5 account under official partner code <code style={{ color: 'var(--rd-gold-text)', fontWeight: 700 }}>tohstb0d83</code> to sync your progress and unlock Lessons 3, 4, and 5 of the Foundation Stage. Non-custodial — zero passwords requested.
          </p>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '14px',
              flexWrap: 'wrap',
            }}
          >
            <Link
              href={`/accounts?redirect=/academy/lesson-${lessonNum}`}
              className="rd-btn-gold"
              style={{ padding: '12px 26px', fontSize: '14px', textDecoration: 'none' }}
            >
              Link MT5 Account ID &rarr;
            </Link>
            <a
              href="https://one.justmarkets.link/a/tohstb0d83"
              target="_blank"
              rel="noopener noreferrer sponsored"
              className="rd-btn-outline-light"
              style={{ padding: '12px 24px', fontSize: '14px', textDecoration: 'none' }}
            >
              Open Free JustMarkets MT5 &rarr;
            </a>
          </div>
        </div>
      </div>
    );
  }

  // 5. Checkpoint 02: Lessons 6 to 48 require funded JustMarkets account ("they MUST fund their accounts to finish school")
  if (lessonNum >= 6 && !isFunded) {
    return (
      <div style={{ maxWidth: '820px', margin: '40px auto 80px', padding: '0 20px' }}>
        <div
          style={{
            background: 'var(--rd-bg-card, #FFFFFF)',
            border: '1px solid var(--rd-gold, #D4A03C)',
            borderRadius: '8px',
            padding: '44px 36px',
            textAlign: 'center',
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.08)',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 14px',
              background: 'var(--rd-badge-exp-bg, #F5ECD7)',
              border: '1px solid var(--rd-badge-exp-border, #E2CA96)',
              borderRadius: '4px',
              marginBottom: '20px',
            }}
          >
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                color: 'var(--rd-badge-exp-color, #8A6218)',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                fontFamily: 'var(--font-mono, monospace)',
              }}
            >
              Checkpoint 02 / Funded Account Required to Finish School
            </span>
          </div>

          <h2
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize: '28px',
              fontWeight: 700,
              color: 'var(--rd-text, #141E19)',
              marginBottom: '14px',
              lineHeight: 1.3,
            }}
          >
            Fund Your Account to Unlock Advanced Modules &amp; Finish School
          </h2>

          <p
            style={{
              fontSize: '15px',
              color: 'var(--rd-text-secondary, #4A5850)',
              lineHeight: 1.65,
              maxWidth: '620px',
              margin: '0 auto 24px',
            }}
          >
            Congratulations on completing the Foundation Stage! To unlock the remaining advanced curriculum (Lessons 6 through {COURSE_LESSON_COUNT}), covering Smart Money Concepts, Order Flow, Footprint Charts, and GEX, fund your linked JustMarkets account.
          </p>

          <div
            style={{
              background: 'var(--rd-bg-subtle, #FAF7F0)',
              border: '1px solid var(--rd-border, #E4DFD3)',
              borderRadius: '6px',
              padding: '16px 20px',
              maxWidth: '560px',
              margin: '0 auto 28px',
              fontSize: '13px',
              color: 'var(--rd-text-secondary)',
              lineHeight: 1.6,
              textAlign: 'left',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <span style={{ color: 'var(--rd-gold-text)', fontWeight: 700 }}>[+]</span>
              <span>Standard Cent Account: Minimum deposit from <strong>$10 USD</strong></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <span style={{ color: 'var(--rd-gold-text)', fontWeight: 700 }}>[+]</span>
              <span>Standard / Pro Account: Minimum deposit from <strong>$50 USD</strong></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ color: 'var(--rd-gold-text)', fontWeight: 700 }}>[+]</span>
              <span>Non-custodial: Your capital stays 100% in your own regulated JustMarkets broker account</span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '14px',
              flexWrap: 'wrap',
            }}
          >
            <a
              href="https://one.justmarkets.link/a/tohstb0d83"
              target="_blank"
              rel="noopener noreferrer sponsored"
              className="rd-btn-gold"
              style={{ padding: '12px 26px', fontSize: '14px', textDecoration: 'none' }}
            >
              Fund JustMarkets Account &rarr;
            </a>
            <Link
              href={`/accounts?redirect=/academy/lesson-${lessonNum}`}
              className="rd-btn-outline-light"
              style={{ padding: '12px 24px', fontSize: '14px', textDecoration: 'none' }}
            >
              Verify Funding at Accounts Desk &rarr;
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // If all firewall requirements are satisfied, render lesson content
  return <>{children}</>;
}
