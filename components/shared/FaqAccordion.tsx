'use client';

import React, { useState } from 'react';
import { HOME_FAQS, FaqItem } from '@/lib/site-data';

interface FaqAccordionProps {
  items?: FaqItem[];
}

export default function FaqAccordion({ items = HOME_FAQS }: FaqAccordionProps) {
  const [openIndices, setOpenIndices] = useState<number[]>([0]);

  const toggleIndex = (idx: number) => {
    setOpenIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  // Split into left and right columns so expanding an item in one column doesn't stretch the adjacent row in the other column
  const midpoint = Math.ceil(items.length / 2);
  const leftItems = items.slice(0, midpoint).map((item, i) => ({ item, idx: i }));
  const rightItems = items.slice(midpoint).map((item, i) => ({ item, idx: midpoint + i }));

  const renderCard = ({ item, idx }: { item: FaqItem; idx: number }) => {
    const isOpen = openIndices.includes(idx);
    const panelId = `faq-panel-${idx}`;
    const btnId = `faq-btn-${idx}`;

    return (
      <div
        key={idx}
        style={{
          background: 'var(--rd-bg-card)',
          border: `1px solid ${isOpen ? 'var(--rd-gold)' : 'var(--rd-border)'}`,
          borderRadius: 'var(--rd-radius-sm)',
          overflow: 'hidden',
          transition: 'border-color 0.15s ease',
        }}
      >
        <button
          id={btnId}
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => toggleIndex(idx)}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            padding: '16px 20px',
            background: 'transparent',
            border: 'none',
            textAlign: 'left',
            cursor: 'pointer',
            fontFamily: 'var(--font-serif)',
            fontSize: '14.5px',
            fontWeight: 500,
            color: 'var(--rd-text)',
          }}
        >
          <span>{item.q}</span>
          <span
            aria-hidden="true"
            style={{
              fontFamily: 'var(--font-sans)',
              fontSize: '14px',
              fontWeight: 600,
              color: isOpen ? 'var(--rd-gold-text)' : 'var(--rd-text-muted)',
              flexShrink: 0,
              lineHeight: 1,
            }}
          >
            {isOpen ? '\u00d7' : '+'}
          </span>
        </button>

        {isOpen && (
          <div
            id={panelId}
            role="region"
            aria-labelledby={btnId}
            style={{
              padding: '0 20px 18px',
              fontSize: '12.5px',
              lineHeight: 1.65,
              color: 'var(--rd-text-secondary)',
            }}
          >
            {item.a}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        gap: '16px',
        alignItems: 'start',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {leftItems.map(renderCard)}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {rightItems.map(renderCard)}
      </div>
    </div>
  );
}
