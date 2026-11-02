import React from 'react';
import Link from 'next/link';
import { RELEASE_GATES } from '@/lib/release-policy';
export default function ConnectionPending({ title = 'Staging connection pending' }: { title?: string }) {
  return <main style={{ maxWidth: 820, margin: '48px auto', padding: '0 24px' }}>
    <span className="status-badge">NOT CONNECTED</span>
    <h1>{title}</h1>
    <p>Velarion’s staging sign-in can establish identity only when separately configured.
      Broker linking, lesson delivery, assessments and trading remain unavailable in this release.</p>
    <p>Broker account linking, full lesson delivery, assessments, and trading are not available in this release. Do not send broker passwords to Velarion.</p>
    <p>Velarion is an independent education and affiliate platform. If you use our JustMarkets link, we may receive compensation under the applicable partner agreement. <Link href="/legal/ib-disclosure">Read the affiliate disclosure</Link>.</p>
    <ol>{RELEASE_GATES.map(([id, label]) => <li key={id}>{label} — locked</li>)}</ol>
    <p>JustMarkets handles its own broker accounts, deposits, withdrawals, and orders. Account registration does not enable Velarion trading.</p>
    <Link href="/academy">View curriculum summaries</Link> · <Link href="/">Return home</Link>
  </main>;
}
