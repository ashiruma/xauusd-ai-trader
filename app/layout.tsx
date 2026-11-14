import type { Metadata } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import CookieConsent from '@/components/CookieConsent';
import FinancialProductSchema from '@/components/FinancialProductSchema';
import AiAssistantWidget from '@/components/AiAssistantWidget';
import { VoiceReaderProvider } from '@/components/providers/VoiceReaderProvider';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://www.velarion.co.ke'),
  title: {
    default: 'Velarion Academy | Forex Education & Trading Development Platform',
    template: '%s | Velarion Academy'
  },
  description: 'Velarion Academy provides a structured 40-lesson Forex Academy across 5 progressive stages, documented analytical methodologies, and risk management education.',
  keywords: [
    'Forex Education',
    'Learn Forex Trading',
    'Forex for Beginners',
    'Forex Academy',
    'Smart Money Concepts',
    'XAUUSD Gold Trading',
    'Trading Risk Management',
    'Trading Psychology',
    'Trading Strategies',
    'MetaTrader 5',
    'JustMarkets'
  ],
  authors: [{ name: 'Velarion Academy' }],
  creator: 'Velarion Academy',
  publisher: 'Velarion Academy',
  formatDetection: {
    email: false,
    address: false,
    telephone: false
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: process.env.NEXT_PUBLIC_SITE_URL || 'https://www.velarion.co.ke',
    siteName: 'Velarion Academy',
    title: 'Velarion Academy | Forex Education & Trading Development Platform',
    description: 'Learn Forex trading from first principles. Master market structure, Smart Money Concepts, and disciplined risk management with Velarion Academy.',
    images: [
      {
        url: '/og-preview.png',
        width: 1200,
        height: 630,
        alt: 'Velarion Academy Forex Education Architecture'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Velarion Academy | Forex Education & Trading Development',
    description: 'Learn Forex trading from first principles. Master market structure, Smart Money Concepts, and disciplined risk management.',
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
  },
  other: {
    'google-adsense-account': 'ca-pub-4910005578172716'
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
          href="https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,300..800;1,14..32,300..800&family=Playfair+Display:ital,wght@0,400..900;1,400..900&family=JetBrains+Mono:wght@400;500;600;700&family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400&family=Space+Grotesk:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <meta name="google-adsense-account" content="ca-pub-4910005578172716" />
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4910005578172716"
          crossOrigin="anonymous"
        />
        <FinancialProductSchema />
      </head>
      <body style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <VoiceReaderProvider>
          <Navbar />
          <main style={{ flex: 1 }}>
            {children}
          </main>
          <AiAssistantWidget />
          <Footer />
        </VoiceReaderProvider>
      </body>
    </html>
  );
}
