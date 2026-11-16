import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AUTH_COOKIE_NAME, verifySession } from '@/lib/auth';
import { setStatus, setTicketStatus } from './actions';
import BackendTradingDashboard from '@/components/admin/BackendTradingDashboard';
import WebsiteAnalyticsDashboard from '@/components/admin/WebsiteAnalyticsDashboard';
import { isStaffAdmin } from '@/lib/admin';
import styles from './control.module.css';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const STATUSES = ['pending', 'approved', 'rejected'] as const;
const TICKET_STATUSES = ['open', 'in_progress', 'resolved'] as const;

type Member = {
  id: string;
  email: string | null;
  justmarkets_email: string | null;
  mt5_account_id: string | null;
  status: string;
  created_at: string;
  is_admin: boolean;
};

type SupportTicket = {
  id: string;
  user_id: string | null;
  user_email: string | null;
  account_id: string | null;
  subject: string;
  message: string;
  status: string;
  created_at: string;
};

export default async function Control({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; tab?: string }> }) {
  const params = await searchParams;
  const cookieStore = await cookies();
  const adminSecret = process.env.ADMIN_MASTER_SECRET;
  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  const legacyToken = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  const legacySession = legacyToken ? await verifySession(legacyToken) : null;
  const hasLocalAdminAuth = Boolean(
    (adminSecret && adminToken === adminSecret) ||
    legacySession?.role === 'admin'
  );

  const activeTab = params.tab || 'trading';
  const filter = STATUSES.find((s) => s === params.status);
  const q = (params.q ?? '').replace(/[%,()*]/g, '').trim().slice(0, 80);

  let members: Member[] = [];
  let tickets: SupportTicket[] = [];
  let error: { message: string } | null = null;
  let counts: Array<{ count: number | null }> = STATUSES.map(() => ({ count: 0 }));
  let supabaseAuthenticated = false;
  let isAdmin = hasLocalAdminAuth;

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      supabaseAuthenticated = true;
      const { data: me } = await supabase.from('profiles').select('is_admin').eq('id', user.id).maybeSingle();
      isAdmin = isAdmin || Boolean(me?.is_admin) || isStaffAdmin(user.email);

      if (isAdmin) {
        let query = supabase
          .from('profiles')
          .select('id, email, justmarkets_email, mt5_account_id, status, created_at, is_admin')
          .order('created_at', { ascending: false })
          .limit(200);

        if (filter) query = query.eq('status', filter);
        if (q) query = query.ilike('email', `%${q}%`);

        const [{ data, error: queryError }, ...statusCounts] = await Promise.all([
          query,
          ...STATUSES.map((s) => supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('status', s)),
        ]);

        members = (data ?? []) as Member[];
        error = queryError;
        counts = statusCounts;

        try {
          const { data: ticketRows } = await supabase
            .from('support_tickets')
            .select('id, user_id, user_email, account_id, subject, message, status, created_at')
            .order('created_at', { ascending: false })
            .limit(50);
          tickets = (ticketRows ?? []) as SupportTicket[];
        } catch {
          // Graceful fallback
        }
      }
    }
  } catch {
    // Fallback to local/admin token auth when Supabase env vars are absent locally
  }

  if (!supabaseAuthenticated && !hasLocalAdminAuth && !legacySession) {
    redirect('/login?redirect=/control');
  }
  if (!isAdmin) {
    notFound();
  }

  const openTicketsCount = tickets.filter((t) => t.status === 'open').length;
  const totalMembersCount = counts.reduce((acc, c) => acc + (c.count ?? 0), 0);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <div className={styles.eyebrow}>VELARION QUANTITATIVE GROUP</div>
          <h1>Platform Operations &amp; Trading Engine</h1>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <Link href="/terminal" className={styles.back}>Trading Floor</Link>
          <Link href="/overview" className={styles.back}>Dashboard</Link>
        </div>
      </header>

      {/* Primary Module Navigation Tabs */}
      <nav style={{
        display: 'flex',
        gap: '10px',
        borderBottom: '1px solid var(--border-subtle)',
        paddingBottom: '16px',
        marginBottom: '28px',
        flexWrap: 'wrap',
      }} aria-label="Admin Navigation Tabs">
        <Link
          href="/control?tab=trading"
          style={{
            padding: '9px 18px',
            borderRadius: 'var(--radius-sm, 4px)',
            fontSize: '13px',
            fontWeight: 700,
            textDecoration: 'none',
            letterSpacing: '0.02em',
            border: activeTab === 'trading' ? '1px solid var(--border-accent)' : '1px solid var(--border-default)',
            backgroundColor: activeTab === 'trading' ? 'var(--accent-gold-subtle)' : 'var(--bg-surface-1)',
            color: activeTab === 'trading' ? 'var(--text-gold)' : 'var(--text-secondary)',
            transition: 'all 0.2s ease',
          }}
        >
          Trading Engine &amp; Fleet Telemetry
        </Link>
        <Link
          href="/control?tab=analytics"
          style={{
            padding: '9px 18px',
            borderRadius: 'var(--radius-sm, 4px)',
            fontSize: '13px',
            fontWeight: 700,
            textDecoration: 'none',
            letterSpacing: '0.02em',
            border: activeTab === 'analytics' ? '1px solid var(--border-accent)' : '1px solid var(--border-default)',
            backgroundColor: activeTab === 'analytics' ? 'var(--accent-gold-subtle)' : 'var(--bg-surface-1)',
            color: activeTab === 'analytics' ? 'var(--text-gold)' : 'var(--text-secondary)',
            transition: 'all 0.2s ease',
          }}
        >
          Website Analytics &amp; GEO
        </Link>
        <Link
          href="/control?tab=members"
          style={{
            padding: '9px 18px',
            borderRadius: 'var(--radius-sm, 4px)',
            fontSize: '13px',
            fontWeight: 700,
            textDecoration: 'none',
            letterSpacing: '0.02em',
            border: activeTab === 'members' ? '1px solid var(--border-accent)' : '1px solid var(--border-default)',
            backgroundColor: activeTab === 'members' ? 'var(--accent-gold-subtle)' : 'var(--bg-surface-1)',
            color: activeTab === 'members' ? 'var(--text-gold)' : 'var(--text-secondary)',
            transition: 'all 0.2s ease',
          }}
        >
          Member Verification Desk ({totalMembersCount})
        </Link>
        <Link
          href="/control?tab=support"
          style={{
            padding: '9px 18px',
            borderRadius: 'var(--radius-sm, 4px)',
            fontSize: '13px',
            fontWeight: 700,
            textDecoration: 'none',
            letterSpacing: '0.02em',
            border: activeTab === 'support' ? '1px solid var(--border-accent)' : '1px solid var(--border-default)',
            backgroundColor: activeTab === 'support' ? 'var(--accent-gold-subtle)' : 'var(--bg-surface-1)',
            color: activeTab === 'support' ? 'var(--text-gold)' : 'var(--text-secondary)',
            transition: 'all 0.2s ease',
          }}
        >
          Human Support Tickets ({openTicketsCount} Open)
        </Link>
      </nav>

      {/* View 1: Trading Engine & Fleet Telemetry */}
      {activeTab === 'trading' && (
        <section style={{ marginBottom: '32px' }}>
          <BackendTradingDashboard isAdmin={isAdmin} />
        </section>
      )}

      {/* View: Website Analytics & GEO Intelligence */}
      {activeTab === 'analytics' && (
        <section style={{ marginBottom: '32px' }}>
          <WebsiteAnalyticsDashboard />
        </section>
      )}

      {/* View 2: Member Management Section */}
      {activeTab === 'members' && (
        <section style={{ marginBottom: '48px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h2 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>
              Member Verification Desk
            </h2>
          </div>

          <nav className={styles.tabs} aria-label="Filter by status">
            <Link href="/control?tab=members" className={!filter ? styles.active : ''}>All</Link>
            {STATUSES.map((s, i) => (
              <Link key={s} href={`/control?tab=members&status=${s}`} className={filter === s ? styles.active : ''}>
                {s} <span>{counts[i].count ?? 0}</span>
              </Link>
            ))}
          </nav>

          <form className={styles.search} action="/control">
            <input type="hidden" name="tab" value="members" />
            {filter && <input type="hidden" name="status" value={filter} />}
            <input name="q" defaultValue={q} placeholder="Search by email" maxLength={80} aria-label="Search by email" />
            <button type="submit">Search</button>
          </form>

          {error && <p className={styles.error}>Could not load members. Run sql/002_admin.sql in Supabase, then reload.</p>}
          {!error && members.length === 0 && <p className={styles.empty}>No members match.</p>}

          <ul className={styles.list}>
            {members.map((m) => (
              <li key={m.id} className={styles.row}>
                <div className={styles.info}>
                  <strong>{m.email ?? 'No email'}</strong>
                  {m.is_admin && <em className={styles.admin}>admin</em>}
                  <span>JustMarkets: {m.justmarkets_email ?? 'none'}</span>
                  <span>MT5 ID: {m.mt5_account_id || 'not submitted'}</span>
                  <span>Joined {new Date(m.created_at).toISOString().slice(0, 10)}</span>
                </div>
                <div className={styles.actions}>
                  <span className={`${styles.badge} ${styles[m.status] ?? ''}`}>{m.status}</span>
                  {STATUSES.filter((s) => s !== m.status).map((s) => (
                    <form key={s} action={setStatus}>
                      <input type="hidden" name="id" value={m.id} />
                      <input type="hidden" name="status" value={s} />
                      <button type="submit" className={s === 'approved' ? styles.approve : ''}>
                        {s === 'approved' ? 'Approve' : s === 'rejected' ? 'Reject' : 'Set pending'}
                      </button>
                    </form>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* View 3: Human Support Escalations Section */}
      {activeTab === 'support' && (
        <section style={{ marginBottom: '40px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <div className={styles.eyebrow}>AI ASSISTANT ESCALATIONS</div>
              <h2 style={{ fontSize: '20px', fontWeight: 700, margin: '4px 0 0' }}>
                Human Support Tickets ({openTicketsCount} Open)
              </h2>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Alerts dispatched to: <code>{process.env.ADMIN_EMAILS || 'support@velarion.co.ke'}</code>
            </div>
          </div>

          {tickets.length === 0 ? (
            <div style={{ padding: '24px', backgroundColor: 'var(--bg-surface-1)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-sm)', textAlign: 'center', fontSize: '13px', color: 'var(--text-muted)' }}>
              No support tickets recorded yet. Requests initiated via the AI Assistant or Support desk will appear here automatically.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {tickets.map((ticket) => (
                <div
                  key={ticket.id}
                  style={{
                    padding: '16px 20px',
                    backgroundColor: 'var(--bg-card)',
                    border: `1px solid ${ticket.status === 'open' ? 'var(--border-accent)' : 'var(--border-default)'}`,
                    borderRadius: 'var(--radius-md)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: '14px',
                  }}
                >
                  <div style={{ flex: 1, minWidth: '280px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                      <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--bullion-gold)', fontWeight: 700 }}>
                        #{ticket.id.slice(0, 8)}
                      </span>
                      <span
                        style={{
                          fontSize: '10px',
                          padding: '2px 8px',
                          borderRadius: 'var(--radius-xs)',
                          textTransform: 'uppercase',
                          fontWeight: 700,
                          fontFamily: 'var(--font-mono)',
                          backgroundColor: ticket.status === 'open' ? 'var(--accent-red-subtle)' : ticket.status === 'in_progress' ? 'var(--accent-gold-subtle)' : 'var(--accent-green-subtle)',
                          color: ticket.status === 'open' ? 'var(--accent-red)' : ticket.status === 'in_progress' ? 'var(--bullion-gold)' : 'var(--accent-green)',
                          border: `1px solid ${ticket.status === 'open' ? 'var(--accent-red-border)' : ticket.status === 'in_progress' ? 'var(--border-accent)' : 'var(--accent-green-border)'}`,
                        }}
                      >
                        {ticket.status.replace('_', ' ')}
                      </span>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {new Date(ticket.created_at).toLocaleString()}
                      </span>
                    </div>

                    <h3 style={{ fontSize: '15px', fontWeight: 700, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                      {ticket.subject}
                    </h3>

                    <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', margin: '0 0 10px', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                      {ticket.message}
                    </p>

                    <div style={{ display: 'flex', gap: '16px', fontSize: '12px', color: 'var(--text-muted)' }}>
                      <span>Email: <strong>{ticket.user_email || 'Not specified'}</strong></span>
                      <span>MT5 Account: <strong>{ticket.account_id ? `#${ticket.account_id}` : 'Unlinked'}</strong></span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    {TICKET_STATUSES.filter((s) => s !== ticket.status).map((s) => (
                      <form key={s} action={setTicketStatus}>
                        <input type="hidden" name="id" value={ticket.id} />
                        <input type="hidden" name="status" value={s} />
                        <button
                          type="submit"
                          style={{
                            padding: '6px 12px',
                            fontSize: '11px',
                            fontWeight: 600,
                            borderRadius: '4px',
                            border: '1px solid var(--border-default)',
                            backgroundColor: s === 'resolved' ? 'rgba(16, 185, 129, 0.15)' : 'transparent',
                            color: s === 'resolved' ? '#10b981' : 'var(--text-secondary)',
                            cursor: 'pointer',
                          }}
                        >
                          Mark {s.replace('_', ' ')} &rarr;
                        </button>
                      </form>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
