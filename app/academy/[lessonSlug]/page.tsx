import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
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
  DiagramTeaserPreview
} from '@/components/academy/TradingDiagrams';
import { getQuizForLesson, getCheatSheetData } from '@/lib/quizData';
import { evaluateLessonAccess, FirewallGateReason } from '@/lib/curriculum-firewall';
import { RELEASE_POLICY } from '@/lib/release-policy';
import { isStaffAdmin } from '@/lib/admin';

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
      title: 'Lesson Not Found | Velarion Forex School'
    };
  }

  if (!RELEASE_POLICY.courseDeliveryEnabled) {
    return {
      title: 'Curriculum Preview | Velarion',
      description: 'Preview gold-market education topics. Full lesson delivery is not available in this release.',
      robots: { index: false, follow: true },
    };
  }

  return {
    title: `Lesson ${lesson.globalNum}: ${lesson.title} | Velarion Forex School`,
    description: lesson.summary,
    openGraph: {
      title: `Lesson ${lesson.globalNum}: ${lesson.title} | Velarion Forex School`,
      description: lesson.summary,
      url: `${process.env.NEXT_PUBLIC_SITE_URL || 'https://velarion-one.vercel.app'}/academy/lesson-${lesson.globalNum}`,
      type: 'article',
    },
    robots: { index: true, follow: true }
  };
}

export default async function LessonPage({ params }: LessonPageProps) {
  const { lessonSlug } = await params;
  const lesson = getLessonById(lessonSlug);

  if (!lesson) {
    notFound();
  }

  if (!RELEASE_POLICY.courseDeliveryEnabled) {
    return (
      <main style={{ maxWidth: '760px', margin: '72px auto', padding: '0 24px', color: 'var(--text-primary)' }}>
        <span className="section-eyebrow">Curriculum preview</span>
        <h1 style={{ fontSize: '30px', margin: '12px 0' }}>Full lessons are not available yet.</h1>
        <p style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          Velarion currently offers a short curriculum preview. No broker account, MT5 ID, or deposit is needed to view it.
        </p>
        <Link href="/school-preview" className="btn btn-primary">View the curriculum preview →</Link>
      </main>
    );
  }

  const cookieStore = await cookies();

  // 1. Retrieve completed lessons from verified server session cookie
  const completedCookie = cookieStore.get('velarion_completed_lessons')?.value;
  let completedLessons: number[] = [];
  if (completedCookie) {
    try {
      const parsed = JSON.parse(completedCookie);
      if (Array.isArray(parsed)) {
        completedLessons = parsed.filter((n): n is number => typeof n === 'number' && n >= 1 && n <= 40);
      }
    } catch {
      // ignore parsing failure
    }
  }

  // 2. Check Supabase Auth & Verified Profile
  let isAdmin = false;
  let isFunded = false;
  let mt5AccountId: string | null = null;

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('status, is_admin, mt5_account_id, is_funded')
        .eq('id', data.user.id)
        .maybeSingle();

      isAdmin = Boolean(profile?.is_admin) || isStaffAdmin(data.user.email);
      isFunded = Boolean(profile?.is_funded) || isAdmin;
      mt5AccountId = profile?.mt5_account_id || null;
    }
  } catch {
    // Supabase fallback
  }

  // 3. Check Admin Master Token
  const adminSecret = process.env.ADMIN_MASTER_SECRET;
  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  const isOwner = Boolean(
    (adminSecret && adminToken === adminSecret) ||
    isAdmin
  );

  const isLinked = Boolean(
    isOwner ||
    mt5AccountId ||
    cookieStore.get('velarion_mt5_account')?.value
  );

  // 4. Evaluate Server-Authoritative Content Firewall
  const firewall = evaluateLessonAccess({
    lessonNum: lesson.globalNum,
    completedLessons,
    isLinked,
    isFunded,
    isAdmin: isOwner,
  });

  const isLocked = !firewall.allowed;
  const gateReason: FirewallGateReason = firewall.gateReason;
  const nextRequiredLesson = firewall.requiredLessonNum || firewall.nextAllowedLesson;

  const prevLessonNum = lesson.globalNum > 1 ? lesson.globalNum - 1 : null;
  const nextLessonNum = lesson.globalNum < 40 ? lesson.globalNum + 1 : null;
  const legacyNum = lesson.legacyLessonNum ?? lesson.globalNum;
  const wordCount = lesson.content ? lesson.content.split(/\s+/).length : 500;
  const estReadingTime = `${Math.max(3, Math.ceil(wordCount / 180))} min read`;

  // First introductory paragraph for SEO crawlers and preview
  const firstParagraph = lesson.content
    ? lesson.content.split('\n\n')[0]
    : lesson.summary;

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
      name: 'Velarion',
      url: process.env.NEXT_PUBLIC_SITE_URL || 'https://velarion-one.vercel.app'
    }
  };

  // Select appropriate technical diagram based on lesson topic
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
        <div style={{
          background: 'var(--bg-surface-2)',
          border: '1px solid var(--border-default)',
          borderRadius: 'var(--radius-xs)',
          padding: '16px',
          overflowX: 'auto'
        }}>
          <div dangerouslySetInnerHTML={{ __html: lesson.diagram }} />
        </div>
      );
    }

    return <SmcLiquiditySweepDiagram />;
  };

  const cheatSheet = getCheatSheetData(legacyNum, lesson.title);
  const quizQuestions = lesson.isDraft && lesson.quiz
    ? [lesson.quiz]
    : getQuizForLesson(legacyNum, lesson.quiz);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(courseJsonLd) }}
      />

      <CourseProgressGate lessonNum={lesson.globalNum}>
      <article className="lesson-content" style={{ maxWidth: '820px', margin: '40px auto 80px', padding: '0 20px' }}>
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '20px' }}>
          <Link href="/" style={{ color: 'var(--text-secondary)' }}>Home</Link>
          <span style={{ margin: '0 8px' }}>/</span>
          <Link href="/academy" style={{ color: 'var(--text-secondary)' }}>Forex School</Link>
          <span style={{ margin: '0 8px' }}>/</span>
          <span style={{ color: 'var(--accent-gold)' }}>Lesson {lesson.globalNum}</span>
        </nav>

        {/* Lesson Header */}
        <header style={{ marginBottom: '32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px', flexWrap: 'wrap' }}>
            <span className={`status-badge ${
              lesson.level === 'beginner'
                ? 'status-completed'
                : lesson.level === 'intermediate'
                ? 'status-warning'
                : 'status-danger'
            }`}>
              {lesson.globalNum <= 9
                ? 'STAGE 01 \u2022 FOREX FUNDAMENTALS'
                : lesson.globalNum <= 18
                ? 'STAGE 02 \u2022 TECHNICAL ANALYSIS & EXECUTION'
                : lesson.globalNum <= 26
                ? 'STAGE 03 \u2022 MARKET STRUCTURE & SMART MONEY CONCEPTS'
                : lesson.globalNum <= 33
                ? 'STAGE 04 \u2022 TRADING STRATEGIES & RISK ARCHITECTURE'
                : 'STAGE 05 \u2022 PSYCHOLOGY & SYSTEM EVALUATION'}
            </span>

            <span className="status-badge status-completed">
              FREE EDUCATIONAL ACCESS
            </span>

            {lesson.isDraft && (
              <span className="status-badge status-warning">
                DRAFT PLACEHOLDER
              </span>
            )}

            <span className="mono-nums" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Lesson {lesson.globalNum} of 40
            </span>
            <span className="mono-nums" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              &bull; {estReadingTime}
            </span>
          </div>

          <h1 style={{ fontFamily: 'var(--font-display, var(--font-serif, Georgia, serif))', fontSize: 'clamp(28px, 3.5vw, 36px)', fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.25, marginBottom: '14px', letterSpacing: '-0.01em' }}>
            {lesson.title}
          </h1>

          <p style={{ fontSize: '15px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            {lesson.summary}
          </p>

          {lesson.isDraft && (
            <div
              role="note"
              style={{
                marginTop: '16px',
                padding: '14px 18px',
                borderRadius: 'var(--rd-radius-sm)',
                border: '1px solid rgba(212, 160, 60, 0.55)',
                background: 'rgba(212, 160, 60, 0.12)',
                fontSize: '13px',
                lineHeight: 1.6,
                color: 'var(--text-primary)',
              }}
            >
              <strong>DRAFT PLACEHOLDER &mdash; CONTENT TO BE SUPPLIED:</strong> This lesson route (<code>/academy/lesson-{lesson.globalNum}</code>) has been provisioned as part of the 40-lesson, 5-stage curriculum structure and is awaiting final editorial text approval.
            </div>
          )}
        </header>

        <LessonVoicePlayer
          lessonId={`lesson-${lesson.globalNum}`}
          title={`Lesson ${lesson.globalNum}: ${lesson.title}`}
          summary={lesson.summary}
          objectives={lesson.objectives}
          content={lesson.content}
          example={lesson.example}
          takeaways={cheatSheet.takeaways}
          audioSrc={lesson.legacyLessonNum ? `/audio/lessons/lesson-${lesson.legacyLessonNum}.mp3` : undefined}
        />

        {/* Learning Objectives */}
        {lesson.objectives && lesson.objectives.length > 0 && (
          <section aria-label="Core Learning Objectives" style={{
            background: 'var(--bg-surface-1)',
            border: '1px solid var(--border-accent)',
            borderRadius: 'var(--radius-xs)',
            padding: '20px 24px',
            marginBottom: '32px'
          }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-gold)', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '10px' }}>
              Core Learning Objectives
            </div>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13.5px', color: 'var(--text-primary)', display: 'flex', flexDirection: 'column', gap: '8px', lineHeight: 1.5 }}>
              {lesson.objectives.map((obj, i) => (
                <li key={i}>{obj}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Gated Paywall View vs Full Content View */}
        {isLocked ? (
          <div style={{ position: 'relative', marginBottom: '40px' }}>
            {/* Introductory Teaser Paragraph for SEO Crawlers */}
            <div style={{
              background: 'var(--bg-surface-1)',
              border: '1px solid var(--border-default)',
              borderRadius: 'var(--radius-xs)',
              padding: '24px 28px',
              marginBottom: '24px'
            }}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '10px' }}>
                Lesson {lesson.globalNum} Overview
              </div>
              <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', lineHeight: 1.7, margin: 0 }}>
                {firstParagraph}
              </p>
            </div>

            {/* Blurred SVG Diagram Preview */}
            <DiagramTeaserPreview lessonNum={lesson.globalNum} />

                        {/* Checkpoint 00: Sequential Progression Firewall */}
            {gateReason === 'sequence_locked' && (
              <div className="lesson-unlock-card" style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-accent, #e1c47c)',
                borderRadius: 'var(--radius-xs)',
                padding: '36px 32px',
                textAlign: 'center',
                boxShadow: '0 20px 48px rgba(0, 0, 0, 0.5)'
              }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '6px 14px', background: 'var(--accent-gold-subtle)', border: '1px solid var(--border-accent)', borderRadius: 'var(--radius-xs)', marginBottom: '20px' }}>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-gold)', letterSpacing: '0.8px', textTransform: 'uppercase', fontFamily: 'monospace' }}>
                    CURRICULUM FIREWALL / SEQUENTIAL PROGRESS REQUIRED
                  </span>
                </div>

                <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px', letterSpacing: '-0.3px' }}>
                  Lesson {lesson.globalNum} Is Locked
                </h2>

                <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: '580px', margin: '0 auto 24px' }}>
                  To ensure mathematical discipline and eliminate premature losses, curriculum units must be completed in sequential order. You must complete and pass <strong>Lesson {nextRequiredLesson}</strong> before this unit unlocks.
                </p>

                <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', flexWrap: 'wrap' }}>
                  <Link
                    href={`/academy/lesson-${nextRequiredLesson}`}
                    className="btn btn-primary"
                    style={{ padding: '12px 24px', fontSize: '14px' }}
                  >
                    Resume Lesson {nextRequiredLesson} &rarr;
                  </Link>
                  <Link
                    href="/school"
                    className="btn btn-secondary"
                    style={{ padding: '12px 24px', fontSize: '14px' }}
                  >
                    View Curriculum Overview &rarr;
                  </Link>
                </div>

                <div style={{ marginTop: '20px', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Current verified progress: {completedLessons.length} of 40 lessons certified.
                </div>
              </div>
            )}

            {/* Checkpoint 01: Account Link Required (Lessons 3 to 5) */}
            {gateReason === 'link_required' && (
              <div className="lesson-unlock-card" style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-accent, #e1c47c)',
                borderRadius: 'var(--radius-xs)',
                padding: '36px 32px',
                textAlign: 'center',
                boxShadow: '0 20px 48px rgba(0, 0, 0, 0.5)'
              }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '6px 14px', background: 'rgba(56, 189, 248, 0.12)', border: '1px solid rgba(56, 189, 248, 0.35)', borderRadius: 'var(--radius-xs)', marginBottom: '20px' }}>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#38bdf8', letterSpacing: '0.8px', textTransform: 'uppercase', fontFamily: 'monospace' }}>
                    LESSON ACCESS NOT AVAILABLE
                  </span>
                </div>

                <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px', letterSpacing: '-0.3px' }}>
                  More lessons are not available yet
                </h2>

                <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: '580px', margin: '0 auto 24px' }}>
                  The current release provides a curriculum preview only. Account linking and full lesson delivery are not available. You do not need to deposit or submit an MT5 ID to view the preview.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '480px', margin: '0 auto 28px', textAlign: 'left', fontSize: '13px', color: 'var(--text-primary)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ color: 'var(--accent-gold)', fontWeight: 800 }}>[+]</span>
                    <span><strong>JustMarkets</strong>: A separate broker that manages its own accounts and orders.</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ color: 'var(--accent-gold)', fontWeight: 800 }}>[+]</span>
                    <span><strong>Velarion</strong>: An independent education and affiliate platform.</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ color: 'var(--accent-gold)', fontWeight: 800 }}>[+]</span>
                    <span><strong>Current status</strong>: Account verification and trading are unavailable.</span>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', flexWrap: 'wrap' }}>
                  <Link
                    href="/school-preview"
                    className="btn btn-primary"
                    style={{ padding: '12px 24px', fontSize: '14px' }}
                  >
                    Forex School Syllabus &rarr;
                  </Link>
                  <Link
                    href="/how-it-works"
                    className="btn btn-outline-gold"
                    style={{ padding: '12px 24px', fontSize: '14px' }}
                  >
                    How it works &rarr;
                  </Link>
                </div>

                <div style={{ marginTop: '20px', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Velarion may receive referral or trading-volume compensation if you use our JustMarkets link.
                </div>
              </div>
            )}

            {/* Checkpoint 02: Deposit Required (Lessons 6 to 30) */}
            {gateReason === 'deposit_required' && (
              <div className="lesson-unlock-card" style={{
                background: 'linear-gradient(180deg, rgba(20, 84, 55, 0.12) 0%, rgba(15, 23, 42, 0.95) 100%)',
                border: '1px solid var(--border-accent, #e1c47c)',
                borderRadius: 'var(--radius-xs)',
                padding: '36px 32px',
                textAlign: 'center',
                boxShadow: '0 20px 48px rgba(0, 0, 0, 0.65)'
              }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '6px 14px', background: 'var(--accent-gold-subtle)', border: '1px solid var(--border-accent)', borderRadius: 'var(--radius-xs)', marginBottom: '20px' }}>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-gold)', letterSpacing: '0.8px', textTransform: 'uppercase', fontFamily: 'monospace' }}>
                    MORE LESSONS NOT AVAILABLE
                  </span>
                </div>

                <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px', letterSpacing: '-0.3px' }}>
                  Lesson content is not available yet
                </h2>

                <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: '580px', margin: '0 auto 24px' }}>
                  The current release does not provide full lesson delivery or automated trading. A deposit will not unlock Velarion features.
                </p>

                {/* 4 Compelling Value Drivers */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '520px', margin: '0 auto 28px', textAlign: 'left', fontSize: '13px', color: 'var(--text-primary)' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                    <span style={{ color: 'var(--accent-gold)', fontWeight: 800, flexShrink: 0 }}>[+]</span>
                    <span><strong>Broker services</strong>: JustMarkets manages its own accounts and orders.</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                    <span style={{ color: 'var(--accent-gold)', fontWeight: 800, flexShrink: 0 }}>[+]</span>
                    <span><strong>Velarion</strong>: Independent education and affiliate platform.</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                    <span style={{ color: 'var(--accent-gold)', fontWeight: 800, flexShrink: 0 }}>[+]</span>
                    <span><strong>Curriculum</strong>: Preview only.</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                    <span style={{ color: '#10B981', fontWeight: 800, flexShrink: 0 }}>[+]</span>
                    <span><strong>Trading</strong>: Not available in this release.</span>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', flexWrap: 'wrap' }}>
                  <Link
                    href="/school-preview"
                    className="btn btn-primary"
                    style={{ padding: '12px 24px', fontSize: '14px' }}
                  >
                    Forex School Syllabus &rarr;
                  </Link>
                  <Link
                    href="/how-it-works"
                    className="btn btn-outline-gold"
                    style={{ padding: '12px 24px', fontSize: '14px' }}
                  >
                    How it works &rarr;
                  </Link>
                </div>

                <div style={{ marginTop: '20px', fontSize: '12px', color: 'var(--text-muted)' }}>
                  No deposit or account ID is needed to view the curriculum preview.
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ============================================================== */
          /* FULL LESSON CONTENT & ASSESSMENTS (UNLOCKED)                   */
          /* ============================================================== */
          <>
            {/* Section 1: Key Concept & Theory */}
            <section aria-label="Key Concept & Core Theory" className="panel-card" style={{ padding: '32px', lineHeight: 1.75, fontSize: '15px', color: 'var(--text-primary)', marginBottom: '32px' }}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '16px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '8px' }}>
                Core Concept &bull; Theoretical Foundation
              </div>
              <div
                style={{ whiteSpace: 'pre-line' }}
                dangerouslySetInnerHTML={{ __html: lesson.content.replace(/\n\n/g, '<br /><br />') }}
              />
            </section>

            {/* Section 2: Technical Application / Custom Dark-Mode SVG Diagram */}
            <section aria-label="Technical Application" style={{ marginBottom: '32px' }}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-gold)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '12px' }}>
                Technical Application &bull; Execution Diagram
              </div>
              {renderTechnicalDiagram()}
            </section>

            {/* Section 3: Real Market Example */}
            {lesson.example && (
              <section aria-label="Real Market Example" style={{
                background: 'var(--bg-surface-1)',
                borderLeft: '4px solid var(--accent-gold)',
                borderTop: '1px solid var(--border-default)',
                borderRight: '1px solid var(--border-default)',
                borderBottom: '1px solid var(--border-default)',
                padding: '20px 24px',
                borderRadius: '0 var(--radius-xs) var(--radius-xs) 0',
                marginBottom: '32px'
              }}>
                <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-gold)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
                  Real Market Example &bull; XAUUSD Execution
                </div>
                <div
                  style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.65 }}
                  dangerouslySetInnerHTML={{ __html: lesson.example }}
                />
              </section>
            )}

            {/* Section 4: Shareable Key Takeaways Cheat Sheet */}
            <section aria-label="Key Takeaways Cheat Sheet">
              <LessonCheatSheet
                lessonNum={lesson.globalNum}
                title={lesson.title}
                takeaways={cheatSheet.takeaways}
                proTip={cheatSheet.proTip}
              />
            </section>

            {/* Section 5: Interactive 3-Question Micro-Assessment */}
            <section aria-label="Knowledge Assessment">
              <LessonQuiz
                lessonId={lesson.id}
                globalNum={lesson.globalNum}
                quiz={quizQuestions}
                nextLessonNum={nextLessonNum}
              />
            </section>
          </>
        )}

        {/* Release status after the introductory preview topic */}
        {lesson.globalNum === 2 && (
          <section
            style={{
              marginTop: '36px',
              background: 'linear-gradient(135deg, rgba(212, 175, 55, 0.08) 0%, rgba(15, 23, 42, 0.7) 100%)',
              border: '1px solid var(--accent-gold, #D4AF37)',
              borderRadius: '8px',
              padding: '28px',
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '4px 10px', background: 'rgba(212, 175, 55, 0.15)', borderRadius: '4px', marginBottom: '12px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-gold, #D4AF37)', textTransform: 'uppercase', letterSpacing: '0.8px', fontFamily: 'monospace' }}>
                NEXT CURRICULUM MILESTONE
              </span>
            </div>
            <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Full lesson delivery is not available
            </h3>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: '680px', marginBottom: '20px' }}>
              The current site offers a curriculum preview. Account linking and verification are not available. No broker account, MT5 ID, or deposit is needed to view the preview.
            </p>
            <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' }}>
              <Link
                href="/school"
                className="btn btn-primary"
                style={{ padding: '10px 20px', fontSize: '13.5px', textDecoration: 'none', background: 'var(--accent-gold)', color: '#030712', fontWeight: 700 }}
              >
                Forex School Syllabus &rarr;
              </Link>
              <Link
                href="/how-it-works"
                className="btn btn-secondary"
                style={{ padding: '10px 20px', fontSize: '13.5px', textDecoration: 'none' }}
              >
                How it works &rarr;
              </Link>
            </div>
          </section>
        )}

        {/* Milestone 2 Checkpoint: After Finishing Lesson 5 */}
        {lesson.globalNum === 5 && (
          <section
            style={{
              marginTop: '36px',
              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(15, 23, 42, 0.8) 100%)',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              borderRadius: '8px',
              padding: '32px 28px',
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '4px 10px', background: 'rgba(16, 185, 129, 0.15)', borderRadius: '4px', marginBottom: '12px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-green, #10B981)', textTransform: 'uppercase', letterSpacing: '0.8px', fontFamily: 'monospace' }}>
                NEXT CURRICULUM MILESTONE
              </span>
            </div>
            <h3 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Progress to Advanced SMC Mastery
            </h3>
            <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: '720px', marginBottom: '16px' }}>
              Complete the quiz above to advance. Master Lessons 1 through 5, then link your JustMarkets MT5 account to unlock all 40 lessons and activate the autonomous AI trading terminal.
            </p>

            <div style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: '6px', padding: '16px 20px', marginBottom: '22px' }}>
              <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-gold)', marginBottom: '6px' }}>
                Zero Subscription Tuition
              </div>
              <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                All 40 quantitative lessons are fully partner-subsidized when you open and fund an MT5 account on JustMarkets using code tohstb0d83.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' }}>
              <Link
                href="/school"
                className="btn btn-primary"
                style={{ padding: '11px 22px', fontSize: '13.5px', background: 'var(--accent-gold)', color: '#030712', fontWeight: 700, textDecoration: 'none' }}
              >
                Forex School Syllabus &rarr;
              </Link>
              <Link
                href="/how-it-works"
                className="btn btn-secondary"
                style={{ padding: '11px 22px', fontSize: '13.5px', textDecoration: 'none', background: 'var(--bg-surface-2)', color: 'var(--text-primary)', border: '1px solid var(--border-default)' }}
              >
                How it works &rarr;
              </Link>
              <Link
                href="/school-preview"
                className="btn btn-ghost"
                style={{ padding: '11px 18px', fontSize: '13.5px', color: 'var(--text-muted)' }}
              >
                Preview curriculum &rarr;
              </Link>
            </div>
          </section>
        )}

        {/* Prev / Next Navigation Controls */}
        <div style={{
          marginTop: '40px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingTop: '20px',
          borderTop: '1px solid var(--border-default)'
        }}>
          {prevLessonNum ? (
            <Link
              href={`/academy/lesson-${prevLessonNum}`}
              className="btn btn-secondary"
              style={{ fontSize: '13px' }}
            >
              &larr; Previous (Lesson {prevLessonNum})
            </Link>
          ) : (
            <div />
          )}

          {nextLessonNum ? (
            <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
              Pass this lesson&apos;s assessment to unlock the next lesson.
            </span>
          ) : (
            <Link
              href="/academy"
              className="btn btn-primary"
              style={{ fontSize: '13px' }}
            >
              Return to Catalog &rarr;
            </Link>
          )}
        </div>

        {/* Affiliate disclosure */}
        <aside style={{
          marginTop: '36px',
          background: 'var(--bg-surface-1)',
          border: '1px solid var(--border-default)',
          borderRadius: 'var(--radius-xs)',
          padding: '18px 22px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px'
        }}>
          <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', maxWidth: '520px' }}>
            Velarion is an independent education and affiliate platform. JustMarkets provides brokerage services. Velarion may receive referral or trading-volume compensation if you use its partner link.
          </div>
          <a
            href="https://one.justmarkets.link/a/tohstb0d83"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-outline-gold"
            style={{ fontSize: '12px', padding: '6px 14px' }}
          >
            Optional: visit JustMarkets &rarr;
          </a>
        </aside>
      </article>
      </CourseProgressGate>
    </>
  );
}
