'use client';

import React, { useState, useRef, useEffect, useId } from 'react';
import { INLINE_GLOSSARY_DEFINITIONS } from '@/lib/site-data';

interface GlossaryTermProps {
  termKey: string;
  children: React.ReactNode;
}

export default function GlossaryTerm({ termKey, children }: GlossaryTermProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();
  const entry =
    INLINE_GLOSSARY_DEFINITIONS[termKey.toLowerCase()] ||
    INLINE_GLOSSARY_DEFINITIONS[termKey];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  if (!entry) {
    return <>{children}</>;
  }

  const label = typeof entry === 'string' ? termKey : entry.term;
  const definitionText = typeof entry === 'string' ? entry : entry.definition;

  return (
    <span
      ref={wrapRef}
      className="rd-glossary-wrap"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        className="rd-glossary-trigger"
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onClick={() => setOpen((prev) => !prev)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        {children}
      </button>
      {open && (
        <span id={tooltipId} role="tooltip" className="rd-glossary-popover">
          <strong>{label}</strong>
          <span>{definitionText}</span>
        </span>
      )}
    </span>
  );
}

const SORTED_GLOSSARY_KEYS = Object.keys(INLINE_GLOSSARY_DEFINITIONS).sort(
  (a, b) => b.length - a.length
);

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const GLOSSARY_REGEX = new RegExp(
  `\\b(${SORTED_GLOSSARY_KEYS.map(escapeRegex).join('|')})\\b`,
  'gi'
);

export function renderWithGlossaryTooltips(text: string, prefixKey = 'gt'): React.ReactNode {
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(GLOSSARY_REGEX.source, 'gi');
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    const matchedText = match[0];
    const start = match.index;
    if (start > lastIndex) {
      parts.push(text.slice(lastIndex, start));
    }
    const lowerKey = matchedText.toLowerCase();
    parts.push(
      <GlossaryTerm key={`${prefixKey}-${idx}-${start}`} termKey={lowerKey}>
        {matchedText}
      </GlossaryTerm>
    );
    lastIndex = start + matchedText.length;
    idx += 1;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : text;
}
