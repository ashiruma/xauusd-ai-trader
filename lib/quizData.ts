import { QuizQuestion, getLessonByGlobalNum } from '@/lib/curriculum';

export const LESSON_3_QUESTION_QUIZZES: Record<number, QuizQuestion[]> = {
  1: [
    {
      question: "Why does the Spot Gold (XAUUSD) and Forex market operate 24 hours a day during the business week?",
      options: [
        "Trading is centralized on a single London exchange that never closes its physical doors.",
        "As one major financial hub closes, another opens across consecutive global time zones (Sydney, Tokyo, London, New York).",
        "Automated retail algorithms trade continuously without requiring liquidity from commercial banks.",
        "International banking laws mandate around-the-clock price fixing across all asset classes."
      ],
      correct: 1,
      explanation: "Spot Gold trades Over-the-Counter (OTC) across global banking centres, ensuring continuous price discovery as sessions roll from Tokyo to London and New York."
    },
    {
      question: "In Spot Gold (XAUUSD), what does a quoted price of 2,650.00 specifically denote?",
      options: [
        "One gram of gold is worth 2,650 US Dollars.",
        "One Troy Ounce of physical gold is priced at 2,650.00 US Dollars.",
        "One standard gold bar of 400 oz costs 2,650.00 US Dollars.",
        "The price of gold has appreciated by 2,650 pips since market open."
      ],
      correct: 1,
      explanation: "XAUUSD quotes the price of exactly one fine Troy Ounce (31.1035 grams) of physical Gold denominated in US Dollars."
    },
    {
      question: "Which institutional session window produces the highest liquidity and cleanest 200-pip trend expansions for XAUUSD?",
      options: [
        "The quiet Asian accumulation window (00:00 - 05:00 UTC).",
        "The London and New York session overlap window (12:00 - 16:00 UTC).",
        "The Friday afternoon post-settlement quiet period (20:00 - 22:00 UTC).",
        "The daily Sydney open rollover window (21:00 - 23:00 UTC)."
      ],
      correct: 1,
      explanation: "The London/New York overlap brings together the world's two largest financial trading desks, driving peak institutional volume and major macroeconomic expansions."
    }
  ],
  2: [
    {
      question: "What is the primary role of Tier-1 commercial banks in the foreign exchange and Spot Gold ecosystem?",
      options: [
        "They set fixed non-negotiable exchange rates for retail tourists.",
        "They act as primary liquidity providers, quoting continuous two-way bid and ask prices to interbank participants.",
        "They insure retail accounts against adverse market stop-outs.",
        "They determine interest rates independently of sovereign central banks."
      ],
      correct: 1,
      explanation: "Tier-1 investment banks (such as JPMorgan, Citi, and UBS) quote continuous prices, absorbing massive institutional order flow and providing underlying market liquidity."
    },
    {
      question: "Why do retail traders frequently experience execution slippage during high-impact US macro announcements (e.g. CPI, NFP)?",
      options: [
        "Brokers intentionally delay trades to prevent retail clients from making profits.",
        "Interbank liquidity providers pull limit orders from the depth-of-market book, creating temporary liquidity vacuums.",
        "Electronic matching engines are manually shut down during government speeches.",
        "Gold stops trading for 15 minutes whenever inflation prints deviate from forecasts."
      ],
      correct: 1,
      explanation: "During extreme volatility, market makers withdraw passive limit bids and offers to mitigate inventory risk, causing market orders to fill at the next available price."
    },
    {
      question: "How do institutional algorithms utilize retail stop-loss orders positioned above obvious resistance levels?",
      options: [
        "They ignore retail orders entirely because they are too small to impact price.",
        "They trigger buy-stop orders above resistance to obtain the counterparty sell liquidity required to open large short positions.",
        "They file regulatory reports with the exchange before matching orders.",
        "They match retail buy stops exclusively with physical treasury bonds."
      ],
      correct: 1,
      explanation: "Large institutional participants need massive counterparty volume to fill positions; triggering retail buy stops (which are market buy orders) provides the liquidity needed to sell."
    }
  ],
  3: [
    {
      question: "In the quotation XAUUSD = 2,650.00, which component is the Base Asset and which is the Quote Currency?",
      options: [
        "USD is the Base Asset and XAU is the Quote Currency.",
        "XAU (Gold) is the Base Commodity and USD is the Quote Currency.",
        "Both assets are base currencies with fluctuating quotation units.",
        "XAU represents the leverage factor and USD represents the margin requirement."
      ],
      correct: 1,
      explanation: "In all financial quotes, the first symbol is the Base (1 unit of Gold), and the second is the Quote (number of US Dollars needed to buy 1 unit of Gold)."
    },
    {
      question: "On a standard MT5 CFD account, how many Troy Ounces of Gold are controlled by 1.00 Standard Lot of XAUUSD?",
      options: [
        "1 Troy Ounce.",
        "10 Troy Ounces.",
        "100 Troy Ounces.",
        "1,000 Troy Ounces."
      ],
      correct: 2,
      explanation: "One standard lot (1.00) of XAUUSD represents 100 Troy Ounces of gold. Therefore, 0.01 micro lot represents exactly 1 Troy Ounce."
    },
    {
      question: "If XAUUSD advances from 2,640.00 to 2,641.00, how many pips has the spot price moved?",
      options: [
        "1 pip.",
        "10 pips.",
        "100 pips.",
        "0.10 pip."
      ],
      correct: 1,
      explanation: "On Spot Gold, a $0.10 price change equals 1 pip ($1.00 price change equals 10 pips). Moving from 2,640.00 to 2,641.00 is a $1.00 move, or exactly 10 pips."
    }
  ],
  4: [
    {
      question: "When executing an instant market BUY order on XAUUSD, which price does your order execute at?",
      options: [
        "The Bid Price.",
        "The Ask Price.",
        "The Midpoint between Bid and Ask.",
        "The closing price of the previous 1-hour candle."
      ],
      correct: 1,
      explanation: "Buyers always execute at the Ask (offer) price, while sellers execute at the Bid price. The difference between them is the broker spread."
    },
    {
      question: "If you execute a 0.10 lot position on XAUUSD and capture a 50-pip price expansion, what is your gross profit?",
      options: [
        "$5.00",
        "$50.00",
        "$500.00",
        "$5,000.00"
      ],
      correct: 1,
      explanation: "For 0.10 lot (10 oz), each pip ($0.10 move) is worth $1.00. A 50-pip gain yields: 50 pips * $1.00/pip = $50.00."
    },
    {
      question: "Why is executing a 1.00 standard lot on a $200 account mathematically catastrophic for retail traders?",
      options: [
        "Brokers do not permit standard lot trading on MT5.",
        "A standard lot moves at $10.00 per pip; a normal 20-pip adverse move results in a $200 loss, completely liquidating the account.",
        "Standard lots are only tradeable during Asian session hours.",
        "Taxes on standard lot trades exceed total deposit value."
      ],
      correct: 1,
      explanation: "With 1.00 lot, each pip equals $10.00. Normal intraday volatility on Gold of 20 pips wipes out the entire $200 equity in minutes due to extreme over-leverage."
    }
  ],
  5: [
    {
      question: "What causes the XAUUSD bid-ask spread to widen significantly during the daily rollover (21:00 - 23:00 UTC)?",
      options: [
        "Central banks shut down all international wire transfers.",
        "Interbank liquidity drops sharply between the New York close and Sydney open, forcing banks to quote wider spreads to manage risk.",
        "Brokers assess overnight maintenance charges directly into the bid price.",
        "Gold mines pause bullion refining operations until morning."
      ],
      correct: 1,
      explanation: "During the brief interbank rollover window, liquidity providers reduce quote sizes and widen bid/ask spreads to protect against overnight gap risks."
    },
    {
      question: "If your broker provides 1:500 leverage, how much margin is required to hold 0.01 lot of XAUUSD when gold is trading at $2,650.00?",
      options: [
        "$2,650.00",
        "$26.50",
        "$5.30",
        "$1.00"
      ],
      correct: 2,
      explanation: "Notional value of 0.01 lot (1 oz) is $2,650.00. At 1:500 leverage, required margin is: $2,650 / 500 = $5.30."
    },
    {
      question: "What is the single most critical mathematical risk rule for sustaining long-term compounding on Spot Gold?",
      options: [
        "Always risk at least 20% of account equity on high-probability news trades.",
        "Never risk more than 1.0% to 2.0% of total account equity per trade, maintaining a minimum 1:3 Risk-to-Reward ratio.",
        "Double your lot size immediately following any losing trade to recover losses.",
        "Avoid using hard stop-losses to prevent algorithms from sweeping your position."
      ],
      correct: 1,
      explanation: "Restricting risk to 1-2% prevents catastrophic drawdowns, while an asymmetric 1:3 R:R allows the account to compound aggressively even with modest win rates."
    }
  ],
  8: [
    {
      question: "What is the primary structural conflict of interest in an opaque Dealing Desk (B-Book) broker model?",
      options: [
        "The broker charges fixed ECN commissions on every standard lot.",
        "The broker acts as direct counterparty to client trades, meaning client trading losses can translate into internal broker profit.",
        "Tier-1 commercial banks refuse to accept limit orders from any B-Book entity.",
        "Clients are prohibited from setting take-profit targets on MT5."
      ],
      correct: 1,
      explanation: "When a B-Book dealing desk internalizes trades without hedging, client losses directly accrue as desk revenue, creating conflict risks around spreads and slippage."
    },
    {
      question: "How should a trader verify whether a broker's regulatory claim is authentic before depositing capital?",
      options: [
        "Trust screenshot badges displayed in the broker website footer.",
        "Cross-check the exact legal entity name and license number directly on the official regulator registry (e.g., FCA, ASIC, CySEC, FSCA, CMA).",
        "Confirm whether the broker offers a 200% deposit bonus.",
        "Test whether leverage exceeds 1:2000 on a live account."
      ],
      correct: 1,
      explanation: "Offshore shells frequently display misleading logos; only verifying the exact legal entity name on the official regulator registry proves genuine oversight."
    },
    {
      question: "Why is client fund segregation mandatory under credible financial regulation?",
      options: [
        "It prevents brokers from paying interest swaps on Wednesday.",
        "It keeps client deposits in separate Tier-1 bank accounts insulated from the broker's corporate operating liabilities.",
        "It guarantees zero slippage during high-impact US inflation announcements.",
        "It increases retail leverage automatically to 1:1000."
      ],
      correct: 1,
      explanation: "Segregated client accounts protect customer capital from being commingled with or seized to cover the broker's own business debts."
    }
  ],
  9: [
    {
      question: "You trade 0.10 lot XAUUSD (10 oz) with a 2.0-pip ($0.20) spread and $7.00/lot round-turn commission, holding through Wednesday triple-swap (-$18.00/lot/night). What is your all-in cost?",
      options: [
        "$2.70",
        "$8.10",
        "$9.90",
        "$18.00"
      ],
      correct: 1,
      explanation: "Spread = 10 oz * $0.20 = $2.00. Commission = 0.10 * $7.00 = $0.70. Triple swap (3 nights) = 0.10 * $18.00 * 3 = $5.40. Total all-in friction = $2.00 + $0.70 + $5.40 = $8.10."
    },
    {
      question: "Why do brokers apply triple overnight swap rates on positions held past Wednesday rollover?",
      options: [
        "To penalize retail traders who hold positions past midweek.",
        "Because Spot FX and bullion settle on a T+2 banking schedule, so Wednesday rollover incorporates Saturday and Sunday bank settlement.",
        "Because London markets remain closed all day Thursday.",
        "Because margin requirements triple automatically every Wednesday."
      ],
      correct: 1,
      explanation: "T+2 bank settlement conventions require three calendar days of rollover financing to be settled across the Wednesday rollover window."
    },
    {
      question: "Why should traders avoid placing tight entry or stop-loss orders during the daily 21:00–22:00 UTC rollover window?",
      options: [
        "MT5 automatically converts all limit orders into market orders at 21:00 UTC.",
        "Interbank liquidity drops sharply between NY close and Sydney open, causing bid-ask spreads to flare wide enough to stop out tight positions.",
        "Central banks lock exchange rates for 60 minutes every evening.",
        "All pending orders expire automatically at 21:30 UTC."
      ],
      correct: 1,
      explanation: "Reduced interbank quote depth during rollover causes temporary spread widening that can trigger tight stops even without real price movement."
    }
  ],
  17: [
    {
      question: "What makes a diagonal ascending trendline structurally objective rather than forced?",
      options: [
        "Connecting any two arbitrary candle wicks that look visually pleasing.",
        "Anchoring strictly to Higher Lows that each generated a confirmed Higher High structural body close, without slicing through candle bodies.",
        "Drawing the steepest possible line across 1-minute wicks.",
        "Using a 200-period moving average as a diagonal ruler."
      ],
      correct: 1,
      explanation: "Objective trendlines require anchor swings that actually proved structural strength via a subsequent Break of Structure."
    },
    {
      question: "Why do textbook three-touch ascending trendlines often suffer violent downward sweeps before rallying?",
      options: [
        "Because trendlines mathematically expire after three touches.",
        "Because clusters of retail sell-stop orders accumulate tightly beneath the diagonal line, creating an attractive Sell-Side Liquidity pool.",
        "Because brokers delete trendlines automatically on the fourth touch.",
        "Because ascending channels convert into negative swaps after three tests."
      ],
      correct: 1,
      explanation: "Predictable retail stops placed directly below obvious multi-touch trendlines supply counterparty liquidity for institutional sweeps."
    },
    {
      question: "What does progressive price compression—shallower new highs combined with faster retests of an ascending trendline—signal?",
      options: [
        "Unstoppable bullish acceleration with zero overhead resistance.",
        "Diminishing buyer momentum and order-flow absorption that increases breakdown risk.",
        "An automatic shift to a 1:500 leverage tier.",
        "Guaranteed continuation through all higher-timeframe resistance."
      ],
      correct: 1,
      explanation: "Compression against a trendline indicates buyers are failing to expand distance while sellers step in at lower prices, warning of a structural break."
    }
  ],
  18: [
    {
      question: "In the three-horizon institutional timeframe workflow, what is the distinct role of the Daily/4H charts versus the 5M/1M chart?",
      options: [
        "5M defines macro directional bias while Daily is used solely for placing micro stop losses.",
        "Daily/4H establishes the directional narrative and External Range Liquidity draw, while 5M/1M confirms post-sweep Market Structure Shifts for surgical stop refinement.",
        "Both timeframes must print identical RSI readings below 20 before entry.",
        "Daily charts should be ignored entirely once London opens."
      ],
      correct: 1,
      explanation: "Higher timeframes dictate where price is drawn and whether it sits in Premium or Discount; lower timeframes refine execution timing once a key level is reached."
    },
    {
      question: "What is the key execution tradeoff between a Market Order and a Limit Order during high-impact volatility?",
      options: [
        "Market Orders guarantee zero slippage while Limit Orders always suffer negative slippage.",
        "Market Orders prioritize immediate fill certainty at the risk of slippage, whereas Limit Orders guarantee your specified price or better at the risk of missing fast moves.",
        "Limit Orders cannot be paired with a protective stop-loss on MT5.",
        "Market Orders carry zero spread cost during CPI releases."
      ],
      correct: 1,
      explanation: "Market orders cross the spread and absorb available book depth (risking slippage); limit orders enforce price control but can be left unfilled if price leaves immediately."
    },
    {
      question: "Why is entering a 5-minute bearish setup directly into an unmitigated 4-hour Bullish Fair Value Gap considered timeframe dissonance?",
      options: [
        "Because 5-minute candles cannot form during New York hours.",
        "Because you are selling into higher-timeframe institutional demand where algorithms are actively looking to rebalance and buy.",
        "Because 4-hour Fair Value Gaps automatically reverse at 16:00 UTC.",
        "Because MT5 disables short orders inside 4-hour FVGs."
      ],
      correct: 1,
      explanation: "Fighting higher-timeframe institutional order flow on a micro timeframe turns minor retracement bounces into full stop-outs."
    }
  ],
  32: [
    {
      question: "In Model 01 (Trend Pullback), where should a disciplined trader look to execute entries during an established bullish 1H/4H trend?",
      options: [
        "Chasing market buys immediately after a vertical candle closes at the extreme swing high.",
        "Waiting for price to retrace into Discount (<50% of the impulse leg) aligning with an FVG/Order Block and confirming via a 5M BOS.",
        "Buying only when price reaches 2 standard deviations above the daily range.",
        "Averaging down every 5 pips against a breaking lower low."
      ],
      correct: 1,
      explanation: "Model 01 buys established trend pullbacks in Discount pricing rather than chasing extended breakouts at unfavorable risk-to-reward."
    },
    {
      question: "What defines the primary qualifying market condition for Model 02 (Session Breakout)?",
      options: [
        "A wide, chaotic 600-pip overnight range with multiple news spikes.",
        "A tight, low-volatility Asian consolidation range compressing stop orders ahead of London or New York Open expansion.",
        "Friday afternoon rollover between 20:00 and 22:00 UTC.",
        "Trading exclusively during bank holidays."
      ],
      correct: 1,
      explanation: "Compressed Asian ranges build clean buy/sell stops on both sides, creating kinetic expansion fuel when European or US desks open."
    },
    {
      question: "Which documented failure mode must traders guard against when trading Model 02 (Session Breakout)?",
      options: [
        "A deceptive Judas Swing false breakout that sweeps stops outside the Asian boundary before snapping back inside.",
        "Spreads tightening below 1 pip on ECN accounts.",
        "Taking profits at 1:3 R:R too consistently.",
        "Waiting for a 15M candle body close outside the range."
      ],
      correct: 0,
      explanation: "Judas Swings exploit eager breakout traders by sweeping Asian liquidity first and reversing violently into the true session direction."
    }
  ],
  39: [
    {
      question: "Which cognitive bias causes a trader to cut winning trades early for tiny profits while widening stop losses on losing trades?",
      options: [
        "Survivorship Bias",
        "Loss Aversion",
        "Hindsight Bias",
        "Zero-Gamma Pinning"
      ],
      correct: 1,
      explanation: "Loss aversion makes realized losses feel roughly twice as painful as equivalent gains, prompting traders to lock small wins prematurely while hoping losers recover."
    },
    {
      question: "If a disciplined trader suffers two consecutive 1.0% losses within the first hour of London Open, what is the correct protocol action?",
      options: [
        "Increase risk to 4.0% on the next 1-minute candle to recover the 2.0% drawdown immediately.",
        "Remove the stop loss on trade three so a normal pullback cannot stop them out.",
        "Trigger a mandatory session cooldown lockout, preserving 98.0% of equity and eliminating revenge-trading tilt.",
        "Switch broker accounts immediately during the session."
      ],
      correct: 2,
      explanation: "Mandatory cooldowns after consecutive losses halt emotional tilt before a small -2% drawdown turns into account ruin."
    },
    {
      question: "What is the core objective of a mandatory 7-Point Pre-Trade Execution Checklist?",
      options: [
        "To guarantee 100% win rate on every trade taken.",
        "To interpose an objective mechanical filter—verifying session, HTF alignment, invalidation, news risk, and <=1-2% sizing—before impulse clicks.",
        "To eliminate the need for trade journaling.",
        "To allow discretionary doubling of lot sizes on winning streaks."
      ],
      correct: 1,
      explanation: "Pre-trade checklists slow down impulsive reactions and force objective verification of structure, risk boundaries, and emotional composure."
    }
  ],
  40: [
    {
      question: "Why is the 'Bad Process / Good Outcome' quadrant in the 2x2 post-trade audit matrix considered the most dangerous trap?",
      options: [
        "Because it produces an immediate margin call.",
        "Because making money after breaking rules (e.g., over-leveraging or removing stops) positively reinforces destructive habits that cause eventual blowups.",
        "Because good outcomes lower your Profit Factor mathematically.",
        "Because brokers deduct profits from rule-breaking trades."
      ],
      correct: 1,
      explanation: "Randomly profiting from reckless execution creates dangerous overconfidence and trains the brain to repeat catastrophic risk violations."
    },
    {
      question: "Over 40 compliant trades (risking 1R = $25), a system logs 16 wins averaging +2.8R and 24 losses averaging -1.0R. What is the mathematical expectancy per trade?",
      options: [
        "-0.20R",
        "+0.52R",
        "+1.80R",
        "+0.12R"
      ],
      correct: 1,
      explanation: "Total R = (16 * 2.8) - (24 * 1.0) = 44.8 - 24.0 = +20.8R across 40 trades -> +20.8 / 40 = +0.52R per trade."
    },
    {
      question: "How do Maximum Adverse Excursion (MAE) and Maximum Favorable Excursion (MFE) metrics improve system execution over a 50-trade audit?",
      options: [
        "They predict tomorrow's CPI print with 100% accuracy.",
        "MAE reveals whether stops are unnecessarily wide relative to winning heat, while MFE reveals how much open profit is left behind before targets hit.",
        "They automatically increase account leverage on JustMarkets.",
        "They convert losing trades into winning trades retroactively."
      ],
      correct: 1,
      explanation: "Reviewing MAE/MFE across 50+ compliant trades exposes structural stop inefficiencies and optimal take-profit placement without curve-fitting."
    }
  ],
  41: [
    {
      question: "Why do traders relying solely on static Fair Value Gaps (FVGs) and Order Blocks face high failure rates without Order Flow confirmation?",
      options: [
        "Because FVGs only work on monthly stock charts.",
        "Because static chart boxes show only historical price movement and cannot confirm whether passive limit liquidity or aggressive absorption is actively defending the zone right now.",
        "Because MetaTrader 5 deletes Fair Value Gaps every 4 hours.",
        "Because Order Blocks automatically reverse direction whenever DXY opens."
      ],
      correct: 1,
      explanation: "Historical boxes mark potential locations of interest, whereas live Order Flow reveals real-time passive liquidity stacking and aggressive buyer/seller defense."
    },
    {
      question: "In Auction Market Theory, what is the operational difference between Passive Liquidity and Aggressive Order Flow?",
      options: [
        "Passive liquidity uses market orders to chase price; aggressive order flow places limit orders far away from market price.",
        "Passive liquidity consists of resting limit orders queued on the Depth of Market (DOM) that absorb flow, whereas aggressive order flow consists of market orders crossing the spread to move price.",
        "Passive liquidity only exists on weekends; aggressive order flow only exists during Asian hours.",
        "Both terms describe overnight broker swap fees."
      ],
      correct: 1,
      explanation: "Limit orders rest passively on the order book providing liquidity; market orders consume that liquidity aggressively and displace price."
    },
    {
      question: "How should an ICT Fair Value Gap or Order Block be treated within a professional Order Flow workflow?",
      options: [
        "As a blind 'set-and-forget' limit order guarantee.",
        "As a higher-probability Zone of Interest (Location) requiring live confirmation from Volume Profile, Heatmap depth, Delta, or Footprint absorption.",
        "As an outdated retail indicator to be deleted completely.",
        "As a signal to double position size when spread widens."
      ],
      correct: 1,
      explanation: "Combining ICT/SMC structural location with real-time Order Flow confirmation turns passive guesses into high-conviction institutional execution."
    }
  ],
  42: [
    {
      question: "What does the Point of Control (POC) represent on a horizontal Volume Profile?",
      options: [
        "The highest candlestick wick of the trading day.",
        "The single price level with the highest traded contract volume during the selected period, acting as peak consensus fair value.",
        "The lowest volume vacuum between two sessions.",
        "The strike price where options expire worthless."
      ],
      correct: 1,
      explanation: "The POC marks maximum two-sided volume acceptance and frequently acts as a magnetic target or rotation hub."
    },
    {
      question: "Roughly what percentage of total session volume is enclosed between the Value Area High (VAH) and Value Area Low (VAL)?",
      options: [
        "25%",
        "50%",
        "70%",
        "98%"
      ],
      correct: 2,
      explanation: "Standard Auction Market Theory defines the Value Area as the price band around the POC capturing approximately 70% (one standard deviation) of session volume."
    },
    {
      question: "Why does a Low Volume Node (LVN) overlapping an ICT Fair Value Gap make an ideal inflection zone?",
      options: [
        "Because LVNs represent balanced two-sided chop where price stays trapped for days.",
        "Because an LVN marks an inefficient price vacuum traversed aggressively with minimal acceptance, increasing odds of crisp rejection or fast continuation when revisited.",
        "Because LVNs guarantee zero commission on futures exchanges.",
        "Because LVNs eliminate the need for stop-loss invalidation."
      ],
      correct: 1,
      explanation: "LVNs highlight levels rejected rapidly during prior imbalance; pairing them with FVGs aligns Auction Market Theory with structural imbalance."
    }
  ],
  43: [
    {
      question: "On a Bookmap-style Liquidity Heatmap, what do bright horizontal bands above and below current price represent?",
      options: [
        "Executed historical trades from the prior calendar month.",
        "Large concentrations of resting limit buy and sell orders sitting on the Depth of Market (DOM) waiting to be filled.",
        "Retail moving average crossovers.",
        "Broker margin call thresholds."
      ],
      correct: 1,
      explanation: "Heatmaps plot pending limit order depth across price and time, revealing where major passive liquidity shelves rest."
    },
    {
      question: "As price rallies within 2 ticks of a bright 600-contract Ask wall above Previous Day High, the wall suddenly drops to 30 contracts. What does this signify?",
      options: [
        "Genuine institutional passive absorption—short immediately.",
        "Liquidity Pulling (likely bait/spoof or defensive cancellation), removing overhead resistance and warning against fading the breakout.",
        "Positive Net Gamma pinning at the Call Wall.",
        "An automatic halt on CME futures."
      ],
      correct: 1,
      explanation: "Pulling occurs when resting limit orders are cancelled right before contact, leaving no real wall to absorb aggressive buying."
    },
    {
      question: "How do institutional algorithms treat genuine stacked Heatmap bands resting just beyond Equal Highs (EQH)?",
      options: [
        "They ignore them completely during NY Open.",
        "They frequently draw price into the band so resting buy-stops and institutional offers provide enough counterparty liquidity to absorb large sell fills.",
        "They reduce tick size by 50%.",
        "They close all open positions automatically."
      ],
      correct: 1,
      explanation: "Large passive walls attract price as liquidity magnets and, when stacked rather than pulled, absorb aggressive market sweeps."
    }
  ],
  44: [
    {
      question: "How is Volume Delta mathematically defined for a candlestick bar?",
      options: [
        "Candle Close minus Candle Open.",
        "Aggressive buying volume executed at the Ask minus aggressive selling volume executed at the Bid.",
        "Total limit orders cancelled divided by total tick volume.",
        "Take-Profit distance divided by Stop-Loss distance."
      ],
      correct: 1,
      explanation: "Volume Delta measures net aggressive execution urgency: market buys hitting the Ask minus market sells hitting the Bid."
    },
    {
      question: "Price makes a slight Higher High above Equal Highs while Cumulative Volume Delta (CVD) prints a lower high and an oversized positive Big Trades bubble stalls completely. What is happening?",
      options: [
        "Clean bullish continuation with zero supply overhead.",
        "Passive institutional sell absorption and Bearish Delta Divergence—trapping aggressive late breakout buyers before a reversal.",
        "Negative Gamma trend acceleration higher.",
        "Standard weekend settlement."
      ],
      correct: 1,
      explanation: "When heavy aggressive buying (high positive delta / Big Trades) fails to push price up and CVD diverges lower, passive limit sellers are absorbing buyers."
    },
    {
      question: "What does a 'Big Trades' institutional bubble at the extreme tip of a liquidity sweep wick indicate when the candle closes back inside the prior range?",
      options: [
        "Urgent market orders were executed at the worst possible price and are now trapped underwater.",
        "Zero institutional orders participated in that candle.",
        "All stop losses on MT5 have been disabled.",
        "The asset has entered an Unfinished Auction lower."
      ],
      correct: 0,
      explanation: "Large aggressive prints trapped at the extreme tip of a rejection wick reveal urgent breakout or stop-triggered traders caught on the wrong side."
    }
  ],
  45: [
    {
      question: "In a Bid x Ask Footprint chart, how are Diagonal Imbalances evaluated?",
      options: [
        "Comparing Bid(P) against Bid(P) on the previous day.",
        "Comparing aggressive Ask volume at price P diagonally against Bid volume one tick lower (P - 1 tick), flagging ratios typically >= 300%.",
        "Subtracting the 50% Mean Threshold from the Candle Open.",
        "Dividing session VWAP by total volume."
      ],
      correct: 1,
      explanation: "Because Ask trades sit one tick above Bid trades in the order book, Footprint imbalance logic compares Ask(P) diagonally with Bid(P - 1)."
    },
    {
      question: "What does a Stacked Sell Imbalance (3+ consecutive diagonal selling imbalances) inside a bearish displacement candle create?",
      options: [
        "An objective institutional supply defense zone that often overlaps a Fair Value Gap on retests.",
        "An automatic margin call on long positions.",
        "Proof that buyers are dominating aggressive market orders.",
        "An Unfinished Auction guaranteeing an immediate rally above the high."
      ],
      correct: 0,
      explanation: "Stacked imbalances reveal sustained multi-tick institutional aggression; returning price often meets fresh limit defense at those levels."
    },
    {
      question: "On a Footprint candle extreme, how does a Finished Auction (e.g., 0 x 40 at the high) differ from an Unfinished Auction (e.g., 145 x 190 at the high)?",
      options: [
        "Finished auctions print zero on one side showing clean exhaustion, while Unfinished Auctions leave active two-sided business that often acts as a revisit magnet.",
        "Finished auctions only form on weekly charts while Unfinished Auctions occur solely on weekends.",
        "Unfinished Auctions guarantee price will never return to that high.",
        "Both mean identical positive delta divergence."
      ],
      correct: 0,
      explanation: "Zero opposite prints at a candle extreme indicate auction exhaustion, whereas non-zero two-sided volume signals incomplete price discovery."
    }
  ],
  46: [
    {
      question: "Why does a Positive Net Gamma Exposure (+GEX) regime tend to suppress intraday volatility and promote mean reversion?",
      options: [
        "Because options dealers are short gamma and chase every breakout.",
        "Because dealers are net long gamma—hedging delta by selling into rallies and buying into dips, dampening directional swings and pinning strikes.",
        "Because +GEX bans institutional market orders during New York Open.",
        "Because Call Walls force central banks to freeze interest rates."
      ],
      correct: 1,
      explanation: "Counter-trend delta hedging by long-gamma dealers absorbs momentum on both sides, stabilizing price around high-GEX strikes."
    },
    {
      question: "What happens to intraday price action when a market breaks decisively below its Gamma Flip (Zero Gamma) level into Negative Gamma (-GEX)?",
      options: [
        "Price locks permanently in a 1-point range.",
        "Dealers become net short gamma and must sell into declines and buy into rallies, amplifying volatility, trend displacement, and deep liquidity sweeps.",
        "Overnight swap rates immediately turn positive.",
        "All Fair Value Gaps stop functioning."
      ],
      correct: 1,
      explanation: "In negative gamma, dealer hedging flows run *with* momentum rather than against it, fueling sharper range expansion."
    },
    {
      question: "How should a trader adjust playbook selection when SPX/GC trades directly under a massive +GEX Call Wall?",
      options: [
        "Aggressively chase breakouts right into the Call Wall expecting effortless continuation.",
        "Favor fade/mean-reversion confirmation when Heatmap Ask stacking and Delta Divergence align at the Call Wall rather than chasing longs.",
        "Double leverage and remove protective stops.",
        "Switch strictly to 1-minute trendlines."
      ],
      correct: 1,
      explanation: "Heavy positive call gamma near a Call Wall creates strong dealer selling resistance as price approaches, favoring disciplined fades over blind breakout chasing."
    }
  ],
  47: [
    {
      question: "In the 5-Layer Institutional Confluence Stack, what is the correct role of Layer 1 (GEX + Macro Regime)?",
      options: [
        "To execute blind market orders without checking charts.",
        "To set volatility expectations (+GEX mean reversion vs. -GEX expansion) and macro directional bias before filtering specific price zones.",
        "To replace stop losses with mental stops.",
        "To calculate MT5 swap rates."
      ],
      correct: 1,
      explanation: "Regime awareness ensures you deploy mean-reversion fades in +GEX pinning markets and momentum continuation models in -GEX expansion markets."
    },
    {
      question: "You spot a 15M Bearish FVG overlapping Prior Day VAH and a Volume Profile LVN during NY AM Killzone. What must Layers 3 and 4 confirm before entering?",
      options: [
        "That the RSI indicator is above 95.",
        "Resting Heatmap Ask liquidity stacking (not pulling) plus Footprint/Delta absorption or Stacked Sell Imbalances confirming real seller defense.",
        "That three social media influencers posted bearish screenshots.",
        "That overnight rollover has just begun."
      ],
      correct: 1,
      explanation: "Layers 3 and 4 prevent catching falling knives or stepping in front of runaway momentum by requiring real-time book intent and executed delta confirmation."
    },
    {
      question: "Even when all 5 layers align on an A+ Order Flow + ICT setup, what risk rule in Layer 5 remains non-negotiable?",
      options: [
        "Risking 25% of account balance since five indicators agree.",
        "Placing a hard structural stop loss beyond the swept liquidity/heatmap wall and capping single-trade equity risk strictly at 1.0%–2.0%.",
        "Moving the stop loss wider if price pushes slightly past the wall.",
        "Adding martingale grid entries every 10 pips."
      ],
      correct: 1,
      explanation: "Order flow increases setup selectivity and precision, never certainty; strict invalidation and 1–2% risk caps remain mandatory on every trade."
    }
  ],
  48: [
    {
      question: "Why do professional Spot Gold (XAUUSD) traders analyze COMEX Gold Futures (GC) for Footprint, Volume Profile, and Heatmap telemetry?",
      options: [
        "Because MetaTrader 5 charges extra fees to display Spot Gold candlesticks.",
        "Because OTC Spot CFDs only report broker tick volume, whereas centralized CME COMEX Gold Futures (GC) publish true executed Bid/Ask volume and Depth of Market order flow.",
        "Because XAUUSD and COMEX GC never correlate during New York hours.",
        "Because COMEX GC trades 24 hours on Saturdays and Sundays."
      ],
      correct: 1,
      explanation: "Centralized futures exchanges aggregate all market participants into a single transparent order book and volume tape, unlike decentralized OTC spot feeds."
    },
    {
      question: "COMEX GC Futures trades at $2,668.50 while Spot XAUUSD quotes at $2,653.50 (+$15.00 EFP basis). If GC shows a stacked Heatmap Bid Wall and VAL at $2,659.00, where is the corresponding XAUUSD level?",
      options: [
        "$2,674.00",
        "$2,644.00",
        "$2,659.00",
        "$2,683.50"
      ],
      correct: 1,
      explanation: "Subtract the +$15.00 futures-to-spot basis from the GC level: $2,659.00 - $15.00 = $2,644.00 on XAUUSD."
    },
    {
      question: "What is the core philosophy uniting the entire 48-lesson Velarion curriculum from fundamentals through Order Flow and GEX?",
      options: [
        "Trading is a fast shortcut where indicators replace risk management.",
        "Trading is a rigorous, probabilistic skill combining structural literacy, real institutional data tools, and strict mathematical capital preservation—not a get-rich-quick scheme.",
        "Never use demo accounts before funding maximum leverage.",
        "Ignore higher-timeframe levels and trade every 1-minute candle."
      ],
      correct: 1,
      explanation: "Consistent market performance is built through disciplined skill development, empirical institutional telemetry, and strict risk governance."
    }
  ]
};

export function getQuizForLesson(lessonNum: number, fallback?: QuizQuestion): QuizQuestion[] {
  if (LESSON_3_QUESTION_QUIZZES[lessonNum]) {
    return LESSON_3_QUESTION_QUIZZES[lessonNum];
  }

  if (fallback) {
    return [fallback];
  }

  const curriculumLesson = getLessonByGlobalNum(lessonNum);
  if (curriculumLesson?.quiz) {
    return [curriculumLesson.quiz];
  }

  return [
    {
      question: `In Lesson ${lessonNum}, what is the primary quantitative principle for managing Spot Gold (XAUUSD) execution?`,
      options: [
        "Executing random entries during high-volatility announcements without stop-losses.",
        "Waiting for institutional market structure confirmation and strictly managing position sizing.",
        "Relying exclusively on delayed retail lagging indicators like moving averages.",
        "Over-leveraging capital to maximize single-day returns."
      ],
      correct: 1,
      explanation: "Disciplined execution on XAUUSD requires institutional structure confirmation and mathematical risk governance."
    }
  ];
}

export const LESSON_TAKEAWAYS: Record<number, { takeaways: string[]; proTip: string }> = {
  1: {
    takeaways: [
      "Spot Gold (XAUUSD) trades 24/5 Over-the-Counter across global interbank hubs: Tokyo, London, and New York.",
      "1 Troy Ounce of Gold = $2,650.00 USD. Central banks hold Gold as the ultimate non-fiat sovereign reserve asset.",
      "Peak liquidity occurs during the London and New York session overlap (12:00 - 16:00 UTC), producing 200-350 pip moves.",
      "Avoid holding new entries through the daily 21:00-23:00 UTC rollover window due to spread widening by liquidity providers."
    ],
    proTip: "Always monitor US 10-Year TIPS real yields and the DXY Dollar Index; Gold moves inversely with US real interest rates."
  },
  2: {
    takeaways: [
      "Tier-1 commercial investment banks control over 80% of interbank liquidity, quoting continuous two-way prices.",
      "Retail stop-loss orders are treated by algorithms as resting liquidity pools, not emotional exit points.",
      "Equal Highs (EQH) and Equal Lows (EQL) act as liquidity magnets for institutional sweep wicks.",
      "Wait for a Market Structure Shift (MSS) displacement candle before entering on order flow reversals."
    ],
    proTip: "Never place limit orders directly in front of obvious swing highs; wait for the institutional sweep wick to complete before executing."
  },
  3: {
    takeaways: [
      "In XAUUSD, Gold is the Base Commodity and USD is the Quote Currency (1 Troy Ounce priced in US Dollars).",
      "1.00 Standard Lot controls 100 Troy Ounces ($265,000 notional value at $2,650/oz).",
      "0.01 Micro Lot controls 1 Troy Ounce; every $0.10 price movement equals 1 pip ($0.10).",
      "A 100-pip move on 0.01 lot is $10.00; on 0.10 lot it is $100.00; on 1.00 standard lot it is $1,000.00."
    ],
    proTip: "Calculate exact pip risk in dollars prior to execution: Risk = (Stop Distance in Pips) * (Lot Size * $1.00)."
  },
  4: {
    takeaways: [
      "Buy orders execute at the Ask (offer); sell orders execute at the Bid. The difference is the broker transaction spread.",
      "Raw ECN spreads on JustMarkets average 2.0 to 2.8 pips ($0.20 - $0.28) on XAUUSD during active sessions.",
      "Position size must be calibrated strictly so that your stop-loss equals exactly 1.0% to 2.0% of account equity.",
      "Never increase lot size during a losing streak; geometric compounding happens on winning streaks."
    ],
    proTip: "Use our 200-Pip Growth Calculator to verify your exact lot sizing for your specific account equity."
  },
  5: {
    takeaways: [
      "Leverage of 1:500 reduces margin requirement to $5.30 per 0.01 lot on Gold ($2,650 notional value).",
      "High leverage increases available purchasing power but does NOT alter the Dollar value of each pip.",
      "Over-leveraging creates catastrophic drawdown ruin from normal intraday 20-pip market noise.",
      "Maintain a strict minimum 1:3 Risk-to-Reward ratio to ensure profitability even with a 40% win rate."
    ],
    proTip: "Target +60 pips with a -20 pip stop loss (1:3 R:R). 10 consecutive disciplined wins expand capital exponentially."
  },
  8: {
    takeaways: [
      "Dealing-desk (B-Book) brokers internalize client trades; agency ECN/STP brokers route flow directly to liquidity providers.",
      "Always verify legal entity names and license numbers directly on official Tier-1 regulator registries (FCA, ASIC, CySEC, FSCA, CMA).",
      "Segregated client accounts and negative balance protection shield deposits from broker operational failure or market gaps.",
      "Never judge broker trustworthiness by deposit bonuses or ultra-high leverage marketing."
    ],
    proTip: "Audit a broker's raw spread, round-turn commission, and withdrawal SLA on a small test amount before scaling capital."
  },
  9: {
    takeaways: [
      "True trade friction equals Bid-Ask Spread + Round-Turn Commission + Overnight Swap Financing.",
      "Holding leveraged FX or Spot Gold across Wednesday 21:00–22:00 UTC incurs triple overnight swap for T+2 weekend settlement.",
      "Daily rollover (21:00–22:00 UTC) suffers thin interbank liquidity and sharp temporary spread widening.",
      "Compute all-in friction as a percentage of your stop distance before executing tight intraday setups."
    ],
    proTip: "Avoid opening fresh intraday trades within 30 minutes of the 21:00 UTC rollover window when spreads widen dramatically."
  },
  17: {
    takeaways: [
      "Objective trendlines connect structural swing points that actually produced confirmed Breaks of Structure.",
      "Parallel channels frame trend symmetry and highlight momentum overextension.",
      "Textbook three-touch retail trendlines attract dense clusters of stop-loss orders (Sell-Side / Buy-Side Liquidity).",
      "Wait for post-sweep structural confirmation rather than placing blind limit entries directly on diagonal lines."
    ],
    proTip: "When price compresses tighter against an ascending trendline with shallower highs, anticipate a stop sweep rather than a clean bounce."
  },
  18: {
    takeaways: [
      "Top-down alignment connects Macro Bias (Daily/4H) -> Session Liquidity & Zones (1H/15M) -> Execution Trigger (5M/1M).",
      "Never short a 5M pullback straight into an unmitigated 4H bullish Fair Value Gap.",
      "Market orders guarantee fill speed at the risk of slippage; limit orders enforce price control at the risk of missed fills.",
      "Lower timeframes compress stop-loss distance while preserving higher-timeframe Risk-to-Reward symmetry."
    ],
    proTip: "Never drop below the 15M chart until your Daily/4H draw on liquidity and session Killzone are clearly mapped."
  },
  32: {
    takeaways: [
      "Model 01 (Trend Pullback) buys Discount (<50%) retracements in confirmed trends aligned with FVGs/OBs and 5M BOS.",
      "Model 02 (Session Breakout) targets kinetic expansions out of tight Asian consolidation during London/NY opens.",
      "Beware Model 02's primary failure mode: deceptive Judas Swing stop runs that snap back inside the Asian box.",
      "Every documented model states explicit invalidation rules and market regimes where it must stay benched."
    ],
    proTip: "If the Asian session range on XAUUSD already exceeded $25 before London Open, skip Model 02 breakouts and wait for Model 01/03."
  },
  39: {
    takeaways: [
      "Loss aversion pushes traders to grab tiny wins early while widening stops on losing positions.",
      "Recency bias and revenge trading (tilt) cause destructive oversizing right after two consecutive losses.",
      "A mandatory 7-Point Pre-Trade Checklist blocks impulsive clicks when session, structure, news, or risk criteria fail.",
      "Enforce an automatic session cooldown lockout after hitting your daily drawdown cap."
    ],
    proTip: "If you catch yourself feeling urgent to 'make back' today's loss, shut the terminal immediately—preserving 98% of equity is an elite win."
  },
  40: {
    takeaways: [
      "Evaluate trades on a 50-trade sample minimum rather than judging any strategy on 1–3 outcomes.",
      "The Bad Process / Good Outcome quadrant is the deadliest trap—never let lucky wins justify broken risk rules.",
      "Log every trade in R-multiples alongside MAE (adverse excursion) and MFE (favorable excursion).",
      "Isolating and eliminating impulsive non-compliant trades often lifts net system expectancy more than tweaking entry rules."
    ],
    proTip: "Tag every journal entry as either 'Compliant Process' or 'Execution Error' so variance never distorts your self-audit."
  },
  41: {
    takeaways: [
      "Static ICT Fair Value Gaps and Order Blocks identify historical location—not live institutional intent.",
      "Markets move through interaction between Passive Liquidity (resting limit orders) and Aggressive Order Flow (market orders).",
      "Trading is an institutional skill built on objective auction data, never a get-rich-quick influencer shortcut.",
      "Treat every FVG or OB as a conditional Zone of Interest requiring Order Flow confirmation."
    ],
    proTip: "Never place a blind limit order on a standalone FVG when aggressive delta is accelerating into it with zero resting absorption."
  },
  42: {
    takeaways: [
      "Volume Profile plots traded volume across price rather than time, exposing institutional value vs. rejection zones.",
      "Point of Control (POC) marks peak consensus fair value; Naked POCs (nPOCs) act as strong session magnets.",
      "The Value Area (VAH to VAL) captures roughly 70% of session volume; High Volume Nodes foster chop while Low Volume Nodes repel or accelerate price.",
      "Combining an ICT FVG with an LVN or Prior Day VAH/VAL aligns structural imbalance with Auction Market Theory."
    ],
    proTip: "Target Naked POCs as logical Take-Profit magnets and avoid breakout chasing directly into dense High Volume Nodes."
  },
  43: {
    takeaways: [
      "Liquidity Heatmaps display resting limit orders on the Depth of Market (DOM) across price and time.",
      "Bright Bid/Ask liquidity bands act as gravitational magnets because institutions need counterparty size to fill orders.",
      "Liquidity Stacking (orders adding as price approaches) signals real defense; Liquidity Pulling (orders vanishing before touch) warns of breakout continuation.",
      "Combine Heatmap stacking at Equal Highs/Lows with execution tape confirmation before fading sweeps."
    ],
    proTip: "If a massive Heatmap Ask wall vanishes two ticks before price arrives, cancel your limit short immediately—the barrier just disappeared."
  },
  44: {
    takeaways: [
      "Volume Delta equals Aggressive Market Buys (at Ask) minus Aggressive Market Sells (at Bid).",
      "Cumulative Volume Delta (CVD) tracks session-wide execution aggression; Delta Divergence exposes hidden absorption at swing extremes.",
      "Big Trades institutional prints inside a rejection wick pinpoint trapped late breakout traders.",
      "True breakouts show price and CVD expanding together; reversals show heavy Big Trades delta failing to displace price."
    ],
    proTip: "Watch for massive green Big Trades prints at a sweep high accompanied by a stalling candle close and plummeting CVD."
  },
  45: {
    takeaways: [
      "Footprint charts x-ray inside every candle, printing Bid volume (left) vs. Ask volume (right) at every tick.",
      "Diagonal Imbalances compare Ask(P) vs. Bid(P - 1 tick) at 300%+ ratios; 3+ consecutive levels create Stacked Imbalances.",
      "Stacked Imbalances inside displacement legs reinforce Fair Value Gaps as high-probability retest zones.",
      "Finished Auctions (zero print on one extreme side) confirm sweep exhaustion, whereas Unfinished Auctions act as revisit magnets."
    ],
    proTip: "Look for a Finished Auction at the sweep extreme plus a 3+ level Stacked Imbalance on the displacement candle back inside structure."
  },
  46: {
    takeaways: [
      "Net Gamma Exposure (GEX) tracks options market-maker delta hedging flows across strike prices.",
      "In Positive Gamma (+GEX, above Gamma Flip), dealers sell rallies and buy dips—suppressing volatility and pinning Call/Put Walls.",
      "In Negative Gamma (-GEX, below Gamma Flip), dealers sell into drops and buy into rallies—amplifying trend moves and liquidity sweeps.",
      "Mapping SPX and COMEX Gold (GC/GLD) Gamma Flips and Call/Put Walls aligns strategy selection with the real volatility regime."
    ],
    proTip: "Stop forcing wide breakout targets inside +GEX pinning regimes near a Call Wall; reserve trend-expansion targets for -GEX sessions."
  },
  47: {
    takeaways: [
      "The 5-Layer Confluence Stack unifies Regime (GEX/Macro), Location (ICT + Volume Profile), Intent (Heatmap), Trigger (Footprint/Delta), and Governance (Risk Math).",
      "Requiring alignment across layers filters out random FVG/OB stop-outs before capital is committed.",
      "Structural stop losses sit logically behind swept liquidity and absorbed Heatmap walls.",
      "Even 5-layer A+ setups remain strictly capped at 1.0%–2.0% equity risk per ticket."
    ],
    proTip: "If Layer 1 (GEX), Layer 2 (ICT + VP), Layer 3 (Heatmap), and Layer 4 (Footprint/Delta) do not agree, passing is the highest-alpha decision."
  },
  48: {
    takeaways: [
      "OTC Spot MetaTrader 5 charts provide tick volume only; centralized CME Futures (GC/ES) deliver real Bid/Ask Order Flow and DOM depth.",
      "Compute the EFP Futures Basis (GC Price minus XAUUSD Price) before each session to map GC POC, VAH/VAL, and Heatmap levels onto Spot Gold.",
      "Pair SPX GEX context with US 10Y Real Yields and DXY during your 15-minute Pre-Session Institutional Prep.",
      "Trading excellence comes from disciplined process execution within strict daily loss limits, never shortcut promises."
    ],
    proTip: "Recalculate your GC-to-XAUUSD basis offset at the start of both London and New York opens so Futures order flow levels translate to the exact cent."
  }
};

export function getCheatSheetData(lessonNum: number, title: string) {
  if (LESSON_TAKEAWAYS[lessonNum]) {
    return LESSON_TAKEAWAYS[lessonNum];
  }
  return {
    takeaways: [
      `Master the core market structure principles presented in Lesson ${lessonNum} before trading live capital.`,
      "Wait for institutional confirmation signals rather than chasing impulsive candlestick breakouts.",
      "Strictly preserve capital by capping single-trade risk at 1.0% to 2.0% of account equity.",
      "Execute on JustMarkets MT5 to benefit from raw institutional spreads and non-custodial custody."
    ],
    proTip: `XAUUSD Execution Rule: Ensure full alignment across 15M market structure and 1H directional bias before entering Lesson ${lessonNum} setups.`
  };
}
