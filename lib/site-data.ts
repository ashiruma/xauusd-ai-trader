import { DEFAULT_PARTNER_CONFIG } from './partner';

export const CURRICULUM_TOTAL_LESSONS = 48;
export const CURRICULUM_TOTAL_STAGES = 6;
export const DOCUMENTED_MODELS_COUNT = 5;

export interface CurriculumStageData {
  id: number;
  stageNum: number;
  stageLabel: string;
  stageCode: string;
  shortFooterLabel: string;
  title: string;
  rangeText: string;
  rangeLabel: string;
  countText: string;
  lessonStart: number;
  lessonEnd: number;
  startLesson: number;
  endLesson: number;
  lessonCount: number;
  understanding: string;
  whatYouWillUnderstand: string;
  keyTopics: string;
  expectedOutcome: string;
  firstLessonHref: string;
  href: string;
}

export type StageInfo = CurriculumStageData;

export const CURRICULUM_STAGES: CurriculumStageData[] = [
  {
    id: 1,
    stageNum: 1,
    stageLabel: 'STAGE 01',
    stageCode: 'STAGE 01',
    shortFooterLabel: '01. Forex Fundamentals',
    title: 'Forex Fundamentals',
    rangeText: 'LESSONS 1 TO 9',
    rangeLabel: 'LESSONS 1 TO 9',
    countText: '9 LESSONS',
    lessonStart: 1,
    lessonEnd: 9,
    startLesson: 1,
    endLesson: 9,
    lessonCount: 9,
    understanding:
      'Build an unshakeable foundation in currency mechanics, who you trade through, quote reading, spreads, pips, contract sizing and the real cost of holding a position.',
    whatYouWillUnderstand:
      'Build an unshakeable foundation in currency mechanics, who you trade through, quote reading, spreads, pips, contract sizing and the real cost of holding a position.',
    keyTopics:
      'What is Forex, Market Participants, Currency Pairs, Quotes, Bid/Ask & Spread, Pips, Lot Sizes, Broker Types & Regulation, Swaps, Commission & Holding Costs.',
    expectedOutcome:
      'Calculate exact pip values, compute total transaction cost including commission and overnight swap, and judge whether a broker is properly regulated.',
    firstLessonHref: '/academy/lesson-1',
    href: '/academy/lesson-1',
  },
  {
    id: 2,
    stageNum: 2,
    stageLabel: 'STAGE 02',
    stageCode: 'STAGE 02',
    shortFooterLabel: '02. Technical Analysis',
    title: 'Technical Analysis & Execution',
    rangeText: 'LESSONS 10 TO 18',
    rangeLabel: 'LESSONS 10 TO 18',
    countText: '9 LESSONS',
    lessonStart: 10,
    lessonEnd: 18,
    startLesson: 10,
    endLesson: 18,
    lessonCount: 9,
    understanding:
      'Learn order execution, MT5 navigation, leverage and margin mechanics, candlestick patterns, and core support and resistance frameworks.',
    whatYouWillUnderstand:
      'Learn order execution, MT5 navigation, leverage and margin mechanics, candlestick patterns, and core support and resistance frameworks.',
    keyTopics:
      'Leverage & Margin, Order Types, MetaTrader 5 Setup, Stop-Loss & Take-Profit, Demo Trading, Candlesticks, Support & Resistance, Trendlines & Channels, Chart Timeframes & Execution.',
    expectedOutcome:
      'Operate trading terminals confidently, place pending orders, calculate margin requirements, and read price charts.',
    firstLessonHref: '/academy/lesson-10',
    href: '/academy/lesson-10',
  },
  {
    id: 3,
    stageNum: 3,
    stageLabel: 'STAGE 03',
    stageCode: 'STAGE 03',
    shortFooterLabel: '03. Smart Money Concepts',
    title: 'Market Structure & Smart Money Concepts',
    rangeText: 'LESSONS 19 TO 26',
    rangeLabel: 'LESSONS 19 TO 26',
    countText: '8 LESSONS',
    lessonStart: 19,
    lessonEnd: 26,
    startLesson: 19,
    endLesson: 26,
    lessonCount: 8,
    understanding:
      'Decode institutional footprints, liquidity sweeps, multi-timeframe trends, order blocks, fair value gaps, and macroeconomic session clocks.',
    whatYouWillUnderstand:
      'Decode institutional footprints, liquidity sweeps, multi-timeframe trends, order blocks, fair value gaps, and macroeconomic session clocks.',
    keyTopics:
      'Market Structure & Trends, Multiple Timeframes, Technical Indicators, Fundamental Drivers, Economic Calendars, Session Liquidity, Order Blocks & Displacement, Fair Value Gaps & Liquidity Pools.',
    expectedOutcome:
      'Identify swing highs/lows, map institutional order flow, and align trades with London and New York session volumes.',
    firstLessonHref: '/academy/lesson-19',
    href: '/academy/lesson-19',
  },
  {
    id: 4,
    stageNum: 4,
    stageLabel: 'STAGE 04',
    stageCode: 'STAGE 04',
    shortFooterLabel: '04. Trading Strategies',
    title: 'Trading Strategies & Risk Architecture',
    rangeText: 'LESSONS 27 TO 33',
    rangeLabel: 'LESSONS 27 TO 33',
    countText: '7 LESSONS',
    lessonStart: 27,
    lessonEnd: 33,
    startLesson: 27,
    endLesson: 33,
    lessonCount: 7,
    understanding:
      'Master the mathematics of risk: asymmetrical risk-to-reward, position sizing, drawdown control, documented analytical frameworks, and trade journaling.',
    whatYouWillUnderstand:
      'Master the mathematics of risk: asymmetrical risk-to-reward, position sizing, drawdown control, documented analytical frameworks, and trade journaling.',
    keyTopics:
      'Risk-to-Reward Ratio, Trading Plans & Journals, Position Sizing Math, Advanced Risk Governors, Drawdown Preservation, Trend Pullback & Session Breakout Models, Liquidity Sweep & Mean Reversion Models.',
    expectedOutcome:
      'Calculate position sizing based on risk percentage, maintain trade logs, and protect capital from catastrophic drawdowns.',
    firstLessonHref: '/academy/lesson-27',
    href: '/academy/lesson-27',
  },
  {
    id: 5,
    stageNum: 5,
    stageLabel: 'STAGE 05',
    stageCode: 'STAGE 05',
    shortFooterLabel: '05. Risk & Psychology',
    title: 'Psychology & System Evaluation',
    rangeText: 'LESSONS 34 TO 40',
    rangeLabel: 'LESSONS 34 TO 40',
    countText: '7 LESSONS',
    lessonStart: 34,
    lessonEnd: 40,
    startLesson: 34,
    endLesson: 40,
    lessonCount: 7,
    understanding:
      'Refine professional mindset, backtest rule-based edges, and evaluate spot gold mechanics, statistical expectancy, and personal trading systems.',
    whatYouWillUnderstand:
      'Refine professional mindset, backtest rule-based edges, and evaluate spot gold mechanics, statistical expectancy, and personal trading systems.',
    keyTopics:
      'Trading Psychology, Strategy Backtesting, Advanced Market Structure, XAUUSD Mechanics, System Evaluation & Expectancy, Cognitive Biases & Pre-Trade Checklists, Post-Trade Auditing & Review.',
    expectedOutcome:
      'Eliminate emotional decision-making, evaluate backtest data mathematically, and construct robust personal trading systems.',
    firstLessonHref: '/academy/lesson-34',
    href: '/academy/lesson-34',
  },
  {
    id: 6,
    stageNum: 6,
    stageLabel: 'STAGE 06',
    stageCode: 'STAGE 06',
    shortFooterLabel: '06. Order Flow & GEX',
    title: 'Order Flow, Microstructure & GEX',
    rangeText: 'LESSONS 41 TO 48',
    rangeLabel: 'LESSONS 41 TO 48',
    countText: '8 LESSONS',
    lessonStart: 41,
    lessonEnd: 48,
    startLesson: 41,
    endLesson: 48,
    lessonCount: 8,
    understanding:
      'Go beyond static chart boxes into live institutional telemetry: Volume Profile, Liquidity Heatmaps, Delta/CVD & Big Trades, Footprint Bid/Ask clusters, Options Net Gamma Exposure (GEX), and Futures-to-Gold execution.',
    whatYouWillUnderstand:
      'Go beyond static chart boxes into live institutional telemetry: Volume Profile, Liquidity Heatmaps, Delta/CVD & Big Trades, Footprint Bid/Ask clusters, Options Net Gamma Exposure (GEX), and Futures-to-Gold execution.',
    keyTopics:
      'Auction Market Theory, Volume Profile (POC, VAH/VAL & LVN), Liquidity Heatmaps & DOM, Delta Divergence & Big Trades, Footprint Stacked Imbalances, Net Gamma Exposure (GEX), Unified ICT + Order Flow Stack, Futures (ES/SPX/GC) to XAUUSD Mapping.',
    expectedOutcome:
      'Confirm ICT Liquidity Pools and Fair Value Gaps using real Volume Profile LVNs, Heatmap depth, Footprint absorption, and GEX volatility regimes before committing capital.',
    firstLessonHref: '/academy/lesson-41',
    href: '/academy/lesson-41',
  },
];

export interface AdvantageItem {
  num: string;
  title: string;
  description: string;
}

export const HOME_VALUE_PROPS: AdvantageItem[] = [
  {
    num: '01',
    title: 'Structured Learning Progression',
    description:
      'From pips, lot sizes, and bid/ask spreads to liquidity sweeps and market structure shifts, every lesson builds systematically on the previous unit.',
  },
  {
    num: '02',
    title: 'Practical Market Examples',
    description:
      'Learn using real-world price action and historical market telemetry on Spot Gold (XAUUSD) and major currency pairs rather than abstract theory.',
  },
  {
    num: '03',
    title: 'Risk Management Education',
    description:
      'Master position sizing formulas, margin mechanics, stop-loss placement, and risk-to-reward asymmetry to protect capital before placing trades.',
  },
  {
    num: '04',
    title: 'Order Flow & Microstructure Edge',
    description:
      'Move past blind chart boxes by confirming ICT liquidity pools and Fair Value Gaps with Volume Profile, Liquidity Heatmaps, Delta/CVD, Footprint clusters, and Net Gamma Exposure (GEX).',
  },
  {
    num: '05',
    title: 'Gold Market Specialisation',
    description:
      'In-depth focus on XAUUSD market dynamics, monetary drivers, central bank flows, and unique session volatility patterns.',
  },
  {
    num: '06',
    title: 'Trading Discipline',
    description:
      'Develop the emotional resilience, trade journaling habits, and pre-trade checklists necessary to execute rules consistently without tilt.',
  },
];

export interface LearnerJourneyStep {
  num: string;
  circleNum: string;
  title: string;
  description: string;
}

export const LEARNER_JOURNEY_STEPS: LearnerJourneyStep[] = [
  {
    num: '01',
    circleNum: '1',
    title: 'Discover',
    description:
      'Explore the foundations of Forex trading and understand how Velarion approaches market education from first principles.',
  },
  {
    num: '02',
    circleNum: '2',
    title: 'Register',
    description:
      'Create a free Velarion learning account. No broker account or deposit is required to start studying our curriculum.',
  },
  {
    num: '03',
    circleNum: '3',
    title: 'Learn',
    description:
      'Follow our structured 48-lesson syllabus across six progressive stages—from currency basics and ICT structure to institutional Order Flow and Net Gamma Exposure.',
  },
  {
    num: '04',
    circleNum: '4',
    title: 'Practise',
    description:
      'Apply your knowledge in risk-free demo environments. Learn to execute orders and test setups without risking real capital.',
  },
  {
    num: '05',
    circleNum: '5',
    title: 'Explore Your Options',
    description:
      "When ready, explore broker options and review Velarion's transparent affiliate partnership with regulated broker JustMarkets.",
  },
  {
    num: '06',
    circleNum: '6',
    title: 'Continue Developing',
    description:
      'Deepen your analysis with structured methodologies, trade journaling, and disciplined risk-to-reward habits.',
  },
];

export interface DocumentedModel {
  index: string;
  tag: string;
  badge: string;
  title: string;
  description: string;
  conditions: string;
  marketConditions: string;
  concepts: string;
  coreConcepts: string;
  riskFactors: string;
  lessonHref: string;
}

export const DOCUMENTED_MODELS: DocumentedModel[] = [
  {
    index: '01',
    tag: 'MODEL 01',
    badge: 'ANALYTICAL MODEL',
    title: 'Trend Pullback Strategy',
    description:
      'Identifies established higher-high/higher-low structures, waits for healthy pullbacks into key Fibonacci confluence zones or dynamic moving average support, and enters in the direction of the dominant trend.',
    conditions: 'Established trending markets with directional momentum',
    marketConditions: 'Established trending markets with directional momentum',
    concepts: 'Market Structure, Trend Continuation, Confluence Zones, Dynamic Support.',
    coreConcepts: 'Market Structure, Trend Continuation, Confluence Zones, Dynamic Support.',
    riskFactors: 'Trend exhaustion, unexpected reversal gaps, and choppy consolidation traps.',
    lessonHref: '/academy/lesson-19',
  },
  {
    index: '02',
    tag: 'MODEL 02',
    badge: 'ANALYTICAL MODEL',
    title: 'Session Breakout Strategy',
    description:
      'Tracks narrow Asian session consolidation ranges and enters momentum expansions during London (07:00-10:00 UTC) and New York (12:00-15:00 UTC) session overlaps with strict stop-loss boundaries.',
    conditions: 'High-volume volatility expansions during London & New York opens',
    marketConditions: 'High-volume volatility expansions during London & New York opens',
    concepts: 'Session Timing, Liquidity Killzones, Volume Expansion, Range Breakouts.',
    coreConcepts: 'Session Timing, Liquidity Killzones, Volume Expansion, Range Breakouts.',
    riskFactors: 'False breakout wicks (stop sweeps) and sudden midday reversals.',
    lessonHref: '/academy/lesson-24',
  },
  {
    index: '03',
    tag: 'MODEL 03',
    badge: 'ANALYTICAL MODEL',
    title: 'Liquidity Sweep Strategy',
    description:
      'Monitors obvious retail support/resistance levels for institutional liquidity probes. Once stops are swept and price rapidly re-enters the previous range with displacement, enter toward internal targets.',
    conditions: 'Key structural swing highs/lows where stop orders cluster',
    marketConditions: 'Key structural swing highs/lows where stop orders cluster',
    concepts: 'Smart Money Concepts (SMC), Buy-Side/Sell-Side Liquidity, Displacement, Order Flow.',
    coreConcepts: 'Smart Money Concepts (SMC), Buy-Side/Sell-Side Liquidity, Displacement, Order Flow.',
    riskFactors: 'Runaway momentum continuing through liquidity pools without reversing.',
    lessonHref: '/academy/lesson-25',
  },
  {
    index: '04',
    tag: 'MODEL 04',
    badge: 'ANALYTICAL MODEL',
    title: 'Mean Reversion Strategy',
    description:
      'Identifies when price stretches significantly beyond its 20-period statistical baseline (2 standard deviations on Bollinger Bands / ATR multiples) and targets a controlled reversion back to fair value.',
    conditions: 'Overextended range-bound markets and statistical extremes',
    marketConditions: 'Overextended range-bound markets and statistical extremes',
    concepts: 'Statistical Distribution, Standard Deviation, Fair Value, Range Trading.',
    coreConcepts: 'Statistical Distribution, Standard Deviation, Fair Value, Range Trading.',
    riskFactors: 'Strong trend emergence that keeps price pegged to outer statistical bands.',
    lessonHref: '/academy/lesson-21',
  },
  {
    index: '05',
    tag: 'MODEL 05',
    badge: 'ANALYTICAL MODEL',
    title: 'Order Flow Absorption & GEX Confluence',
    description:
      'Unifies Higher-Timeframe ICT liquidity pools and Fair Value Gaps with Volume Profile LVN/VAH levels, Liquidity Heatmap resting walls, Footprint Stacked Imbalances, Big Trades Delta Divergence, and Net Gamma Exposure (GEX) regime filtering.',
    conditions: 'High-liquidity London/NY sessions where structural zones overlap auction extremes',
    marketConditions: 'High-liquidity London/NY sessions where structural zones overlap auction extremes',
    concepts: 'Order Flow, Volume Profile, Footprint, Delta, Net Gamma Exposure, Liquidity Heatmap.',
    coreConcepts: 'Order Flow, Volume Profile, Footprint, Delta, Net Gamma Exposure, Liquidity Heatmap.',
    riskFactors: 'Liquidity pulling ahead of contact or Negative Gamma (-GEX) breakout acceleration.',
    lessonHref: '/academy/lesson-47',
  },
];

export const INLINE_GLOSSARY_DEFINITIONS: Record<string, { term: string; definition: string }> = {
  confluence: {
    term: 'Confluence',
    definition:
      'A price zone where two or more independent analytical factors (such as horizontal structure, Fibonacci retracements, or a moving average) align.',
  },
  'moving average': {
    term: 'Moving Average',
    definition:
      'A rolling calculation of average closing prices over a fixed number of candles (e.g. 20 or 50 periods) used to smooth noise and observe trend direction.',
  },
  trend: {
    term: 'Trend',
    definition:
      'Sustained directional price movement defined by Higher Highs and Higher Lows (bullish) or Lower Highs and Lower Lows (bearish).',
  },
  'market structure': {
    term: 'Market Structure',
    definition:
      'The sequence of swing highs, swing lows, consolidations, and structural breaks that defines whether price is trending or ranging.',
  },
  session: {
    term: 'Trading Session',
    definition:
      'One of the major global banking hubs — Sydney, Tokyo (Asian), London, and New York — each with distinct liquidity and volatility patterns.',
  },
  'stop-loss': {
    term: 'Stop-Loss (SL)',
    definition:
      'A pre-set protective order that automatically closes a losing position at your exact structural invalidation point to cap capital loss.',
  },
  volatility: {
    term: 'Volatility',
    definition:
      'The speed and magnitude of price movement over a given period, commonly measured in pips or via the Average True Range (ATR).',
  },
  liquidity: {
    term: 'Liquidity',
    definition:
      'The concentration of resting buy and sell orders (including stop-loss clusters and limit orders) at specific price levels.',
  },
  breakout: {
    term: 'Breakout',
    definition:
      'A decisive candle close outside an established consolidation range or support/resistance boundary, typically accompanied by expanding volume.',
  },
  'smart money concepts': {
    term: 'Smart Money Concepts (SMC)',
    definition:
      'An analytical framework studying how institutional participants interact with resting order flow through liquidity sweeps, order blocks, and Fair Value Gaps.',
  },
  'bollinger bands': {
    term: 'Bollinger Bands',
    definition:
      'A statistical chart overlay plotting a 20-period moving average flanked by upper and lower bands set two standard deviations away from the mean.',
  },
  atr: {
    term: 'ATR (Average True Range)',
    definition:
      'A volatility indicator that measures the average candle range (in pips or points) over a set lookback period to calibrate stop-loss distance.',
  },
  'order flow': {
    term: 'Order Flow',
    definition:
      'Real-time interaction between aggressive market orders (crossing the spread) and passive limit liquidity resting on the Depth of Market (DOM), exposing absorption and trapped traders.',
  },
  'volume profile': {
    term: 'Volume Profile',
    definition:
      'A horizontal volume histogram plotted along price, highlighting Point of Control (POC), 70% Value Area (VAH/VAL), High Volume Nodes (HVN), and Low Volume Nodes (LVN).',
  },
  footprint: {
    term: 'Footprint Chart',
    definition:
      'An intra-candle Bid x Ask volume cluster view revealing 300%+ diagonal imbalances, Stacked Imbalances, Candle POCs, and Unfinished Auctions.',
  },
  delta: {
    term: 'Volume Delta & CVD',
    definition:
      'Aggressive Ask buys minus aggressive Bid sells; Cumulative Volume Delta (CVD) tracks session-wide directional aggression and reveals absorption divergence at extremes.',
  },
  'net gamma exposure': {
    term: 'Net Gamma Exposure (GEX)',
    definition:
      'Aggregate dealer options gamma across strikes; Positive Gamma (+GEX) dampens volatility and pins strikes, whereas Negative Gamma (-GEX) amplifies trend breakouts and sweeps.',
  },
  'liquidity heatmap': {
    term: 'Liquidity Heatmap',
    definition:
      'A time-by-price visualization of resting limit orders in the order book, distinguishing genuine liquidity stacking from pulled/spoofed walls.',
  },
};

export interface TechCardItem {
  badge: string;
  title: string;
  description: string;
  status: 'active' | 'experimental';
}

export const TECHNOLOGY_CARDS: TechCardItem[] = [
  {
    badge: 'CHARTING • ACTIVE',
    title: 'TradingView Integration',
    description:
      'Real-time interactive charting calibrated for Spot Gold (XAUUSD) and major currency pairs, allowing learners to practice drawing market structure, fair value gaps, and key levels.',
    status: 'active',
  },
  {
    badge: 'AI ASSISTANCE • ACTIVE',
    title: 'AI-Assisted Market Analysis',
    description:
      'AI tools act as an analytical research assistant — parsing economic releases and summarizing price patterns — not as a predictive oracle promising directional certainty.',
    status: 'active',
  },
  {
    badge: 'EXECUTION • EXPERIMENTAL',
    title: 'MetaTrader 5 Connectivity',
    description:
      'Integration capabilities for MT5 accounts. Automated trading functions are experimental, strictly opt-in, disabled by default, and require verified personal risk parameters.',
    status: 'experimental',
  },
];

export interface PublishedStatusRow {
  statusLabel: 'ACTIVE' | 'EXPERIMENTAL';
  capability: string;
  description: string;
}

export const PUBLISHED_STATUS_ROWS: PublishedStatusRow[] = [
  {
    statusLabel: 'ACTIVE',
    capability: 'Charting workspace',
    description:
      'Interactive charts for Spot Gold (XAUUSD) and major currency pairs, used for drawing structure and marking key levels.',
  },
  {
    statusLabel: 'ACTIVE',
    capability: 'Analytical assistance',
    description:
      'Summaries of economic releases and price patterns, presented as research input — never as a directional guarantee.',
  },
  {
    statusLabel: 'EXPERIMENTAL',
    capability: 'Broker connectivity',
    description:
      'MT5 integration is opt-in and disabled by default. Automated functions require verified personal risk parameters first.',
  },
];

export interface TrustCardItem {
  tag: string;
  title: string;
  description: string;
  iconType: 'lock' | 'partner' | 'shield' | 'book';
}

export const TRUST_CARDS: TrustCardItem[] = [
  {
    tag: 'NON-CUSTODIAL PLATFORM',
    title: '100% Capital Custody With Your Broker',
    description:
      'Velarion is strictly an educational and analytical platform. We never accept client deposits, never hold customer funds, and never ask for your broker master trading password. All financial capital remains entirely in your own name with your regulated broker.',
    iconType: 'lock',
  },
  {
    tag: 'BROKER PARTNERSHIP',
    title: 'Transparent Affiliate Relationship',
    description: `Velarion has an affiliate partnership with JustMarkets. If you choose to open an account through our referral link (Code: ${DEFAULT_PARTNER_CONFIG.primaryCode}), Velarion may receive affiliate compensation based on qualifying trading volume. This supports platform development at no extra cost to you.`,
    iconType: 'partner',
  },
  {
    tag: 'NO FINANCIAL PROMISES',
    title: 'No Guaranteed Returns',
    description:
      'We do not claim that any strategy, bot, or indicator guarantees profits. Leveraged Forex trading involves significant financial risk. Past performance in backtests or demo simulations does not predict future results.',
    iconType: 'shield',
  },
  {
    tag: 'EDUCATION FIRST',
    title: 'Free Access to Curriculum',
    description:
      'You never need to deposit money with a broker to study our 48-lesson Forex Academy. Our primary mission is to provide institutional-grade education so you can make informed decisions before putting capital at risk.',
    iconType: 'book',
  },
];

export interface FaqItem {
  q: string;
  a: string;
}

export const HOME_FAQS: FaqItem[] = [
  {
    q: 'What is Velarion Academy?',
    a: 'Velarion Academy is an independent Forex education and trading development platform. We provide structured learning resources, trading strategy documentation, and analytical tools to help individuals understand financial markets and trade with discipline.',
  },
  {
    q: 'Is Velarion suitable for beginners?',
    a: 'Yes. The curriculum begins with absolute fundamentals in Lesson 1 — explaining what Forex is, how currency pairs operate, what pips and lot sizes mean, and how to read quotes — before advancing to complex technical analysis.',
  },
  {
    q: 'Do I need previous trading experience?',
    a: 'No previous experience is required. The curriculum is sequenced logically so that complete beginners can develop foundational literacy before progressing to intermediate and advanced concepts.',
  },
  {
    q: 'What will I learn?',
    a: 'You will learn currency market mechanics, broker regulation, swap and commission costs, candlestick analysis, Smart Money Concepts (liquidity sweeps, order blocks, fair value gaps), Institutional Order Flow (Volume Profile, Liquidity Heatmaps, Delta/CVD, Footprint Bid/Ask clusters), Options Net Gamma Exposure (GEX), risk-to-reward math, position sizing, and trading psychology.',
  },
  {
    q: 'How many lessons are available?',
    a: 'Our core curriculum consists of 48 comprehensive, structured lessons organized into six progressive stages, complete with learning objectives, technical diagrams, worked examples, and comprehension quizzes.',
  },
  {
    q: 'Can I learn without depositing money?',
    a: 'Yes. All educational lessons on Velarion are 100% free to access. You never need to deposit money with any broker or pay platform subscription fees to study our curriculum.',
  },
  {
    q: 'What is Smart Money Concepts (SMC)?',
    a: 'Smart Money Concepts is an analytical framework that studies how institutional market participants (banks, funds, liquidity providers) interact with retail order flow, identifying liquidity pools, order blocks, and market structure shifts.',
  },
  {
    q: 'What is XAUUSD?',
    a: 'XAUUSD is the financial ticker symbol for Spot Gold quoted against the United States Dollar. In this market, 1 contract represents 100 troy ounces of gold, traded with high global liquidity and macroeconomic sensitivity.',
  },
  {
    q: 'Do I need a trading account to access lessons?',
    a: 'No. You can access and study our lessons freely. While you can choose to create a free Velarion student account to track your progress, no broker account is required to learn.',
  },
  {
    q: 'What is the JustMarkets partnership?',
    a: `Velarion has an affiliate partnership with regulated broker JustMarkets. If learners eventually choose to trade, using our referral code (${DEFAULT_PARTNER_CONFIG.primaryCode}) helps support our educational platform at no additional cost to the trader.`,
  },
  {
    q: 'Does Velarion guarantee trading profits?',
    a: 'No. Trading financial markets carries substantial risk of capital loss. Velarion never promises profits, guaranteed win rates, or risk-free returns. Education is designed to build analytical competence and discipline.',
  },
  {
    q: 'Can I practise using a demo account?',
    a: 'Yes, and we strongly encourage it. We recommend that every learner practises executing setups and managing risk on a simulated demo account before committing real financial capital.',
  },
  {
    q: 'Does Velarion hold customer deposits?',
    a: 'No. Velarion is not a broker, does not accept deposits, and does not hold customer funds. Any trading capital you deposit remains strictly with your chosen regulated broker under your own custody.',
  },
  {
    q: 'How can I contact support?',
    a: 'You can reach the Velarion team via email at support@velarion.co.ke or by submitting an inquiry through our AI Learning Assistant on the platform.',
  },
];

export const CLEAR_EXPECTATIONS_ROWS = [
  {
    label: 'WHAT YOU NEED TO START',
    value: 'An email address. No broker account, no deposit, no payment details.',
  },
  {
    label: 'HOW STUDY WORKS',
    value: 'Self-paced lessons across six stages—from fundamentals and ICT to Order Flow and GEX—with clear outcomes and comprehension checks.',
  },
  {
    label: 'WHERE CAPITAL SITS',
    value: 'With your own regulated broker — never with Velarion. We are non-custodial.',
  },
  {
    label: 'WHEN TRADING BEGINS',
    value: 'Only after practice. Demo environments come before any capital decision.',
  },
];

export const OPERATING_MODEL_FACTS = [
  {
    num: '01',
    title: 'Independent platform',
    description:
      'Velarion is an education and analytical platform, not a broker or financial custodian. We do not execute orders and do not manage capital.',
  },
  {
    num: '02',
    title: 'Non-custodial by structure',
    description:
      'We never accept client deposits and never ask for a broker master trading password. Funds remain in your name with your regulated broker.',
  },
  {
    num: '03',
    title: 'Affiliate disclosed',
    description:
      'We maintain an affiliate referral relationship with JustMarkets and may receive compensation from qualifying account activity.',
  },
  {
    num: '04',
    title: 'Education is free',
    description:
      'All 48 lessons are accessible without a broker account or platform subscription. Deposits are never a condition of learning.',
  },
];
