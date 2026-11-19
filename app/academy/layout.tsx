import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Gold (XAU/USD) & Order Flow Academy | 48-Lesson Institutional Track',
  description:
    'Master Spot Gold (XAU/USD) and institutional execution with Velarion Academy. Access 48 progressive lessons covering Smart Money Concepts, ICT liquidity sweeps, Volume Profile, Liquidity Heatmaps, Footprint Clusters, Delta/CVD, Net Gamma Exposure (GEX), and risk management.',
  keywords: [
    'gold trading academy',
    'XAUUSD forex course',
    'order flow trading academy',
    'footprint charts volume profile',
    'net gamma exposure GEX trading',
    'smart money concepts gold',
    'ICT liquidity sweeps XAUUSD',
    'institutional price action',
  ],
  openGraph: {
    title: 'Gold (XAU/USD) & Order Flow Academy | Velarion',
    description:
      'Structured 48-lesson institutional curriculum uniting Smart Money Concepts with Order Flow (Volume Profile, Heatmaps, Delta, Footprint) and Net Gamma Exposure (GEX).',
    url: 'https://www.velarion.co.ke/academy',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Gold (XAU/USD) & Order Flow Academy | Velarion',
    description:
      'Structured 48-lesson institutional curriculum uniting Smart Money Concepts with Order Flow (Volume Profile, Heatmaps, Delta, Footprint) and Net Gamma Exposure (GEX).',
  },
};

export default function AcademyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
