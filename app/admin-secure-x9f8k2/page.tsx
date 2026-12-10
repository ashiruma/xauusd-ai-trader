import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import AdminAccessControls from '@/components/admin/AdminAccessControls';
import WebsiteAnalyticsDashboard from '@/components/admin/WebsiteAnalyticsDashboard';
import AdminBrokerReview from '@/components/AdminBrokerReview';
import PartnerRotationManager from '@/components/admin/PartnerRotationManager';
import { verifyAdminSession } from '@/lib/admin';
import { getPartnerRotationState } from '@/lib/server/partner-store';

export const metadata: Metadata = {
  title: 'Secret Partner & Telemetry Portal | Velarion Admin',
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function SecretAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  if (!(await verifyAdminSession())) {
    notFound();
  }
  const params = await searchParams;
  const activeTab = params.tab || 'analytics';
  const partnerState = await getPartnerRotationState();

  return (
    <div style={{ maxWidth: '1280px', margin: '30px auto 80px', padding: '0 24px' }}>
      {/* Secret Admin Banner */}
      <div
        style={{
          background: 'var(--bg-surface-1, #0B1914)',
          border: '1px solid var(--border-gold, rgba(229, 192, 123, 0.3))',
          borderRadius: 'var(--radius-lg, 10px)',
          padding: '24px 28px',
          marginBottom: '24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '11px',
              fontWeight: 800,
              padding: '2px 8px',
              borderRadius: '4px',
              background: 'rgba(229, 192, 123, 0.15)',
              color: 'var(--accent-gold, #E5C07B)',
              border: '1px solid rgba(229, 192, 123, 0.3)',
              marginBottom: '6px',
            }}
          >
            AUTHORIZED OWNER CONSOLE &bull; ROUTE: /admin-secure-x9f8k2
          </div>
          <h1 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary, #F5F2EB)', margin: '4px 0' }}>
            Executive Platform Administration &amp; Telemetry
          </h1>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary, #A0AEC0)' }}>
            Active Partner Code: <strong className="mono-nums" style={{ color: 'var(--accent-gold)' }}>{partnerState.activeCode}</strong> ({partnerState.activeSlot.verifiedCount}/{partnerState.activeSlot.maxMembers}) &bull; Next in Queue: <strong className="mono-nums">{partnerState.nextSlot ? partnerState.nextSlot.code : 'None'}</strong>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Link
            href="/control"
            style={{
              padding: '8px 16px',
              fontSize: '12px',
              fontWeight: 700,
              borderRadius: '6px',
              border: '1px solid var(--border-default, rgba(255, 255, 255, 0.12))',
              background: 'var(--bg-surface-2, #06100C)',
              color: 'var(--text-primary, #F5F2EB)',
              textDecoration: 'none',
            }}
          >
            Open Control Operations &rarr;
          </Link>
          <Link
            href="/terminal"
            style={{
              padding: '8px 16px',
              fontSize: '12px',
              fontWeight: 700,
              borderRadius: '6px',
              border: '1px solid var(--border-gold, rgba(229, 192, 123, 0.3))',
              background: 'var(--accent-gold, #E5C07B)',
              color: '#06100C',
              textDecoration: 'none',
            }}
          >
            Trading Floor &rarr;
          </Link>
        </div>
      </div>

      {/* Primary Sub-Navigation Tabs */}
      <nav
        style={{
          display: 'flex',
          gap: '10px',
          borderBottom: '1px solid var(--border-default, rgba(255, 255, 255, 0.1))',
          paddingBottom: '16px',
          marginBottom: '28px',
          flexWrap: 'wrap',
        }}
        aria-label="Admin Sections"
      >
        <Link
          href="/admin-secure-x9f8k2?tab=analytics"
          style={{
            padding: '9px 18px',
            borderRadius: '4px',
            fontSize: '13px',
            fontWeight: 700,
            textDecoration: 'none',
            border: activeTab === 'analytics' ? '1px solid var(--border-gold, rgba(229, 192, 123, 0.5))' : '1px solid var(--border-default, rgba(255, 255, 255, 0.1))',
            backgroundColor: activeTab === 'analytics' ? 'rgba(229, 192, 123, 0.12)' : 'var(--bg-surface-1, #0B1914)',
            color: activeTab === 'analytics' ? 'var(--accent-gold, #E5C07B)' : 'var(--text-secondary, #A0AEC0)',
            transition: 'all 0.15s ease',
          }}
        >
          Website Analytics &amp; GEO Intelligence
        </Link>
        <Link
          href="/admin-secure-x9f8k2?tab=access"
          style={{
            padding: '9px 18px',
            borderRadius: '4px',
            fontSize: '13px',
            fontWeight: 700,
            textDecoration: 'none',
            border: activeTab === 'access' ? '1px solid var(--border-gold, rgba(229, 192, 123, 0.5))' : '1px solid var(--border-default, rgba(255, 255, 255, 0.1))',
            backgroundColor: activeTab === 'access' ? 'rgba(229, 192, 123, 0.12)' : 'var(--bg-surface-1, #0B1914)',
            color: activeTab === 'access' ? 'var(--accent-gold, #E5C07B)' : 'var(--text-secondary, #A0AEC0)',
            transition: 'all 0.15s ease',
          }}
        >
          Access Controls &amp; Partner Verification Desk
        </Link>
        <Link
          href="/admin-secure-x9f8k2?tab=reviews"
          style={{
            padding: '9px 18px',
            borderRadius: '4px',
            fontSize: '13px',
            fontWeight: 700,
            textDecoration: 'none',
            border: activeTab === 'reviews' ? '1px solid var(--border-gold, rgba(229, 192, 123, 0.5))' : '1px solid var(--border-default, rgba(255, 255, 255, 0.1))',
            backgroundColor: activeTab === 'reviews' ? 'rgba(229, 192, 123, 0.12)' : 'var(--bg-surface-1, #0B1914)',
            color: activeTab === 'reviews' ? 'var(--accent-gold, #E5C07B)' : 'var(--text-secondary, #A0AEC0)',
            transition: 'all 0.15s ease',
          }}
        >
          Manual Broker Review Queue
        </Link>
        <Link
          href="/admin-secure-x9f8k2?tab=partners"
          style={{
            padding: '9px 18px',
            borderRadius: '4px',
            fontSize: '13px',
            fontWeight: 700,
            textDecoration: 'none',
            border: activeTab === 'partners' ? '1px solid var(--border-gold, rgba(229, 192, 123, 0.5))' : '1px solid var(--border-default, rgba(255, 255, 255, 0.1))',
            backgroundColor: activeTab === 'partners' ? 'rgba(229, 192, 123, 0.12)' : 'var(--bg-surface-1, #0B1914)',
            color: activeTab === 'partners' ? 'var(--accent-gold, #E5C07B)' : 'var(--text-secondary, #A0AEC0)',
            transition: 'all 0.15s ease',
          }}
        >
          Affiliate Code Rotation
        </Link>
      </nav>

      {/* Tab Content Rendering */}
      {activeTab === 'analytics' && (
        <section>
          <WebsiteAnalyticsDashboard />
        </section>
      )}

      {activeTab === 'access' && (
        <section>
          <AdminAccessControls />
        </section>
      )}

      {activeTab === 'reviews' && (
        <section style={{ background: 'var(--bg-surface-1, #0B1914)', border: '1px solid var(--border-default, rgba(255, 255, 255, 0.08))', borderRadius: 8, padding: 24 }}>
          <AdminBrokerReview />
        </section>
      )}

      {activeTab === 'partners' && (
        <section>
          <PartnerRotationManager />
        </section>
      )}
    </div>
  );
}
