import React from 'react';
import Link from 'next/link';

export default function CTABand() {
  return (
    <section className="rd-cta-band" aria-labelledby="cta-band-title">
      <div className="rd-container">
        <div className="rd-cta-inner">
          <div className="rd-cta-copy">
            <div className="rd-eyebrow">
              <span className="rd-eyebrow-rule" aria-hidden="true" />
              <span>START WITH UNDERSTANDING</span>
            </div>
            <h2 id="cta-band-title" className="rd-cta-title">
              Your Trading Journey Starts With Knowledge.
            </h2>
            <p className="rd-cta-desc">
              Learn the fundamentals, understand market behaviour and build your trading knowledge with Velarion.
            </p>
          </div>

          <div className="rd-cta-actions">
            <Link href="/academy" className="rd-btn-vermilion">
              <span>Start Learning Free</span>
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
            </Link>
            <Link href="/academy" className="rd-btn-outline-dark">
              <span>Explore the Academy</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
