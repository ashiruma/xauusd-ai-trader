import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Gold (XAU/USD) Forex Trading Academy | 40-Lesson Institutional Track',
  description:
    'Master Spot Gold (XAU/USD) with Velarion Academy. Access 40 progressive lessons covering institutional order flow, Smart Money Concepts (SMC), ICT liquidity sweeps, and risk management.',
  keywords: [
    'gold trading academy',
    'XAUUSD forex course',
    'forex academy gold',
    'smart money concepts gold',
    'ICT liquidity sweeps XAUUSD',
    'institutional price action',
    'gold trading mentorship',
    'forex trading school',
  ],
  openGraph: {
    title: 'Gold (XAU/USD) Forex Trading Academy | Velarion',
    description:
      'Structured 40-lesson institutional curriculum for Spot Gold traders covering market fundamentals, technical analysis, SMC liquidity, and risk psychology.',
    url: 'https://www.velarion.co.ke/academy',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Gold (XAU/USD) Forex Trading Academy | Velarion',
    description:
      'Structured 40-lesson institutional curriculum for Spot Gold traders covering market fundamentals, technical analysis, SMC liquidity, and risk psychology.',
  },
};

export default function AcademyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
