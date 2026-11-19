export interface LevelDefinition {
  key: 'foundation' | 'beginner' | 'intermediate' | 'advanced' | 'institutional';
  title: string;
  badgeKicker: string;
  certificateTitle: string;
  lessonRange: [number, number];
  totalLessons: number;
  capstoneLesson: number;
  description: string;
  verifiedSkills: string[];
  nextActionText: string;
  nextActionHref: string;
  depositPrompt?: boolean;
}

export const CURRICULUM_LEVELS: Record<string, LevelDefinition> = {
  foundation: {
    key: 'foundation',
    title: 'Foundation Risk & Execution Track',
    badgeKicker: 'STAGE 1 CERTIFIED / FOUNDATION TIER',
    certificateTitle: 'Foundation Currency Mechanics & Cost Certification',
    lessonRange: [1, 9],
    totalLessons: 9,
    capstoneLesson: 9,
    description: 'You have mastered currency structure, bid/ask spread costs, contract sizing, broker regulation models, and overnight holding cost calculations.',
    verifiedSkills: [
      'Currency Mechanics & Spread Cost Asymmetry',
      'Standard, Mini & Micro Contract Specification Calculations',
      'Broker Regulation & Execution Model Evaluation',
      'All-In Transaction Cost (Spread, Commission & Overnight Swap)'
    ],
    nextActionText: 'Advance to Stage 02 (Lesson 10) ->',
    nextActionHref: '/academy/lesson-10',
    depositPrompt: false,
  },
  beginner: {
    key: 'beginner',
    title: 'Technical Analysis & Execution Foundations',
    badgeKicker: 'STAGE 2 CERTIFIED / TECHNICAL FOLIO',
    certificateTitle: 'Technical Analysis & Execution Certification',
    lessonRange: [1, 18],
    totalLessons: 18,
    capstoneLesson: 18,
    description: 'You have completed Stages 01 and 02, proving proficiency in margin mechanics, MT5 order types, candlestick anatomy, and support/resistance structure.',
    verifiedSkills: [
      'Leverage Multipliers & Margin Collateral Mechanics',
      'Order Types, Slippage Mitigation & Stop-Loss Placement',
      'Candlestick Anatomy & Horizontal Support/Resistance',
      'Objective Trendlines, Channels & Timeframe Alignment'
    ],
    nextActionText: 'Advance to Stage 03 (Lesson 19) ->',
    nextActionHref: '/academy/lesson-19',
  },
  intermediate: {
    key: 'intermediate',
    title: 'Market Structure & Risk Architecture',
    badgeKicker: 'STAGE 4 CERTIFIED / INTERMEDIATE TIER',
    certificateTitle: 'Institutional Structure & Risk Architecture Certification',
    lessonRange: [19, 33],
    totalLessons: 15,
    capstoneLesson: 33,
    description: 'You have mastered Market Structure, Smart Money Concepts, and the four documented analytical methodologies alongside mathematical risk governors.',
    verifiedSkills: [
      'Institutional Liquidity Sweeps, Order Blocks & Fair Value Gaps',
      'Multi-Session Liquidity Clocks (London & New York Overlap)',
      'Fixed Fractional Position Sizing & Drawdown Preservation',
      'Four Documented Analytical Models & Failure Mode Analysis'
    ],
    nextActionText: 'Advance to Stage 05 (Lesson 34) ->',
    nextActionHref: '/academy/lesson-34',
  },
  advanced: {
    key: 'advanced',
    title: 'Psychology, System Evaluation & Auditing',
    badgeKicker: 'STAGE 5 CERTIFIED / SYSTEM EVALUATION',
    certificateTitle: 'Psychology & Quantitative System Evaluation Certification',
    lessonRange: [34, 40],
    totalLessons: 7,
    capstoneLesson: 40,
    description: 'You have mastered cognitive bias mitigation, strategy backtesting, XAUUSD mechanics, and 50-trade statistical auditing. Next: Institutional Order Flow, Footprint Charts, and Net Gamma Exposure.',
    verifiedSkills: [
      'Cognitive Bias Mitigation & Pre-Trade Execution Checklists',
      'Historical Backtesting & Out-of-Sample Validation',
      'XAUUSD Spot Gold Microstructure & Macro Drivers',
      'Statistical Expectancy & Post-Trade Auditing'
    ],
    nextActionText: 'Advance to Stage 06: Order Flow & GEX (Lesson 41) ->',
    nextActionHref: '/academy/lesson-41',
  },
  institutional: {
    key: 'institutional',
    title: 'Institutional Order Flow, Microstructure & GEX',
    badgeKicker: 'STAGE 6 CERTIFIED / COMPLETE 48-LESSON MASTERY',
    certificateTitle: 'Velarion 48-Lesson Order Flow & Gold Mastery Certificate',
    lessonRange: [41, 48],
    totalLessons: 8,
    capstoneLesson: 48,
    description: 'You have completed all 48 syllabus lessons across six stages—uniting ICT/SMC structural liquidity with Volume Profile, Liquidity Heatmaps, Delta/CVD, Footprint Clusters, and Net Gamma Exposure (GEX).',
    verifiedSkills: [
      'Auction Market Theory, Volume Profile (POC, VAH/VAL & LVNs)',
      'Liquidity Heatmaps & Depth-of-Market Absorption Analysis',
      'Aggressive Delta, CVD Divergence, Big Trades & Footprint Clusters',
      'Options Net Gamma Exposure (GEX) & Cross-Market Futures-to-Gold Execution'
    ],
    nextActionText: 'Review Full 48-Lesson Syllabus ->',
    nextActionHref: '/academy/syllabus',
  },
};

export function getLevelForLesson(lessonNum: number): LevelDefinition {
  if (lessonNum <= 9) return CURRICULUM_LEVELS.foundation;
  if (lessonNum <= 18) return CURRICULUM_LEVELS.beginner;
  if (lessonNum <= 33) return CURRICULUM_LEVELS.intermediate;
  if (lessonNum <= 40) return CURRICULUM_LEVELS.advanced;
  return CURRICULUM_LEVELS.institutional;
}

export function evaluateLevelCompletion(
  completedLessons: readonly number[],
  newlyPassedLesson: number
): LevelDefinition | null {
  const completedSet = new Set(completedLessons);
  completedSet.add(newlyPassedLesson);

  if (newlyPassedLesson === 48) {
    const all48 = Array.from({ length: 48 }, (_, i) => i + 1).every((n) => completedSet.has(n));
    if (all48) return CURRICULUM_LEVELS.institutional;
  }

  if (newlyPassedLesson === 40) {
    const all40 = Array.from({ length: 40 }, (_, i) => i + 1).every((n) => completedSet.has(n));
    if (all40) return CURRICULUM_LEVELS.advanced;
  }

  if (newlyPassedLesson === 33) {
    const allInt = Array.from({ length: 15 }, (_, i) => i + 19).every((n) => completedSet.has(n));
    if (allInt) return CURRICULUM_LEVELS.intermediate;
  }

  if (newlyPassedLesson === 18) {
    const allBeg = Array.from({ length: 18 }, (_, i) => i + 1).every((n) => completedSet.has(n));
    if (allBeg) return CURRICULUM_LEVELS.beginner;
  }

  if (newlyPassedLesson === 9) {
    const allFound = Array.from({ length: 9 }, (_, i) => i + 1).every((n) => completedSet.has(n));
    if (allFound) return CURRICULUM_LEVELS.foundation;
  }

  return null;
}
