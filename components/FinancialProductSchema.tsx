import React from 'react';
import { CURRICULUM_TOTAL_LESSONS, DOCUMENTED_MODELS_COUNT } from '@/lib/site-data';

function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

export default function FinancialProductSchema() {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Velarion Academy',
    url: process.env.NEXT_PUBLIC_SITE_URL || 'https://www.velarion.co.ke',
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web',
    description:
      'Independent Forex education and trading development platform providing a structured 48-lesson curriculum across 6 stages (including Institutional Order Flow, Footprint, Volume Profile, Heatmaps, and Net Gamma Exposure), 5 documented analytical methodologies, and market analysis tools. Non-custodial platform with disclosed JustMarkets affiliate partnership (Code: tohstb0d83).',
    featureList: [
      `Comprehensive ${CURRICULUM_TOTAL_LESSONS}-lesson Forex & Order Flow Academy across 6 progressive stages`,
      `${DOCUMENTED_MODELS_COUNT} documented analytical strategy models (Trend Pullback, Session Breakout, Liquidity Sweep, Mean Reversion, Order Flow Absorption & GEX Confluence)`,
      'Interactive charting workspace and AI-assisted market research',
      'Transparent risk and affiliate relationship disclosures',
    ],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }} />;
}
