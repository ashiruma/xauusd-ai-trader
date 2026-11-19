import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import WebsiteAnalyticsDashboard from '@/components/admin/WebsiteAnalyticsDashboard';
import { verifyAdminSession } from '@/lib/admin';

export const metadata: Metadata = {
  title: 'Dedicated Website Analytics & GEO | Velarion Admin',
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function DedicatedAnalyticsPage() {
  if (!(await verifyAdminSession())) {
    notFound();
  }
  return (
    <div style={{ maxWidth: '1280px', margin: '30px auto 80px', padding: '0 24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Link
          href="/admin-secure-x9f8k2"
          style={{
            fontSize: '12px',
            color: 'var(--accent-gold, #E5C07B)',
            textDecoration: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          &larr; Back to Owner Portal (/admin-secure-x9f8k2)
        </Link>
        <Link
          href="/control?tab=analytics"
          style={{
            fontSize: '12px',
            color: 'var(--text-secondary, #A0AEC0)',
            textDecoration: 'none',
          }}
        >
          Open in Control Operations (/control) &rarr;
        </Link>
      </div>
      <WebsiteAnalyticsDashboard />
    </div>
  );
}
