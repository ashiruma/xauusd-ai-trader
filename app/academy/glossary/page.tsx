'use client';

import React, { useState, useMemo } from 'react';
import { getGlossary } from '@/lib/curriculum';
import PageHero from '@/components/shared/PageHero';
import RiskNoticeStrip from '@/components/shared/RiskNoticeStrip';
import CTABand from '@/components/shared/CTABand';

export default function TradingGlossaryPage() {
  const glossary = useMemo(() => getGlossary(), []);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return glossary;
    return glossary.filter(
      (item) =>
        item.term.toLowerCase().includes(q) ||
        item.definition.toLowerCase().includes(q)
    );
  }, [glossary, query]);

  return (
    <div className="rd-page">
      <PageHero
        id="glossary-hero-title"
        eyebrowPrimary="Forex Academy"
        eyebrowSecondary="Trading Glossary \u2022 Plain-Language Reference"
        title="Trading & Market Structure Glossary"
        description="Plain-language definitions for the currency mechanics, execution terms, Smart Money Concepts, and risk management vocabulary used throughout the 40-lesson Velarion curriculum."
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
              marginBottom: '28px',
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
                Filter terms by keyword or browse the complete definitions below.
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
                placeholder="Search term or definition..."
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
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
              gap: '16px',
            }}
          >
            {filtered.map((item) => (
              <article
                key={item.term}
                style={{
                  background: 'var(--rd-bg-card)',
                  border: '1px solid var(--rd-border)',
                  borderRadius: 'var(--rd-radius)',
                  padding: '22px 22px',
                }}
              >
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
              </article>
            ))}
          </div>
        </div>
      </section>

      <CTABand />
    </div>
  );
}
