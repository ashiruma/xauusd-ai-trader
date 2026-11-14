import React from 'react';
import { CURRICULUM_TOTAL_LESSONS, DOCUMENTED_MODELS_COUNT } from '@/lib/site-data';

export default function FinancialProductSchema() {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Velarion Academy',
    url: process.env.NEXT_PUBLIC_SITE_URL || 'https://www.velarion.co.ke',
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web',
    description:
      'Independent Forex education and trading development platform providing a structured 40-lesson curriculum across 5 stages, 4 documented analytical methodologies, and market analysis tools. Non-custodial platform with disclosed JustMarkets affiliate partnership (Code: tohstb0d83).',
    featureList: [
      `Comprehensive ${CURRICULUM_TOTAL_LESSONS}-lesson Forex Academy across 5 progressive stages`,
      `${DOCUMENTED_MODELS_COUNT} documented analytical strategy models (Trend Pullback, Session Breakout, Liquidity Sweep, Mean Reversion)`,
      'Interactive charting workspace and AI-assisted market research',
      'Transparent risk and affiliate relationship disclosures',
    ],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />;
}
