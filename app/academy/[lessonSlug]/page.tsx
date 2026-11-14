import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { cookies } from 'next/headers';
import { getLessonById } from '@/lib/curriculum';
import LessonQuiz from '@/components/LessonQuiz';
import CourseProgressGate from '@/components/CourseProgressGate';
import LessonCheatSheet from '@/components/academy/LessonCheatSheet';
import LessonVoicePlayer from '@/components/academy/LessonVoicePlayer';
import {
  SmcLiquiditySweepDiagram,
  FvgOrderBlockDiagram,
  SessionKillzonesDiagram,
  RiskRewardMatrixDiagram,
} from '@/components/academy/TradingDiagrams';
import { getQuizForLesson, getCheatSheetData } from '@/lib/quizData';
import { RELEASE_POLICY } from '@/lib/release-policy';
import { createClient } from '@/lib/supabase/server';
import { AUTH_COOKIE_NAME, verifySession } from '@/lib/auth';
import { isStaffAdmin } from '@/lib/admin';
import { parseCourseProgress } from '@/lib/courseProgress';
import PageHero from '@/components/shared/PageHero';
import RiskNoticeStrip from '@/components/shared/RiskNoticeStrip';
import CTABand from '@/components/shared/CTABand';

interface LessonPageProps {
  params: Promise<{
    lessonSlug: string;
  }>;
}

export async function generateMetadata({ params }: LessonPageProps): Promise<Metadata> {
  const { lessonSlug } = await params;
  const lesson = getLessonById(lessonSlug);

  if (!lesson) {
    return {
      title: 'Lesson Not Found | Velarion Forex Academy',
    };
  }

  return {
    title: `Lesson ${String(lesson.globalNum).padStart(2, '0')}: ${lesson.title} | Velarion Forex Academy`,
    description: lesson.summary,
    openGraph: {
      title: `Lesson ${String(lesson.globalNum).padStart(2, '0')}: ${lesson.title} | Velarion Forex Academy`,
      description: lesson.summary,
      url: `${process.env.NEXT_PUBLIC_SITE_URL || 'https://velarion.co.ke'}/academy/lesson-${lesson.globalNum}`,
      type: 'article',
    },
    robots: { index: true, follow: true },
  };
}

export default async function LessonPage({ params }: LessonPageProps) {
  const { lessonSlug } = await params;
  const lesson = getLessonById(lessonSlug);

  if (!lesson) {
    notFound();
  }

  const cookieStore = await cookies();

  // 1. Check Supabase Auth
  let supabaseUser: { id: string; email?: string } | null = null;
  let profileMt5Id: string | null = null;
  let isAdmin = false;
  let isFunded = false;

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) {
      supabaseUser = data.user;
      isAdmin = isStaffAdmin(data.user.email);
      const { data: profile } = await supabase
        .from('profiles')
        .select('is_admin, mt5_account_id, is_funded')
        .eq('id', data.user.id)
        .maybeSingle();

      isAdmin = Boolean(profile?.is_admin) || isAdmin;
      profileMt5Id = profile?.mt5_account_id || null;
      isFunded = Boolean(profile?.is_funded) || isAdmin;
    }
  } catch {
    // fallback
  }

  // 2. Check legacy session / admin secret
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  const session = token ? await verifySession(token) : null;
  const adminSecret = process.env.ADMIN_MASTER_SECRET;
  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  const isOwner = Boolean(
    (adminSecret && adminToken === adminSecret) ||
    session?.role === 'admin' ||
    isAdmin
  );

  const isAuthenticated = Boolean(
    supabaseUser ||
    session ||
    isOwner ||
    cookieStore.get('velarion_session')?.value ||
    cookieStore.get('sb-access-token')?.value
  );
  const isLinked = Boolean(isOwner || profileMt5Id || cookieStore.get('velarion_mt5_account')?.value);

  // Read initial completed lessons from cookie
  const completedCookie = cookieStore.get('velarion_completed_lessons')?.value || null;
  const initialCompletedLessons = parseCourseProgress(completedCookie);

  if (!RELEASE_POLICY.courseDeliveryEnabled) {
    return (
      <main
        style={{
          maxWidth: '760px',
          margin: '72px auto',
          padding: '0 24px',
          color: 'var(--rd-text, #141E19)',
        }}
      >
        <span className="section-eyebrow">Curriculum preview</span>
        <h1 style={{ fontSize: '30px', margin: '12px 0', fontFamily: 'var(--font-serif)' }}>
          Full lessons are not available yet.
        </h1>
        <p style={{ color: 'var(--rd-text-secondary, #4A5850)', lineHeight: 1.6 }}>
          Velarion currently offers a curriculum preview. No broker account, MT5 ID, or deposit is
          needed to view it.
        </p>
        <Link href="/academy/syllabus" className="rd-btn-gold">
          View the Syllabus at a Glance
        </Link>
      </main>
    );
  }

  const prevLessonNum = lesson.globalNum > 1 ? lesson.globalNum - 1 : null;
  const nextLessonNum = lesson.globalNum < 40 ? lesson.globalNum + 1 : null;
  const legacyNum = lesson.legacyLessonNum ?? lesson.globalNum;
  const wordCount = lesson.content ? lesson.content.split(/\s+/).length : 500;
  const estReadingTime = `${Math.max(3, Math.ceil(wordCount / 180))} min read`;

  const stageLabel =
    lesson.globalNum <= 9
      ? 'Stage 01 • Forex Fundamentals'
      : lesson.globalNum <= 18
      ? 'Stage 02 • Technical Analysis & Execution'
      : lesson.globalNum <= 26
      ? 'Stage 03 • Market Structure & Smart Money Concepts'
      : lesson.globalNum <= 33
      ? 'Stage 04 • Trading Strategies & Risk Architecture'
      : 'Stage 05 • Psychology & System Evaluation';

  const courseJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LearningResource',
    name: `Lesson ${lesson.globalNum}: ${lesson.title}`,
    description: lesson.summary,
    educationalLevel: lesson.levelTitle,
    learningResourceType: 'Lesson',
    isAccessibleForFree: true,
    provider: {
      '@type': 'Organization',
      name: 'Velarion Academy',
      url: process.env.NEXT_PUBLIC_SITE_URL || 'https://velarion.co.ke',
    },
  };

  const renderTechnicalDiagram = () => {
    if (legacyNum === 1) {
      return <SessionKillzonesDiagram />;
    }
    if (legacyNum === 2 || legacyNum === 14 || legacyNum === 17) {
      return <SmcLiquiditySweepDiagram />;
    }
    if (legacyNum === 3 || legacyNum === 15 || legacyNum === 18) {
      return <FvgOrderBlockDiagram />;
    }
    if (legacyNum === 4 || legacyNum === 5 || legacyNum === 23) {
      return <RiskRewardMatrixDiagram />;
    }

    if (lesson.diagram && lesson.diagram.includes('<svg')) {
      return (
        <div
          style={{
            background: '#0A1410',
            border: '1px solid var(--rd-border, #E5DEC9)',
            borderRadius: '6px',
            padding: '16px',
            overflowX: 'auto',
          }}
        >
          <div dangerouslySetInnerHTML={{ __html: lesson.diagram }} />
        </div>
      );
    }

    return <SmcLiquiditySweepDiagram />;
  };

  const cheatSheet = getCheatSheetData(legacyNum, lesson.title);
  const quizQuestions =
    lesson.isDraft && lesson.quiz ? [lesson.quiz] : getQuizForLesson(legacyNum, lesson.quiz);

  const heroActions = [
    ...(nextLessonNum
      ? [
          {
            label: `Next: Lesson ${String(nextLessonNum).padStart(2, '0')}`,
            href: `/academy/lesson-${nextLessonNum}`,
            variant: 'gold' as const,
            showArrow: true,
          },
        ]
      : []),
    {
      label: 'All 40 Lessons',
      href: '/academy',
      variant: 'outline' as const,
    },
    {
      label: 'Syllabus at a Glance',
      href: '/academy/syllabus',
      variant: 'outline' as const,
    },
  ];

  return (
    <div style={{ backgroundColor: 'var(--rd-bg, #FDFBF6)', color: 'var(--rd-text, #141E19)' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(courseJsonLd) }}
      />

      <PageHero
        eyebrowPrimary={stageLabel}
        eyebrowSecondary={`Lesson ${String(lesson.globalNum).padStart(2, '0')} of 40 • ${estReadingTime}`}
        title={lesson.title}
        description={lesson.summary}
        actions={heroActions}
      />

      <RiskNoticeStrip />

      <CourseProgressGate
        lessonNum={lesson.globalNum}
        isAuthenticated={isAuthenticated}
        isLinked={isLinked}
        isFunded={isFunded}
        isAdmin={isOwner}
        initialCompletedLessons={initialCompletedLessons}
      >
        <article
          className="lesson-content"
          style={{
            maxWidth: '880px',
            margin: '0 auto',
            padding: '48px 24px 80px',
          }}
        >
          {/* Breadcrumb & Meta Bar */}
          <nav
            aria-label="Breadcrumb"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
              fontSize: '12px',
              color: 'var(--rd-text-muted, #6E7B73)',
              marginBottom: '28px',
              paddingBottom: '16px',
              borderBottom: '1px solid var(--rd-border, #E4DFD3)',
            }}
          >
            <div>
              <Link href="/" style={{ color: 'var(--rd-text-secondary, #4A5850)', textDecoration: 'none' }}>
                Home
              </Link>
              <span style={{ margin: '0 8px' }}>/</span>
              <Link
                href="/academy"
                style={{ color: 'var(--rd-text-secondary, #4A5850)', textDecoration: 'none' }}
              >
                Forex Academy
              </Link>
              <span style={{ margin: '0 8px' }}>/</span>
              <span style={{ color: 'var(--rd-gold-text, #9A6F1B)', fontWeight: 600 }}>
                Lesson {String(lesson.globalNum).padStart(2, '0')}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  padding: '3px 9px',
                  borderRadius: '3px',
                  backgroundColor: 'var(--rd-badge-active-bg, #E3EFE8)',
                  color: 'var(--rd-badge-active-color, #1E5E3E)',
                  border: '1px solid var(--rd-badge-active-border, #B8D8C5)',
                }}
              >
                100% Free Access
              </span>
              {lesson.isDraft && (
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    padding: '3px 9px',
                    borderRadius: '3px',
                    backgroundColor: 'var(--rd-badge-exp-bg, #F5ECD7)',
                    color: 'var(--rd-badge-exp-color, #8A6218)',
                    border: '1px solid var(--rd-badge-exp-border, #E2CA96)',
                  }}
                >
                  Draft Placeholder
                </span>
              )}
            </div>
          </nav>

          {lesson.isDraft && (
            <div
              role="note"
              style={{
                marginBottom: '28px',
                padding: '16px 20px',
                borderRadius: '5px',
                border: '1px solid var(--rd-badge-exp-border, #DFC99B)',
                background: 'var(--rd-badge-exp-bg, #F6EFE0)',
                fontSize: '13.5px',
                lineHeight: 1.6,
                color: 'var(--rd-badge-exp-color, #5C4616)',
              }}
            >
              <strong>DRAFT PLACEHOLDER &mdash; CONTENT TO BE SUPPLIED:</strong> This lesson route (
              <code>/academy/lesson-{lesson.globalNum}</code>) has been provisioned as part of the
              40-lesson, 5-stage curriculum structure and is awaiting final editorial text approval.
            </div>
          )}

          {/* Voice Reader Player */}
          <div style={{ marginBottom: '28px' }}>
            <LessonVoicePlayer
              lessonId={`lesson-${lesson.globalNum}`}
              title={`Lesson ${lesson.globalNum}: ${lesson.title}`}
              summary={lesson.summary}
              objectives={lesson.objectives}
              content={lesson.content}
              example={lesson.example}
              takeaways={cheatSheet.takeaways}
              audioSrc={
                lesson.legacyLessonNum
                  ? `/audio/lessons/lesson-${lesson.legacyLessonNum}.mp3`
                  : undefined
              }
            />
          </div>

          {/* Core Learning Objectives */}
          {lesson.objectives && lesson.objectives.length > 0 && (
            <section
              aria-label="Core Learning Objectives"
              style={{
                background: 'var(--rd-bg-card, #FAF7F0)',
                border: '1px solid var(--rd-border, #E4DFD3)',
                borderRadius: '6px',
                padding: '24px 28px',
                marginBottom: '32px',
              }}
            >
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: 'var(--rd-gold-text, #9A6F1B)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.14em',
                  marginBottom: '12px',
                }}
              >
                01 / Core Learning Objectives
              </div>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: '18px',
                  fontSize: '14px',
                  color: 'var(--rd-text, #141E19)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  lineHeight: 1.6,
                }}
              >
                {lesson.objectives.map((obj, i) => (
                  <li key={i}>{obj}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Section 1: Key Concept & Theory */}
          <section
            aria-label="Key Concept & Core Theory"
            style={{
              background: 'var(--rd-bg-card, #FFFFFF)',
              border: '1px solid var(--rd-border, #E4DFD3)',
              borderRadius: '6px',
              padding: '32px',
              lineHeight: 1.8,
              fontSize: '15px',
              color: 'var(--rd-text, #141E19)',
              marginBottom: '32px',
            }}
          >
            <div
              style={{
                fontSize: '10px',
                fontWeight: 700,
                color: 'var(--rd-gold-text, #9A6F1B)',
                textTransform: 'uppercase',
                letterSpacing: '0.14em',
                marginBottom: '16px',
                borderBottom: '1px solid var(--rd-border-subtle, #EDE9DE)',
                paddingBottom: '10px',
              }}
            >
              02 / Core Concept &bull; Theoretical Foundation
            </div>
            <div
              className="lesson-prose"
              style={{ whiteSpace: 'pre-line' }}
              dangerouslySetInnerHTML={{
                __html: lesson.content.replace(/\n\n/g, '<br /><br />'),
              }}
            />
          </section>

          {/* Section 2: Technical Application Diagram */}
          <section aria-label="Technical Application" style={{ marginBottom: '32px' }}>
            <div
              style={{
                fontSize: '10px',
                fontWeight: 700,
                color: 'var(--rd-gold-text, #9A6F1B)',
                textTransform: 'uppercase',
                letterSpacing: '0.14em',
                marginBottom: '12px',
              }}
            >
              03 / Technical Application &bull; Execution Diagram
            </div>
            {renderTechnicalDiagram()}
          </section>

          {/* Section 3: Real Market Example */}
          {lesson.example && (
            <section
              aria-label="Real Market Example"
              style={{
                background: 'var(--rd-bg-subtle, #FAF7F0)',
                borderLeft: '3px solid var(--rd-gold, #D4A03C)',
                borderTop: '1px solid var(--rd-border, #E4DFD3)',
                borderRight: '1px solid var(--rd-border, #E4DFD3)',
                borderBottom: '1px solid var(--rd-border, #E4DFD3)',
                padding: '24px 28px',
                borderRadius: '0 6px 6px 0',
                marginBottom: '32px',
              }}
            >
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: 'var(--rd-gold-text, #9A6F1B)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.14em',
                  marginBottom: '8px',
                }}
              >
                04 / Real Market Example &bull; Practical Application
              </div>
              <div
                className="lesson-example-body"
                style={{
                  fontSize: '14px',
                  color: 'var(--rd-text-secondary, #4A5850)',
                  lineHeight: 1.7,
                }}
                dangerouslySetInnerHTML={{ __html: lesson.example }}
              />
            </section>
          )}

          {/* Section 4: Key Takeaways Cheat Sheet */}
          <section aria-label="Key Takeaways Cheat Sheet" style={{ marginBottom: '32px' }}>
            <LessonCheatSheet
              lessonNum={lesson.globalNum}
              title={lesson.title}
              takeaways={cheatSheet.takeaways}
              proTip={cheatSheet.proTip}
            />
          </section>

          {/* Section 5: Comprehension Check */}
          <section aria-label="Knowledge Assessment">
            <LessonQuiz
              lessonId={lesson.id}
              globalNum={lesson.globalNum}
              quiz={quizQuestions}
              nextLessonNum={nextLessonNum}
            />
          </section>

          {/* Prev / Next Navigation Controls */}
          <div
            style={{
              marginTop: '40px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              paddingTop: '24px',
              borderTop: '1px solid var(--rd-border, #E4DFD3)',
            }}
          >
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

            {nextLessonNum ? (
              <Link
                href={`/academy/lesson-${nextLessonNum}`}
                className="rd-btn-gold"
                style={{ fontSize: '13px', textDecoration: 'none' }}
              >
                <span>Next: Lesson {String(nextLessonNum).padStart(2, '0')}</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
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
          </div>
        </article>
      </CourseProgressGate>

      <CTABand />
    </div>
  );
}
