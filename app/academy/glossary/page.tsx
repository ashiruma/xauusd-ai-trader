'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { getGlossary, getLessonById } from '@/lib/curriculum';
import { CURRICULUM_TOTAL_LESSONS } from '@/lib/site-data';
import PageHero from '@/components/shared/PageHero';
import RiskNoticeStrip from '@/components/shared/RiskNoticeStrip';
import CTABand from '@/components/shared/CTABand';

export default function TradingGlossaryPage() {
  const glossary = useMemo(() => getGlossary(), []);
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const categories = useMemo(() => {
    const unique = Array.from(new Set(glossary.map((g) => g.category).filter(Boolean)));
    return ['All', ...unique];
  }, [glossary]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return glossary.filter((item) => {
      const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        item.term.toLowerCase().includes(q) ||
        item.definition.toLowerCase().includes(q) ||
        (item.example && item.example.toLowerCase().includes(q)) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [glossary, query, selectedCategory]);

  return (
    <div className="rd-page">
      <PageHero
        id="glossary-hero-title"
        eyebrowPrimary="Forex &amp; Order Flow Academy"
        eyebrowSecondary="Trading Glossary \u2022 Institutional Lexicon"
        title="Trading, Order Flow &amp; Microstructure Glossary"
        description={`Plain-language and institutional definitions for the currency mechanics, Smart Money Concepts, Volume Profile, Heatmap, Footprint, Delta, and Net Gamma Exposure (GEX) vocabulary used across the ${CURRICULUM_TOTAL_LESSONS}-lesson Velarion curriculum.`}
        actions={[
          { label: 'Back to Forex Academy', href: '/academy', variant: 'outline', showArrow: false },
          { label: 'Syllabus at a Glance', href: '/academy/syllabus', variant: 'outline', showArrow: false },
        ]}
      />

      <RiskNoticeStrip />

      <section className="rd-section" aria-labelledby="glossary-directory-title">
        <div className="rd-container">
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: '20px',
              marginBottom: '20px',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div className="rd-eyebrow">
                <span className="rd-eyebrow-rule" aria-hidden="true" />
                <span>REFERENCE VOCABULARY</span>
              </div>
              <h2 id="glossary-directory-title" className="rd-h2" style={{ marginBottom: '4px' }}>
                {filtered.length} Defined Trading Terms
              </h2>
              <p className="rd-section-intro">
                Filter by category or keyword to master institutional terminology.
              </p>
            </div>

            <div style={{ minWidth: '260px', flex: '0 1 320px' }}>
              <label htmlFor="glossary-search" className="sr-only">
                Search glossary terms
              </label>
              <input
                id="glossary-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search term, GEX, Footprint, POC..."
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  fontSize: '13px',
                  fontFamily: 'var(--font-sans)',
                  color: 'var(--rd-text)',
                  background: 'var(--rd-bg-card)',
                  border: '1px solid var(--rd-border-strong)',
                  borderRadius: 'var(--rd-radius-sm)',
                }}
              />
            </div>
          </div>

          <div
            role="group"
            aria-label="Filter glossary by category"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              marginBottom: '26px',
            }}
          >
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedCategory(cat)}
                  style={{
                    padding: '6px 12px',
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    borderRadius: '999px',
                    border: active ? '1px solid var(--rd-gold)' : '1px solid var(--rd-border)',
                    background: active ? '#0A1410' : 'var(--rd-bg-card)',
                    color: active ? '#F7F5EE' : 'var(--rd-text-secondary)',
                    cursor: 'pointer',
                  }}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
              gap: '16px',
            }}
          >
            {filtered.map((item) => {
              const linkedLesson = item.relatedLessonId ? getLessonById(item.relatedLessonId) : undefined;
              return (
                <article
                  key={item.term}
                  style={{
                    background: 'var(--rd-bg-card)',
                    border: '1px solid var(--rd-border)',
                    borderRadius: 'var(--rd-radius)',
                    padding: '22px 22px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '12px',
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
                        marginBottom: '6px',
                      }}
                    >
                      {item.category}
                    </div>
                    <h3
                      style={{
                        fontFamily: 'var(--font-serif)',
                        fontSize: '17.5px',
                        fontWeight: 500,
                        color: 'var(--rd-text)',
                        margin: '0 0 8px',
                      }}
                    >
                      {item.term}
                    </h3>
                    <p
                      style={{
                        fontSize: '12.5px',
                        lineHeight: 1.65,
                        color: 'var(--rd-text-secondary)',
                        margin: 0,
                      }}
                    >
                      {item.definition}
                    </p>
                    {item.example && (
                      <p
                        style={{
                          fontSize: '11.5px',
                          lineHeight: 1.55,
                          color: 'var(--rd-text-muted)',
                          margin: '10px 0 0',
                          paddingTop: '10px',
                          borderTop: '1px solid var(--rd-border-subtle)',
                        }}
                      >
                        <strong style={{ color: 'var(--rd-text)' }}>Application: </strong>
                        {item.example}
                      </p>
                    )}
                  </div>

                  {linkedLesson && (
                    <div>
                      <Link
                        href={`/academy/lesson-${linkedLesson.globalNum}`}
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          color: 'var(--rd-gold-text)',
                          textDecoration: 'none',
                        }}
                      >
                        Study Lesson {String(linkedLesson.globalNum).padStart(2, '0')}: {linkedLesson.title} &rarr;
                      </Link>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <CTABand />
    </div>
  );
}
