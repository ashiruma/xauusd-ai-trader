import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { DEFAULT_PARTNER_CONFIG } from '@/lib/partner';
import styles from './home.module.css';

export const metadata: Metadata = {
  title: 'Velarion Markets | Forex Education & Trading Development Platform',
  description: 'Learn Forex trading from first principles. Master market structure, Smart Money Concepts, and disciplined risk management with Velarion Markets.',
  openGraph: {
    title: 'Velarion Markets | Forex Education & Trading Development',
    description: 'Learn Forex trading from first principles. Master market structure, Smart Money Concepts, and disciplined risk management.',
    url: 'https://www.velarion.co.ke/',
    type: 'website',
    images: [{ url: '/velarion_brand_navy.png', alt: 'Velarion Markets' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Velarion Markets | Forex Education & Trading Development',
    description: 'Learn Forex trading from first principles. Master market structure, Smart Money Concepts, and disciplined risk management.',
    images: ['/velarion_brand_navy.png'],
  },
};

function ArrowRightIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

const valueProps = [
  {
    num: '01',
    title: 'Structured Learning Progression',
    description: 'From pips, lot sizes, and bid/ask spreads to liquidity sweeps and market structure shifts, every lesson builds systematically on the previous unit.'
  },
  {
    num: '02',
    title: 'Practical Market Examples',
    description: 'Learn using real-world price action and historical market telemetry on Spot Gold (XAUUSD) and major currency pairs rather than abstract theory.'
  },
  {
    num: '03',
    title: 'Risk Management Education',
    description: 'Master position sizing formulas, margin mechanics, stop-loss placement, and risk-to-reward asymmetry to protect capital before placing trades.'
  },
  {
    num: '04',
    title: 'Understanding Market Behaviour',
    description: 'Understand how institutional participants generate liquidity, why session killzones create volume expansions, and how price discovers value.'
  },
  {
    num: '05',
    title: 'Gold Market Specialisation',
    description: 'In-depth focus on XAUUSD market dynamics, monetary drivers, central bank flows, and unique session volatility patterns.'
  },
  {
    num: '06',
    title: 'Trading Discipline',
    description: 'Develop the emotional resilience, trade journaling habits, and pre-trade checklists necessary to execute rules consistently without tilt.'
  }
];

const curriculumStages = [
  {
    stage: 'Stage 01',
    title: 'Forex Fundamentals',
    range: 'Lessons 1 to 7',
    count: '7 Lessons',
    summary: 'Build an unshakeable foundation in currency mechanics, quote reading, spreads, pips, and contract sizing.',
    topics: 'What is Forex, Market Participants, Currency Pairs, Quotes, Bid/Ask & Spread, Pips, Lot Sizes.',
    outcomes: 'Calculate exact pip values, compute transaction costs, and understand how currency exchange works globally.',
    href: '/academy/lesson-1'
  },
  {
    stage: 'Stage 02',
    title: 'Technical Analysis & Execution',
    range: 'Lessons 8 to 14',
    count: '7 Lessons',
    summary: 'Learn order execution, MT5 navigation, candlestick patterns, and core support/resistance frameworks.',
    topics: 'Leverage & Margin, Order Types, MetaTrader 5 Setup, Stop-Loss & Take-Profit, Demo Trading, Candlesticks, Support & Resistance.',
    outcomes: 'Operate trading terminals confidently, place pending orders, calculate margin requirements, and read price charts.',
    href: '/academy/lesson-8'
  },
  {
    stage: 'Stage 03',
    title: 'Market Structure & Smart Money Concepts',
    range: 'Lessons 15 to 20',
    count: '6 Lessons',
    summary: 'Decode institutional footprints, liquidity sweeps, multi-timeframe trends, and macroeconomic session clocks.',
    topics: 'Market Structure & Trends, Multiple Timeframes, Technical Indicators, Fundamental Drivers, Economic Calendars, Session Liquidity.',
    outcomes: 'Identify swing highs/lows, map institutional order flow, and align trades with London & New York session volumes.',
    href: '/academy/lesson-15'
  },
  {
    stage: 'Stage 04',
    title: 'Trading Strategies & Risk Architecture',
    range: 'Lessons 21 to 25',
    count: '5 Lessons',
    summary: 'Master the mathematics of risk: asymmetrical risk-to-reward, position sizing, drawdown control, and journaling.',
    topics: 'Risk-to-Reward Ratio, Trading Plans & Journals, Position Sizing Math, Advanced Risk Governors, Drawdown Preservation.',
    outcomes: 'Calculate position sizing based on risk percentage, maintain trade logs, and protect capital from catastrophic drawdowns.',
    href: '/academy/lesson-21'
  },
  {
    stage: 'Stage 05',
    title: 'Psychology & System Evaluation',
    range: 'Lessons 26 to 30',
    count: '5 Lessons',
    summary: 'Refine professional mindset, backtest rule-based edges, and evaluate spot gold mechanics and system expectancy.',
    topics: 'Trading Psychology, Strategy Backtesting, Advanced Structure, XAUUSD Mechanics, System Evaluation & Expectancy.',
    outcomes: 'Eliminate emotional decision-making, evaluate backtest data mathematically, and construct robust personal trading systems.',
    href: '/academy/lesson-26'
  }
];

const steps = [
  {
    num: '01',
    title: 'Discover',
    description: 'Explore the foundations of Forex trading and understand how Velarion approaches market education from first principles.'
  },
  {
    num: '02',
    title: 'Register',
    description: 'Create a free Velarion learning account. No broker account or deposit is required to start studying our curriculum.'
  },
  {
    num: '03',
    title: 'Learn',
    description: 'Follow our structured 30-lesson syllabus. Study market structure, technical concepts, and risk management at your own pace.'
  },
  {
    num: '04',
    title: 'Practise',
    description: 'Apply your knowledge in risk-free demo environments. Learn to execute orders and test setups without risking real capital.'
  },
  {
    num: '05',
    title: 'Explore Your Options',
    description: 'When ready, explore broker options and review Velarion\'s transparent affiliate partnership with regulated broker JustMarkets.'
  },
  {
    num: '06',
    title: 'Continue Developing',
    description: 'Deepen your analysis with structured methodologies, trade journaling, and disciplined risk-to-reward habits.'
  }
];

const strategies = [
  {
    tag: 'MODEL 01',
    title: 'Trend Pullback Strategy',
    conditions: 'Established trending markets with directional momentum',
    methodology: 'Identifies established higher-high/higher-low structures, waits for healthy pullbacks into key Fibonacci confluence zones or dynamic moving average support, and enters in the direction of the dominant trend.',
    concepts: 'Market Structure, Trend Continuation, Confluence Zones, Dynamic Support.',
    risk: 'Trend exhaustion, unexpected reversal gaps, and choppy consolidation traps.'
  },
  {
    tag: 'MODEL 02',
    title: 'Session Breakout Strategy',
    conditions: 'High-volume volatility expansions during London & New York opens',
    methodology: 'Tracks narrow Asian session consolidation ranges and enters momentum expansions during London (07:00-10:00 UTC) and New York (12:00-15:00 UTC) session overlaps with strict stop-loss boundaries.',
    concepts: 'Session Timing, Liquidity Killzones, Volume Expansion, Range Breakouts.',
    risk: 'False breakout wicks (stop sweeps) and sudden midday reversals.'
  },
  {
    tag: 'MODEL 03',
    title: 'Liquidity Sweep Strategy',
    conditions: 'Key structural swing highs/lows where stop orders cluster',
    methodology: 'Monitors obvious retail support/resistance levels for institutional liquidity probes. Once stops are swept and price rapidly re-enters the previous range with displacement, enter toward internal targets.',
    concepts: 'Smart Money Concepts (SMC), Buy-Side/Sell-Side Liquidity, Displacement, Order Flow.',
    risk: 'Runaway momentum continuing through liquidity pools without reversing.'
  },
  {
    tag: 'MODEL 04',
    title: 'Mean Reversion Strategy',
    conditions: 'Overextended range-bound markets and statistical extremes',
    methodology: 'Identifies when price stretches significantly beyond its 20-period statistical baseline (2 standard deviations on Bollinger Bands / ATR multiples) and targets a controlled reversion back to fair value.',
    concepts: 'Statistical Distribution, Standard Deviation, Fair Value, Range Trading.',
    risk: 'Strong trend emergence that keeps price pegged to outer statistical bands.'
  }
];

const faqs = [
  {
    q: 'What is Velarion Markets?',
    a: 'Velarion Markets is an independent Forex education and trading development platform. We provide structured learning resources, trading strategy documentation, and analytical tools to help individuals understand financial markets and trade with discipline.'
  },
  {
    q: 'Is Velarion suitable for beginners?',
    a: 'Yes. The curriculum begins with absolute fundamentals in Lesson 1 &mdash; explaining what Forex is, how currency pairs operate, what pips and lot sizes mean, and how to read quotes &mdash; before advancing to complex technical analysis.'
  },
  {
    q: 'Do I need previous trading experience?',
    a: 'No previous experience is required. The curriculum is sequenced logically so that complete beginners can develop foundational literacy before progressing to intermediate and advanced concepts.'
  },
  {
    q: 'What will I learn?',
    a: 'You will learn currency market mechanics, candlestick analysis, support and resistance, Smart Money Concepts (liquidity sweeps, order blocks, fair value gaps), risk-to-reward ratios, position sizing math, trade journaling, and trading psychology.'
  },
  {
    q: 'How many lessons are available?',
    a: 'Our core curriculum consists of 30 comprehensive, structured lessons organized into five progressive stages, complete with learning objectives, visual diagrams, and comprehension quizzes.'
  },
  {
    q: 'Can I learn without depositing money?',
    a: 'Yes. All educational lessons on Velarion are 100% free to access. You never need to deposit money with any broker or pay platform subscription fees to study our curriculum.'
  },
  {
    q: 'What is Smart Money Concepts (SMC)?',
    a: 'Smart Money Concepts is an analytical framework that studies how institutional market participants (banks, funds, liquidity providers) interact with retail order flow, identifying liquidity pools, order blocks, and market structure shifts.'
  },
  {
    q: 'What is XAUUSD?',
    a: 'XAUUSD is the financial ticker symbol for Spot Gold quoted against the United States Dollar. In this market, 1 contract represents 100 troy ounces of gold, traded with high global liquidity and macroeconomic sensitivity.'
  },
  {
    q: 'Do I need a trading account to access lessons?',
    a: 'No. You can access and study our lessons freely. While you can choose to create a free Velarion student account to track your progress, no broker account is required to learn.'
  },
  {
    q: 'What is the JustMarkets partnership?',
    a: 'Velarion has an affiliate partnership with regulated broker JustMarkets. If learners eventually choose to trade, using our referral code (tohstb0d83) helps support our educational platform at no additional cost to the trader.'
  },
  {
    q: 'Does Velarion guarantee trading profits?',
    a: 'No. Trading financial markets carries substantial risk of capital loss. Velarion never promises profits, guaranteed win rates, or risk-free returns. Education is designed to build analytical competence and discipline.'
  },
  {
    q: 'Can I practise using a demo account?',
    a: 'Yes, and we strongly encourage it. We recommend that every learner practises executing setups and managing risk on a simulated demo account before committing real financial capital.'
  },
  {
    q: 'Does Velarion hold customer deposits?',
    a: 'No. Velarion is not a broker, does not accept deposits, and does not hold customer funds. Any trading capital you deposit remains strictly with your chosen regulated broker under your own custody.'
  },
  {
    q: 'How can I contact support?',
    a: 'You can reach the Velarion team via email at support@velarion.co.ke or by submitting an inquiry through our AI Learning Assistant on the platform.'
  }
];

export default function HomePage() {
  return (
    <div className={styles.page}>
      
      {/* =========================================================================
          Section 2: Hero
          ========================================================================= */}
      <section className={styles.hero} aria-labelledby="hero-heading">
        <div className={styles.architecture} aria-hidden="true" />
        <div className={styles.heroShade} aria-hidden="true" />
        <div className={styles.heroInner}>
          <div className={styles.heroTopline}>
            <span>VELARION MARKETS &bull; FOREX EDUCATION</span>
            <span>STRUCTURED CURRICULUM</span>
          </div>

          <div className={styles.heroCopy}>
            <span className={styles.eyebrow}>VELARION MARKETS | FOREX EDUCATION</span>
            <h1 id="hero-heading">
              Learn Forex Trading.<br />
              <span>Build Skills.</span> Trade With Discipline.
            </h1>
            <p className={styles.heroDescription}>
              Start your Forex trading journey with structured lessons, practical market analysis and risk management education. Understand how the markets work, develop your analytical skills and learn to make more disciplined trading decisions before putting your capital at risk.
            </p>
            <div className={styles.actions}>
              <Link className={styles.primaryButton} href="/academy">
                Start Learning Free <ArrowRightIcon />
              </Link>
              <a className={styles.secondaryButton} href="#curriculum">
                Explore Our Learning Programme
              </a>
            </div>
          </div>

          <div className={styles.heroBottom}>
            <p>
              Education first. <span>Your capital stays safely with your regulated broker.</span>
            </p>
            <span style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '11px', color: 'var(--gold)' }}>
              100% FREE EDUCATIONAL ACCESS
            </span>
          </div>
        </div>
      </section>

      {/* Risk Notice Strip */}
      <aside className={styles.riskStrip} aria-label="Risk warning notice">
        <div className={styles.container}>
          <strong>Risk Notice:</strong>
          <p>
            Trading leveraged Forex and CFDs carries a high level of risk and may not be suitable for all investors. Educational materials and analytical tools are provided for skill development and do not guarantee profitable trading outcomes.
          </p>
          <Link href="/legal/risk-disclosure">Full Risk Disclosure</Link>
        </div>
      </aside>

      {/* =========================================================================
          Section 3: What Velarion Offers
          ========================================================================= */}
      <section className={styles.section} aria-labelledby="offerings-title">
        <div className={styles.container}>
          <div className={styles.sectionHeading}>
            <span className={styles.eyebrow}>01 / PLATFORM OVERVIEW</span>
            <h2 id="offerings-title">What Velarion Offers</h2>
            <p className={styles.intro}>
              Three interconnected pillars designed to take you from foundational literacy to structured analysis and disciplined trading execution.
            </p>
          </div>

          <div className={styles.offeringsGrid}>
            {/* 01. Forex Academy - Highest emphasis */}
            <article className={`${styles.offeringCard} ${styles.offeringFeatured}`}>
              <span className={styles.featuredBadge}>PRIMARY PRODUCT</span>
              <div className={styles.offeringTag}>01 / CORE EDUCATION</div>
              <h3>Forex Academy</h3>
              <p>
                <strong>Learn the Markets. Build Your Foundation.</strong><br />
                Develop your understanding of Forex trading through structured lessons covering market fundamentals, technical analysis, trading concepts and risk management.
              </p>
              <Link href="/academy" className={styles.primaryButton} style={{ alignSelf: 'flex-start', marginTop: 'auto' }}>
                Explore the Academy <ArrowRightIcon />
              </Link>
            </article>

            {/* 02. Trading Strategies */}
            <article className={styles.offeringCard}>
              <div className={styles.offeringTag}>02 / METHODOLOGY</div>
              <h3>Trading Strategies</h3>
              <p>
                <strong>Develop a Structured Trading Approach.</strong><br />
                Explore trading methodologies that help you understand market structure, identify potential opportunities and approach market analysis systematically.
              </p>
              <Link href="/strategies" className={styles.offeringCta}>
                Explore Strategies <ArrowRightIcon />
              </Link>
            </article>

            {/* 03. Trading Technology */}
            <article className={styles.offeringCard}>
              <div className={styles.offeringTag}>03 / TOOLS &amp; ANALYSIS</div>
              <h3>Trading Technology</h3>
              <p>
                <strong>Technology Supporting Better Market Analysis.</strong><br />
                Discover Velarion&apos;s analytical tools and trading technology designed to support structured market analysis and systematic trading.
              </p>
              <Link href="/terminal" className={styles.offeringCta}>
                Explore Technology <ArrowRightIcon />
              </Link>
            </article>
          </div>
        </div>
      </section>

      {/* =========================================================================
          Section 4: Why Learn With Velarion?
          ========================================================================= */}
      <section className={`${styles.section} ${styles.whySection}`} aria-labelledby="why-title">
        <div className={styles.container}>
          <div className={styles.sectionHeadingCenter}>
            <span className={styles.eyebrow}>02 / OUR PHILOSOPHY</span>
            <h2 id="why-title">Why Learn With Velarion?</h2>
            <p className={styles.intro} style={{ margin: '0 auto' }}>
              We believe sustainable trading is built on mathematical discipline, sound risk management, and rigorous market education rather than get-rich-quick claims.
            </p>
          </div>

          <div className={styles.valueGrid}>
            {valueProps.map((val) => (
              <div key={val.num} className={styles.valueCard}>
                <div className={styles.valueNum}>{val.num} / ADVANTAGE</div>
                <h3>{val.title}</h3>
                <p>{val.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =========================================================================
          Section 5: The Learning Programme
          ========================================================================= */}
      <section id="curriculum" className={styles.section} aria-labelledby="programme-title">
        <div className={styles.container}>
          <div className={styles.sectionHeading}>
            <span className={styles.eyebrow}>03 / SYLLABUS BREAKDOWN</span>
            <h2 id="programme-title">The 30-Lesson Learning Programme</h2>
            <p className={styles.intro}>
              Our complete Forex curriculum is organized into five progressive stages. All 30 lessons are available for self-paced study with clear outcomes and comprehension checks.
            </p>
          </div>

          <div className={styles.curriculumList}>
            {curriculumStages.map((stage) => (
              <div key={stage.stage} className={styles.categoryCard}>
                <div className={styles.catMeta}>
                  <span className={styles.catStage}>{stage.stage}</span>
                  <h3>{stage.title}</h3>
                  <span className={styles.catCount}>{stage.range} &bull; {stage.count}</span>
                </div>

                <div className={styles.catDetails}>
                  <h4>What You Will Understand</h4>
                  <p>{stage.summary}</p>
                  <div className={styles.catTopics}>
                    <strong>Key Topics:</strong> {stage.topics}
                  </div>
                  <div className={styles.catTopics} style={{ marginTop: '4px', color: 'var(--muted)' }}>
                    <strong>Expected Outcome:</strong> {stage.outcomes}
                  </div>
                </div>

                <div className={styles.catAction}>
                  <Link href={stage.href} className="btn btn-secondary" style={{ fontSize: '13px', padding: '10px 18px' }}>
                    View Lessons &rarr;
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: '36px', textAlign: 'center' }}>
            <Link href="/academy" className={styles.primaryButton}>
              Explore Full 30-Lesson Academy <ArrowRightIcon />
            </Link>
          </div>
        </div>
      </section>

      {/* =========================================================================
          Section 6: How Velarion Works
          ========================================================================= */}
      <section className={`${styles.section} ${styles.journeySection}`} aria-labelledby="how-it-works-title">
        <div className={styles.container}>
          <div className={styles.sectionHeadingCenter}>
            <span className={styles.eyebrow}>04 / THE LEARNER JOURNEY</span>
            <h2 id="how-it-works-title">How Velarion Works</h2>
            <p className={styles.intro} style={{ margin: '0 auto' }}>
              A disciplined, step-by-step pathway prioritizing education and practice before any capital decision.
            </p>
          </div>

          <div className={styles.stepsGrid}>
            {steps.map((step) => (
              <div key={step.num} className={styles.stepCard}>
                <div className={styles.stepBadge}>STEP {step.num}</div>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </div>
            ))}
          </div>

          <div className={styles.partnerBanner}>
            <div className={styles.partnerBannerText}>
              <h4>Transparent Broker Partnership</h4>
              <p>
                Velarion has an affiliate partnership with JustMarkets (Partner Code: <code className="mono-nums" style={{ color: 'var(--gold-dark)', fontWeight: 700 }}>{DEFAULT_PARTNER_CONFIG.primaryCode}</code>). A broker deposit is never required to access educational lessons. When you choose to trade, your funds remain in your custody with the broker.
              </p>
            </div>
            <Link href="/legal/ib-disclosure" className="btn btn-ghost" style={{ border: '1px solid var(--border)', fontSize: '12.5px', whiteSpace: 'nowrap' }}>
              Read Partner Disclosure
            </Link>
          </div>
        </div>
      </section>

      {/* =========================================================================
          Section 7: Trading Strategies
          ========================================================================= */}
      <section className={styles.section} aria-labelledby="strategies-title">
        <div className={styles.container}>
          <div className={styles.sectionHeading}>
            <span className={styles.eyebrow}>05 / METHODOLOGY</span>
            <h2 id="strategies-title">Structured Trading Methodologies</h2>
            <p className={styles.intro}>
              Explore our 5 quantitative execution models and analytical frameworks. These methodologies are presented as educational models to help learners understand how systematic rules remove emotion from market analysis.
            </p>
          </div>

          <div className={styles.strategiesGrid}>
            {strategies.map((strat) => (
              <div key={strat.tag} className={styles.strategyCard}>
                <div className={styles.strategyTop}>
                  <span className={styles.strategyTag}>{strat.tag}</span>
                  <span className={styles.strategyBadge}>ANALYTICAL MODEL</span>
                </div>
                <h3>{strat.title}</h3>
                <p>{strat.methodology}</p>
                <div className={styles.strategySpec}>
                  <div className={styles.strategyRow}>
                    <span className={styles.specLabel}>Market Conditions:</span>
                    <span className={styles.specVal}>{strat.conditions}</span>
                  </div>
                  <div className={styles.strategyRow}>
                    <span className={styles.specLabel}>Core Concepts:</span>
                    <span className={styles.specVal}>{strat.concepts}</span>
                  </div>
                  <div className={styles.strategyRow}>
                    <span className={styles.specLabel}>Risk Factors:</span>
                    <span className={styles.specVal} style={{ color: 'var(--accent-red)' }}>{strat.risk}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: '36px', textAlign: 'center' }}>
            <Link href="/strategies" className="btn btn-secondary" style={{ padding: '12px 24px', fontSize: '13.5px' }}>
              View Detailed Strategy Frameworks &rarr;
            </Link>
          </div>
        </div>
      </section>

      {/* =========================================================================
          Section 8: Technology
          ========================================================================= */}
      <section className={`${styles.section} ${styles.techSection}`} aria-labelledby="tech-title">
        <div className={styles.container}>
          <div className={styles.sectionHeadingCenter}>
            <span className={styles.eyebrow}>06 / TRADING TECHNOLOGY</span>
            <h2 id="tech-title">Technology Supporting Better Market Analysis</h2>
            <p className={styles.intro} style={{ margin: '0 auto' }}>
              Discover the analytical tools that assist learners in tracking market structure and studying price action in real time.
            </p>
          </div>

          <div className={styles.techGrid}>
            <div className={styles.techCard}>
              <div className={styles.techBadge}>CHARTING &bull; ACTIVE</div>
              <h3>TradingView Integration</h3>
              <p>
                Real-time interactive charting calibrated for Spot Gold (XAUUSD) and major currency pairs, allowing learners to practice drawing market structure, fair value gaps, and key levels.
              </p>
            </div>

            <div className={styles.techCard}>
              <div className={styles.techBadge}>AI ASSISTANCE &bull; ACTIVE</div>
              <h3>AI-Assisted Market Analysis</h3>
              <p>
                AI tools act as an analytical research assistant &mdash; parsing economic releases and summarizing price patterns &mdash; not as a predictive oracle promising directional certainty.
              </p>
            </div>

            <div className={styles.techCard}>
              <div className={styles.techBadge}>EXECUTION &bull; EXPERIMENTAL</div>
              <h3>MetaTrader 5 Connectivity</h3>
              <p>
                Integration capabilities for MT5 accounts. Automated trading functions are experimental, strictly opt-in, disabled by default, and require verified personal risk parameters.
              </p>
            </div>
          </div>

          <div style={{ marginTop: '40px', textAlign: 'center' }}>
            <Link href="/terminal" className={styles.secondaryButton}>
              Explore Analytical Terminal &rarr;
            </Link>
          </div>
        </div>
      </section>

      {/* =========================================================================
          Section 9: Trust and Transparency
          ========================================================================= */}
      <section className={styles.section} aria-labelledby="trust-title">
        <div className={styles.container}>
          <div className={styles.sectionHeading}>
            <span className={styles.eyebrow}>07 / INTEGRITY &amp; DISCLOSURE</span>
            <h2 id="trust-title">Trust and Transparency</h2>
            <p className={styles.intro}>
              Honesty is fundamental to everything we build. Here is our exact operational model, non-custodial structure, and broker relationship.
            </p>
          </div>

          <div className={styles.trustGrid}>
            <div className={styles.trustBox}>
              <div className={styles.trustTag}>NON-CUSTODIAL PLATFORM</div>
              <h3>100% Capital Custody With Your Broker</h3>
              <p>
                Velarion is strictly an educational and analytical platform. We never accept client deposits, never hold customer funds, and never ask for your broker master trading password. All financial capital remains entirely in your own name with your regulated broker.
              </p>
            </div>

            <div className={styles.trustBox}>
              <div className={styles.trustTag}>BROKER PARTNERSHIP</div>
              <h3>Transparent Affiliate Relationship</h3>
              <p>
                Velarion has an affiliate partnership with JustMarkets. If you choose to open an account through our referral link (Code: <code className="mono-nums" style={{ color: 'var(--gold)' }}>{DEFAULT_PARTNER_CONFIG.primaryCode}</code>), Velarion may receive affiliate compensation based on qualifying trading volume. This supports platform development at no extra cost to you.
              </p>
            </div>

            <div className={styles.trustBox}>
              <div className={styles.trustTag}>NO FINANCIAL PROMISES</div>
              <h3>No Guaranteed Returns</h3>
              <p>
                We do not claim that any strategy, bot, or indicator guarantees profits. Leveraged Forex trading involves significant financial risk. Past performance in backtests or demo simulations does not predict future results.
              </p>
            </div>

            <div className={styles.trustBox}>
              <div className={styles.trustTag}>EDUCATION FIRST</div>
              <h3>Free Access to Curriculum</h3>
              <p>
                You never need to deposit money with a broker to study our 30-lesson Forex Academy. Our primary mission is to provide structured education so you can make informed decisions before putting capital at risk.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          Section 10: Frequently Asked Questions
          ========================================================================= */}
      <section className={`${styles.section} ${styles.faqSection}`} aria-labelledby="faq-title">
        <div className={styles.container}>
          <div className={styles.sectionHeadingCenter}>
            <span className={styles.eyebrow}>08 / QUESTIONS &amp; ANSWERS</span>
            <h2 id="faq-title">Frequently Asked Questions</h2>
            <p className={styles.intro} style={{ margin: '0 auto' }}>
              Everything you need to know about Velarion Markets, our curriculum, and how our platform operates.
            </p>
          </div>

          <div className={styles.faqGrid}>
            {faqs.map((faq, i) => (
              <div key={i} className={styles.faqItem}>
                <h3>{faq.q}</h3>
                <p>{faq.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =========================================================================
          Section 11: Final Closing CTA
          ========================================================================= */}
      <section className={styles.closing} aria-labelledby="closing-title">
        <div className={styles.container}>
          <div className={styles.closingInner}>
            <div className={styles.closingCopy}>
              <span className={styles.eyebrow} style={{ color: 'var(--gold)', marginBottom: '8px' }}>
                START WITH UNDERSTANDING
              </span>
              <h2 id="closing-title">Your Trading Journey Starts With Knowledge.</h2>
              <p>
                Learn the fundamentals, understand market behaviour and build your trading knowledge with Velarion.
              </p>
            </div>

            <div className={styles.closingActions}>
              <Link href="/academy" className={styles.primaryButton}>
                Start Learning Free <ArrowRightIcon />
              </Link>
              <Link href="/academy" className={styles.secondaryButton}>
                Explore the Academy
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
