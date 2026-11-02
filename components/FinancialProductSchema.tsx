import React from 'react';

export default function FinancialProductSchema() {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Velarion Markets',
    url: process.env.NEXT_PUBLIC_SITE_URL || 'https://velarion-one.vercel.app',
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web',
    description: 'Independent trading education and affiliate platform. This release provides curriculum summaries only; full lesson delivery, broker account linking, assessments, and automated trading are unavailable. Velarion may receive compensation under the applicable JustMarkets partner agreement.',
    featureList: [
      'Curriculum summaries; full lessons and quizzes are unavailable',
      'Rule-based XAUUSD strategy research',
      'Broker account linking and automated trading are unavailable',
      'Trading risk and affiliate relationship disclosures',
    ],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />;
}
