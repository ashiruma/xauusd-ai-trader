'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { CURRICULUM_STAGES, StageInfo } from '@/lib/site-data';
import {
  SAVED_STAGES_STORAGE_KEY,
  SAVED_STAGES_CHANGED_EVENT,
  parseSavedStages,
  saveBookmarkedStages,
} from '@/lib/courseProgress';
import { getLessonsSummary } from '@/lib/curriculum';

interface StageAccordionProps {
  stages?: StageInfo[];
  defaultOpenStage?: number;
  showLessonLinks?: boolean;
}

export default function StageAccordion({
  stages = CURRICULUM_STAGES,
  defaultOpenStage = 1,
  showLessonLinks = false,
}: StageAccordionProps) {
  const [openStage, setOpenStage] = useState<number | null>(defaultOpenStage);
  const [savedStages, setSavedStages] = useState<number[]>([]);
  const allLessons = showLessonLinks ? getLessonsSummary() : [];

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVED_STAGES_STORAGE_KEY);
      setSavedStages(parseSavedStages(raw));
    } catch {
      // ignore
    }

    const onSavedChanged = () => {
      try {
        const raw = localStorage.getItem(SAVED_STAGES_STORAGE_KEY);
        setSavedStages(parseSavedStages(raw));
      } catch {
        // ignore
      }
    };

    window.addEventListener(SAVED_STAGES_CHANGED_EVENT, onSavedChanged);
    return () => window.removeEventListener(SAVED_STAGES_CHANGED_EVENT, onSavedChanged);
  }, []);

  const toggleStage = (num: number) => {
    setOpenStage((prev) => (prev === num ? null : num));
  };

  const toggleBookmark = (num: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const exists = savedStages.includes(num);
    const next = exists ? savedStages.filter((s) => s !== num) : [...savedStages, num];
    const updated = saveBookmarkedStages(next);
    setSavedStages(updated);
  };

  return (
    <div className="rd-accordion-shell">
      {stages.map((stage) => {
        const isOpen = openStage === stage.stageNum;
        const isSaved = savedStages.includes(stage.stageNum);
        const panelId = `stage-panel-${stage.stageNum}`;
        const triggerId = `stage-trigger-${stage.stageNum}`;
        const stageLessons = showLessonLinks
          ? allLessons.filter(
              (l) => l.globalNum >= stage.startLesson && l.globalNum <= stage.endLesson
            )
          : [];

        return (
          <div key={stage.stageNum} className="rd-accordion-item">
            <div className="rd-accordion-header">
              <button
                id={triggerId}
                type="button"
                className="rd-accordion-trigger"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggleStage(stage.stageNum)}
              >
                <span className="rd-accordion-stage-code">{stage.stageCode}</span>
                <span className="rd-accordion-title-group">
                  <span className="rd-accordion-title">{stage.title}</span>
                  <span className="rd-accordion-range">
                    {stage.rangeLabel} &bull; {stage.lessonCount} LESSONS
                  </span>
                </span>
              </button>

              <div className="rd-accordion-controls">
                <button
                  type="button"
                  className={`rd-accordion-chevron-btn ${isOpen ? 'open' : ''}`}
                  aria-label={isOpen ? `Collapse ${stage.title}` : `Expand ${stage.title}`}
                  aria-expanded={isOpen}
                  onClick={() => toggleStage(stage.stageNum)}
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    style={{
                      transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.15s ease',
                    }}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>

                <button
                  type="button"
                  className={`rd-accordion-bookmark-btn ${isSaved ? 'saved' : ''}`}
                  aria-label={
                    isSaved
                      ? `Remove ${stage.stageCode}: ${stage.title} from study desk`
                      : `Save ${stage.stageCode}: ${stage.title} to study desk`
                  }
                  aria-pressed={isSaved}
                  title={isSaved ? 'Saved to your Study Desk' : 'Save stage to your Study Desk'}
                  onClick={(e) => toggleBookmark(stage.stageNum, e)}
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill={isSaved ? 'currentColor' : 'none'}
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                  </svg>
                </button>
              </div>
            </div>

            {isOpen && (
              <div
                id={panelId}
                role="region"
                aria-labelledby={triggerId}
                className="rd-accordion-panel"
              >
                <div className="rd-accordion-panel-grid">
                  <div>
                    <h4 className="rd-accordion-subhead">WHAT YOU WILL UNDERSTAND</h4>
                    <p className="rd-accordion-copy">{stage.whatYouWillUnderstand}</p>

                    <h4 className="rd-accordion-subhead">KEY TOPICS</h4>
                    <p className="rd-accordion-copy" style={{ marginBottom: 0 }}>
                      {stage.keyTopics}
                    </p>
                  </div>

                  <div className="rd-accordion-outcome-box">
                    <h4 className="rd-accordion-subhead">EXPECTED OUTCOME</h4>
                    <p className="rd-accordion-copy" style={{ marginBottom: '12px' }}>
                      {stage.expectedOutcome}
                    </p>
                    <Link href={stage.href} className="rd-accordion-outcome-link">
                      <span>View Lessons</span>
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <line x1="5" y1="12" x2="19" y2="12" />
                        <polyline points="12 5 19 12 12 19" />
                      </svg>
                    </Link>
                  </div>
                </div>

                {showLessonLinks && stageLessons.length > 0 && (
                  <div className="rd-accordion-lessons-list" aria-label={`${stage.title} lessons`}>
                    {stageLessons.map((lesson) => {
                      const numPadded = String(lesson.globalNum).padStart(2, '0');
                      return (
                        <Link
                          key={lesson.globalNum}
                          href={`/academy/lesson-${lesson.globalNum}`}
                          className="rd-accordion-lesson-link"
                        >
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            <strong style={{ color: 'var(--rd-gold-text)', marginRight: '6px' }}>
                              L{numPadded}
                            </strong>
                            {lesson.title}
                          </span>
                          {lesson.isDraft && <span className="rd-draft-pill">Draft</span>}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
