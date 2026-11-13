import React from 'react';
import { cookies } from 'next/headers';
import { Metadata } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { AUTH_COOKIE_NAME, verifySession } from '@/lib/auth';
import { resolveMt5AccountDisplay } from '@/lib/account-utils';
import TradingViewTerminal from '@/components/terminal/TradingViewTerminal';
import { isStaffAdmin } from '@/lib/admin';
import { TECHNOLOGY_CARDS, PUBLISHED_STATUS_ROWS } from '@/lib/site-data';
import PageHero from '@/components/shared/PageHero';
import RiskNoticeStrip from '@/components/shared/RiskNoticeStrip';
import SectionHeader from '@/components/shared/SectionHeader';
import CTABand from '@/components/shared/CTABand';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Trading Technology & Analytical Terminal | Charting, Analysis & Connectivity | Velarion Markets',
  description:
    'Discover analytical tools that assist learners in tracking market structure and studying price action in real time — built to support judgement, not replace it.',
  alternates: {
    canonical: '/terminal',
  },
};

export default async function TerminalPage() {
  const cookieStore = await cookies();

  // 1. Check Supabase Auth
  let supabaseUser: { id: string; email?: string } | null = null;
  let isApproved = false;
  let isAdmin = false;
  let mt5AccountFromProfile: string | null = null;

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) {
      supabaseUser = data.user;
      isAdmin = isStaffAdmin(data.user.email);

      const { data: profile } = await supabase
        .from('profiles')
        .select('status, is_admin, mt5_account_id')
        .eq('id', data.user.id)
        .maybeSingle();

      isAdmin = Boolean(profile?.is_admin) || isAdmin;
      isApproved = profile?.status === 'approved' || isAdmin;
      mt5AccountFromProfile = profile?.mt5_account_id || null;
    }
  } catch {
    // Supabase client fallback
  }

  // 2. Check Admin Master Token or Legacy Session
  const adminSecret = process.env.ADMIN_MASTER_SECRET;
  const adminToken = cookieStore.get('velarion_admin_token')?.value;
  const legacyToken = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  const legacySession = legacyToken ? await verifySession(legacyToken) : null;

  const isOwner = Boolean(
    (adminSecret && adminToken === adminSecret) ||
      legacySession?.role === 'admin' ||
      isAdmin
  );

  const adminDefault = process.env.NEXT_PUBLIC_ADMIN_MT5_ACCOUNT || '1200533810';
  const rawCookieAcc = cookieStore.get('velarion_mt5_account')?.value;
  const resolved = resolveMt5AccountDisplay({
    mt5Account: mt5AccountFromProfile || legacySession?.mt5Account || rawCookieAcc,
    accountId: legacySession?.accountId,
    isAdmin: isOwner,
  });

  const isAuthenticated = Boolean(isOwner || supabaseUser || legacySession);

  const accountId = resolved.accountNumber || adminDefault;

  return (
    <div style={{ backgroundColor: 'var(--rd-bg-ivory, #FDFBF6)', color: 'var(--rd-text-dark, #141A16)' }}>
      {/* LIVE ANALYTICAL TERMINAL WORKSPACE (IMMEDIATELY VISIBLE ABOVE THE FOLD) */}
      <section
        id="analytical-workspace"
        style={
          {
            '--bg-base': '#F6F2EA',
            '--bg-card': '#FFFFFF',
            '--bg-surface-2': '#FFFFFF',
            '--border-default': '#E5DEC9',
            '--text-primary': '#141A16',
            '--text-secondary': '#3B443E',
            '--text-muted': '#6E7670',
            '--accent-gold': '#9A6F1A',
            '--accent-green': '#1E6B47',
            backgroundColor: '#F6F2EA',
            color: '#141A16',
            padding: '28px 24px 56px',
            borderBottom: '1px solid #E5DEC9',
          } as React.CSSProperties
        }
      >
        <div style={{ maxWidth: '1720px', margin: '0 auto', width: '100%' }}>
          <header
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              marginBottom: '20px',
              flexWrap: 'wrap',
              gap: '16px',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <h1
                  style={{
                    fontSize: '26px',
                    fontWeight: 600,
                    letterSpacing: '-0.02em',
                    lineHeight: 1.2,
                    color: 'var(--text-primary, #E7F0EB)',
                    margin: 0,
                    fontFamily: 'var(--font-serif)',
                  }}
                >
                  Trading Terminal
                </h1>
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: 500,
                    color: '#1E6B47',
                    background: '#EBF4EF',
                    padding: '3px 10px',
                    borderRadius: '4px',
                    border: '1px solid #BDD8C9',
                    fontFamily: 'var(--font-sans)',
                    lineHeight: 1.3,
                  }}
                >
                  {isOwner ? 'Administrator' : isAuthenticated ? 'Funded Live Trader' : 'Analytical Workspace'}
                </span>
                <span
                  style={{
                    fontSize: '12px',
                    color: 'var(--text-secondary, #A1B5AA)',
                    background: 'var(--bg-surface-2, #12271E)',
                    border: '1px solid var(--border-default, #203C30)',
                    padding: '3px 10px',
                    borderRadius: '6px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <span style={{ color: 'var(--text-muted, #72877B)', fontWeight: 500 }}>
                    JustMarkets MT5
                  </span>
                  <strong
                    style={{
                      color: 'var(--accent-gold, #D6B46A)',
                      fontFamily: 'var(--font-mono, monospace)',
                      fontWeight: 600,
                    }}
                  >
                    #{accountId}
                  </strong>
                </span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: '13px',
                  color: 'var(--text-muted, #72877B)',
                  fontFamily: 'var(--font-sans)',
                }}
              >
                Non-custodial analytical charting and real-time XAUUSD telemetry. Automated execution functions are opt-in and disabled by default.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <a
                href="#technology-overview"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  height: '36px',
                  padding: '0 14px',
                  background: 'var(--bg-surface-2, #12271E)',
                  color: 'var(--text-primary, #E7F0EB)',
                  border: '1px solid var(--border-default, #203C30)',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 500,
                  textDecoration: 'none',
                  fontFamily: 'var(--font-sans)',
                }}
              >
                <span>Technology Documentation</span>
              </a>
              <Link
                href="/academy"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  height: '36px',
                  padding: '0 14px',
                  background: 'var(--bg-surface-2, #12271E)',
                  color: 'var(--text-primary, #E7F0EB)',
                  border: '1px solid var(--border-default, #203C30)',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 500,
                  textDecoration: 'none',
                  fontFamily: 'var(--font-sans)',
                }}
              >
                <span>Forex Academy (40 Lessons)</span>
                <span aria-hidden="true" style={{ color: 'var(--text-muted, #72877B)' }}>
                  &rarr;
                </span>
              </Link>
              {isOwner && (
                <Link
                  href="/control"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    height: '36px',
                    padding: '0 14px',
                    background: '#F6EFE0',
                    color: '#9A6F1A',
                    border: '1px solid #DFC99B',
                    borderRadius: '4px',
                    fontSize: '13px',
                    fontWeight: 600,
                    textDecoration: 'none',
                    fontFamily: 'var(--font-sans)',
                  }}
                >
                  <span>Admin Dashboard</span>
                  <span aria-hidden="true">&rarr;</span>
                </Link>
              )}
            </div>
          </header>

          {isAuthenticated ? (
            <TradingViewTerminal accountId={accountId} isOwner={isOwner} />
          ) : (
            <div
              style={{
                maxWidth: '640px',
                margin: '24px auto',
                background: 'var(--bg-card, #0E2119)',
                border: '1px solid var(--border-default, #203C30)',
                borderRadius: '6px',
                padding: '32px 28px',
                textAlign: 'center',
              }}
            >
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '24px', fontWeight: 500, margin: '0 0 10px' }}>
                Sign in to open the live terminal
              </h2>
              <p style={{ fontSize: '14px', color: 'var(--text-secondary, #A1B5AA)', lineHeight: 1.6, margin: '0 0 20px' }}>
                Live MT5 telemetry is only shown to signed-in accounts. The 40-lesson academy stays free without an account.
              </p>
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
                <Link href="/login?redirect=/terminal" className="rd-btn rd-btn-gold" style={{ textDecoration: 'none' }}>
                  <span>Sign In to Launch Terminal</span>
                  <span aria-hidden="true">&rarr;</span>
                </Link>
                <Link href="/academy" className="rd-btn rd-btn-outline-light" style={{ textDecoration: 'none' }}>
                  <span>Explore the Academy</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Risk Notice Strip */}
      <RiskNoticeStrip />

      {/* Dark Hero / Technology Overview Banner */}
      <div id="technology-overview">
        <PageHero
          eyebrowLeft="Trading Technology"
          eyebrowRight="Charting • Analysis • Connectivity"
          title="Technology Supporting Better Market Analysis"
          description="Discover analytical tools that assist learners in tracking market structure and studying price action in real time — built to support judgement, not replace it."
          actions={[
            {
              label: 'Learn the Analytical Method',
              href: '/academy',
              variant: 'gold',
              arrow: true,
            },
            {
              label: 'Back to Trading Terminal',
              href: '#analytical-workspace',
              variant: 'outline-light',
            },
          ]}
        />
      </div>

      {/* 01 / THE TOOLKIT */}
      <section className="rd-section rd-section-ivory">
        <div className="rd-container">
          <SectionHeader
            eyebrow="01 / THE TOOLKIT"
            title="Three Layers of Analysis Infrastructure"
            description="Each tool exists for a specific stage of analysis. Status labels are published openly so learners know what is live and what remains experimental."
          />

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: '20px',
            }}
          >
            {TECHNOLOGY_CARDS.map((card) => (
              <article
                key={card.title}
                style={{
                  background: '#FAF7F0',
                  border: '1px solid var(--rd-border, #E5DEC9)',
                  borderRadius: '6px',
                  padding: '28px 26px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                }}
              >
                <div>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '4px 10px',
                      fontSize: '9.5px',
                      fontWeight: 700,
                      letterSpacing: '0.1em',
                      textTransform: 'uppercase',
                      color: '#9A6F1A',
                      background: '#F6EFE0',
                      border: '1px solid #DFC99B',
                      borderRadius: '3px',
                    }}
                  >
                    {card.badge}
                  </span>
                </div>
                <h3
                  style={{
                    fontFamily: 'var(--font-serif)',
                    fontSize: '21px',
                    fontWeight: 500,
                    color: 'var(--rd-text-dark, #141A16)',
                    margin: 0,
                  }}
                >
                  {card.title}
                </h3>
                <p
                  style={{
                    fontSize: '13.5px',
                    color: 'var(--rd-text-body, #3B443E)',
                    lineHeight: 1.65,
                    margin: 0,
                  }}
                >
                  {card.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 02 / DESIGN PHILOSOPHY */}
      <section className="rd-section rd-section-cream">
        <div className="rd-container">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: '48px',
              alignItems: 'center',
            }}
          >
            {/* Left Dark Chart Illustration Card */}
            <div
              style={{
                background: '#08131A',
                border: '1px solid #1C313A',
                borderRadius: '6px',
                padding: '24px',
                overflow: 'hidden',
              }}
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 520 320"
                width="100%"
                height="auto"
                style={{ display: 'block' }}
              >
                <defs>
                  <linearGradient id="chartGlow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#D4A03C" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#D4A03C" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {[40, 90, 140, 190, 240, 280].map((y) => (
                  <line
                    key={y}
                    x1="16"
                    y1={y}
                    x2="504"
                    y2={y}
                    stroke="rgba(255,255,255,0.06)"
                    strokeWidth="1"
                  />
                ))}
                {[60, 140, 220, 300, 380, 460].map((x) => (
                  <line
                    key={x}
                    x1={x}
                    y1="16"
                    x2={x}
                    y2="300"
                    stroke="rgba(255,255,255,0.05)"
                    strokeWidth="1"
                  />
                ))}

                <path
                  d="M20 220 Q 95 205, 160 185 T 290 148 T 410 96 T 495 58 L 495 260 L 20 260 Z"
                  fill="url(#chartGlow)"
                />
                <path
                  d="M20 220 Q 95 205, 160 185 T 290 148 T 410 96 T 495 58"
                  fill="none"
                  stroke="#D4A03C"
                  strokeWidth="1.6"
                  opacity="0.85"
                />
                <path
                  d="M20 232 Q 110 218, 180 200 T 310 162 T 430 112 T 495 72"
                  stroke="#38BDF8"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.55"
                />

                {[
                  { x: 28, h: 198, l: 228, o: 220, c: 205, up: true },
                  { x: 46, h: 192, l: 220, o: 206, c: 214, up: false },
                  { x: 64, h: 185, l: 215, o: 212, c: 192, up: true },
                  { x: 82, h: 178, l: 206, o: 194, c: 184, up: true },
                  { x: 100, h: 182, l: 212, o: 185, c: 202, up: false },
                  { x: 118, h: 172, l: 204, o: 200, c: 178, up: true },
                  { x: 136, h: 164, l: 192, o: 179, c: 169, up: true },
                  { x: 154, h: 168, l: 198, o: 170, c: 188, up: false },
                  { x: 172, h: 156, l: 190, o: 186, c: 162, up: true },
                  { x: 190, h: 146, l: 176, o: 162, c: 152, up: true },
                  { x: 208, h: 138, l: 168, o: 152, c: 142, up: true },
                  { x: 226, h: 144, l: 175, o: 143, c: 164, up: false },
                  { x: 244, h: 134, l: 168, o: 162, c: 140, up: true },
                  { x: 262, h: 122, l: 152, o: 140, c: 128, up: true },
                  { x: 280, h: 115, l: 146, o: 129, c: 138, up: false },
                  { x: 298, h: 104, l: 140, o: 136, c: 110, up: true },
                  { x: 316, h: 94, l: 126, o: 112, c: 98, up: true },
                  { x: 334, h: 98, l: 130, o: 99, c: 116, up: false },
                  { x: 352, h: 84, l: 120, o: 115, c: 90, up: true },
                  { x: 370, h: 74, l: 106, o: 90, c: 78, up: true },
                  { x: 388, h: 66, l: 96, o: 79, c: 70, up: true },
                  { x: 406, h: 72, l: 104, o: 71, c: 88, up: false },
                  { x: 424, h: 58, l: 92, o: 86, c: 64, up: true },
                  { x: 442, h: 46, l: 80, o: 64, c: 52, up: true },
                  { x: 460, h: 36, l: 68, o: 52, c: 40, up: true },
                  { x: 478, h: 24, l: 58, o: 42, c: 28, up: true },
                ].map((c, idx) => {
                  const top = Math.min(c.o, c.c);
                  const height = Math.max(Math.abs(c.c - c.o), 3);
                  const color = c.up ? '#E5B85B' : '#5B7083';
                  return (
                    <g key={idx}>
                      <line x1={c.x} y1={c.h} x2={c.x} y2={c.l} stroke={color} strokeWidth="1.2" />
                      <rect
                        x={c.x - 3.5}
                        y={top}
                        width="7"
                        height={height}
                        fill={color}
                        rx="1"
                      />
                      <rect
                        x={c.x - 3}
                        y={260 - ((idx * 7) % 28) - (c.up ? 12 : 4)}
                        width="6"
                        height={((idx * 7) % 28) + (c.up ? 12 : 4)}
                        fill={c.up ? 'rgba(212, 160, 60, 0.35)' : 'rgba(91, 112, 131, 0.25)'}
                      />
                    </g>
                  );
                })}

                <path
                  d="M20 295 Q 75 278, 130 292 T 240 288 T 350 282 T 485 276"
                  stroke="#D4A03C"
                  strokeWidth="1.3"
                  opacity="0.7"
                />
                <path
                  d="M20 302 Q 75 288, 130 298 T 240 296 T 350 290 T 485 285"
                  stroke="#38BDF8"
                  strokeWidth="1"
                  opacity="0.45"
                />
              </svg>
            </div>

            {/* Right Copy Column */}
            <div>
              <div className="rd-section-eyebrow">
                <span className="rd-section-eyebrow-rule" aria-hidden="true" />
                <span>02 / DESIGN PHILOSOPHY</span>
              </div>
              <h2
                className="rd-section-title"
                style={{ maxWidth: '460px', marginBottom: '16px' }}
              >
                Tools Support Judgement. They Do Not Replace It.
              </h2>
              <p
                style={{
                  fontSize: '14.5px',
                  color: 'var(--rd-text-body, #3B443E)',
                  lineHeight: 1.7,
                  margin: '0 0 24px',
                  maxWidth: '520px',
                }}
              >
                Velarion&apos;s analytical layer is deliberately conservative. It is built to help
                you read structure and review context, not to promise certainty about direction.
              </p>

              <ul
                style={{
                  listStyle: 'none',
                  padding: 0,
                  margin: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                {[
                  'Charting is calibrated for XAUUSD and major pairs',
                  'Analysis output is framed as research, not prediction',
                  'Execution functions remain opt-in and off by default',
                ].map((point) => (
                  <li
                    key={point}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      fontSize: '13.5px',
                      color: 'var(--rd-text-dark, #141A16)',
                      fontWeight: 500,
                    }}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#B88628"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      style={{ flexShrink: 0 }}
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 03 / PUBLISHED STATUS */}
      <section className="rd-section rd-section-ivory">
        <div className="rd-container">
          <SectionHeader
            eyebrow="03 / PUBLISHED STATUS"
            title="What Is Live, What Is Experimental"
            description="Progressive disclosure of capability status is part of operating honestly."
          />

          <div
            role="table"
            aria-label="Published status of platform capabilities"
            style={{
              borderTop: '1px solid var(--rd-border, #E5DEC9)',
            }}
          >
            {PUBLISHED_STATUS_ROWS.map((row) => {
              const isActive = row.statusLabel === 'ACTIVE';
              return (
                <div
                  key={row.capability}
                  role="row"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: '16px 28px',
                    padding: '22px 0',
                    borderBottom: '1px solid var(--rd-border, #E5DEC9)',
                    alignItems: 'baseline',
                  }}
                >
                  <div role="cell" style={{ display: 'flex', alignItems: 'center', gap: '28px' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '3px 9px',
                        fontSize: '9.5px',
                        fontWeight: 700,
                        letterSpacing: '0.1em',
                        textTransform: 'uppercase',
                        borderRadius: '3px',
                        backgroundColor: isActive ? '#E3EFE8' : '#F5ECD7',
                        color: isActive ? '#1E5E3E' : '#8A6218',
                        border: isActive ? '1px solid #B8D8C5' : '1px solid #E2CA96',
                        minWidth: '86px',
                        textAlign: 'center',
                      }}
                    >
                      {row.statusLabel}
                    </span>
                    <span
                      style={{
                        fontFamily: 'var(--font-serif)',
                        fontSize: '16px',
                        fontWeight: 500,
                        color: 'var(--rd-text-dark, #141A16)',
                      }}
                    >
                      {row.capability}
                    </span>
                  </div>

                  <div
                    role="cell"
                    style={{
                      fontSize: '13.5px',
                      color: 'var(--rd-text-body, #3B443E)',
                      lineHeight: 1.6,
                    }}
                  >
                    {row.description}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom CTA Band */}
      <CTABand />
    </div>
  );
}
