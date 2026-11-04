import Link from 'next/link';
import type { Metadata } from 'next';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';
import styles from './home.module.css';

export const metadata: Metadata = {
  title: 'Velarion Markets | Institutional XAUUSD Quantitative Trading & Forex School',
  description: 'Clarity before capital. Master spot gold through our 30-lesson Smart Money Concepts curriculum and autonomous AI trading technology with official broker partner JustMarkets.',
  openGraph: {
    title: 'Velarion Markets | Clarity before capital.',
    description: 'Structured education, rule-based quantitative research, and autonomous MT5 execution for spot gold (XAUUSD).',
    url: '/',
    type: 'website',
    images: [{ url: '/velarion_brand_navy.png', alt: 'Velarion Markets' }],
  },
  twitter: {
    card: 'summary',
    title: 'Velarion Markets | Clarity before capital.',
    description: 'An institutional approach to spot gold trading. Structured SMC education and AI-assisted execution.',
    images: ['/velarion_brand_navy.png'],
  },
};

const journey = [
  {
    number: '01',
    title: 'Start with Forex School',
    copy: 'Begin with Lessons 1 to 5 completely free. Master market structure, order blocks, liquidity sweeps, and disciplined risk-to-reward management before putting capital at risk.'
  },
  {
    number: '02',
    title: 'Open JustMarkets Account',
    copy: `Register your MetaTrader 5 account using official partner code ${DEFAULT_PARTNER_CONFIG.primaryCode}. Enjoy raw institutional spreads and 100% custody of your funds with a regulated broker.`
  },
  {
    number: '03',
    title: 'Fund Minimum USD 50',
    copy: 'Deposit at least USD 50 directly into your own broker account. Your funds remain yours to trade or withdraw at any time with zero platform subscription fees.'
  },
  {
    number: '04',
    title: 'Unlock Live AI Terminal',
    copy: 'Link your MT5 account ID to activate live London & NY Overlap signals, institutional blotter overlays, advanced Lessons 6 to 30, and automated trading controls.'
  },
];

function ArrowUpRightIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <line x1="7" y1="17" x2="17" y2="7" />
      <polyline points="7 7 17 7 17 17" />
    </svg>
  );
}

export default function HomePage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="home-title">
        <div className={styles.architecture} aria-hidden="true">
          <div className={styles.light} />
          <div className={`${styles.plane} ${styles.planeBack}`} />
          <div className={`${styles.plane} ${styles.planeMiddle}`} />
          <div className={`${styles.plane} ${styles.planeFront}`} />
          <div className={styles.horizon} />
        </div>
        <div className={styles.heroShade} aria-hidden="true" />
        <div className={styles.heroInner}>
          <div className={styles.heroTopline}>
            <span>VELARION / INSTITUTIONAL QUANTITATIVE DESK</span>
            <span>XAUUSD</span>
          </div>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>Gold markets. Clear perspective.</p>
            <h1 id="home-title">
              Clarity before<br /><span>capital.</span>
            </h1>
            <p className={styles.heroDescription}>
              A disciplined, rule-based approach to gold trading. Institutional Smart Money Concepts education, quantitative signal fusion, and autonomous MT5 execution.
            </p>
            <div className={styles.actions}>
              <Link className={styles.primaryButton} href="/school">
                Start Learning Free <span aria-hidden="true">&rarr;</span>
              </Link>
              <Link className={styles.heroLink} href="/terminal">
                Trading Terminal <ArrowUpRightIcon />
              </Link>
            </div>
          </div>
          <div className={styles.heroBottom}>
            <p>
              Education first.<br />
              <span>Your capital stays safely with your broker.</span>
            </p>
            <a href="#framework" className={styles.scrollLink}>
              Discover the framework <span aria-hidden="true">&darr;</span>
            </a>
          </div>
        </div>
      </section>

      <aside className={styles.riskStrip} aria-label="Important trading risk">
        <div className={styles.container}>
          <strong>Capital Protection First:</strong>
          <p>Leveraged spot gold trading carries market risk. Velarion enforces strict 0.01 micro-lots, capital shield governors, and daily target locks to safeguard capital.</p>
          <Link href="/risk-and-performance">
            Review risk parameters <span aria-hidden="true">&rarr;</span>
          </Link>
        </div>
      </aside>

      <section id="framework" className={`${styles.section} ${styles.framework}`} aria-labelledby="framework-title">
        <div className={styles.container}>
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>01 / The framework</p>
              <h2 id="framework-title">Less noise.<br />More precision.</h2>
            </div>
            <p className={styles.intro}>
              A unified environment combining high-probability Smart Money technical structure with algorithmic validation. Zero martingale, zero grid trading, strictly mathematical risk limits.
            </p>
          </div>
          <div className={styles.pillars}>
            <Link href="/school" className={styles.pillar}>
              <div className={styles.pillarTop}>
                <span>LEARN</span>
                <span aria-hidden="true">&rarr;</span>
              </div>
              <h3>A foundation<br />before a position.</h3>
              <p>30 comprehensive lessons covering institutional liquidity, fair value gaps, session timing, and asymmetrical risk management.</p>
              <span className={styles.pillarFooter}>
                Explore the school <ArrowUpRightIcon />
              </span>
            </Link>
            <Link href="/strategies" className={styles.pillar}>
              <div className={styles.pillarTop}>
                <span>STRATEGY</span>
                <span aria-hidden="true">&rarr;</span>
              </div>
              <h3>Rules.<br />Not guesswork.</h3>
              <p>Explore our 4 quantitative execution models: Trend Pullback, Session Breakout, Liquidity Sweep, and Mean Reversion.</p>
              <span className={styles.pillarFooter}>
                Examine the models <ArrowUpRightIcon />
              </span>
            </Link>
            <Link href="/terminal" className={styles.pillar}>
              <div className={styles.pillarTop}>
                <span>EXECUTE</span>
                <span aria-hidden="true">&rarr;</span>
              </div>
              <h3>Live Blotter.<br />AI Confirmation.</h3>
              <p>TradingView charting, real-time tick streaming, and Google Gemini macro decision confirmation with automatic quant fallback.</p>
              <span className={styles.pillarFooter}>
                Open terminal <ArrowUpRightIcon />
              </span>
            </Link>
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.journey}`} aria-labelledby="journey-title">
        <div className={styles.container}>
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>02 / A deliberate progression</p>
              <h2 id="journey-title">Every step.<br />In the right order.</h2>
            </div>
            <div className={styles.journeyIntro}>
              <p className={styles.intro}>
                Begin with free foundational education, open your verified broker account, and unlock autonomous execution once you understand market mechanics.
              </p>
              <Link className={styles.textLink} href="/how-it-works">
                See full journey <span aria-hidden="true">&rarr;</span>
              </Link>
            </div>
          </div>
          <ol className={styles.steps}>
            {journey.map(step => (
              <li key={step.number}>
                <span className={styles.stepNumber} aria-hidden="true">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
              </li>
            ))}
          </ol>
          <div className={styles.partnerLine}>
            <span>OFFICIAL BROKER PARTNER <span className={styles.partnerCode}>/ CODE: {DEFAULT_PARTNER_CONFIG.primaryCode}</span></span>
            <a className={styles.textLink} href={DEFAULT_PARTNER_CONFIG.primaryLink} target="_blank" rel="noopener noreferrer sponsored">
              Open JustMarkets Account <span aria-hidden="true">&rarr;</span>
            </a>
          </div>
          <p className={styles.partnerNote}>
            Partner notice: Platform access is 100% free through our official partnership with JustMarkets. Velarion receives volume-based affiliate compensation. Deposits stay in your own regulated account. <Link href="/legal/ib-disclosure">Read partner disclosure.</Link>
          </p>
        </div>
      </section>

      <section className={`${styles.section} ${styles.transparency}`} aria-labelledby="transparency-title">
        <div className={`${styles.container} ${styles.transparencyGrid}`}>
          <div>
            <p className={styles.eyebrow}>03 / Transparency by design</p>
            <h2 id="transparency-title">A polished interface.<br />An honest standard.</h2>
            <p className={styles.intro}>
              Non-custodial principles are fundamental. We never hold client deposits, never ask for master broker passwords, and enforce audited capital protection boundaries.
            </p>
            <Link className={styles.textLink} href="/legal/risk-disclosure">
              Read risk disclosures <span aria-hidden="true">&rarr;</span>
            </Link>
          </div>
          <div className={styles.disclosures}>
            <article>
              <span className={styles.pending}>100% NON-CUSTODIAL</span>
              <h3>Your capital stays with your broker</h3>
              <p>All funds remain under your name in your regulated JustMarkets account. Withdrawals, deposits, and account credentials are managed solely by you.</p>
            </article>
            <article>
              <span className={styles.pending}>CAPITAL SHIELD GOVERNOR</span>
              <h3>Strict mathematical risk limits</h3>
              <p>Automatic 0.01 micro-lot sizing, max 2% risk budget per trade, 2 consecutive loss cooldowns, and a 200-pip daily target profit lock.</p>
            </article>
            <Link className={styles.textLink} href="/risk-and-performance">
              Review 160-trade audit &amp; parameters <span aria-hidden="true">&rarr;</span>
            </Link>
          </div>
        </div>
      </section>

      <section className={styles.closing} aria-labelledby="closing-title">
        <div className={styles.container}>
          <div>
            <p className={styles.eyebrow}>Start with understanding</p>
            <h2 id="closing-title">Your next step is knowledge.</h2>
          </div>
          <Link className={styles.primaryButton} href="/school">
            Start Forex School (Free) <span aria-hidden="true">&rarr;</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
