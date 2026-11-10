'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import CourseSchema from '@/components/CourseSchema';
import { getAllLessons } from '@/lib/curriculum';
import { COURSE_PROGRESS_CHANGED_EVENT, COURSE_PROGRESS_STORAGE_KEY, nextCourseLesson, parseCourseProgress } from '@/lib/courseProgress';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';
import CelebrationTriggerButton from '@/components/celebration/CelebrationTriggerButton';
import { RELEASE_POLICY } from '@/lib/release-policy';
import ConnectionPending from '@/components/ConnectionPending';

type CategoryFilter = 'all' | 'fundamentals' | 'technical' | 'smc' | 'strategies' | 'risk';

export default function AcademyPage() {
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [completedLessons, setCompletedLessons] = useState<number[]>([]);
  const allLessons = useMemo(() => getAllLessons(), []);

  useEffect(() => {
    try {
      setCompletedLessons(parseCourseProgress(localStorage.getItem(COURSE_PROGRESS_STORAGE_KEY)));
    } catch {
      // ignore
    }
    const refreshProgress = () => setCompletedLessons(parseCourseProgress(localStorage.getItem(COURSE_PROGRESS_STORAGE_KEY)));
    window.addEventListener(COURSE_PROGRESS_CHANGED_EVENT, refreshProgress);
    return () => window.removeEventListener(COURSE_PROGRESS_CHANGED_EVENT, refreshProgress);
  }, []);

  const getLessonCategory = (num: number): { key: CategoryFilter; name: string } => {
    if (num <= 7) return { key: 'fundamentals', name: '01. Fundamentals' };
    if (num <= 14) return { key: 'technical', name: '02. Technical Analysis' };
    if (num <= 20) return { key: 'smc', name: '03. Smart Money' };
    if (num <= 25) return { key: 'strategies', name: '04. Strategies' };
    return { key: 'risk', name: '05. Risk & Psychology' };
  };

  const filteredLessons = useMemo(() => {
    if (selectedCategory === 'all') return allLessons;
    return allLessons.filter((l) => getLessonCategory(l.globalNum).key === selectedCategory);
  }, [allLessons, selectedCategory]);

  const totalLessons = allLessons.length;
  const passedCount = completedLessons.length;
  const progressPercent = totalLessons > 0 ? Math.round((passedCount / totalLessons) * 100) : 0;
  const firstIncompleteLesson = useMemo(() => nextCourseLesson(completedLessons, totalLessons), [completedLessons, totalLessons]);
  const courseComplete = firstIncompleteLesson > totalLessons;

  if (!RELEASE_POLICY.courseDeliveryEnabled) {
    return <ConnectionPending title="Full lesson delivery is unavailable" />;
  }

  return (
    <div className="herbaria-page" style={{ minHeight: '100vh', padding: '48px 24px 96px', borderTop: '1px solid var(--hb-hairline-amber)' }}>
      <CourseSchema />

      <div style={{ maxWidth: '1280px', margin: '0 auto' }}>
        {/* Navigation Breadcrumb */}
        <nav aria-label="Breadcrumb" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px', borderBottom: '1px solid var(--hb-hairline-amber)', paddingBottom: '16px' }}>
          <div style={{ fontFamily: 'var(--font-herbaria-mono)', fontSize: '11px', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--hb-accent-amber)' }}>
            <Link href="/" style={{ color: 'var(--hb-text-cream)', textDecoration: 'none' }}>VELARION</Link>
            <span style={{ margin: '0 8px', color: 'var(--hb-hairline-amber)' }}>/</span>
            <span style={{ color: 'var(--hb-accent-citron)' }}>FOREX ACADEMY</span>
          </div>
          <div style={{ fontFamily: 'var(--font-herbaria-mono)', fontSize: '10px', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--hb-accent-citron)' }}>
            30-LESSON STRUCTURED CURRICULUM
          </div>
        </nav>

        {/* Section 01: Hero Header */}
        <header style={{ marginBottom: '48px' }}>
          <div className="herbaria-plate-kicker">
            <span>SECTION 01</span>
            <span style={{ color: 'var(--hb-accent-amber)' }}>/</span>
            <span>STRUCTURED FOREX EDUCATION</span>
          </div>

          <h1 className="herbaria-title" style={{ fontSize: 'clamp(28px, 3.8vw, 44px)', fontWeight: 800, marginBottom: '16px' }}>
            Forex Academy: The 30-Lesson Structured Curriculum
          </h1>

          <div className="herbaria-italic-quote" style={{ marginBottom: '20px' }}>
            &ldquo;A progressive, rule-based syllabus engineered to build disciplined trading skills from first principles &mdash; accessible to all developing traders with zero platform fees.&rdquo;
          </div>

          <p style={{ fontSize: '15.5px', lineHeight: 1.7, color: 'var(--text-secondary)', maxWidth: '820px', margin: 0 }}>
            Master currency mechanics, chart analysis, institutional Smart Money Concepts, and rigorous risk management across five structured stages. Every lesson includes verified learning objectives, real-market examples, technical diagrams, and comprehension quizzes.
          </p>
        </header>

        {/* Section 02: Progress Tracker */}
        <section
          style={{
            border: '1px solid var(--hb-hairline-citron)',
            backgroundColor: 'var(--hb-bg-primary)',
            padding: '32px',
            marginBottom: '48px',
          }}
          aria-label="Student Curriculum Progress"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px', marginBottom: '20px' }}>
            <div>
              <div style={{ fontFamily: 'var(--font-herbaria-mono)', fontSize: '10.5px', letterSpacing: '0.2em', color: 'var(--hb-accent-citron)', textTransform: 'uppercase', marginBottom: '6px' }}>
                CURRICULUM PROGRESS TRACKER
              </div>
              <h2 style={{ fontFamily: 'var(--font-herbaria-display)', fontSize: '24px', color: 'var(--text-primary)', margin: '0 0 4px', fontWeight: 500 }}>
                {passedCount} of {totalLessons} Units Certified ({progressPercent}%)
              </h2>
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                100% Free Educational Access &bull; Self-Paced Progression
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
              {passedCount >= 5 && (
                <CelebrationTriggerButton
                  levelKey={passedCount >= 30 ? 'advanced' : passedCount >= 22 ? 'intermediate' : passedCount >= 12 ? 'beginner' : 'foundation'}
                  label={passedCount >= 30 ? 'Master Certificate' : passedCount >= 22 ? 'Level 3 Honors' : passedCount >= 12 ? 'Level 2 Honors' : 'Level 1 Honors'}
                />
              )}
              <Link
                href={courseComplete ? '/academy' : `/academy/lesson-${firstIncompleteLesson}`}
                className="btn btn-primary"
                style={{
                  backgroundColor: 'var(--accent-gold)',
                  color: '#07130F',
                  fontWeight: 700,
                  fontSize: '13px',
                  padding: '10px 20px',
                  borderRadius: '4px',
                  textDecoration: 'none'
                }}
              >
                {courseComplete ? 'Curriculum Complete' : passedCount > 0 ? `Resume Lesson ${String(firstIncompleteLesson).padStart(2, '0')}` : 'Begin Lesson 01'} &rarr;
              </Link>
            </div>
          </div>

          {/* Progress Bar */}
          <div
            role="progressbar"
            aria-label="Course progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent}
            style={{
              width: '100%',
              height: '8px',
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--hb-hairline-amber)',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                width: `${progressPercent}%`,
                height: '100%',
                background: 'var(--hb-accent-citron)',
                transition: 'width 0.4s ease'
              }}
            />
          </div>
        </section>

        {/* Section 03: The 5 Curriculum Stages */}
        <section style={{ marginBottom: '48px' }}>
          <div style={{ marginBottom: '20px' }}>
            <span style={{ fontFamily: 'var(--font-herbaria-mono)', fontSize: '11px', color: 'var(--hb-accent-amber)', letterSpacing: '0.15em', textTransform: 'uppercase' }}>
              CURRICULUM ARCHITECTURE
            </span>
            <h2 style={{ fontSize: '24px', fontWeight: 700, color: 'var(--text-primary)', margin: '6px 0 0' }}>
              Five Progressive Learning Stages
            </h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
            <div
              onClick={() => setSelectedCategory('fundamentals')}
              style={{
                background: selectedCategory === 'fundamentals' ? 'var(--bg-surface-2)' : 'var(--bg-surface-1)',
                border: `1px solid ${selectedCategory === 'fundamentals' ? 'var(--hb-accent-citron)' : 'var(--border-default)'}`,
                padding: '20px',
                cursor: 'pointer',
                borderRadius: '6px',
                transition: 'border-color 0.15s ease'
              }}
            >
              <div style={{ fontSize: '10px', fontFamily: 'monospace', color: 'var(--accent-gold)', fontWeight: 700, marginBottom: '6px' }}>
                STAGE 01 &bull; LESSONS 1-7
              </div>
              <h3 style={{ fontSize: '16px', fontWeight: 700, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                Forex Fundamentals
              </h3>
              <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
                Currency pairs, quotes, bid/ask spreads, pip calculations, and contract lot sizing.
              </p>
            </div>

            <div
              onClick={() => setSelectedCategory('technical')}
              style={{
                background: selectedCategory === 'technical' ? 'var(--bg-surface-2)' : 'var(--bg-surface-1)',
                border: `1px solid ${selectedCategory === 'technical' ? 'var(--hb-accent-citron)' : 'var(--border-default)'}`,
                padding: '20px',
                cursor: 'pointer',
                borderRadius: '6px',
                transition: 'border-color 0.15s ease'
              }}
            >
              <div style={{ fontSize: '10px', fontFamily: 'monospace', color: 'var(--accent-gold)', fontWeight: 700, marginBottom: '6px' }}>
                STAGE 02 &bull; LESSONS 8-14
              </div>
              <h3 style={{ fontSize: '16px', fontWeight: 700, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                Technical Analysis
              </h3>
              <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
                Leverage, margin, MT5 navigation, order types, candlestick patterns, and support/resistance.
              </p>
            </div>

            <div
              onClick={() => setSelectedCategory('smc')}
              style={{
                background: selectedCategory === 'smc' ? 'var(--bg-surface-2)' : 'var(--bg-surface-1)',
                border: `1px solid ${selectedCategory === 'smc' ? 'var(--hb-accent-citron)' : 'var(--border-default)'}`,
                padding: '20px',
                cursor: 'pointer',
                borderRadius: '6px',
                transition: 'border-color 0.15s ease'
              }}
            >
              <div style={{ fontSize: '10px', fontFamily: 'monospace', color: 'var(--accent-gold)', fontWeight: 700, marginBottom: '6px' }}>
                STAGE 03 &bull; LESSONS 15-20
              </div>
              <h3 style={{ fontSize: '16px', fontWeight: 700, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                Smart Money Concepts
              </h3>
              <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
                Market structure trends, multiple timeframe analysis, economic events, and session liquidity.
              </p>
            </div>

            <div
              onClick={() => setSelectedCategory('strategies')}
              style={{
                background: selectedCategory === 'strategies' ? 'var(--bg-surface-2)' : 'var(--bg-surface-1)',
                border: `1px solid ${selectedCategory === 'strategies' ? 'var(--hb-accent-citron)' : 'var(--border-default)'}`,
                padding: '20px',
                cursor: 'pointer',
                borderRadius: '6px',
                transition: 'border-color 0.15s ease'
              }}
            >
              <div style={{ fontSize: '10px', fontFamily: 'monospace', color: 'var(--accent-gold)', fontWeight: 700, marginBottom: '6px' }}>
                STAGE 04 &bull; LESSONS 21-25
              </div>
              <h3 style={{ fontSize: '16px', fontWeight: 700, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                Trading Strategies
              </h3>
              <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
                Risk-to-reward asymmetry, trade journaling, position sizing math, and capital preservation.
              </p>
            </div>

            <div
              onClick={() => setSelectedCategory('risk')}
              style={{
                background: selectedCategory === 'risk' ? 'var(--bg-surface-2)' : 'var(--bg-surface-1)',
                border: `1px solid ${selectedCategory === 'risk' ? 'var(--hb-accent-citron)' : 'var(--border-default)'}`,
                padding: '20px',
                cursor: 'pointer',
                borderRadius: '6px',
                transition: 'border-color 0.15s ease'
              }}
            >
              <div style={{ fontSize: '10px', fontFamily: 'monospace', color: 'var(--accent-gold)', fontWeight: 700, marginBottom: '6px' }}>
                STAGE 05 &bull; LESSONS 26-30
              </div>
              <h3 style={{ fontSize: '16px', fontWeight: 700, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                Risk &amp; Psychology
              </h3>
              <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
                Trading psychology, strategy backtesting, spot gold mechanics, and expectancy evaluation.
              </p>
            </div>
          </div>
        </section>

        {/* Section 04: Filter Bar & Lesson Cards */}
        <section style={{ marginBottom: '72px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '24px', borderBottom: '1px solid var(--hb-hairline-amber)', paddingBottom: '16px' }}>
            <div className="herbaria-plate-kicker" style={{ margin: 0 }}>
              <span>CURRICULUM SPECIMEN CATALOG</span>
              <span style={{ color: 'var(--hb-accent-amber)' }}>/</span>
              <span>SHOWING {filteredLessons.length} OF 30 UNITS</span>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                style={{
                  fontFamily: 'var(--font-herbaria-mono)',
                  fontSize: '11px',
                  fontWeight: 600,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  padding: '6px 12px',
                  borderRadius: '4px',
                  border: '1px solid',
                  borderColor: selectedCategory === 'all' ? 'var(--hb-accent-citron)' : 'var(--hb-hairline-amber)',
                  backgroundColor: selectedCategory === 'all' ? 'var(--hb-accent-citron)' : 'transparent',
                  color: selectedCategory === 'all' ? '#07130F' : 'var(--text-secondary)',
                  cursor: 'pointer',
                }}
              >
                All (30)
              </button>
              {(['fundamentals', 'technical', 'smc', 'strategies', 'risk'] as const).map((cat) => {
                const label =
                  cat === 'fundamentals'
                    ? '01. Fundamentals'
                    : cat === 'technical'
                    ? '02. Technical'
                    : cat === 'smc'
                    ? '03. Smart Money'
                    : cat === 'strategies'
                    ? '04. Strategies'
                    : '05. Risk & Psych';
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    style={{
                      fontFamily: 'var(--font-herbaria-mono)',
                      fontSize: '11px',
                      fontWeight: 600,
                      letterSpacing: '0.1em',
                      textTransform: 'uppercase',
                      padding: '6px 12px',
                      borderRadius: '4px',
                      border: '1px solid',
                      borderColor: selectedCategory === cat ? 'var(--hb-accent-citron)' : 'var(--hb-hairline-amber)',
                      backgroundColor: selectedCategory === cat ? 'var(--hb-accent-citron)' : 'transparent',
                      color: selectedCategory === cat ? '#07130F' : 'var(--text-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 30 Lesson Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '20px' }}>
            {filteredLessons.map((lesson) => {
              const isCompleted = completedLessons.includes(lesson.globalNum);
              const wordCount = lesson.content ? lesson.content.split(/\s+/).length : 500;
              const estReadingTime = `${Math.max(3, Math.ceil(wordCount / 180))} min read`;
              const catInfo = getLessonCategory(lesson.globalNum);

              let statusBadge = (
                <span className="herbaria-badge-sharp" style={{ background: 'var(--bg-surface-2)', color: 'var(--text-primary)', border: '1px solid var(--border-default)' }}>
                  AVAILABLE TO STUDY
                </span>
              );

              if (isCompleted) {
                statusBadge = (
                  <span className="herbaria-badge-sharp" style={{ background: 'rgba(200, 212, 0, 0.2)', color: 'var(--hb-accent-citron)', border: '1px solid var(--hb-accent-citron)' }}>
                    PASSED
                  </span>
                );
              } else if (lesson.globalNum === firstIncompleteLesson) {
                statusBadge = (
                  <span className="herbaria-badge-sharp" style={{ background: 'var(--accent-gold-subtle)', color: 'var(--accent-gold)', border: '1px solid var(--border-accent)' }}>
                    NEXT LESSON
                  </span>
                );
              }

              return (
                <article
                  key={lesson.id}
                  style={{
                    backgroundColor: 'var(--bg-surface-1)',
                    border: `1px solid ${lesson.globalNum === firstIncompleteLesson ? 'var(--hb-accent-citron)' : 'var(--border-default)'}`,
                    borderRadius: '8px',
                    padding: '24px',
                    display: 'flex',
                    flexDirection: 'column',
                    transition: 'border-color 0.2s ease, transform 0.2s ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                    <span style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '11px', fontWeight: 700, color: 'var(--accent-gold)' }}>
                      LESSON {String(lesson.globalNum).padStart(2, '0')}
                    </span>
                    {statusBadge}
                  </div>

                  <div style={{ fontSize: '10.5px', fontFamily: 'monospace', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '8px' }}>
                    {catInfo.name} &bull; {estReadingTime}
                  </div>

                  <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 10px', lineHeight: 1.35 }}>
                    {lesson.title}
                  </h3>

                  <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 20px', flex: 1 }}>
                    {lesson.summary}
                  </p>

                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                      Comprehension Quiz Included
                    </span>
                    <Link
                      href={`/academy/lesson-${lesson.globalNum}`}
                      className="btn btn-secondary"
                      style={{ fontSize: '12.5px', padding: '6px 14px', borderRadius: '4px' }}
                    >
                      {isCompleted ? 'Review Unit' : 'Start Lesson'} &rarr;
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Section 05: Broker Partnership Transparency */}
        <section
          style={{
            borderTop: '1px solid var(--hb-hairline-amber)',
            paddingTop: '36px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '24px',
          }}
        >
          <div>
            <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--accent-gold)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
              BROKER PARTNERSHIP TRANSPARENCY
            </div>
            <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', maxWidth: '780px', margin: 0, lineHeight: 1.6 }}>
              Velarion Markets has an affiliate partnership with JustMarkets. A broker account or deposit is never required to access educational lessons. When learners choose to trade, your funds remain in your custody with the regulated broker under its terms and licenses.
            </p>
          </div>
          <Link href="/legal/ib-disclosure" className="btn btn-ghost" style={{ border: '1px solid var(--border-default)', fontSize: '12px' }}>
            Read Partner Disclosure &rarr;
          </Link>
        </section>
      </div>
    </div>
  );
}
