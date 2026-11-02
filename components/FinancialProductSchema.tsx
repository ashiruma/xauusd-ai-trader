import React from 'react';

export default function FinancialProductSchema() {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Velarion Markets',
    url: process.env.NEXT_PUBLIC_SITE_URL || 'https://velarion-one.vercel.app',
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web',
    description: 'Independent trading education and affiliate platform. Institutional SMC education, real-time algorithmic execution blotter, and raw-spread broker connectivity. Velarion may receive compensation under the applicable JustMarkets partner agreement.',
    featureList: [
      'Comprehensive 30-lesson SMC curriculum and algorithmic execution',
      'Rule-based XAUUSD strategy research',
      'Broker account linking and automated trading are unavailable',
      'Trading risk and affiliate relationship disclosures',
    ],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />;
}
