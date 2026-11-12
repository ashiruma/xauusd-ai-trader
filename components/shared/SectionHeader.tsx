import React from 'react';

interface SectionHeaderProps {
  eyebrow: string;
  title: string;
  intro?: React.ReactNode;
  centered?: boolean;
  rightMeta?: React.ReactNode;
  id?: string;
}

export default function SectionHeader({
  eyebrow,
  title,
  intro,
  centered = false,
  rightMeta,
  id,
}: SectionHeaderProps) {
  if (centered) {
    return (
      <div className="rd-section-header-center">
        <div className="rd-eyebrow" style={{ justifyContent: 'center' }}>
          <span className="rd-eyebrow-rule" aria-hidden="true" />
          <span>{eyebrow}</span>
        </div>
        <h2 id={id} className="rd-h2">
          {title}
        </h2>
        {intro && (
          <p className="rd-section-intro" style={{ margin: '0 auto' }}>
            {intro}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="rd-section-header-row">
      <div className="rd-section-header-left">
        <div className="rd-eyebrow">
          <span className="rd-eyebrow-rule" aria-hidden="true" />
          <span>{eyebrow}</span>
        </div>
        <h2 id={id} className="rd-h2">
          {title}
        </h2>
        {intro && <p className="rd-section-intro">{intro}</p>}
      </div>
      {rightMeta && <div>{rightMeta}</div>}
    </div>
  );
}
