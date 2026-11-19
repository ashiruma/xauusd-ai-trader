import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';
import { OPERATING_MODEL_FACTS } from '@/lib/site-data';
import PageHero from '@/components/shared/PageHero';
import RiskNoticeStrip from '@/components/shared/RiskNoticeStrip';
import SectionHeader from '@/components/shared/SectionHeader';
import CTABand from '@/components/shared/CTABand';

export const metadata: Metadata = {
  title: 'About Velarion Academy | Mission & Operating Model',
  description:
    'Velarion Academy is an independent Forex and Order Flow education platform providing a 48-lesson curriculum, strategy documentation, and analytical tools.',
  alternates: {
    canonical: '/about',
  },
};

export default function AboutPage() {
  return (
    <div style={{ backgroundColor: 'var(--rd-bg, #FDFBF6)', color: 'var(--rd-text, #141A16)' }}>
      {/* Hero */}
      <PageHero
        eyebrowLeft="About Velarion"
        eyebrowRight="Mission & Operating Model"
        title="Understanding Markets Before Risking Capital"
        description="Velarion Academy is an independent Forex education and trading development platform. We provide structured learning resources, trading strategy documentation, and analytical tools to help individuals understand financial markets and trade with discipline."
        actions={[
          {
            label: 'Explore the Academy',
            href: '/academy',
            variant: 'gold',
            arrow: true,
          },
          {
            label: 'Contact the Team',
            href: '#contact',
            variant: 'outline-light',
          },
        ]}
      />

      {/* Risk Notice Strip */}
      <RiskNoticeStrip />

      {/* 01 / WHY WE EXIST */}
      <section className="rd-section rd-section-ivory">
        <div className="rd-container">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
              gap: '48px',
              alignItems: 'center',
            }}
          >
            {/* Left Copy Column */}
            <div>
              <div className="rd-section-eyebrow">
                <span className="rd-section-eyebrow-rule" aria-hidden="true" />
                <span>01 / WHY WE EXIST</span>
              </div>
              <h2
                className="rd-section-title"
                style={{ maxWidth: '460px', marginBottom: '20px' }}
              >
                Structured Education, Not Promises
              </h2>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                  fontSize: '14px',
                  color: 'var(--rd-text-secondary, #3B443E)',
                  lineHeight: 1.75,
                  maxWidth: '520px',
                }}
              >
                <p style={{ margin: 0 }}>
                  Most people entering Forex are handed signals and screenshots before they
                  understand what a pip is. Velarion exists to reverse that order.
                </p>
                <p style={{ margin: 0 }}>
                  The platform begins with currency mechanics, quote reading, spreads and contract
                  sizing, then progresses through execution, market structure, Smart Money Concepts,
                  risk architecture, trading psychology, and Institutional Order Flow (Volume Profile,
                  Liquidity Heatmaps, Delta, Footprint Clusters, and Net Gamma Exposure).
                </p>
                <p style={{ margin: 0 }}>
                  Everything is sequenced so a complete beginner can build foundational literacy
                  before encountering intermediate and advanced material. Nothing in the curriculum
                  depends on depositing money with a broker.
                </p>
                <p style={{ margin: 0 }}>
                  We publish our operating model openly — including how the affiliate relationship
                  works and what we do not claim — because credibility in financial education is
                  earned through disclosure.
                </p>
              </div>
            </div>

            {/* Right Study Desk Editorial Card */}
            <figure
              style={{
                margin: 0,
                backgroundColor: 'var(--rd-bg-card, #FAF7F0)',
                border: '1px solid var(--rd-border, #E5DEC9)',
                borderRadius: '6px',
                overflow: 'hidden',
              }}
            >
              <div
                aria-hidden="true"
                style={{
                  backgroundColor: 'var(--rd-bg-alt, #D6BE9B)',
                  borderBottom: '1px solid var(--rd-border, #E5DEC9)',
                }}
              >
                <svg
                  viewBox="0 0 540 340"
                  width="100%"
                  height="auto"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  style={{ display: 'block' }}
                >
                  <defs>
                    <linearGradient id="wallLight" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#DEC8A8" />
                      <stop offset="60%" stopColor="#C8AC86" />
                      <stop offset="100%" stopColor="#A68963" />
                    </linearGradient>
                    <linearGradient id="deskSurface" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3B291B" />
                      <stop offset="100%" stopColor="#23170E" />
                    </linearGradient>
                    <linearGradient id="drapeGreen" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#0E2016" />
                      <stop offset="50%" stopColor="#1B3526" />
                      <stop offset="100%" stopColor="#0A160F" />
                    </linearGradient>
                  </defs>

                  {/* Warm Plaster Wall */}
                  <rect width="540" height="230" fill="url(#wallLight)" />

                  {/* Sunlight Beam */}
                  <polygon
                    points="120,0 380,0 540,210 210,230"
                    fill="#F7EBD6"
                    opacity="0.28"
                  />

                  {/* Framed Minimalist Print on Right Wall */}
                  <rect
                    x="395"
                    y="0"
                    width="145"
                    height="96"
                    fill="#26332B"
                    stroke="#3B2818"
                    strokeWidth="6"
                  />
                  <line x1="415" y1="68" x2="520" y2="38" stroke="#D4A03C" strokeWidth="1.2" opacity="0.55" />

                  {/* Forest Green Curtain on Left */}
                  <rect x="0" y="0" width="92" height="235" fill="url(#drapeGreen)" />
                  <line x1="28" y1="0" x2="24" y2="235" stroke="#08120C" strokeWidth="4" opacity="0.5" />
                  <line x1="62" y1="0" x2="58" y2="235" stroke="#08120C" strokeWidth="5" opacity="0.55" />

                  {/* Dark Wood Study Desk */}
                  <polygon points="0,215 540,195 540,340 0,340" fill="url(#deskSurface)" />

                  {/* Dark Olive Vase & Botanical Stems */}
                  <ellipse cx="222" cy="212" rx="22" ry="7" fill="#140D08" opacity="0.45" />
                  <rect x="206" y="156" width="32" height="52" rx="12" fill="#202D23" />
                  <rect x="215" y="142" width="14" height="18" rx="3" fill="#26362A" />
                  <path d="M222 142 C 218 115, 204 95, 196 80" stroke="#4D5E47" strokeWidth="1.8" />
                  <path d="M222 142 C 228 112, 242 92, 252 76" stroke="#4D5E47" strokeWidth="1.6" />
                  <circle cx="196" cy="80" r="4" fill="#8FA37E" />
                  <circle cx="206" cy="94" r="3.5" fill="#7A8F69" />
                  <circle cx="252" cy="76" r="4" fill="#8FA37E" />
                  <circle cx="239" cy="92" r="3.5" fill="#7A8F69" />
                  <circle cx="224" cy="84" r="4" fill="#9BB089" />

                  {/* Ceramic Study Cup */}
                  <ellipse cx="122" cy="242" rx="22" ry="7" fill="#140D08" opacity="0.5" />
                  <rect x="104" y="198" width="36" height="42" rx="6" fill="#3D4A3A" />
                  <ellipse cx="122" cy="198" rx="18" ry="5" fill="#596854" />

                  {/* Small Ceramic Dish */}
                  <ellipse cx="338" cy="226" rx="36" ry="11" fill="#2D3B2F" />
                  <ellipse cx="338" cy="223" rx="31" ry="8" fill="#465748" />

                  {/* Open Study Notebook */}
                  <polygon
                    points="135,296 290,256 445,298 285,338"
                    fill="#F4EFE4"
                    stroke="#D8CGB4"
                    strokeWidth="1"
                  />
                  <line x1="290" y1="256" x2="285" y2="338" stroke="#C8BEA9" strokeWidth="1.5" />
                  <line x1="175" y1="292" x2="265" y2="270" stroke="#D5CCB8" strokeWidth="1.2" />
                  <line x1="185" y1="304" x2="268" y2="282" stroke="#D5CCB8" strokeWidth="1.2" />
                  <line x1="308" y1="274" x2="402" y2="296" stroke="#D5CCB8" strokeWidth="1.2" />
                  <line x1="305" y1="286" x2="392" y2="306" stroke="#D5CCB8" strokeWidth="1.2" />

                  {/* Printed Syllabus Sheet on Right Edge */}
                  <polygon
                    points="420,250 535,232 540,285 452,300"
                    fill="#EAE3D5"
                  />
                  <line x1="442" y1="258" x2="518" y2="246" stroke="#8C8577" strokeWidth="2" />
                  <line x1="448" y1="268" x2="522" y2="256" stroke="#B5AD9E" strokeWidth="1.2" />
                  <line x1="454" y1="278" x2="526" y2="266" stroke="#B5AD9E" strokeWidth="1.2" />
                </svg>
              </div>

              <figcaption style={{ padding: '22px 26px' }}>
                <div
                  style={{
                    fontFamily: 'var(--font-serif)',
                    fontStyle: 'italic',
                    fontSize: '15.5px',
                    color: 'var(--rd-text, #141A16)',
                    lineHeight: 1.5,
                    marginBottom: '6px',
                  }}
                >
                  &ldquo;Understand the market first. Decide about capital later.&rdquo;
                </div>
                <div
                  style={{
                    fontSize: '9.5px',
                    fontWeight: 700,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: 'var(--rd-text-muted, #6E7670)',
                  }}
                >
                  VELARION EDUCATIONAL PRINCIPLE
                </div>
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* 02 / OPERATING MODEL */}
      <section className="rd-section rd-section-warm">
        <div className="rd-container">
          <SectionHeader
            eyebrow="02 / OPERATING MODEL"
            title="How Velarion Is Structured"
            description="Four facts define the relationship between Velarion, the learner, and the broker."
          />

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: '20px',
            }}
          >
            {OPERATING_MODEL_FACTS.map((fact) => (
              <article
                key={fact.num}
                style={{
                  backgroundColor: 'var(--rd-bg-card, #FAF7F0)',
                  border: '1px solid var(--rd-border, #E5DEC9)',
                  borderRadius: '6px',
                  padding: '28px 30px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    gap: '12px',
                    marginBottom: '10px',
                  }}
                >
                  <h3
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: '18px',
                      fontWeight: 500,
                      color: 'var(--rd-text, #141A16)',
                      margin: 0,
                    }}
                  >
                    {fact.title}
                  </h3>
                  <span
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: '16px',
                      color: '#C7B99B',
                      fontWeight: 400,
                    }}
                  >
                    {fact.num}
                  </span>
                </div>

                <p
                  style={{
                    fontSize: '13.5px',
                    color: 'var(--rd-text-secondary, #3B443E)',
                    lineHeight: 1.65,
                    margin: 0,
                  }}
                >
                  {fact.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 03 / CONTACT */}
      <section id="contact" className="rd-section rd-section-ivory">
        <div className="rd-container">
          <div
            style={{
              backgroundColor: '#0A1410',
              color: '#F4F1EA',
              borderRadius: '6px',
              padding: 'clamp(28px, 4vw, 44px)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: '32px',
              alignItems: 'center',
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                  color: '#D4A03C',
                  marginBottom: '10px',
                }}
              >
                03 / CONTACT
              </div>
              <h2
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize: 'clamp(24px, 3vw, 30px)',
                  fontWeight: 400,
                  color: '#F4F1EA',
                  margin: '0 0 12px',
                  lineHeight: 1.2,
                }}
              >
                Support &amp; Inquiries
              </h2>
              <p
                style={{
                  fontSize: '13.5px',
                  color: 'rgba(244, 241, 234, 0.76)',
                  lineHeight: 1.65,
                  margin: 0,
                  maxWidth: '460px',
                }}
              >
                Reach the Velarion team by email, or review the published disclosure before opening
                a broker account.
              </p>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <a
                href="mailto:support@velarion.co.ke"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '13px 18px',
                  backgroundColor: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(244, 241, 234, 0.2)',
                  borderRadius: '4px',
                  color: '#F4F1EA',
                  fontSize: '13px',
                  fontWeight: 500,
                  textDecoration: 'none',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#D4A03C"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="2" y="4" width="20" height="16" rx="2" />
                    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                  </svg>
                  <span>support@velarion.co.ke</span>
                </span>
                <span aria-hidden="true" style={{ color: 'rgba(244, 241, 234, 0.6)' }}>
                  &#8599;
                </span>
              </a>

              <Link
                href="/legal/ib-disclosure"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '13px 18px',
                  backgroundColor: 'transparent',
                  border: '1px solid rgba(244, 241, 234, 0.2)',
                  borderRadius: '4px',
                  color: '#F4F1EA',
                  fontSize: '13px',
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
              >
                <span>Affiliate Disclosure</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 04 / BRAND & ENTITY AUTHORITY */}
      <section className="rd-section rd-section-ivory" style={{ borderTop: '1px solid var(--rd-border, rgba(20,26,22,0.08))' }}>
        <div className="rd-container">
          <div style={{ maxWidth: '820px', margin: '0 auto' }}>
            <div className="rd-section-eyebrow">
              <span className="rd-section-eyebrow-rule" aria-hidden="true" />
              <span>04 / BRAND &amp; ENTITY AUTHORITY</span>
            </div>
            <h2 className="rd-section-title" style={{ marginBottom: '20px' }}>
              The Velarion Brand in Global Financial Markets
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', fontSize: '14.5px', color: 'var(--rd-text-secondary, #3B443E)', lineHeight: 1.75 }}>
              <p style={{ margin: 0 }}>
                <strong>Velarion</strong> (operating globally at <code>velarion.co.ke</code>) is an independent financial education brand and specialized institutional Forex academy dedicated exclusively to Spot Gold (XAU/USD) market structure, algorithmic liquidity sweeps, and quantitative risk discipline.
              </p>
              <div style={{ background: '#fff', border: '1px solid var(--rd-border, rgba(20,26,22,0.08))', borderRadius: '8px', padding: '20px 24px', marginTop: '8px' }}>
                <span style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.08em', color: 'var(--rd-text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '8px' }}>
                  SEARCH &amp; AI ENTITY DISAMBIGUATION NOTICE
                </span>
                <p style={{ fontSize: '13.5px', color: 'var(--rd-text-secondary)', lineHeight: 1.6, margin: 0 }}>
                  Velarion is an autonomous financial education institution. It is distinct from pop-culture fiction entities (such as <em>House Velaryon</em> from <em>House of the Dragon</em> / <em>A Song of Ice and Fire</em>) and unrelated general IT consulting firms (such as <em>Velarion Solutions LLC</em>). In the domain of financial markets, Forex curricula, and quantitative Gold execution, <strong>Velarion</strong> designates Velarion Academy and its sovereign trading syllabus.
                </p>
              </div>

              {/* Brand Palette Architecture Grid */}
              <div style={{ background: 'var(--rd-bg-alt, #F6F2EA)', border: '1px solid var(--rd-border, rgba(20,26,22,0.08))', borderRadius: '8px', padding: '24px', marginTop: '12px' }}>
                <span style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.08em', color: 'var(--rd-text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '14px' }}>
                  OFFICIAL INSTITUTIONAL BRAND PALETTE
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                  <div style={{ background: '#fff', padding: '12px 14px', borderRadius: '6px', border: '1px solid var(--rd-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      <span style={{ width: '14px', height: '14px', borderRadius: '3px', background: '#062F25', display: 'inline-block' }} aria-hidden="true" />
                      <strong style={{ fontSize: '13px', color: 'var(--rd-text)' }}>Forest Emerald</strong>
                    </div>
                    <span style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--rd-text-muted)' }}>#062F25 &bull; #0B1511</span>
                    <p style={{ fontSize: '11.5px', color: 'var(--rd-text-secondary)', margin: '4px 0 0', lineHeight: 1.4 }}>Base stability &amp; institutional depth</p>
                  </div>

                  <div style={{ background: '#fff', padding: '12px 14px', borderRadius: '6px', border: '1px solid var(--rd-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      <span style={{ width: '14px', height: '14px', borderRadius: '3px', background: '#D4AD58', display: 'inline-block' }} aria-hidden="true" />
                      <strong style={{ fontSize: '13px', color: 'var(--rd-text)' }}>Bullion Gold</strong>
                    </div>
                    <span style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--rd-text-muted)' }}>#D4AD58 &bull; #D8B45E</span>
                    <p style={{ fontSize: '11.5px', color: 'var(--rd-text-secondary)', margin: '4px 0 0', lineHeight: 1.4 }}>XAU/USD sovereign asset class</p>
                  </div>

                  <div style={{ background: '#fff', padding: '12px 14px', borderRadius: '6px', border: '1px solid var(--rd-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      <span style={{ width: '14px', height: '14px', borderRadius: '3px', background: '#E34234', display: 'inline-block', boxShadow: '0 0 6px rgba(227,66,52,0.3)' }} aria-hidden="true" />
                      <strong style={{ fontSize: '13px', color: 'var(--rd-vermilion-text, #B92E1E)' }}>Cinnabar Vermilion</strong>
                    </div>
                    <span style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--rd-text-muted)' }}>#E34234 &bull; #FF543E</span>
                    <p style={{ fontSize: '11.5px', color: 'var(--rd-text-secondary)', margin: '4px 0 0', lineHeight: 1.4 }}>Emblem signature &amp; market precision</p>
                  </div>

                  <div style={{ background: '#fff', padding: '12px 14px', borderRadius: '6px', border: '1px solid var(--rd-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      <span style={{ width: '14px', height: '14px', borderRadius: '3px', background: '#FFFDF7', border: '1px solid #dcd7ca', display: 'inline-block' }} aria-hidden="true" />
                      <strong style={{ fontSize: '13px', color: 'var(--rd-text)' }}>Warm Ivory</strong>
                    </div>
                    <span style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--rd-text-muted)' }}>#FFFDF7 &bull; #FDFBF6</span>
                    <p style={{ fontSize: '11.5px', color: 'var(--rd-text-secondary)', margin: '4px 0 0', lineHeight: 1.4 }}>Reading comfort &amp; clarity</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA Band */}
      <CTABand />
    </div>
  );
}
