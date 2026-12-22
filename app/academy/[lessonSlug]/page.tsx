import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { cookies } from 'next/headers';
import { getLessonById } from '@/lib/curriculum';
import LessonQuiz from '@/components/LessonQuiz';
import CourseProgressGate from '@/components/CourseProgressGate';
import LessonVoicePlayer from '@/components/academy/LessonVoicePlayer';
import LessonBottomNav from '@/components/academy/LessonBottomNav';
import {
  SmcLiquiditySweepDiagram,
  FvgOrderBlockDiagram,
  SessionKillzonesDiagram,
  RiskRewardMatrixDiagram,
  VolumeProfileDiagram,
  LiquidityHeatmapDiagram,
  DeltaAbsorptionDiagram,
  FootprintClusterDiagram,
  NetGammaExposureDiagram,
  OrderFlowIctConfluenceDiagram,
} from '@/components/academy/TradingDiagrams';
import { getQuizForLesson, getCheatSheetData, toPublicQuizQuestions } from '@/lib/quizData';
import { CURRICULUM_TOTAL_LESSONS } from '@/lib/site-data';
import { RELEASE_POLICY } from '@/lib/release-policy';
import { createClient } from '@/lib/supabase/server';
import { AUTH_COOKIE_NAME, verifySession } from '@/lib/auth';
import { getSupabaseServiceClient, hasAdminMasterCookie } from '@/lib/admin';
import { loadMemberProfile } from '@/lib/server/member-profile';
import { evaluateLessonAccess } from '@/lib/curriculum-firewall';
import { loadAuthoritativeSchoolState } from '@/lib/server/school-cookie';
import { getPartnerRotationState } from '@/lib/server/partner-store';
import PageHero from '@/components/shared/PageHero';
import RiskNoticeStrip from '@/components/shared/RiskNoticeStrip';
import CTABand from '@/components/shared/CTABand';

export const dynamic = 'force-dynamic';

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
    title: `Lesson ${String(lesson.globalNum).padStart(2, '0')}: ${lesson.title} | Velarion Gold & Forex Academy`,
    description: `${lesson.summary} Master Spot Gold (XAU/USD) institutional trading mechanics with Velarion Academy.`,
    openGraph: {
      title: `Lesson ${String(lesson.globalNum).padStart(2, '0')}: ${lesson.title} | Velarion Gold & Forex Academy`,
      description: `${lesson.summary} Master Spot Gold (XAU/USD) institutional trading mechanics with Velarion Academy.`,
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
      const profile = await loadMemberProfile(supabase, data.user);
      isAdmin = profile.isAdmin;
      profileMt5Id = profile.mt5AccountId;
      isFunded = profile.isFunded;
    }
  } catch {
    // fallback
  }

  // 2. Check legacy signed session / admin secret
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  const session = token ? await verifySession(token) : null;
  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  const isOwner = Boolean(
    hasAdminMasterCookie(adminToken) ||
    session?.role === 'admin' ||
    isAdmin
  );

  const isAuthenticated = Boolean(
    supabaseUser ||
    session ||
    isOwner
  );
  const isLinked = Boolean(isOwner || profileMt5Id);
  const effectiveFunded = Boolean(isOwner || isFunded);
  const userKey = supabaseUser?.id || (isOwner ? 'admin' : null);

  // Read authoritative completed lessons from academy_progress (or safe admin/dev fallback)
  const { state: schoolState } = await loadAuthoritativeSchoolState({
    cookieStore,
    userKey,
    serviceClient: getSupabaseServiceClient(),
    lessonNum: lesson.globalNum,
  });
  const initialCompletedLessons = schoolState.completedLessons;
  const partnerState = await getPartnerRotationState();
  const serverFirewall = evaluateLessonAccess({
    lessonNum: lesson.globalNum,
    completedLessons: initialCompletedLessons,
    isAuthenticated,
    isLinked,
    isFunded: effectiveFunded,
    isAdmin: isOwner,
    activePartnerCode: partnerState.activeCode,
  });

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
  const nextLessonNum = lesson.globalNum < CURRICULUM_TOTAL_LESSONS ? lesson.globalNum + 1 : null;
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
      : lesson.globalNum <= 40
      ? 'Stage 05 • Psychology & System Evaluation'
      : 'Stage 06 • Order Flow, Microstructure & GEX';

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
    if (lesson.globalNum === 41 || lesson.globalNum === 47 || lesson.globalNum === 48) {
      return <OrderFlowIctConfluenceDiagram />;
    }
    if (lesson.globalNum === 42) {
      return <VolumeProfileDiagram />;
    }
    if (lesson.globalNum === 43) {
      return <LiquidityHeatmapDiagram />;
    }
    if (lesson.globalNum === 44) {
      return <DeltaAbsorptionDiagram />;
    }
    if (lesson.globalNum === 45) {
      return <FootprintClusterDiagram />;
    }
    if (lesson.globalNum === 46) {
      return <NetGammaExposureDiagram />;
    }
    if (lesson.globalNum === 24 || legacyNum === 1) {
      return <SessionKillzonesDiagram />;
    }
    if (lesson.globalNum === 25 || legacyNum === 2 || legacyNum === 14 || legacyNum === 17) {
      return <SmcLiquiditySweepDiagram />;
    }
    if (lesson.globalNum === 26 || legacyNum === 3 || legacyNum === 15 || legacyNum === 18) {
      return <FvgOrderBlockDiagram />;
    }
    if (lesson.globalNum === 27 || lesson.globalNum === 29 || legacyNum === 4 || legacyNum === 5 || legacyNum === 23) {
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

  const cheatSheet = getCheatSheetData(lesson.globalNum, lesson.title);
  const quizQuestions =
    lesson.isDraft && lesson.quiz ? [lesson.quiz] : getQuizForLesson(lesson.globalNum, lesson.quiz);
  const publicQuizQuestions = toPublicQuizQuestions(quizQuestions);

  const heroActions = [
    {
      label: 'Jump to Exam',
      href: '#lesson-assessment',
      variant: 'gold' as const,
      showArrow: true,
    },
    {
      label: `All ${CURRICULUM_TOTAL_LESSONS} Lessons`,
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
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(courseJsonLd)
            .replace(/</g, '\\u003c')
            .replace(/>/g, '\\u003e')
            .replace(/&/g, '\\u0026'),
        }}
      />

      <PageHero
        eyebrowPrimary={stageLabel}
        eyebrowSecondary={`Lesson ${String(lesson.globalNum).padStart(2, '0')} of ${CURRICULUM_TOTAL_LESSONS} • ${estReadingTime}`}
        title={lesson.title}
        description={lesson.summary}
        actions={heroActions}
      />

      <RiskNoticeStrip />

      <CourseProgressGate
        lessonNum={lesson.globalNum}
        isAuthenticated={isAuthenticated}
        isLinked={isLinked}
        isFunded={effectiveFunded}
        isAdmin={isOwner}
        initialCompletedLessons={initialCompletedLessons}
      >
        {serverFirewall.allowed ? (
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
              {CURRICULUM_TOTAL_LESSONS}-lesson, 6-stage curriculum structure and is awaiting final editorial text approval.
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

          {/* Core Learning Objectives (Warm Ivory Highlight Panel) */}
          {lesson.objectives && lesson.objectives.length > 0 && (
            <section
              aria-label="Core Learning Objectives"
              className="velarion-panel-ivory"
              style={{
                marginBottom: '32px',
              }}
            >
              <div
                className="panel-eyebrow"
                style={{
                  marginBottom: '12px',
                }}
              >
                01 / Core Learning Objectives
              </div>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: '18px',
                  fontSize: '14.5px',
                  color: '#1D3228',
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
              background: 'var(--bg-surface-1, #101D17)',
              border: '1px solid var(--border-default, #2A4035)',
              borderRadius: '6px',
              padding: '32px',
              lineHeight: 1.8,
              fontSize: '15.5px',
              color: 'var(--text-primary, #E9EEE9)',
              marginBottom: '32px',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: 'var(--accent-gold, #D8B45E)',
                textTransform: 'uppercase',
                letterSpacing: '0.14em',
                marginBottom: '16px',
                borderBottom: '1px solid var(--border-subtle, #1C3328)',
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

          {/* Section 3: Real Market Example & Key Takeaways */}
          {lesson.example && (
            <section
              aria-label="Real Market Example"
              className="velarion-panel-takeaway"
              style={{
                marginBottom: '32px',
              }}
            >
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: 'var(--accent-gold, #D8B45E)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.14em',
                  marginBottom: '10px',
                }}
              >
                04 / Real Market Example &bull; Practical Application
              </div>
              <div
                className="lesson-example-body"
                style={{
                  fontSize: '14.5px',
                  color: '#A9B7AD',
                  lineHeight: 1.75,
                }}
                dangerouslySetInnerHTML={{ __html: lesson.example }}
              />
            </section>
          )}

          {/* Section 4: Key Takeaways & Desk Pro Tip */}
          {cheatSheet && cheatSheet.takeaways.length > 0 && (
            <section
              aria-label="Key Takeaways and Desk Pro Tip"
              className="velarion-panel-ivory"
              style={{ marginBottom: '32px' }}
            >
              <div className="panel-eyebrow" style={{ marginBottom: '12px' }}>
                05 / Key Takeaways &amp; Execution Rule
              </div>
              <ul
                style={{
                  margin: '0 0 16px',
                  paddingLeft: '18px',
                  fontSize: '14px',
                  color: '#1D3228',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '7px',
                  lineHeight: 1.55,
                }}
              >
                {cheatSheet.takeaways.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
              {cheatSheet.proTip && (
                <div
                  style={{
                    borderTop: '1px solid rgba(20, 36, 28, 0.14)',
                    paddingTop: '12px',
                    fontSize: '13.5px',
                    color: '#14241C',
                    lineHeight: 1.55,
                  }}
                >
                  <strong>Desk Pro Tip: </strong>
                  {cheatSheet.proTip}
                </div>
              )}
            </section>
          )}

          {/* Certified Unit Assessment — Independent, unassisted knowledge evaluation */}
          <section aria-label="Certified Unit Assessment" style={{ marginTop: '36px' }}>
            <LessonQuiz
              lessonId={lesson.id}
              globalNum={lesson.globalNum}
              quiz={publicQuizQuestions}
              nextLessonNum={nextLessonNum}
              isAdmin={isOwner}
              isLinked={isLinked}
              isFunded={effectiveFunded}
            />
          </section>

          {/* Prev / Next Navigation Controls — Next is locked until exam is passed */}
          <LessonBottomNav
            currentLessonNum={lesson.globalNum}
            prevLessonNum={prevLessonNum}
            nextLessonNum={nextLessonNum}
            initialCompleted={initialCompletedLessons}
            isAdmin={isOwner}
          />
        </article>
        ) : null}
      </CourseProgressGate>

      <CTABand />
    </div>
  );
}
