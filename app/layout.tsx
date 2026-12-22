import type { Metadata } from 'next';
import { Suspense } from 'react';
import Script from 'next/script';
import { Space_Grotesk, Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-display',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import CookieConsent from '@/components/CookieConsent';
import FinancialProductSchema from '@/components/FinancialProductSchema';
import InstitutionalGeoSchema from '@/components/InstitutionalGeoSchema';
import AiAssistantWidget from '@/components/AiAssistantWidget';
import AnalyticsTracker from '@/components/common/AnalyticsTracker';
import MetaPixel from '@/components/common/MetaPixel';
import { VoiceReaderProvider } from '@/components/providers/VoiceReaderProvider';
import { PartnerProvider } from '@/components/providers/PartnerProvider';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://www.velarion.co.ke'),
  title: {
    default: 'Velarion | Gold (XAU/USD) Forex Trading Academy & Mentorship',
    template: '%s | Velarion'
  },
  description: 'Master Gold (XAU/USD) and forex trading with Velarion. Structured institutional price action courses, risk management frameworks, and expert trading mentorship.',
  keywords: [
    'velarion',
    'velarion academy',
    'velarion forex',
    'velarion gold',
    'forex academy',
    'gold trading course',
    'XAUUSD education',
    'institutional price action',
    'forex mentorship',
    'currency trading strategy',
    'trading academy kenya'
  ],
  alternates: {
    canonical: 'https://www.velarion.co.ke/'
  },
  authors: [{ name: 'Velarion' }],
  creator: 'Velarion',
  publisher: 'Velarion',
  formatDetection: {
    email: false,
    address: false,
    telephone: false
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://www.velarion.co.ke/',
    siteName: 'Velarion',
    title: 'Velarion | Gold (XAU/USD) Forex Trading Academy & Mentorship',
    description: 'Master Gold (XAU/USD) and forex trading with Velarion. Structured institutional price action courses, risk management frameworks, and expert trading mentorship.',
    images: [
      {
        url: 'https://www.velarion.co.ke/assets/og-cover.jpg',
        width: 1200,
        height: 630,
        alt: 'Velarion | Gold (XAU/USD) Forex Trading Academy & Mentorship'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Velarion | Gold (XAU/USD) Forex Trading Academy & Mentorship',
    description: 'Master Gold (XAU/USD) and forex trading with Velarion. Structured institutional price action courses, risk management frameworks, and expert trading mentorship.',
    images: ['https://www.velarion.co.ke/assets/og-cover.jpg']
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
  verification: {
    google: '4fYoXIVKyYj55TSJsy5mvhHqquIE-62DIVr5Jw1xtbQ'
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
    <html lang="en" className={`${spaceGrotesk.variable} ${inter.variable} ${jetbrainsMono.variable}`}>
      <head>
        {/* Primary Meta Tags */}
        <title>Velarion | Gold (XAU/USD) Forex Trading Academy &amp; Mentorship</title>
        <meta name="title" content="Velarion | Gold (XAU/USD) Forex Trading Academy & Mentorship" />
        <meta name="description" content="Master Gold (XAU/USD) and forex trading with Velarion. Structured institutional price action courses, risk management frameworks, and expert trading mentorship." />
        <meta name="keywords" content="forex academy, gold trading course, XAUUSD education, institutional price action, forex mentorship, currency trading strategy, trading academy kenya" />
        <meta name="robots" content="index, follow" />
        <meta name="google-site-verification" content="4fYoXIVKyYj55TSJsy5mvhHqquIE-62DIVr5Jw1xtbQ" />
        <link rel="canonical" href="https://velarion.co.ke/" />

        {/* Open Graph / Facebook / WhatsApp */}
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://velarion.co.ke/" />
        <meta property="og:title" content="Velarion | Gold (XAU/USD) Forex Trading Academy & Mentorship" />
        <meta property="og:description" content="Master Gold (XAU/USD) and forex trading with Velarion. Structured institutional price action courses, risk management frameworks, and expert trading mentorship." />
        <meta property="og:image" content="https://velarion.co.ke/assets/og-cover.jpg" />

        {/* Twitter */}
        <meta property="twitter:card" content="summary_large_image" />
        <meta property="twitter:url" content="https://velarion.co.ke/" />
        <meta property="twitter:title" content="Velarion | Gold (XAU/USD) Forex Trading Academy & Mentorship" />
        <meta property="twitter:description" content="Master Gold (XAU/USD) and forex trading with Velarion. Structured institutional price action courses, risk management frameworks, and expert trading mentorship." />
        <meta property="twitter:image" content="https://velarion.co.ke/assets/og-cover.jpg" />

        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" type="image/png" href="/velarion_emblem_dark.png" />
        <link rel="shortcut icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" href="/velarion_emblem_dark.png" />
        <meta name="google-adsense-account" content="ca-pub-4910005578172716" />
        <FinancialProductSchema />
        <InstitutionalGeoSchema />
      </head>
      <body className="font-sans antialiased" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <Script
          id="velarion-adsense"
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4910005578172716"
          strategy="afterInteractive"
          crossOrigin="anonymous"
        />
        <PartnerProvider>
          <VoiceReaderProvider>
            <Suspense fallback={null}>
              <AnalyticsTracker />
              <MetaPixel />
            </Suspense>
            <Navbar />
            <main style={{ flex: 1 }}>
              {children}
            </main>
            <AiAssistantWidget />
            <Footer />
          </VoiceReaderProvider>
        </PartnerProvider>
      </body>
    </html>
  );
}
