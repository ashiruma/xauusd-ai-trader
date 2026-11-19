'use client';

import React from 'react';
import Link from 'next/link';
import { CURRICULUM_STAGES, CURRICULUM_TOTAL_LESSONS, CURRICULUM_TOTAL_STAGES } from '@/lib/site-data';
import { getLessonsSummary } from '@/lib/curriculum';
import PageHero from '@/components/shared/PageHero';
import RiskNoticeStrip from '@/components/shared/RiskNoticeStrip';
import CTABand from '@/components/shared/CTABand';

export default function SyllabusAtAGlancePage() {
  const allLessons = getLessonsSummary();

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  return (
    <div className="rd-page">
      <PageHero
        id="syllabus-hero-title"
        eyebrowPrimary="Forex &amp; Order Flow Academy"
        eyebrowSecondary={`Syllabus at a Glance \u2022 ${CURRICULUM_TOTAL_LESSONS} Lessons`}
        title={`The Complete ${CURRICULUM_TOTAL_LESSONS}-Lesson Syllabus at a Glance`}
        description={`All ${CURRICULUM_TOTAL_LESSONS} lessons across ${CURRICULUM_TOTAL_STAGES} progressive stages—from currency fundamentals and ICT structure to Volume Profile, Liquidity Heatmaps, Footprint Clusters, and Net Gamma Exposure (GEX)—on a single printable reference sheet.`}
        actions={[
          { label: 'Back to Forex Academy', href: '/academy', variant: 'outline', showArrow: false },
          { label: 'Browse Trading Glossary', href: '/academy/glossary', variant: 'outline', showArrow: false },
        ]}
      />

      <RiskNoticeStrip />

      <section className="rd-section" aria-labelledby="syllabus-sheet-title">
        <div className="rd-container">
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: '20px',
              marginBottom: '32px',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div className="rd-eyebrow">
                <span className="rd-eyebrow-rule" aria-hidden="true" />
                <span>PRINTABLE REFERENCE SHEET</span>
              </div>
              <h2 id="syllabus-sheet-title" className="rd-h2" style={{ marginBottom: '6px' }}>
                {CURRICULUM_TOTAL_LESSONS} Structured Lessons Across {CURRICULUM_TOTAL_STAGES} Progressive Stages
              </h2>
              <p className="rd-section-intro">
                Every lesson includes learning objectives, real-market execution examples, institutional diagrams, and unassisted comprehension assessments.
              </p>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="rd-btn-outline-light"
              aria-label="Print syllabus reference sheet"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <polyline points="6 9 6 2 18 2 18 9" />
                <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                <rect x="6" y="14" width="12" height="8" />
              </svg>
              <span>Print Syllabus Sheet</span>
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
            {CURRICULUM_STAGES.map((stage) => {
              const stageLessons = allLessons.filter(
                (l) => l.globalNum >= stage.startLesson && l.globalNum <= stage.endLesson
              );

              return (
                <section
                  key={stage.stageNum}
                  aria-labelledby={`stage-heading-${stage.stageNum}`}
                  style={{
                    background: 'var(--rd-bg-card)',
                    border: '1px solid var(--rd-border)',
                    borderRadius: 'var(--rd-radius)',
                    overflow: 'hidden',
                  }}
                >
                  {/* Stage Header */}
                  <div
                    style={{
                      padding: '22px 26px',
                      background: 'var(--rd-bg-alt)',
                      borderBottom: '1px solid var(--rd-border)',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                      gap: '20px',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: '10px',
                          fontWeight: 700,
                          letterSpacing: '0.14em',
                          textTransform: 'uppercase',
                          color: 'var(--rd-gold-text)',
                          marginBottom: '4px',
                        }}
                      >
                        {stage.stageCode} &bull; {stage.rangeLabel} ({stage.lessonCount} LESSONS)
                      </div>
                      <h3
                        id={`stage-heading-${stage.stageNum}`}
                        style={{
                          fontFamily: 'var(--font-serif)',
                          fontSize: '21px',
                          fontWeight: 500,
                          color: 'var(--rd-text)',
                          margin: '0 0 6px',
                        }}
                      >
                        {stage.title}
                      </h3>
                      <p style={{ fontSize: '12.5px', color: 'var(--rd-text-secondary)', margin: 0, lineHeight: 1.55 }}>
                        {stage.whatYouWillUnderstand}
                      </p>
                    </div>

                    <div
                      style={{
                        background: 'var(--rd-bg-card)',
                        border: '1px solid var(--rd-border)',
                        borderRadius: 'var(--rd-radius-sm)',
                        padding: '14px 16px',
                      }}
                    >
                      <div
                        style={{
                          fontSize: '9px',
                          fontWeight: 700,
                          letterSpacing: '0.14em',
                          textTransform: 'uppercase',
                          color: 'var(--rd-gold-text)',
                          marginBottom: '4px',
                        }}
                      >
                        STAGE EXPECTED OUTCOME
                      </div>
                      <p style={{ fontSize: '12px', color: 'var(--rd-text-secondary)', margin: 0, lineHeight: 1.55 }}>
                        {stage.expectedOutcome}
                      </p>
                    </div>
                  </div>

                  {/* Stage Lessons Table */}
                  <div>
                    {stageLessons.map((lesson, idx) => (
                      <div
                        key={lesson.globalNum}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '68px 1fr auto',
                          gap: '16px',
                          alignItems: 'center',
                          padding: '13px 26px',
                          borderBottom:
                            idx < stageLessons.length - 1
                              ? '1px solid var(--rd-border-subtle)'
                              : 'none',
                        }}
                      >
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            color: 'var(--rd-gold-text)',
                          }}
                        >
                          Lesson {String(lesson.globalNum).padStart(2, '0')}
                        </span>

                        <div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              flexWrap: 'wrap',
                            }}
                          >
                            <Link
                              href={`/academy/lesson-${lesson.globalNum}`}
                              style={{
                                fontFamily: 'var(--font-serif)',
                                fontSize: '15px',
                                fontWeight: 500,
                                color: 'var(--rd-text)',
                              }}
                            >
                              {lesson.title}
                            </Link>
                            {lesson.isDraft && (
                              <span className="rd-draft-pill">Draft Placeholder</span>
                            )}
                          </div>
                          <p
                            style={{
                              fontSize: '12px',
                              color: 'var(--rd-text-secondary)',
                              margin: '2px 0 0',
                              lineHeight: 1.5,
                            }}
                          >
                            {lesson.summary}
                          </p>
                        </div>

                        <Link
                          href={`/academy/lesson-${lesson.globalNum}`}
                          style={{
                            fontSize: '11.5px',
                            fontWeight: 700,
                            color: 'var(--rd-text)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          Open &rarr;
                        </Link>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </section>

      <CTABand />
    </div>
  );
}
