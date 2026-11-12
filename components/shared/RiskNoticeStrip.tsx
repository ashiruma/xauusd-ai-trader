import React from 'react';
import Link from 'next/link';

export default function RiskNoticeStrip() {
  return (
    <aside className="rd-risk-strip" aria-label="Risk warning notice">
      <div className="rd-container">
        <div className="rd-risk-inner">
          <div className="rd-risk-pill">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>RISK NOTICE</span>
          </div>

          <p className="rd-risk-text">
            Trading leveraged Forex and CFDs carries a high level of risk and may not be suitable for all investors. Educational materials and analytical tools are provided for skill development and do not guarantee profitable trading outcomes.
          </p>

          <Link href="/legal/risk-disclosure" className="rd-risk-link">
            <span>Full Risk Disclosure</span>
            <svg
              width="11"
              height="11"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="7" y1="17" x2="17" y2="7" />
              <polyline points="7 7 17 7 17 17" />
            </svg>
          </Link>
        </div>
      </div>
    </aside>
  );
}
