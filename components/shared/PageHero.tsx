import React from 'react';
import Link from 'next/link';

export interface HeroAction {
  label: string;
  href: string;
  variant?: 'gold' | 'outline' | 'outline-light';
  showArrow?: boolean;
  arrow?: boolean;
}

interface PageHeroProps {
  eyebrowPrimary?: string;
  eyebrowSecondary?: string;
  eyebrowLeft?: string;
  eyebrowRight?: string;
  title: React.ReactNode;
  description: string;
  actions?: HeroAction[];
  id?: string;
}

export default function PageHero({
  eyebrowPrimary,
  eyebrowSecondary,
  eyebrowLeft,
  eyebrowRight,
  title,
  description,
  actions = [],
  id = 'page-hero-title',
}: PageHeroProps) {
  const primaryText = eyebrowPrimary ?? eyebrowLeft ?? '';
  const secondaryText = eyebrowSecondary ?? eyebrowRight;

  return (
    <section className="rd-hero" aria-labelledby={id}>
      <div className="rd-container">
        <div className="rd-hero-eyebrow-bar">
          <div className="rd-hero-eyebrow-text">
            <span>{primaryText}</span>
            {secondaryText && (
              <>
                <span className="rd-hero-eyebrow-sep" aria-hidden="true">|</span>
                <span className="rd-hero-eyebrow-sub">{secondaryText}</span>
              </>
            )}
          </div>
        </div>

        <h1 id={id} className="rd-hero-h1">
          {title}
        </h1>

        <p className="rd-hero-desc">{description}</p>

        {actions.length > 0 && (
          <div className="rd-hero-actions">
            {actions.map((action) => {
              const isGold = action.variant === 'gold' || !action.variant;
              const hasArrow = action.showArrow ?? action.arrow ?? isGold;
              return (
                <Link
                  key={`${action.label}-${action.href}`}
                  href={action.href}
                  className={isGold ? 'rd-btn-gold' : 'rd-btn-outline-dark'}
                >
                  <span>{action.label}</span>
                  {hasArrow && (
                    <svg
                      width="13"
                      height="13"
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
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
