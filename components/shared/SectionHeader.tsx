import React from 'react';

interface SectionHeaderProps {
  eyebrow: string;
  title: string;
  intro?: React.ReactNode;
  description?: React.ReactNode;
  centered?: boolean;
  rightMeta?: React.ReactNode;
  id?: string;
}

export default function SectionHeader({
  eyebrow,
  title,
  intro,
  description,
  centered = false,
  rightMeta,
  id,
}: SectionHeaderProps) {
  const copy = intro ?? description;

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
        {copy && (
          <p className="rd-section-intro" style={{ margin: '0 auto' }}>
            {copy}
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
        {copy && <p className="rd-section-intro">{copy}</p>}
      </div>
      {rightMeta && <div>{rightMeta}</div>}
    </div>
  );
}
