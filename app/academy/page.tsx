'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import CourseSchema from '@/components/CourseSchema';
import {
  CURRICULUM_STAGES,
  CURRICULUM_TOTAL_LESSONS,
  CURRICULUM_TOTAL_STAGES,
  HOME_VALUE_PROPS,
} from '@/lib/site-data';
import { getLessonsSummary } from '@/lib/curriculum';
import {
  SAVED_STAGES_STORAGE_KEY,
  SAVED_STAGES_CHANGED_EVENT,
  parseSavedStages,
  saveBookmarkedStages,
} from '@/lib/courseProgress';
import PageHero from '@/components/shared/PageHero';
import RiskNoticeStrip from '@/components/shared/RiskNoticeStrip';
import SectionHeader from '@/components/shared/SectionHeader';
import StageAccordion from '@/components/shared/StageAccordion';
import CTABand from '@/components/shared/CTABand';

type WeeklyPace = 'light' | 'steady' | 'focused';

const PACE_LESSONS_PER_WEEK: Record<WeeklyPace, number> = {
  light: 2,
  steady: 4,
  focused: 7,
};

export default function AcademyPage() {
  const [savedStageNums, setSavedStageNums] = useState<number[]>([]);
  const [pace, setPace] = useState<WeeklyPace>('steady');
  const allLessons = useMemo(() => getLessonsSummary(), []);

  useEffect(() => {
    try {
      setSavedStageNums(parseSavedStages(localStorage.getItem(SAVED_STAGES_STORAGE_KEY)));
    } catch {
      // ignore
    }

    const onSavedStagesChange = () => {
      try {
        setSavedStageNums(parseSavedStages(localStorage.getItem(SAVED_STAGES_STORAGE_KEY)));
      } catch {
        // ignore
      }
    };

    window.addEventListener(SAVED_STAGES_CHANGED_EVENT, onSavedStagesChange);
    return () => window.removeEventListener(SAVED_STAGES_CHANGED_EVENT, onSavedStagesChange);
  }, []);

  const removeSavedStage = (stageNum: number) => {
    const next = savedStageNums.filter((n) => n !== stageNum);
    setSavedStageNums(saveBookmarkedStages(next));
  };

  const savedStageObjects = useMemo(
    () => CURRICULUM_STAGES.filter((s) => savedStageNums.includes(s.stageNum)),
    [savedStageNums]
  );

  // Build week-by-week schedule from saved stages
  const weeklySchedule = useMemo(() => {
    if (savedStageObjects.length === 0) return [];
    const lessonsToSchedule = allLessons.filter((lesson) =>
      savedStageObjects.some(
        (stage) => lesson.globalNum >= stage.startLesson && lesson.globalNum <= stage.endLesson
      )
    );
    const perWeek = PACE_LESSONS_PER_WEEK[pace];
    const weeks: Array<{
      weekNum: number;
      stageLabels: string[];
      lessons: typeof lessonsToSchedule;
    }> = [];

    for (let i = 0; i < lessonsToSchedule.length; i += perWeek) {
      const slice = lessonsToSchedule.slice(i, i + perWeek);
      const stageLabels = Array.from(
        new Set(slice.map((l) => `Stage ${String(l.stageNum || 1).padStart(2, '0')}`))
      );
      weeks.push({
        weekNum: weeks.length + 1,
        stageLabels,
        lessons: slice,
      });
    }
    return weeks;
  }, [savedStageObjects, allLessons, pace]);

  return (
    <div className="rd-page">
      <CourseSchema />

      {/* Dark Hero */}
      <PageHero
        id="academy-hero-title"
        eyebrowPrimary="Forex &amp; Order Flow Academy"
        eyebrowSecondary={`${CURRICULUM_TOTAL_LESSONS} Lessons \u2022 ${CURRICULUM_TOTAL_STAGES} Stages`}
        title={
          <>
            Learn the Markets. Read Order Flow.
            <br />
            Trade With Edge.
          </>
        }
        description={`Go beyond basic chart boxes. Master currency mechanics, ICT/SMC liquidity structure, Institutional Order Flow (Volume Profile, Liquidity Heatmaps, Delta/CVD, Footprint Clusters), Options Net Gamma Exposure (GEX), and quantitative risk discipline across ${CURRICULUM_TOTAL_LESSONS} progressive lessons.`}
        actions={[
          { label: 'Create a Free Learning Account', href: '/login', variant: 'gold', showArrow: true },
          { label: 'Stage 06: Order Flow & GEX', href: '/academy/lesson-41', variant: 'outline', showArrow: false },
          { label: 'Syllabus at a Glance', href: '/academy/syllabus', variant: 'outline', showArrow: false },
        ]}
      />

      {/* Risk Notice Strip */}
      <RiskNoticeStrip />

      {/* 01 / The Educational Standard */}
      <section className="rd-section" aria-labelledby="standard-title">
        <div className="rd-container">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
              gap: '48px',
              alignItems: 'start',
            }}
          >
            <div>
              <div className="rd-eyebrow">
                <span className="rd-eyebrow-rule" aria-hidden="true" />
                <span>01 / THE EDUCATIONAL STANDARD</span>
              </div>
              <h2 id="standard-title" className="rd-h2">
                Built From First Principles, Not Shortcuts
              </h2>
              <p className="rd-section-intro">
                The curriculum begins with absolute fundamentals &mdash; pips, lot sizes, broker regulation, and spreads &mdash; progresses through ICT/SMC market structure and risk math, and culminates in live Institutional Order Flow and Options Gamma (GEX) telemetry.
              </p>
              <div style={{ marginTop: '20px' }}>
                <Link href="/academy/hierarchy" className="rd-btn-outline-light" style={{ fontSize: '12px' }}>
                  <span>Explore the 5-Tier Education Hierarchy</span>
                  <span aria-hidden="true">&rarr;</span>
                </Link>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {[
                {
                  title: 'Sequenced, not scattered',
                  desc: 'Each unit assumes the previous one. You master foundational mechanics and structural liquidity before adding Order Flow and GEX.',
                  icon: (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <line x1="8" y1="6" x2="21" y2="6" />
                      <line x1="8" y1="12" x2="21" y2="12" />
                      <line x1="8" y1="18" x2="21" y2="18" />
                      <line x1="3" y1="6" x2="3.01" y2="6" />
                      <line x1="3" y1="12" x2="3.01" y2="12" />
                      <line x1="3" y1="18" x2="3.01" y2="18" />
                    </svg>
                  ),
                },
                {
                  title: 'Beyond static boxes: Order Flow + GEX',
                  desc: 'Relying solely on Fair Value Gaps and Order Blocks creates blind spots. Stage 06 trains you on Heatmaps, Volume Profile, Delta, Footprint, and GEX.',
                  icon: (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  ),
                },
                {
                  title: 'Skill over get-rich-quick hype',
                  desc: 'Trading is a measurable discipline governed by risk math, unassisted comprehension exams, and post-trade auditing—never influencer shortcuts.',
                  icon: (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                  ),
                },
              ].map((item, idx) => (
                <div
                  key={item.title}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '32px 1fr',
                    gap: '14px',
                    padding: '18px 0',
                    borderTop: idx === 0 ? '1px solid var(--rd-border)' : undefined,
                    borderBottom: '1px solid var(--rd-border)',
                  }}
                >
                  <span
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '4px',
                      border: '1px solid var(--rd-border)',
                      background: 'var(--rd-bg-alt)',
                      color: 'var(--rd-gold-text)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {item.icon}
                  </span>
                  <div>
                    <h3
                      style={{
                        fontFamily: 'var(--font-serif)',
                        fontSize: '15.5px',
                        fontWeight: 500,
                        color: 'var(--rd-text)',
                        margin: '0 0 4px',
                      }}
                    >
                      {item.title}
                    </h3>
                    <p
                      style={{
                        fontSize: '12.5px',
                        lineHeight: 1.6,
                        color: 'var(--rd-text-secondary)',
                        margin: 0,
                      }}
                    >
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          {/* Stage 06 Professional Telemetry Upgrade Banner */}
          <div
            style={{
              marginTop: '36px',
              background: '#0A1410',
              border: '1px solid rgba(212, 175, 55, 0.35)',
              borderRadius: 'var(--rd-radius)',
              padding: '26px 28px',
              color: '#F7F5EE',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '16px',
                flexWrap: 'wrap',
                marginBottom: '18px',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: '#E5C07B',
                    marginBottom: '4px',
                  }}
                >
                  STAGE 06 INSTITUTIONAL UPGRADE &bull; LESSONS 41 TO 48
                </div>
                <h3
                  style={{
                    fontFamily: 'var(--font-serif)',
                    fontSize: '20px',
                    fontWeight: 500,
                    color: '#FFFDF7',
                    margin: 0,
                  }}
                >
                  Professional Order Flow &amp; Dealer Positioning Pillars
                </h3>
              </div>
              <Link href="/academy/lesson-41" className="rd-btn-gold" style={{ fontSize: '12px' }}>
                <span>Open Stage 06</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                gap: '12px',
              }}
            >
              {[
                {
                  tool: 'HEAT MAP',
                  lesson: 'L43',
                  href: '/academy/lesson-43',
                  desc: 'Track resting DOM bid/ask walls, stacking absorption & pulled bait orders.',
                },
                {
                  tool: 'VOL PROFILE',
                  lesson: 'L42',
                  href: '/academy/lesson-42',
                  desc: 'Map POC, 70% Value Area (VAH/VAL), HVNs & LVN imbalance rejections.',
                },
                {
                  tool: 'DELTA & BIG TRADES',
                  lesson: 'L44',
                  href: '/academy/lesson-44',
                  desc: 'Catch trapped breakout buyers with CVD divergence & block prints.',
                },
                {
                  tool: 'FOOTPRINT',
                  lesson: 'L45',
                  href: '/academy/lesson-45',
                  desc: 'Read intra-candle Bid x Ask clusters, 300%+ stacked imbalances & auctions.',
                },
                {
                  tool: 'NET GAMMA (GEX)',
                  lesson: 'L46',
                  href: '/academy/lesson-46',
                  desc: 'Read dealer hedging regimes (+GEX pinning vs -GEX expansion) & Call/Put Walls.',
                },
              ].map((pillar) => (
                <Link
                  key={pillar.tool}
                  href={pillar.href}
                  style={{
                    background: '#11221B',
                    border: '1px solid rgba(212, 175, 55, 0.22)',
                    borderRadius: '6px',
                    padding: '14px',
                    textDecoration: 'none',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, color: '#E5C07B' }}>
                      {pillar.tool}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#6EE7B7', fontWeight: 700 }}>
                      {pillar.lesson}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: '11.5px', lineHeight: 1.5, color: 'rgba(247, 245, 238, 0.78)' }}>
                    {pillar.desc}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 02 / Your Study Desk */}
      <section className="rd-section-alt" aria-labelledby="study-desk-title">
        <div className="rd-container">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: '32px',
              alignItems: 'start',
              marginBottom: '24px',
            }}
          >
            {/* Left Column: Heading + 2 Link Cards */}
            <div>
              <div className="rd-eyebrow">
                <span className="rd-eyebrow-rule" aria-hidden="true" />
                <span>02 / YOUR STUDY DESK</span>
              </div>
              <h2 id="study-desk-title" className="rd-h2">
                Save the Stages You Are Working Through
              </h2>
              <p className="rd-section-intro" style={{ marginBottom: '24px' }}>
                Bookmark any stage in the syllabus below and it will stay here on this device, so you can return to the same unit without searching for it again.
              </p>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '14px',
                }}
              >
                <div
                  style={{
                    background: 'var(--rd-bg-card)',
                    border: '1px solid var(--rd-border)',
                    borderRadius: 'var(--rd-radius)',
                    padding: '20px 18px',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <span
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '4px',
                      border: '1px solid var(--rd-border)',
                      background: 'var(--rd-bg)',
                      color: 'var(--rd-gold-text)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: '12px',
                    }}
                    aria-hidden="true"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="8" y1="6" x2="21" y2="6" />
                      <line x1="8" y1="12" x2="21" y2="12" />
                      <line x1="8" y1="18" x2="21" y2="18" />
                      <line x1="3" y1="6" x2="3.01" y2="6" />
                      <line x1="3" y1="12" x2="3.01" y2="12" />
                      <line x1="3" y1="18" x2="3.01" y2="18" />
                    </svg>
                  </span>
                  <h3
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: '15.5px',
                      fontWeight: 500,
                      color: 'var(--rd-text)',
                      margin: '0 0 6px',
                    }}
                  >
                    Syllabus at a Glance
                  </h3>
                  <p
                    style={{
                      fontSize: '12px',
                      lineHeight: 1.55,
                      color: 'var(--rd-text-secondary)',
                      margin: '0 0 16px',
                      flex: 1,
                    }}
                  >
                    All {CURRICULUM_TOTAL_LESSONS} lessons, {CURRICULUM_TOTAL_STAGES} stages, and every outcome on a single printable page.
                  </p>
                  <Link
                    href="/academy/syllabus"
                    style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      letterSpacing: '0.12em',
                      textTransform: 'uppercase',
                      color: 'var(--rd-text)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <span>OPEN THE SUMMARY</span>
                    <span aria-hidden="true">&rarr;</span>
                  </Link>
                </div>

                <div
                  style={{
                    background: 'var(--rd-bg-card)',
                    border: '1px solid var(--rd-border)',
                    borderRadius: 'var(--rd-radius)',
                    padding: '20px 18px',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <span
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '4px',
                      border: '1px solid var(--rd-border)',
                      background: 'var(--rd-bg)',
                      color: 'var(--rd-gold-text)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: '12px',
                    }}
                    aria-hidden="true"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                    </svg>
                  </span>
                  <h3
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: '15.5px',
                      fontWeight: 500,
                      color: 'var(--rd-text)',
                      margin: '0 0 6px',
                    }}
                  >
                    Trading Glossary
                  </h3>
                  <p
                    style={{
                      fontSize: '12px',
                      lineHeight: 1.55,
                      color: 'var(--rd-text-secondary)',
                      margin: '0 0 16px',
                      flex: 1,
                    }}
                  >
                    Plain-language definitions for the terms used throughout the curriculum.
                  </p>
                  <Link
                    href="/academy/glossary"
                    style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      letterSpacing: '0.12em',
                      textTransform: 'uppercase',
                      color: 'var(--rd-text)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <span>BROWSE THE TERMS</span>
                    <span aria-hidden="true">&rarr;</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* Right Column: Saved Stages Panel */}
            <div
              style={{
                background: 'var(--rd-bg-card)',
                border: '1px solid var(--rd-border)',
                borderRadius: 'var(--rd-radius)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '14px 20px',
                  borderBottom: '1px solid var(--rd-border-subtle)',
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    fontSize: '9.5px',
                    fontWeight: 700,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: 'var(--rd-text)',
                  }}
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="var(--rd-gold)" strokeWidth="2.2" aria-hidden="true">
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                  </svg>
                  <span>SAVED STAGES</span>
                </span>
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    border: '1px solid var(--rd-border)',
                    color: 'var(--rd-text-muted)',
                  }}
                >
                  {savedStageObjects.length}/{CURRICULUM_TOTAL_STAGES}
                </span>
              </div>

              <div style={{ padding: '22px 20px' }}>
                {savedStageObjects.length === 0 ? (
                  <div>
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        border: '1px dashed var(--rd-border-strong)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--rd-text-muted)',
                        marginBottom: '12px',
                      }}
                      aria-hidden="true"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                      </svg>
                    </div>
                    <p
                      style={{
                        fontSize: '12px',
                        lineHeight: 1.6,
                        color: 'var(--rd-text-secondary)',
                        margin: '0 0 14px',
                        maxWidth: '340px',
                      }}
                    >
                      Nothing saved yet. Use the bookmark icon beside any stage in the syllabus and it will appear here.
                    </p>
                    <a
                      href="#syllabus"
                      className="rd-btn-outline-light"
                      style={{ padding: '7px 14px', fontSize: '11.5px' }}
                    >
                      <span>Go to the syllabus</span>
                      <span aria-hidden="true">&darr;</span>
                    </a>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {savedStageObjects.map((st) => (
                      <div
                        key={st.stageNum}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '12px',
                          padding: '10px 12px',
                          border: '1px solid var(--rd-border-subtle)',
                          borderRadius: 'var(--rd-radius-sm)',
                          background: 'var(--rd-bg)',
                        }}
                      >
                        <div>
                          <div
                            style={{
                              fontSize: '9.5px',
                              fontWeight: 700,
                              letterSpacing: '0.12em',
                              textTransform: 'uppercase',
                              color: 'var(--rd-gold-text)',
                            }}
                          >
                            {st.stageCode} &bull; {st.rangeLabel}
                          </div>
                          <div
                            style={{
                              fontFamily: 'var(--font-serif)',
                              fontSize: '14.5px',
                              fontWeight: 500,
                              color: 'var(--rd-text)',
                            }}
                          >
                            {st.title}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Link
                            href={st.href}
                            style={{
                              fontSize: '11px',
                              fontWeight: 700,
                              color: 'var(--rd-gold-text)',
                            }}
                          >
                            Study &rarr;
                          </Link>
                          <button
                            type="button"
                            onClick={() => removeSavedStage(st.stageNum)}
                            aria-label={`Remove ${st.title} from saved stages`}
                            style={{
                              background: 'transparent',
                              border: '1px solid var(--rd-border)',
                              borderRadius: '3px',
                              padding: '3px 7px',
                              fontSize: '10.5px',
                              color: 'var(--rd-text-muted)',
                              cursor: 'pointer',
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div
                style={{
                  padding: '10px 20px',
                  borderTop: '1px solid var(--rd-border-subtle)',
                  background: 'var(--rd-bg)',
                  fontSize: '10.5px',
                  color: 'var(--rd-text-muted)',
                }}
              >
                Saved in this browser only. Nothing is uploaded.
              </div>
            </div>
          </div>

          {/* Below: Suggested Study Plan (Signature Ivory Spotlight Panel) */}
          <div
            className="velarion-panel-ivory"
            style={{
              borderRadius: 'var(--rd-radius)',
              padding: '28px 30px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '20px',
                flexWrap: 'wrap',
                paddingBottom: '18px',
                borderBottom: '1px solid var(--rd-border-subtle)',
              }}
            >
              <div style={{ maxWidth: '580px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                  <span
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '4px',
                      border: '1px solid var(--rd-border)',
                      background: 'var(--rd-bg)',
                      color: 'var(--rd-gold-text)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                    aria-hidden="true"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                    </svg>
                  </span>
                  <h3
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: '18px',
                      fontWeight: 600,
                      color: '#14241C',
                      margin: 0,
                    }}
                  >
                    Suggested Study Plan
                  </h3>
                </div>
                <p style={{ fontSize: '12.5px', color: '#1D3228', margin: 0, lineHeight: 1.55 }}>
                  Your saved stages, spread across consecutive weeks. This is a suggested rhythm, not a deadline &mdash; change the pace whenever your week changes.
                </p>
              </div>

              <div>
                <div
                  style={{
                    fontSize: '9px',
                    fontWeight: 700,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: 'var(--rd-text-muted)',
                    marginBottom: '6px',
                  }}
                >
                  WEEKLY PACE
                </div>
                <div
                  role="group"
                  aria-label="Weekly study pace"
                  style={{
                    display: 'inline-flex',
                    border: '1px solid var(--rd-border)',
                    borderRadius: '999px',
                    padding: '2px',
                    background: 'var(--rd-bg)',
                  }}
                >
                  {(['light', 'steady', 'focused'] as const).map((option) => {
                    const active = pace === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setPace(option)}
                        style={{
                          border: 'none',
                          borderRadius: '999px',
                          padding: '5px 12px',
                          fontSize: '9.5px',
                          fontWeight: 700,
                          letterSpacing: '0.1em',
                          textTransform: 'uppercase',
                          cursor: 'pointer',
                          background: active ? '#0A1410' : 'transparent',
                          color: active ? '#F7F5EE' : 'var(--rd-text-secondary)',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div style={{ paddingTop: '20px' }}>
              {weeklySchedule.length === 0 ? (
                <div>
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      border: '1px dashed var(--rd-border-strong)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--rd-text-muted)',
                      marginBottom: '10px',
                    }}
                    aria-hidden="true"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                    </svg>
                  </div>
                  <p
                    style={{
                      fontSize: '12px',
                      lineHeight: 1.6,
                      color: 'var(--rd-text-secondary)',
                      margin: 0,
                      maxWidth: '460px',
                    }}
                  >
                    Save at least one stage above and a week-by-week schedule will be built here automatically, beginning with the earliest stage you saved.
                  </p>
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                    gap: '12px',
                  }}
                >
                  {weeklySchedule.map((week) => (
                    <div
                      key={week.weekNum}
                      style={{
                        border: '1px solid var(--rd-border-subtle)',
                        borderRadius: 'var(--rd-radius-sm)',
                        background: 'var(--rd-bg)',
                        padding: '14px 16px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: '8px',
                        }}
                      >
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 700,
                            letterSpacing: '0.12em',
                            textTransform: 'uppercase',
                            color: 'var(--rd-gold-text)',
                          }}
                        >
                          WEEK {String(week.weekNum).padStart(2, '0')}
                        </span>
                        <span style={{ fontSize: '10px', color: 'var(--rd-text-muted)' }}>
                          {week.stageLabels.join(', ')}
                        </span>
                      </div>
                      <ul
                        style={{
                          listStyle: 'none',
                          padding: 0,
                          margin: 0,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                        }}
                      >
                        {week.lessons.map((l) => (
                          <li key={l.globalNum}>
                            <Link
                              href={`/academy/lesson-${l.globalNum}`}
                              style={{
                                fontSize: '12px',
                                color: 'var(--rd-text)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '6px',
                              }}
                            >
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                <strong style={{ color: 'var(--rd-gold-text)', marginRight: '5px' }}>
                                  L{String(l.globalNum).padStart(2, '0')}
                                </strong>
                                {l.title}
                              </span>
                              {l.isDraft && <span className="rd-draft-pill">Draft</span>}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 03 / Syllabus Breakdown */}
      <section id="syllabus" className="rd-section" aria-labelledby="academy-syllabus-title">
        <div className="rd-container">
          <SectionHeader
            id="academy-syllabus-title"
            eyebrow="03 / SYLLABUS BREAKDOWN"
            title={`The ${CURRICULUM_TOTAL_LESSONS}-Lesson Learning Programme`}
            intro={`Our complete curriculum is organized into ${CURRICULUM_TOTAL_STAGES} progressive stages—from foundational mechanics and ICT structure to Order Flow and Net Gamma Exposure. All ${CURRICULUM_TOTAL_LESSONS} lessons include clear outcomes and comprehension checks.`}
            rightMeta={
              <span className="rd-section-right-pill">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                  <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                </svg>
                <span>{CURRICULUM_TOTAL_LESSONS} LESSONS &bull; {CURRICULUM_TOTAL_STAGES} STAGES</span>
              </span>
            }
          />

          <StageAccordion defaultOpenStage={1} showLessonLinks={true} />

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              marginTop: '22px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ fontSize: '11.5px', color: 'var(--rd-text-muted)', lineHeight: 1.6 }}>
              <div>Educational access is free. No broker account or deposit is required to study.</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="var(--rd-gold)" strokeWidth="2" aria-hidden="true">
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                </svg>
                <span>Bookmark any stage to keep it on your study desk.</span>
              </div>
            </div>

            <Link href="/login" className="rd-btn-outline-light">
              <span>Create a Free Learning Account</span>
              <span aria-hidden="true">&rarr;</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 04 / What Shapes the Teaching */}
      <section className="rd-section-alt" aria-labelledby="principles-title">
        <div className="rd-container">
          <SectionHeader
            id="principles-title"
            eyebrow="04 / WHAT SHAPES THE TEACHING"
            title="The Principles Behind the Lessons"
            intro="We believe sustainable trading is built on mathematical discipline, sound risk management, and rigorous market education rather than get-rich-quick claims."
            centered
          />

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: '20px',
            }}
          >
            {HOME_VALUE_PROPS.slice(0, 3).map((item) => (
              <div
                key={item.num}
                style={{
                  background: 'var(--rd-bg-card)',
                  border: '1px solid var(--rd-border)',
                  borderRadius: 'var(--rd-radius)',
                  padding: '26px 24px',
                }}
              >
                <div
                  style={{
                    fontSize: '9px',
                    fontWeight: 700,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: 'var(--rd-gold-text)',
                    marginBottom: '10px',
                  }}
                >
                  {item.num} / ADVANTAGE
                </div>
                <h3
                  style={{
                    fontFamily: 'var(--font-serif)',
                    fontSize: '17px',
                    fontWeight: 500,
                    color: 'var(--rd-text)',
                    margin: '0 0 8px',
                  }}
                >
                  {item.title}
                </h3>
                <p
                  style={{
                    fontSize: '12.5px',
                    lineHeight: 1.65,
                    color: 'var(--rd-text-secondary)',
                    margin: 0,
                  }}
                >
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Band: Context-Aware For Academy Learners */}
      <CTABand
        eyebrow="READY TO BEGIN STUDYING"
        title="Start Lesson 01: Foundations & Market Mechanics."
        description={`Jump straight into your first structured lesson. ${CURRICULUM_TOTAL_LESSONS} progressive lessons across ${CURRICULUM_TOTAL_STAGES} stages, interactive quizzes, and zero broker deposit required.`}
        primaryLabel="Begin Lesson 01"
        primaryHref="/academy/lesson-1"
        secondaryLabel="View Full Syllabus"
        secondaryHref="/academy/syllabus"
      />
    </div>
  );
}
