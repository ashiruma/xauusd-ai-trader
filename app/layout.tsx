import type { Metadata } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import CookieConsent from '@/components/CookieConsent';
import FinancialProductSchema from '@/components/FinancialProductSchema';
import AiAssistantWidget from '@/components/AiAssistantWidget';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://velarion-one.vercel.app'),
  title: {
    default: 'Velarion Markets | XAUUSD Education & Affiliate Platform',
    template: '%s | Velarion Markets'
  },
  description: 'Independent XAUUSD education and affiliate platform. Curriculum summaries are available; full lessons, account linking, and automated trading are currently unavailable.',
  keywords: [
    'XAUUSD',
    'Gold Trading',
    'Forex Academy',
    'JustMarkets',
    'MT5',
    'Quantitative Trading',
    'Algorithmic Trading',
    'SMC Liquidity Sweeps',
    'Trend Pullback',
    'Position Sizing Calculator',
    '200 Pip Growth Engine'
  ],
  authors: [{ name: 'Velarion Markets Quantitative Group' }],
  creator: 'Velarion Markets',
  publisher: 'Velarion Markets',
  formatDetection: {
    email: false,
    address: false,
    telephone: false
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: process.env.NEXT_PUBLIC_SITE_URL || 'https://velarion-one.vercel.app',
    siteName: 'Velarion Markets',
    title: 'Velarion Markets | XAUUSD Education & Affiliate Platform',
    description: 'Explore curriculum summaries and XAUUSD research. Velarion may receive compensation under the applicable JustMarkets partner agreement. Trading is unavailable.',
    images: [
      {
        url: '/og-preview.png',
        width: 1200,
        height: 630,
        alt: 'Velarion Markets XAUUSD Trading Architecture'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Velarion Markets | XAUUSD Education Preview',
    description: 'Curriculum summaries, affiliate disclosure, and XAUUSD research. Full lesson delivery and trading are unavailable.',
    images: ['/og-preview.png']
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1
    }
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/velarion_emblem_dark.png', type: 'image/png' },
      { url: '/velarion_brand_dark.png', type: 'image/png' }
    ],
    shortcut: '/favicon.ico',
    apple: '/velarion_emblem_dark.png'
  }
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" type="image/png" href="/velarion_emblem_dark.png" />
        <link rel="shortcut icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" href="/velarion_emblem_dark.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Archivo+Narrow:ital,wght@0,400;0,600;0,700;1,400&family=Azeret+Mono:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700&family=Gilda+Display&family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <FinancialProductSchema />
      </head>
      <body style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <Navbar />
        <main style={{ flex: 1 }}>
          {children}
        </main>
        <AiAssistantWidget />
        <Footer />
      </body>
    </html>
  );
}
