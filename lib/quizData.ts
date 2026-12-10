import { QuizQuestion, getLessonByGlobalNum } from '@/lib/curriculum';

export interface PublicQuizQuestion {
  question: string;
  options: string[];
  correct?: number;
  explanation?: string;
}

export function toPublicQuizQuestions(questions: QuizQuestion[]): PublicQuizQuestion[] {
  return questions.map((q) => ({
    question: q.question,
    options: Array.isArray(q.options) ? [...q.options] : [],
  }));
}

export const LESSON_3_QUESTION_QUIZZES: Record<number, QuizQuestion[]> = {
  1: [
    {
      question: "Why does the Spot Gold (XAUUSD) and Forex market operate 24 hours a day during the business week?",
      options: [
        "Trading is centralized on a single London exchange floor that remains open around the clock.",
        "Automated retail trading bots provide continuous liquidity even when commercial banks close.",
        "Major financial hubs open sequentially across global time zones (Sydney, Tokyo, London, New York).",
        "International monetary treaties require sovereign bond desks to quote gold continuously on weekdays."
      ],
      correct: 2,
      explanation: "Spot Gold trades Over-the-Counter (OTC) across global banking centers, ensuring continuous price discovery as sessions roll from Asia to Europe and North America."
    },
    {
      question: "In Spot Gold (XAUUSD), what does a quoted price of 2,650.00 specifically denote?",
      options: [
        "One metric gram of refined physical gold is valued at 2,650.00 US Dollars.",
        "One standard COMEX warehouse bar (400 oz) settles at 2,650.00 US Dollars.",
        "Gold futures have appreciated by 2,650 basis points since the Monday open.",
        "One fine Troy Ounce of Gold costs 2,650.00 US Dollars."
      ],
      correct: 3,
      explanation: "XAUUSD quotes the price of one fine Troy Ounce (31.1035 grams) of Gold denominated in US Dollars."
    },
    {
      question: "Which institutional session window produces the highest liquidity and cleanest directional expansions for XAUUSD?",
      options: [
        "The London and New York session overlap (12:00 - 16:00 UTC).",
        "The low-volatility Asian accumulation range (00:00 - 05:00 UTC).",
        "The Friday post-settlement wind-down window (20:00 - 22:00 UTC).",
        "The daily New York close and Sydney rollover transition (21:00 - 23:00 UTC)."
      ],
      correct: 0,
      explanation: "The London/New York overlap combines the two largest bullion and FX centers globally, driving peak order-flow volume and clean intraday trend expansions."
    }
  ],
  2: [
    {
      question: "What is the primary role of Tier-1 commercial banks in the FX and Spot Gold ecosystem?",
      options: [
        "They act as primary liquidity providers, quoting continuous two-way bid and ask prices.",
        "They establish fixed non-negotiable exchange rates exclusively for retail currency conversion.",
        "They underwrite insurance policies protecting leveraged retail accounts from negative equity stop-outs.",
        "They set sovereign benchmark interest rates independently of national central bank committees."
      ],
      correct: 0,
      explanation: "Tier-1 investment and commercial banks absorb institutional order flow and stream continuous interbank bid/ask pricing."
    },
    {
      question: "Why do traders experience execution slippage during high-impact US macro announcements (e.g., CPI, NFP)?",
      options: [
        "Retail brokers manually pause order matching to verify margin collateral ratios first.",
        "Liquidity providers pull resting limit orders, creating temporary order-book vacuums.",
        "Global electronic matching engines automatically disconnect from CME futures during press speeches.",
        "Spot Gold pauses continuous quotation for 15 minutes whenever CPI deviates from consensus."
      ],
      correct: 1,
      explanation: "During major macro volatility, market makers withdraw tight passive quotes to control inventory risk, forcing market orders to fill at the next available price."
    },
    {
      question: "How do institutional participants utilize dense retail stop-loss clusters resting above obvious resistance?",
      options: [
        "Institutional desks disregard retail stop clusters because ticket sizes are never aggregated.",
        "Algorithms convert resting retail buy-stops directly into physical COMEX vault warehouse receipts.",
        "Execution desks file clearing notifications before routing orders across obvious swing highs.",
        "Triggering buy-stops supplies counterparty liquidity to fill large institutional short orders."
      ],
      correct: 3,
      explanation: "Large institutions require substantial opposing volume to enter without severe slippage; sweeping retail buy-stops supplies passive fill capacity."
    }
  ],
  3: [
    {
      question: "In the quotation XAUUSD = 2,650.00, which asset is the Base and which is the Quote currency?",
      options: [
        "USD is the Base Currency and XAU serves as the Quote benchmark.",
        "Both XAU and USD alternate as base units depending on NY or London settlement.",
        "XAU is the Base Commodity and USD is the Quote Currency.",
        "XAU designates the leverage multiplier and USD specifies the swap rate."
      ],
      correct: 2,
      explanation: "In every pair, the first symbol is the Base asset (1 Troy Ounce of Gold) and the second is the Quote currency (USD per ounce)."
    },
    {
      question: "On a standard MT5 CFD account, how many Troy Ounces of Gold are controlled by 1.00 Standard Lot of XAUUSD?",
      options: [
        "100 Troy Ounces.",
        "10 Troy Ounces.",
        "1,000 Troy Ounces.",
        "1 Troy Ounce."
      ],
      correct: 0,
      explanation: "One standard lot (1.00) of XAUUSD controls 100 Troy Ounces; a 0.10 mini lot is 10 oz and a 0.01 micro lot is 1 oz."
    },
    {
      question: "If XAUUSD advances from 2,640.00 to 2,641.00, how many standard Gold pips has spot price moved?",
      options: [
        "100 pips.",
        "1 pip.",
        "0.10 pip.",
        "10 pips."
      ],
      correct: 3,
      explanation: "On Spot Gold, a $0.10 move equals 1 pip (10 points), so a $1.00 price advance equals exactly 10 pips."
    }
  ],
  4: [
    {
      question: "When executing an instant market BUY order on XAUUSD, which quoted price fills your entry?",
      options: [
        "The Ask price.",
        "The Bid price.",
        "The midpoint average between Bid and Ask.",
        "The previous H1 candle closing price."
      ],
      correct: 0,
      explanation: "Buy orders fill at the Ask (offer) price and close at the Bid; sell orders fill at the Bid and close at the Ask."
    },
    {
      question: "If you hold a 0.10 lot XAUUSD position across a 50-pip ($5.00) favorable expansion, what is your gross profit?",
      options: [
        "$500.00",
        "$5.00",
        "$50.00",
        "$5,000.00"
      ],
      correct: 2,
      explanation: "For 0.10 lot (10 Troy Ounces), each pip ($0.10 move) equals $1.00, so 50 pips equals $50.00."
    },
    {
      question: "Why is opening 1.00 standard lot on a $200 account mathematically reckless on XAUUSD?",
      options: [
        "MetaTrader 5 restricts standard-lot market orders exclusively to institutional swap desks.",
        "At $10.00 per pip, a routine 20-pip intraday swing loses the entire $200 equity.",
        "Standard-lot contracts on Spot Gold only quote executable depth during London AM fixing.",
        "Clearing commissions on 1.00 lot automatically exceed $200 before the trade even opens."
      ],
      correct: 1,
      explanation: "A 1.00 lot moves at $10.00 per pip ($100 per $1.00 move), meaning normal 20-pip ($2.00) noise completely liquidates a $200 balance."
    }
  ],
  5: [
    {
      question: "What causes the XAUUSD bid-ask spread to widen noticeably during the daily 21:00 - 23:00 UTC rollover?",
      options: [
        "Brokers embed fixed monthly platform hosting fees directly inside the evening bid price.",
        "Commercial settlement desks suspend all FX clearing for two full hours between sessions.",
        "Central banks manually freeze electronic spot bullion quotations until European pre-open.",
        "Interbank quote depth drops sharply, prompting providers to widen spreads against gap risk."
      ],
      correct: 3,
      explanation: "Between New York close and Sydney open, bank market makers thin passive book depth and widen spreads to protect against illiquid gaps."
    },
    {
      question: "With 1:500 leverage, how much required margin holds 0.01 lot (1 oz) of XAUUSD at $2,650.00?",
      options: [
        "$26.50",
        "$5.30",
        "$2,650.00",
        "$53.00"
      ],
      correct: 1,
      explanation: "Notional value = 1 oz * $2,650 = $2,650. Divided by 500 leverage = $5.30 initial required margin."
    },
    {
      question: "Which risk rule is essential for surviving normal intraday XAUUSD volatility over 100+ trades?",
      options: [
        "Allocate 20% of equity to rare high-conviction announcements to compound balances faster.",
        "Keep stop-losses mental rather than hard-coded so routine spread spikes never close trades.",
        "Cap per-trade equity risk at 1.0%-2.0% and target asymmetric payoffs of 1:2 to 1:3+.",
        "Double lot size immediately after each loss to break even on the next favorable swing."
      ],
      correct: 2,
      explanation: "Capping risk at 1-2% insulates equity from inevitable losing streaks while positive asymmetry drives geometric growth."
    }
  ],
  6: [
    {
      question: "On Spot Gold (XAUUSD) with two decimal places, how does a 'point' compare to a 'pip'?",
      options: [
        "1 pip is $0.01 (smallest tick), whereas 10 pips equal one full Dollar ($1.00) point.",
        "Points and pips are identical terms both representing a $1.00 price move in XAUUSD.",
        "1 point represents $1.00 on spot metals while 1 pip represents $10.00 across all CFDs.",
        "1 point is $0.01 (smallest tick), whereas 1 standard pip equals 10 points ($0.10)."
      ],
      correct: 3,
      explanation: "On standard two-decimal MT5 XAUUSD quotes, the second decimal ($0.01) is 1 point (pipette) and the first decimal ($0.10) is 1 pip."
    },
    {
      question: "Why is EURUSD pip size 0.0001 while USDJPY pip size is 0.01?",
      options: [
        "European exchanges mandate four-decimal rounding while Tokyo only permits two decimals.",
        "EURUSD requires 100x higher initial margin than Japanese Yen crosses.",
        "JPY pairs quote only two or three decimals due to the Yen's lower per-unit value.",
        "JPY crosses trade without interbank spread so brokers compress decimal precision."
      ],
      correct: 2,
      explanation: "A pip reflects the standardized ~1/10,000th move of the quote unit; because ~150 JPY equals 1 USD, two decimal places (0.01) mirror 0.0001 on USD/EUR."
    },
    {
      question: "Using Pip Value = Lots * Contract Size * Pip Unit, what is the pip value of 0.10 lot XAUUSD ($0.10 per pip)?",
      options: [
        "$10.00 per pip.",
        "$1.00 per pip.",
        "$0.10 per pip.",
        "$0.01 per pip."
      ],
      correct: 1,
      explanation: "0.10 lot * 100 oz/lot * $0.10 pip unit = $1.00 per pip (or $10.00 per $1.00 move)."
    }
  ],
  7: [
    {
      question: "On a Standard MT5 Gold contract (100 oz per 1.00 lot), how many Troy Ounces does a 0.01 Micro Lot represent?",
      options: [
        "10 Troy Ounces.",
        "0.10 Troy Ounce.",
        "100 Troy Ounces.",
        "1 Troy Ounce."
      ],
      correct: 3,
      explanation: "1.00 Standard Lot = 100 oz; 0.10 Mini Lot = 10 oz; 0.01 Micro Lot = 1 Troy Ounce."
    },
    {
      question: "What is the 'notional value fallacy' in leveraged CFD trading?",
      options: [
        "Assuming standard lots carry zero overnight swap when held across weekend closures.",
        "Confusing small margin deposits with low risk despite controlling large full contract value.",
        "Believing raw ECN commissions decrease proportionally when lot size increases above 1.00.",
        "Treating Cent account units as physically redeemable for 100-oz bullion bars at settlement."
      ],
      correct: 1,
      explanation: "Paying $5 margin does not eliminate $2,650 of underlying exposure; gains and losses scale with full notional contract size, not margin posted."
    },
    {
      question: "If an account trades on a Cent MT5 tier (where 1.00 Cent lot = 1 oz on Gold instead of 100 oz), what does 0.01 Cent lot control?",
      options: [
        "1.00 Troy Ounce.",
        "0.10 Troy Ounce.",
        "0.01 Troy Ounce.",
        "10.0 Troy Ounces."
      ],
      correct: 2,
      explanation: "Cent accounts divide standard contract sizes by 100, letting ultra-small $10-$50 test balances enforce strict 1-2% risk math."
    }
  ],
  8: [
    {
      question: "What is the primary structural conflict of interest in an opaque B-Book Dealing Desk model?",
      options: [
        "ECN routing venues charge fixed round-turn commissions on every limit fill executed.",
        "The broker acts as direct counterparty, so unhedged client losses become desk revenue.",
        "Tier-1 commercial banks forbid stop-loss modifications inside active New York market hours.",
        "Brokers must lock client equity inside 30-day term deposits before releasing margin."
      ],
      correct: 1,
      explanation: "When a dealing desk internalizes trades without offloading exposure externally, client losses offset desk payouts directly."
    },
    {
      question: "How should a trader authenticate a broker's regulatory claim before funding a live account?",
      options: [
        "Inspect high-resolution regulator logos embedded across the broker's promotional landing pages.",
        "Confirm whether the broker provides a 200% instant deposit credit bonus on signup.",
        "Cross-check the exact legal entity and license ID on the official regulator registry.",
        "Verify that advertised leverage tiers reach at least 1:2000 for offshore micro accounts."
      ],
      correct: 2,
      explanation: "Unregulated entities frequently clone logos; confirming the exact corporate name, domain, and permissions on FCA/ASIC/CySEC/FSCA/CMA registries is essential."
    },
    {
      question: "Why is client fund segregation mandatory under reputable financial supervision?",
      options: [
        "It eliminates triple overnight financing swaps applied across Wednesday bank rollover.",
        "It guarantees zero negative execution slippage during sudden NFP volatility spikes.",
        "It raises retail account leverage ceilings automatically when equity crosses $1,000.",
        "It isolates customer deposits from the broker's own corporate operating liabilities."
      ],
      correct: 3,
      explanation: "Segregated Tier-1 trust accounts ensure client funds cannot be seized by creditors or used for corporate payroll if a broker fails."
    }
  ],
  9: [
    {
      question: "On 0.10 lot XAUUSD with a $0.20 spread and $7/lot round-turn commission held past Wednesday 3x swap (-$18/lot/night), what is total friction?",
      options: [
        "$2.70",
        "$9.90",
        "$8.10",
        "$18.00"
      ],
      correct: 2,
      explanation: "Spread = 10 oz * $0.20 = $2.00; Commission = 0.10 * $7 = $0.70; 3x Swap = 0.10 * $18 * 3 = $5.40; Sum = $8.10."
    },
    {
      question: "Why do brokers charge or credit triple overnight swaps on positions held through Wednesday rollover?",
      options: [
        "T+2 banking settlement folds Saturday and Sunday financing into the Wednesday rollover.",
        "Liquidity exchanges enforce midweek penalty fees on open leveraged retail contracts.",
        "London bullion vaults close physical settlement desks throughout all Thursday hours.",
        "Margin collateral requirements triple temporarily between Wednesday close and Thursday open."
      ],
      correct: 0,
      explanation: "Spot FX and bullion settle on a T+2 banking calendar, requiring weekend financing adjustments to settle on Wednesday rollover."
    },
    {
      question: "Why should traders avoid placing tight stops or fresh intraday entries between 21:00 and 22:00 UTC?",
      options: [
        "MT5 automatically converts pending limit entries into instant market fills at 21:00 UTC.",
        "Illiquid bank transitions widen spreads enough to trigger nearby stops without real price drops.",
        "Global clearing houses freeze all Spot Gold bid quotes for sixty minutes every evening.",
        "Unfilled intraday limit orders cancel automatically whenever rollover ticks begin."
      ],
      correct: 1,
      explanation: "Reduced bank liquidity during daily rollover causes temporary spread flares that can clip tight stops artificially."
    }
  ],
  10: [
    {
      question: "Using Required Margin = (Lots * Contract * Price) / Leverage, what is the Equity formula on an open MT5 account?",
      options: [
        "Equity = Account Balance + Floating Unrealized Profit/Loss (including swaps).",
        "Equity = Account Balance minus Initial Required Margin locked across active tickets.",
        "Equity = Free Margin multiplied by the account's maximum advertised broker leverage.",
        "Equity = Closed Realized Balance divided by the number of pending limit orders."
      ],
      correct: 0,
      explanation: "Equity tracks live net liquidation value by adding floating unrealized P&L to your settled Balance."
    },
    {
      question: "What is the crucial difference between a 100% Margin Call warning and a Broker Stop-Out (e.g., 30%-50%)?",
      options: [
        "Margin Call doubles available leverage automatically while Stop-Out locks free balance for withdrawal.",
        "Margin Call warns that Equity equals Used Margin; Stop-Out forcefully closes losing positions.",
        "Margin Call closes all winning positions first whereas Stop-Out only cancels pending limit orders.",
        "Stop-Out waives overnight swap rates once Free Margin drops below the initial deposit amount."
      ],
      correct: 1,
      explanation: "When Margin Level = (Equity / Used Margin) * 100% falls to 100%, new positions are blocked; hitting the Stop-Out floor triggers forced liquidation."
    },
    {
      question: "If Balance = $1,000, Used Margin = $200, and Floating P&L = -$150, what is your Free Margin?",
      options: [
        "$850",
        "$800",
        "$1,050",
        "$650"
      ],
      correct: 3,
      explanation: "Equity = $1,000 - $150 = $850; Free Margin = Equity - Used Margin = $850 - $200 = $650."
    }
  ],
  11: [
    {
      question: "When anticipating a Discount pullback before rallying, which pending order type fills ONLY if price dips below current Ask?",
      options: [
        "Buy Stop.",
        "Sell Stop.",
        "Buy Limit.",
        "Market Sell."
      ],
      correct: 2,
      explanation: "A Buy Limit rests *below* current market price to enter Long at a cheaper level; Buy Stop sits *above* price for breakout entries."
    },
    {
      question: "You want to short XAUUSD ONLY if support breaks downward *below* 2,640.00 while spot currently trades at 2,645.00. Which order fits?",
      options: [
        "Sell Limit.",
        "Buy Limit.",
        "Buy Stop.",
        "Sell Stop."
      ],
      correct: 3,
      explanation: "Sell Stop sits below current market price to trigger Short momentum breakdowns; Sell Limit rests above market price to sell rallies."
    },
    {
      question: "What is the structural disadvantage of instant Market Orders relative to resting Limit Orders during rapid displacement?",
      options: [
        "Market orders prevent MT5 from attaching an automatic hard stop-loss or take-profit.",
        "Market orders prioritize fill speed and absorb negative slippage when liquidity thins.",
        "Market orders remain restricted exclusively to Demo servers outside London Open hours.",
        "Limit orders cross the bid-ask spread twice and pay double ECN commission fees."
      ],
      correct: 1,
      explanation: "Market orders cross the spread to hit available depth immediately (risking slippage), whereas Limit orders enforce maximum entry price or better."
    }
  ],
  12: [
    {
      question: "In MetaTrader 5 Desktop, which keyboard shortcut opens the New Order execution ticket directly?",
      options: [
        "Ctrl + M",
        "Ctrl + N",
        "Ctrl + T",
        "F9"
      ],
      correct: 3,
      explanation: "F9 launches the MT5 Order Ticket immediately; Ctrl+M opens Market Watch, Ctrl+N Navigator, and Ctrl+T Toolbox."
    },
    {
      question: "Which MT5 panel displays live Bid/Ask spreads, symbol Contract Specifications, and quick Symbol visibility toggles?",
      options: [
        "Navigator (Ctrl + N).",
        "Strategy Tester (Ctrl + R).",
        "Market Watch (Ctrl + M).",
        "Toolbox History Tab (Ctrl + T)."
      ],
      correct: 2,
      explanation: "Market Watch (Ctrl+M) streams live Bid, Ask, and Spread columns and gives right-click access to Contract Specifications."
    },
    {
      question: "Which MT5 shortcut toggles the bottom Toolbox dock showing live open Trade exposure and historical Account History?",
      options: [
        "Ctrl + T",
        "Ctrl + M",
        "F9",
        "Ctrl + N"
      ],
      correct: 0,
      explanation: "Ctrl+T opens/hides the Toolbox window containing Trade (live equity/margin), Exposure, and Account History audit tabs."
    }
  ],
  13: [
    {
      question: "Where should a hard protective Stop-Loss sit structurally rather than picking an arbitrary fixed dollar amount?",
      options: [
        "Beyond genuine structural invalidation (swing extreme/liquidity sweep) with a spread buffer.",
        "Exactly 10 points inside the current candle body so small pullbacks break even quickly.",
        "Outside view on a hidden mental sheet so market makers cannot detect your risk limits.",
        "Directly on top of an obvious Equal Low where clustered retail buy orders rest."
      ],
      correct: 0,
      explanation: "Your stop-loss must prove your thesis is wrong—placed beyond the swept structural level plus spread buffer."
    },
    {
      question: "Why must a disciplined trader NEVER widen an open Stop-Loss when price approaches invalidation?",
      options: [
        "Widening an open stop-loss increases broker commission rates proportionally with distance.",
        "Widening turns a planned 1% controlled risk into catastrophic uncapped drawdown.",
        "MT5 disconnects active charts automatically whenever an open stop is dragged further away.",
        "Widening converts a regulated ECN ticket into an unsegregated overnight loan agreement."
      ],
      correct: 1,
      explanation: "Moving a stop further away invalidates your position-sizing formula and converts small tactical losses into emotional blowups."
    },
    {
      question: "Where should primary Take-Profit targets logically anchor on an asymmetric 1:2 to 1:3+ setup?",
      options: [
        "At exact round-dollar account milestones regardless of opposing structural barriers.",
        "Exactly 1:1 with stop-loss distance so trades close quickly inside mid-range chop.",
        "At opposing higher-timeframe liquidity pools (swing highs/lows or naked POCs).",
        "Two times beyond the monthly Average True Range on every intraday 5M trade."
      ],
      correct: 2,
      explanation: "Anchoring targets at logical opposing Buy-Side or Sell-Side Liquidity ensures the market has a natural reason to deliver your 1:2-1:3+ target."
    }
  ],
  14: [
    {
      question: "What is the main operational purpose of practicing on a realistic MT5 Demo account before deploying live equity?",
      options: [
        "To generate withdrawable profit credits convertible into initial live brokerage margin.",
        "To build execution mechanics and test risk discipline without risking real capital.",
        "To benchmark interbank rollover depth during illiquid Saturday maintenance closures.",
        "To override standard margin-level protections while running 100-lot intraday tests."
      ],
      correct: 1,
      explanation: "Demo practice eliminates costly beginner platform errors (wrong lot digits, reversed order types, missing stops) before real money is exposed."
    },
    {
      question: "When creating a practice Demo account, what starting balance gives the most realistic psychological training?",
      options: [
        "A balance matching the realistic live capital you plan to deposit (e.g., $200-$1,000).",
        "The default $100,000-$1,000,000 virtual preset so standard lots feel comfortable.",
        "Exactly $1.00 to verify whether MT5 supports negative equity balances.",
        "Ten times your annual net income to prepare for future fund management."
      ],
      correct: 0,
      explanation: "Trading a $100,000 demo while planning a $300 live deposit corrupts lot-sizing habits and destroys proportional risk calibration."
    },
    {
      question: "What single non-negotiable habit must accompany every demo execution from trade one?",
      options: [
        "Taking at least twenty 1-minute scalp entries daily regardless of session volatility.",
        "Hiding the Balance column in MT5 Toolbox so drawdowns never appear on screen.",
        "Averaging down every $1.00 drop on Gold until any open position turns positive.",
        "Attaching pre-calculated SL/TP for <=2% risk and logging entry/exit charts in a journal."
      ],
      correct: 3,
      explanation: "Pre-trade SL/TP sizing and post-trade journaling build repeatable institutional habits whether capital is simulated or live."
    }
  ],
  15: [
    {
      question: "What does a candlestick with a tiny body near the top and a long lower wick probing a swing low signify?",
      options: [
        "Sellers dominated every minute seamlessly from open until candle settlement.",
        "Exchange matching engines lost liquidity feeds and printed an unexecuted empty gap.",
        "Bearish market algorithms confirmed an institutional Break of Structure downward.",
        "Price probed lower liquidity before buyers absorbed supply and lifted the close."
      ],
      correct: 3,
      explanation: "A long lower rejection wick with an elevated close reveals liquidity sweep absorption—sellers failed to hold prices low."
    },
    {
      question: "Why do institutional models require a full candle BODY close—rather than a mere wick—to confirm a Break of Structure (BOS)?",
      options: [
        "Wicks are omitted from historical broker OHLC feeds after midnight settlement.",
        "MT5 expert advisors cannot read high/low wick values inside multi-timeframe arrays.",
        "Wicks often represent temporary stop sweeps; bodies show genuine displacement acceptance.",
        "Candle bodies guarantee zero negative slippage on subsequent market retests."
      ],
      correct: 2,
      explanation: "A wick probing past a level and closing back inside signals a rejection sweep (Turtle Soup), whereas a strong body close confirms structural continuation."
    },
    {
      question: "What characterizes an institutional Displacement candle in price action analysis?",
      options: [
        "An expansive directional body closing near its extreme, creating a Fair Value Gap.",
        "Three consecutive tight Doji candles printing equal highs and equal lows in Asia.",
        "A symmetrical shooting-star pinbar with negligible volume during Friday rollover.",
        "Two overlapping inside bars trading strictly within the prior candle's midpoint."
      ],
      correct: 0,
      explanation: "Displacement shows urgent one-sided institutional execution that breaks structure and creates an imbalanced Fair Value Gap."
    }
  ],
  16: [
    {
      question: "In institutional market structure, what causes Support-to-Resistance 'Role Reversal' after a decisive breakdown?",
      options: [
        "Broker servers invert buy and sell order priority once a horizontal ray is breached.",
        "Trapped buyers exit at breakeven on retests while trapped-out sellers offer supply.",
        "Former demand floors mathematically expire 24 hours after initial touch validation.",
        "Algorithms automatically relocate pending retail limits fifty pips higher on breakdowns."
      ],
      correct: 1,
      explanation: "Once demand breaks, trapped longs seek breakeven exits and fresh sellers enter at the underside, flipping old floor into new ceiling."
    },
    {
      question: "Why should horizontal Support and Resistance be mapped as price ZONES rather than razor-thin single-tick lines?",
      options: [
        "MT5 drawing tools widen lines automatically when zooming out from M15 to Daily.",
        "Spread fluctuations shift exact Bid lines every Friday during rollover clearing.",
        "Thin horizontal lines trigger broker compliance locks when paired with pending limits.",
        "Large institutional orders scale across liquidity bands, producing slight over- and undershoots."
      ],
      correct: 3,
      explanation: "Institutions distribute orders across an area; mapping body-to-wick bands accommodates normal sweeps and slight front-runs."
    },
    {
      question: "What typically happens to a static Support level on its fourth or fifth consecutive rapid test?",
      options: [
        "Resting limit demand gets consumed, raising the probability of a sharp downward sweep.",
        "Each additional bounce doubles its structural strength indefinitely against heavy macro selling.",
        "Spreads widen to 50 pips whenever price revisits a round number more than three times.",
        "Sellers abandon the level completely once three H1 shadows touch the same price."
      ],
      correct: 0,
      explanation: "Repeated touches chew through passive buy orders while stacking predictable retail stops just beneath—priming a breakdown sweep."
    }
  ],
  17: [
    {
      question: "What makes a diagonal ascending trendline structurally objective rather than subjectively forced?",
      options: [
        "Connecting any two recent candle wicks that align visually on a zoomed-out chart.",
        "Drawing the steepest possible line through 1-minute shadows during low Asian volume.",
        "Anchoring strictly to Higher Lows that produced confirmed Higher High closes.",
        "Using an unadjusted 200-period Exponential Moving Average as a diagonal proxy."
      ],
      correct: 2,
      explanation: "Objective trendlines connect genuine structural pivots whose swings proved strength by breaking prior structure."
    },
    {
      question: "Why do textbook three-touch ascending trendlines frequently suffer sharp downward sweeps before rallying?",
      options: [
        "Diagonal chart geometry weakens structurally after exactly three candle wicks connect.",
        "Commission tiers double automatically when price tests a trendline four times.",
        "Ascending diagonal channels flip swaps negative once three reactions occur.",
        "Dense retail sell-stops cluster just below the line, forming a tempting liquidity pool."
      ],
      correct: 3,
      explanation: "Obvious multi-touch retail trendlines advertise predictable stop locations, letting institutions sweep them cleanly for long fills."
    },
    {
      question: "What does progressive price compression—shallower new highs and faster retests against a trendline—signal?",
      options: [
        "Diminishing buyer momentum and absorption that raises breakdown risk.",
        "Accelerating bullish institutional accumulation with zero overhead supply barriers.",
        "Automatic volatility expansion that shifts strategy rules to breakout buying.",
        "Guaranteed continuation through higher-timeframe Daily resistance levels."
      ],
      correct: 0,
      explanation: "Compression shows buyers making smaller advances while sellers step in earlier, warning of structural failure."
    }
  ],
  18: [
    {
      question: "In a top-down institutional workflow, how do Daily/4H charts pair with 5M/1M execution charts?",
      options: [
        "Daily/4H set directional bias and liquidity draws; 5M/1M confirm post-sweep triggers.",
        "5M defines the weekly macro narrative while Daily charts fine-tune tight 10-pip stops.",
        "Both timeframes must print simultaneous RSI readings below 20 before risking 1%.",
        "Daily and 4H charts become redundant once the high-volume London Open window begins."
      ],
      correct: 0,
      explanation: "Higher timeframes map *where* price is drawn (Premium/Discount & ERL); lower timeframes refine *when* to enter at tight stops."
    },
    {
      question: "What is the fundamental execution tradeoff between Market Orders and Limit Orders?",
      options: [
        "Market orders guarantee zero spread slippage while Limit orders suffer variable spread widening.",
        "Limit orders block traders from attaching stop-losses on volatile metals instruments.",
        "Market orders ensure immediate fills (risking slippage); Limit orders lock entry price.",
        "Market orders qualify for zero round-turn brokerage commission during red-folder news."
      ],
      correct: 2,
      explanation: "Market orders consume available book liquidity immediately; Limit orders demand your exact price or better at the cost of non-fill risk."
    },
    {
      question: "Why is selling a 5M pullback straight into an unmitigated 4H Bullish Fair Value Gap poor execution?",
      options: [
        "5-minute bearish candle patterns fail mathematically during New York morning overlap hours.",
        "4-hour Fair Value Gaps lose validity automatically once European markets close.",
        "MetaTrader brokers reject short market orders placed inside 4-hour imbalance zones.",
        "You are shorting straight into higher-timeframe institutional demand poised to rebalance."
      ],
      correct: 3,
      explanation: "Fighting higher-timeframe institutional order flow on micro charts leaves tiny counter-trend targets exposed to sharp reversals."
    }
  ],
  19: [
    {
      question: "Which structural sequence strictly defines a confirmed bullish uptrend?",
      options: [
        "Lower Highs compressed tightly above a flat horizontal retail resistance ceiling.",
        "Three consecutive green 5-minute candles regardless of prior 4-hour swing points.",
        "A price crossing above its 50-period Simple Moving Average during Asian rollover.",
        "Consecutive Higher Highs (HH) paired with Higher Lows (HL) formed by body closes."
      ],
      correct: 3,
      explanation: "Uptrend integrity persists only as long as higher lows hold and pullbacks expand into fresh higher highs."
    },
    {
      question: "How does a Break of Structure (BOS) differ structurally from an opposing Change of Character / Market Structure Shift (CHoCH/MSS)?",
      options: [
        "BOS confirms continuation with the trend; CHoCH/MSS breaks the protected counter swing.",
        "BOS only appears on Daily charts whereas CHoCH only forms on 1-minute execution charts.",
        "BOS requires a candle wick spike while CHoCH requires an RSI overbought divergence.",
        "BOS signals range-bound consolidation while CHoCH always cancels active overnight swaps."
      ],
      correct: 0,
      explanation: "A BOS validates trend continuation; an opposing displacement break of the last protected swing low/high flags an early reversal shift."
    },
    {
      question: "During a sideways Consolidation Range, why do standard trend-continuation breakouts frequently fail?",
      options: [
        "Brokers suspend market execution inside tight boxes until volatility doubles.",
        "Algorithms sweep range boundaries to fill fade orders before returning inside balance.",
        "Sideways consolidations compress all spread costs below zero during daytime hours.",
        "Consolidations guarantee an immediate reversal back to the prior month's opening price."
      ],
      correct: 1,
      explanation: "Ranges engineer liquidity above highs and below lows; blind breakout chasers become fuel for range mean reversion."
    }
  ],
  20: [
    {
      question: "In a clean three-tier Multiple Timeframe Analysis routine, what is the role of the middle horizon (1H / 15M)?",
      options: [
        "To isolate session liquidity pools, Order Blocks, and FVGs aligned with Daily bias.",
        "To override Daily trend bias whenever a single 15-minute pinbar closes counter-trend.",
        "To calculate exact MT5 overnight swap tiers before switching to monthly charts.",
        "To execute market orders blindly without waiting for lower-timeframe confirmation."
      ],
      correct: 0,
      explanation: "1H/15M bridges macro Daily/4H narrative down into intraday session structure and actionable zones."
    },
    {
      question: "What is 'Fractal Alignment' in multi-timeframe institutional trading?",
      options: [
        "Placing identical 50-period moving averages across every available chart tab in MT5.",
        "Higher, intermediate, and execution timeframes confirming the same move out of a POI.",
        "Opening equal lot sizes simultaneously on 1M, 15M, 1H, and Daily broker tickets.",
        "Waiting until all six global stock markets open together on Monday morning."
      ],
      correct: 1,
      explanation: "Market structure repeats across timeframes (fractal); best risk-to-reward arises when M5/M15 MSS aligns with 1H/4H direction."
    },
    {
      question: "What common mistake turns top-down analysis into over-trading noise?",
      options: [
        "Checking the Daily candle open at the start of London session.",
        "Marking Previous Day High and Previous Day Low on a 1H chart.",
        "Staring continuously at 1M charts without framing Higher-Timeframe boundaries first.",
        "Limiting execution strictly to the London or New York Killzones."
      ],
      correct: 2,
      explanation: "Micro 1M noise produces dozens of fake MSS triggers every hour unless anchored to a major 15M/1H/4H Point of Interest."
    }
  ],
  21: [
    {
      question: "Why are Exponential Moving Averages (EMA 20/50/200) classified as lagging indicators?",
      options: [
        "Brokers intentionally delay indicator data feeds by fifteen minutes on standard MT5 feeds.",
        "Moving averages ignore open and high candle values and only sample daily rollover closes.",
        "Their formula averages past closed prices, shifting only after price moved.",
        "EMAs rely on external SEC institutional dark-pool filings published weekly."
      ],
      correct: 2,
      explanation: "Because moving averages smooth historical prices, crossovers always confirm a move *after* much of the initial displacement occurred."
    },
    {
      question: "What is the most practical quantitative use of the Average True Range (ATR) indicator?",
      options: [
        "Predicting exact tick reversals before high-impact central bank announcements.",
        "Measuring current volatility to size realistic stop-losses and target projections.",
        "Displaying hidden limit orders queued on CME Futures Depth of Market.",
        "Replacing position sizing math when trading XAUUSD during Asian hours."
      ],
      correct: 1,
      explanation: "ATR quantifies average candle range (noise), preventing arbitrarily tight stops that normal Gold volatility sweeps immediately."
    },
    {
      question: "Why is 'indicator overload' (stacking 5+ oscillators) counterproductive to trade decisions?",
      options: [
        "Adding over four indicators disables MT5 one-click market execution permanently.",
        "Stacked indicators multiply overnight swap charges across multi-day swing positions.",
        "Regulators prohibit retail traders from loading multiple oscillators on live accounts.",
        "Indicators rehash identical price inputs differently, creating analysis paralysis."
      ],
      correct: 3,
      explanation: "Redundant price derivatives merely lag real order flow and breed hesitation when one oscillator signals Buy while another flashes Overbought."
    }
  ],
  22: [
    {
      question: "Why do Sovereign Central Bank interest-rate differentials drive multi-week FX and Gold capital flows?",
      options: [
        "Commercial banks adjust retail spreads proportionally with central bank benchmark rates.",
        "Interest rate announcements directly freeze physical gold mining output across Nevada.",
        "Higher sovereign interest rates automatically erase government bond debt obligations.",
        "Global capital seeks higher real yields, pulling inflows toward higher-yielding currencies."
      ],
      correct: 3,
      explanation: "Higher US real yields raise the opportunity cost of holding non-yielding Gold, generally pressuring XAUUSD lower over macro cycles."
    },
    {
      question: "Which US economic releases most directly sway Federal Reserve rate expectations and Spot Gold?",
      options: [
        "Inflation (CPI / Core PCE) and Labor Market reports (Non-Farm Payrolls).",
        "Weekly retail gasoline inventory surveys and seasonal housing starts alone.",
        "European luxury automotive export tallies published monthly in Frankfurt.",
        "Quarterly university endowment holdings reports and municipal bond auctions."
      ],
      correct: 0,
      explanation: "Because the Fed operates a dual mandate (price stability + maximum employment), CPI/PCE and NFP drive violent repricing in USD and Gold."
    },
    {
      question: "What happens when CPI Inflation unexpectedly prints *significantly hotter* than Wall Street consensus?",
      options: [
        "The Federal Reserve cuts benchmark overnight interest rates automatically within the hour.",
        "US Dollar Index (DXY) plunges linearly while Treasury yields fall immediately to zero.",
        "Markets price hawkish Fed policy, lifting US real yields/DXY and pressuring XAUUSD.",
        "Central banks suspend FX swap settlement for forty-eight hours across London."
      ],
      correct: 2,
      explanation: "Hotter inflation strengthens expectations of tighter monetary policy ('higher for longer' rates), boosting DXY/yields at Gold's expense."
    }
  ],
  23: [
    {
      question: "Why do Raw ECN spreads often flare 5x-10x wider in the seconds surrounding Red-Folder US NFP or CPI?",
      options: [
        "Brokers intentionally trigger a temporary spreads surcharge to cover SEC audit licenses.",
        "MT5 trading terminals pause quote streaming for three minutes around government announcements.",
        "Liquidity providers pull resting quotes simultaneously to protect against sudden gaps.",
        "Buy-stop orders automatically turn into margin deposits until economic numbers settle."
      ],
      correct: 2,
      explanation: "To avoid getting run over by toxic informed institutional flow at news release, bank market makers empty nearby book levels."
    },
    {
      question: "What execution danger threatens traders who hold tight intraday stop-losses straight through Red-Folder FOMC releases?",
      options: [
        "Take-profit orders turn into trailing stops automatically once FOMC statements print.",
        "Severe negative slippage fills stops dozens of pips worse than the requested price.",
        "Closed trades reverse retroactively if central bank chairs revise projections.",
        "Swap financing doubles permanently on positions opened prior to high-impact calendars."
      ],
      correct: 1,
      explanation: "A stop-loss becomes a market order when triggered; across a 30-pip liquidity gap, your fill price jumps far beyond planned 1% risk."
    },
    {
      question: "What is the disciplined institutional approach to Red-Folder announcements (CPI/NFP/FOMC) for intraday traders?",
      options: [
        "Stand flat during release chaos, let whipsaws clear stops, then trade post-news MSS.",
        "Place simultaneous straddle Buy-Stop and Sell-Stop orders two pips away ten seconds before print.",
        "Remove hard stop-losses temporarily two minutes before NFP so whipsaws cannot clip you.",
        "Triple position size right after the first 1-minute spike candle forms."
      ],
      correct: 0,
      explanation: "Straddles typically get stopped out on both sides by spread flare and whipsaws; waiting 5-15 minutes yields clean structure."
    }
  ],
  24: [
    {
      question: "What typically characterizes the Asian Range (00:00 - 05:00 UTC) ahead of London Open on XAUUSD?",
      options: [
        "Explosive 400-pip unidirectional trend legs completing the entire daily ATR range early.",
        "Low-volume sideways consolidation building equal highs/lows as liquidity targets.",
        "The tightest interbank Volume Footprint depth and peak COMEX futures participation.",
        "Mandatory central bank liquidity freezes blocking all spot bullion orders."
      ],
      correct: 1,
      explanation: "Low overnight bank volume compresses Asian price into tight ranges, storing resting stops above and below for London sweeps."
    },
    {
      question: "In institutional session timing, what is a London Open 'Judas Swing'?",
      options: [
        "An initial false raid of the Asian range that traps breakouts before the true move.",
        "A sustained trend expansion continuing straight through the Asian range without retracement.",
        "A standard afternoon pullback that ends trading volume strictly at 12:00 UTC.",
        "A mechanical chart reset occurring whenever MT5 server clocks switch to daylight time."
      ],
      correct: 0,
      explanation: "London algorithms frequently sweep one side of the Asian range at Open (02:00-05:00 EST) to engineer liquidity for the opposite true trend."
    },
    {
      question: "How do Internal Range Liquidity (IRL) and External Range Liquidity (ERL) interact in market delivery?",
      options: [
        "Internal Range Liquidity applies solely to stock options while ERL tracks spot currency forwards.",
        "Once price touches External Liquidity, the session ends with no further displacement.",
        "Price moves from Internal FVGs toward External swing highs/lows, and sweeps ERL to fill IRL.",
        "IRL denotes weekly broker swap balances whereas ERL tracks monthly bank balance sheets."
      ],
      correct: 2,
      explanation: "Algorithms cycle between rebalancing internal inefficiencies (FVGs) and sweeping external structural liquidity (old highs/lows)."
    }
  ],
  25: [
    {
      question: "Which three objective criteria validate a high-probability institutional Order Block (OB) over any random candle?",
      options: [
        "Liquidity sweep prior to origin, energetic MSS displacement, and FVG creation.",
        "High retail moving average convergence, RSI crossover below 30, and thin Asian wicks.",
        "At least three consecutive matching Doji candles closing inside overnight rollover.",
        "Round-number price alignment paired with low tick volume on a 1-minute chart."
      ],
      correct: 0,
      explanation: "Valid Order Blocks must sweep resting stops and drive structural displacement leaving an imbalance—random down/up candles fail."
    },
    {
      question: "What level inside an Order Block serves as the primary structural invalidation benchmark ('Mean Threshold')?",
      options: [
        "The extreme outer wick tip regardless of how deeply candle bodies close through the zone.",
        "The 200-period moving average projected twenty bars ahead of the displacement leg.",
        "The high of the third candle following an Asian midnight consolidation period.",
        "The 50% midpoint of the OB body; decisive body closes past it invalidate the block."
      ],
      correct: 3,
      explanation: "Institutions defend near the Mean Threshold (50% of the OB body); energetic candle body closes beyond 50% signal supply/demand failure."
    },
    {
      question: "What transforms a failed Order Block that price slices straight through into a 'Breaker Block'?",
      options: [
        "An OB that holds cleanly on four successive touches during quiet Sydney sessions.",
        "An OB that sweeps liquidity, fails to hold, and flips polarity after displacement.",
        "Two identical Fair Value Gaps stacking within the exact same 5-minute candle wick.",
        "Any bullish candle forming directly ahead of an FOMC press conference."
      ],
      correct: 1,
      explanation: "When price runs through an Order Block with displacement, trapped defensive orders turn that broken OB into an opposing Breaker."
    }
  ],
  26: [
    {
      question: "How is a three-candle Fair Value Gap (FVG) objectively identified on a candlestick chart?",
      options: [
        "Any three consecutive candles sharing identical closing prices during quiet New York closes.",
        "Candle 1's wick fails to overlap Candle 3's wick across a strong displaced Candle 2.",
        "A single oversized pinbar whose lower wick exceeds its upper body by 300 percent.",
        "Two adjacent candles opening more than fifty pips apart following a bank holiday."
      ],
      correct: 1,
      explanation: "Between Candle 1 and Candle 3's wicks lies an untraded price vacuum across Candle 2—a BISI (bullish) or SIBI (bearish) imbalance."
    },
    {
      question: "What is 'Consequent Encroachment' (CE) inside a Fair Value Gap, and how is it used?",
      options: [
        "The 50% equilibrium midpoint of the FVG, often acting as precise reaction anchor.",
        "The spread gap added automatically by MetaTrader when crossing midnight server time.",
        "The point where two consecutive Market Structure Shifts cancel each other completely.",
        "The total daily range divided by average round-turn brokerage swap rates."
      ],
      correct: 0,
      explanation: "Strong institutional flow often respects the 50% CE midpoint cleanly; body closes deeply past CE signal potential Inversion."
    },
    {
      question: "Where do Buy-Side Liquidity (BSL) and Sell-Side Liquidity (SSL) pools typically concentrate?",
      options: [
        "BSL gathers inside 50% Fair Value Gaps while SSL sits strictly at weekly market opens.",
        "Both BSL and SSL cluster exclusively inside 5-minute Doji consolidation midpoints.",
        "BSL forms inside positive swap regimes while SSL only appears during negative spreads.",
        "BSL rests above clean swing highs / EQH; SSL rests below swing lows / EQL."
      ],
      correct: 3,
      explanation: "Retail stop-loss placement beneath Equal Lows (SSL) and above Equal Highs (BSL) creates rich counterparty liquidity for sweeps."
    }
  ],
  27: [
    {
      question: "Given Expectancy = (Win% * Avg Win) - (Loss% * Avg Loss), what is the net result of 75% win rate risking 4R to make 1R?",
      options: [
        "Strong positive expectancy (+0.50R per trade) thanks to high win consistency.",
        "Exact breakeven expectancy (0.00R per trade) before spread and swap friction.",
        "Negative expectancy (-0.25R per trade), losing capital over time despite 75% wins.",
        "Exponential equity doubling every forty executions across active sessions."
      ],
      correct: 2,
      explanation: "(0.75 * 1R) - (0.25 * 4R) = 0.75R - 1.00R = -0.25R per trade! High win rate cannot rescue terrible negative asymmetry."
    },
    {
      question: "Using Risk:Reward = 1:3 (Avg Win = +3R, Avg Loss = -1R), what minimum win rate breaks even before costs?",
      options: [
        "25% win rate.",
        "50% win rate.",
        "40% win rate.",
        "60% win rate."
      ],
      correct: 0,
      explanation: "Breakeven Win% = 1 / (1 + R) = 1 / (1 + 3) = 25%. At 35%-45% win rate, 1:3 R:R generates powerful positive expectancy."
    },
    {
      question: "Why does paying $2.50 spread+commission hurt a tight 5-pip stop far more than a 25-pip structural stop?",
      options: [
        "Brokers legally prohibit 5-pip stops on Spot Gold accounts using ECN pricing.",
        "Wider 25-pip stops earn positive interest rebates from interbank liquidity desks.",
        "Tight 5-pip stops double overnight swap multipliers automatically on intraday orders.",
        "Fixed costs consume 50% of a 5-pip risk unit, degrading net realized Reward-to-Risk."
      ],
      correct: 3,
      explanation: "Transaction friction eats a tiny fraction of a structural 25-pip stop, whereas micro stops get skewed heavily by spread drag."
    }
  ],
  28: [
    {
      question: "Which core components make a Written Trading Plan objectively enforceable rather than vague wishes?",
      options: [
        "Broad market predictions paired with inspiring motivational quotes taped near your screen.",
        "Permitted pairs/sessions, explicit checklists, <=1-2% risk math, and daily loss caps.",
        "Dynamic discretionary lot sizing adjusted by gut confidence after morning coffee.",
        "Endless lists of over twenty technical indicators checked flexibly before opening trades."
      ],
      correct: 1,
      explanation: "Actionable trading plans eliminate in-the-moment ambiguity with binary rules for when to enter, how much to risk, and when to stop."
    },
    {
      question: "Why should Trade Journals track performance in 'R-Multiples' rather than raw Dollars alone?",
      options: [
        "R-multiples shield live equity balances from broker withdrawal review audits.",
        "Converting dollars into R automatically eliminates overnight triple-swap drag.",
        "Spreadsheets cannot sum positive and negative currency columns reliably over 50 trades.",
        "R-multiples standardize edge quality independently of growing account balances."
      ],
      correct: 3,
      explanation: "+3R reflects consistent execution skill whether 1R is $10 on a $500 account or $500 on a $25,000 account."
    },
    {
      question: "What minimum post-trade documentation turns losing executions into measurable edge improvements?",
      options: [
        "Logging solely gross account balance every Sunday evening before markets open.",
        "Recording winning trades in green ink while omitting rule-breaking losses from spreadsheets.",
        "Before/after chart screenshots, compliance tag, emotional state, and MAE/MFE notes.",
        "Archiving broker tax statements at the end of every calendar quarter."
      ],
      correct: 2,
      explanation: "Screenshots and compliance tags expose whether losses came from normal statistical variance or repeatable execution mistakes."
    }
  ],
  29: [
    {
      question: "On a $1,000 balance risking 1.5% ($15.00) with a 15-pip structural stop on XAUUSD ($1.00/pip per 0.10 lot), what is exact lot size?",
      options: [
        "0.01 lot.",
        "0.10 lot.",
        "0.15 lot.",
        "1.00 lot."
      ],
      correct: 1,
      explanation: "Lots = Risk Dollars ($15) / (Stop Pips 15 * $10/pip per 1.00 std lot) = $15 / $150 = 0.10 lot (10 oz)."
    },
    {
      question: "Why is using a constant 'fixed 0.10 lot' across every setup structurally dangerous?",
      options: [
        "Brokers widen spreads selectively whenever accounts repeat identical lot sizes consecutively.",
        "MT5 blocks fixed-lot tickets whenever daily Gold ATR fluctuates above $25.",
        "A 40-pip stop risks 4x more equity than a 10-pip stop, scrambling risk parity.",
        "Fixed lot sizing disables Take-Profit modifications once trades open in profit."
      ],
      correct: 2,
      explanation: "Structural stops expand and contract with volatility; keeping lots fixed silently turns volatile setups into 4%-6% drawdown bombs."
    },
    {
      question: "When position-sizing math yields 0.004 lot (below 0.01 minimum lot on a small standard account), what should you do?",
      options: [
        "Skip the setup or trade a Cent tier—never round up into oversized 2x-3x risk.",
        "Round up to 0.01 lot automatically and remove the stop-loss temporarily.",
        "Double account leverage tiers in settings until 0.01 lot costs less margin.",
        "Narrow your stop arbitrarily inside structural noise just to force 0.01 lot to fit."
      ],
      correct: 0,
      explanation: "Both rounding up lot size and pinching stops too tight inside noise guarantee premature stop-outs or disproportionate losses."
    }
  ],
  30: [
    {
      question: "Holding simultaneous Long EURUSD + Long GBPUSD (typical +0.80 correlation) at 1.5% risk each creates what hidden hazard?",
      options: [
        "Positive correlation completely hedges spread costs and eliminates drawdown risk.",
        "Both pairs offset each other's overnight swaps so net carry turns strictly positive.",
        "Combined USD exposure acts nearly like a single 3.0% concentrated bet.",
        "High correlation cuts combined required margin collateral in half automatically."
      ],
      correct: 2,
      explanation: "Strong positive correlation means unexpected USD strength stops out both trades together, doubling planned single-idea heat."
    },
    {
      question: "How does holding Long EURUSD alongside Long USDCHF simultaneously behave risk-wise due to negative correlation?",
      options: [
        "Negative correlation automatically triples combined account growth on USD trends.",
        "Both legs gain simultaneously whenever Federal Reserve yields surge unexpectedly.",
        "Negative correlation doubles initial margin requirements on ECN MetaTrader feeds.",
        "Positions largely offset USD direction while paying two spreads and commissions."
      ],
      correct: 3,
      explanation: "EURUSD and USDCHF typically move inversely; going long both cancels USD directional beta while burning double transaction costs."
    },
    {
      question: "What is 'Portfolio Heat' and why impose an automated daily 2%-3% loss circuit breaker?",
      options: [
        "Maximum server CPU temperature triggered when running multiple MT5 charts.",
        "Total open risk across concurrent trades; a daily cap halts drawdown spirals.",
        "Cumulative broker swap accrued across open weekend gaps on standard lots.",
        "A fixed percentage bonus unlocked once weekly trade counts pass thirty orders."
      ],
      correct: 1,
      explanation: "Capping total open Portfolio Heat (e.g., <=3%) and enforcing a hard daily loss stop protects survival on adverse days."
    }
  ],
  31: [
    {
      question: "Due to drawdown recovery asymmetry, what gain is required on remaining equity to recover from a 50% account loss?",
      options: [
        "+100% return on remaining capital.",
        "+50% return on remaining capital.",
        "+75% return on remaining capital.",
        "+125% return on remaining capital."
      ],
      correct: 0,
      explanation: "From $1,000 down 50% to $500 requires gaining +$500 on $500 -> +100% return (formula: 1 / (1 - L) - 1)."
    },
    {
      question: "If reckless over-sizing inflicts an 80% drawdown ($1,000 -> $200), what percentage gain restores breakeven?",
      options: [
        "+80% return.",
        "+100% return.",
        "+400% return.",
        "+250% return."
      ],
      correct: 2,
      explanation: "Recovering $800 from $200 equals 4x growth (+400%), demonstrating why early drawdown caps preserve compounding."
    },
    {
      question: "On a $100 starter account trading 0.01 lot XAUUSD ($0.10/pip), what pip capture equals the disciplined $20 daily target?",
      options: [
        "20 pips across one 1.00 standard lot scalp.",
        "2,000 pips held across multi-week negative carry.",
        "50 pips risked at 1:1 on an emergency margin call.",
        "200 pips (e.g., structured 1:3 campaigns rather than reckless oversized bets)."
      ],
      correct: 3,
      explanation: "At 0.01 lot ($0.10/pip / $1 per $1 move), 200 pips equals +$20.00—scaling progressively as capital compounds safely."
    }
  ],
  32: [
    {
      question: "In Model 01 (Trend Pullback), where do disciplined traders enter during an established 1H/4H bullish trend?",
      options: [
        "Chasing market buys straight after an extended vertical candle closes at new daily highs.",
        "Buying blindly two standard deviations above the rolling weekly session envelope.",
        "Averaging down every 5 pips against a freshly broken lower low structure.",
        "On Discount (<50%) pullbacks into an FVG/OB confirmed by a 5M BOS."
      ],
      correct: 3,
      explanation: "Model 01 avoids chasing extended momentum by entering high-probability Discount pullbacks aligned with institutional PD arrays."
    },
    {
      question: "What initial session condition sets up Model 02 (Session Breakout) cleanly?",
      options: [
        "A tight Asian consolidation compressing stops ahead of London or NY Open.",
        "An oversized, erratic 600-pip overnight range littered with sudden news gaps.",
        "Thin Friday afternoon rollover conditions spanning 20:00 through 22:00 UTC.",
        "Quiet global bank holidays when European clearing institutions remain shut."
      ],
      correct: 0,
      explanation: "Tight Asian boxes store concentrated resting stops above/below boundaries, fueling crisp directional breakouts at Session Open."
    },
    {
      question: "Which primary failure pattern must traders filter against when executing Model 02 (Session Breakout)?",
      options: [
        "ECN raw transaction spreads narrowing below 1.0 pip on Spot Gold.",
        "Deceptive Judas Swing false breaks that sweep Asian stops before reversing inside.",
        "Trades completing 1:3 R:R targets faster than historical session averages.",
        "Waiting patiently for a decisive 15-minute candle body close beyond range."
      ],
      correct: 1,
      explanation: "Judas Swings intentionally trigger eager breakout stops outside the Asian box before violently reversing into the true trend."
    }
  ],
  33: [
    {
      question: "In the 5-step Turtle Soup Liquidity Sweep model, what confirms step 3 after a Killzone sweep wick probes a HTF high?",
      options: [
        "Immediate blind market selling the instant bid price ticks one cent past Previous Day High.",
        "Waiting passively for the Weekly close three days later before placing any ticket.",
        "Checking whether a 50-period Simple Moving Average crosses a 200-period line.",
        "A decisive opposing 5M/15M Market Structure Shift body close back inside range."
      ],
      correct: 3,
      explanation: "Never guess the top of a sweep wick; wait for opposing displacement breaking the nearest short-term swing low (MSS)."
    },
    {
      question: "Once a bearish Turtle Soup sweep confirms with a 5M/15M MSS, where is the highest-probability entry?",
      options: [
        "Limit short at the Premium Fair Value Gap or OB inside the displacement leg.",
        "Market sell at the extreme bottom of the downward displacement candle regardless of stop width.",
        "Buy limit just above the swept Equal Highs hoping for breakout continuation.",
        "Simultaneous long/short hedges split evenly at midnight rollover."
      ],
      correct: 0,
      explanation: "Entering on the retest of the newly minted displacement FVG/OB locks crisp Risk-to-Reward above the actual sweep extreme."
    },
    {
      question: "When should traders completely STAND DOWN from fading sweeps with Mean Reversion models?",
      options: [
        "During normal London or New York morning Killzones with clear HTF liquidity pools.",
        "Whenever XAUUSD approaches unmitigated Prior Day Highs inside balanced volume.",
        "During explosive one-sided Red-Folder news runs or strong -GEX breakouts.",
        "When Cumulative Volume Delta visibly diverges against price at a clear swing high."
      ],
      correct: 2,
      explanation: "Mean reversion shines in balanced or +GEX ranges; fading powerful macro momentum runs leads to stacked stop-outs."
    }
  ],
  34: [
    {
      question: "According to behavioral finance (Kahneman & Tversky), why do losing traders hold losers far longer than winners?",
      options: [
        "Regulated brokers automatically lock profitable exits until positions mature for sixty minutes.",
        "Loss Aversion makes realized losses hurt roughly twice as much as gains satisfy.",
        "Positive swap rebates incentivize holding deep floating losses across multi-week cycles.",
        "MetaTrader accounts earn higher leverage bonuses solely on active drawdown exposure."
      ],
      correct: 1,
      explanation: "Closing a loser locks in psychological pain, so traders irrationally gamble for breakeven while grabbing winners early out of relief."
    },
    {
      question: "What psychological sequence triggers destructive 'Revenge Trading'?",
      options: [
        "Impatiently upsizing positions straight after a loss to erase drawdown pain fast.",
        "Waiting calmly for the next London Killzone following two rule-compliant stop-outs.",
        "Cutting risk down from 1.5% to 0.75% until live market conditions stabilize.",
        "Reviewing screenshots of past compliant wins before closing the desktop terminal."
      ],
      correct: 0,
      explanation: "Trying to force the market to give back lost money abandons selectivity and rapidly escalates small -2% dips into ruin."
    },
    {
      question: "How does adopting a '100-Trade Probabilistic Mindset' resolve FOMO and outcome anxiety?",
      options: [
        "It guarantees zero losing days across any consecutive hundred setups on XAUUSD.",
        "It calculates automated martingale step multipliers after every third stopped trade.",
        "It shifts focus from single outcomes to flawless execution across a large sample.",
        "It allows traders to drop protective stop-losses when win rates exceed sixty percent."
      ],
      correct: 2,
      explanation: "Any individual trade outcome is near-random; true statistical edge only emerges cleanly across 50-100 disciplined executions."
    }
  ],
  35: [
    {
      question: "Why must historical Strategy Backtesting incorporate at least 100-200+ trades spanning 1-2+ years?",
      options: [
        "Historical broker feeds suppress spread data on windows shorter than twelve calendar months.",
        "To sample trending, ranging, and volatile regimes rather than one lucky month.",
        "Statistical significance requires trading every single asset class simultaneously.",
        "MetaTrader Strategy Tester fails to compute Drawdown percentages below 200 rows."
      ],
      correct: 1,
      explanation: "A model tuned to one bullish quarter often collapses completely when markets rotate into choppy summer consolidation."
    },
    {
      question: "What critical real-world execution drags MUST be deducted during manual or algorithmic backtesting?",
      options: [
        "Hypothetical weekend bank interest bonuses earned on unused demo margin.",
        "Estimated internet latency fees charged per indicator line drawn on TradingView.",
        "Zero-friction mid-price closes assuming instant fills inside rapid news spikes.",
        "Realistic Bid-Ask spread, round-turn commission, overnight swap, and slippage."
      ],
      correct: 3,
      explanation: "Omitting spread, commissions, and slippage makes marginal scalp strategies look profitable on paper before failing live."
    },
    {
      question: "What is 'Overfitting' (Curve-Fitting) when optimizing strategy parameters on historical data?",
      options: [
        "Running strict Out-of-Sample verification across unseen 2025-2026 XAUUSD market months.",
        "Keeping entry rules clean, simple, and anchored to unchanging market liquidity mechanics.",
        "Tuning hyper-specific filters to past noise that degrade live unseen results.",
        "Validating expectancy separately across Asian, London, and New York sessions."
      ],
      correct: 2,
      explanation: "If tightening EMA periods from 21 to 23.4 magically flips losses into wins, you optimized random past noise—use Out-of-Sample checks."
    }
  ],
  36: [
    {
      question: "Within a defined bullish dealing range (0% Swing Low to 100% Swing High), where does institutional Discount pricing sit?",
      options: [
        "Below the 50% Equilibrium midpoint (0% - 50% of the dealing range).",
        "Strictly above the 50% Equilibrium midpoint (50% - 100% Premium band).",
        "Above the 127.2% Fibonacci extension beyond prior monthly highs.",
        "Inside any tiny candle body formed during low-volume Sydney rollover."
      ],
      correct: 0,
      explanation: "Buying below 50% (Discount) and selling above 50% (Premium) ensures favorable pricing inside a structural dealing range."
    },
    {
      question: "What Fibonacci retracement pocket inside Deep Discount/Premium defines the classic Optimal Trade Entry (OTE)?",
      options: [
        "The shallow 10% - 23.6% continuation zone near extended trend tops.",
        "Exact 50.0% linear range centers without overlapping structural zones.",
        "Deep 95% - 100% bounces sitting directly on top of vulnerable double bottoms.",
        "The 62% - 79% retracement zone (especially the 70.5% equilibrium anchor)."
      ],
      correct: 3,
      explanation: "62%-79% retracements sweep late breakout buyers/sellers while aligning nicely with deep Order Blocks and Fair Value Gaps."
    },
    {
      question: "When building a complete ICT structural trade narrative, what connects ERL highs/lows, IRL gaps, and MSS?",
      options: [
        "Entering directly on External Liquidity with zero structural shift confirmation.",
        "Ignoring Premium and Discount bounds whenever 5-minute RSI flashes oversold.",
        "ERL sweeps signal reversal; enter IRL/OB retracements following MSS displacement.",
        "Trading exclusively inside 1-minute Fair Value Gaps formed during bank holidays."
      ],
      correct: 2,
      explanation: "Unifying PD bounds, ERL sweeps, MSS confirmation, and IRL/OB OTE entry creates cohesive multi-layer institutional trade selection."
    }
  ],
  37: [
    {
      question: "Why does XAUUSD regularly print sweeping $25-$60 intraday swings driven inversely by US 10-Year TIPS Real Yields and DXY?",
      options: [
        "Non-yielding Gold climbs when real yields/USD soften and drops as yields surge.",
        "London Vault clearing fees adjust dynamically every hour based on COMEX mining reports.",
        "Spot Gold lacks centralized options markets so retail algorithms create erratic random drifts.",
        "Gold moves strictly identically (1:1 positive correlation) alongside rising US interest rates."
      ],
      correct: 0,
      explanation: "Because physical Gold pays zero coupon, rising inflation-adjusted Treasury yields and a stronger Dollar raise Gold's holding opportunity cost."
    },
    {
      question: "Which daily physical London Bullion benchmark timestamps often spark brief institutional positioning spikes on XAUUSD?",
      options: [
        "Midnight Tokyo server resets occurring strictly on Wednesday evenings.",
        "Sunday 21:00 UTC synthetic CFD quote openings prior to Asian trading.",
        "LBMA London Gold Auctions at 10:30 AM and 3:00 PM London local time.",
        "Monthly agricultural commodity expiration hours on European futures boards."
      ],
      correct: 2,
      explanation: "Twice-daily LBMA benchmark auctions match massive physical institutional bullion flows, often generating crisp intraday liquidity sweeps."
    },
    {
      question: "What is the exact tick/pip convention on a standard two-decimal MT5 XAUUSD feed at 1.00 Standard Lot?",
      options: [
        "1 point ($0.01) = $10.00; 1 pip ($0.10) = $100.00; $1.00 move = $1,000.00.",
        "1 point ($0.01) = $1.00; 1 pip ($0.10) = $10.00; $1.00 move = $100.00.",
        "1 point ($0.01) = $0.10; 1 pip ($0.10) = $1.00; $1.00 move = $10.00.",
        "1 point ($0.01) = $0.01; 1 pip ($0.10) = $0.10; $1.00 move = $1.00."
      ],
      correct: 1,
      explanation: "1.00 lot controls 100 Troy Ounces: 100 oz * $0.01 = $1.00 per point, $10.00 per $0.10 pip, and $100.00 per $1.00 price move."
    }
  ],
  38: [
    {
      question: "In quantitative system auditing, what does a Profit Factor of 1.85 signify, and what benchmark confirms a healthy edge?",
      options: [
        "Win rate stands near 85%; healthy systems always demand Profit Factors above 10.0.",
        "Average trade lasts 1.85 hours; viable Gold models must close everything below 0.50.",
        "Account leverage multiplied by daily drawdowns equals 1.85 across live cycles.",
        "Gross Profit / Gross Loss = 1.85; durable systems generally exceed 1.50."
      ],
      correct: 3,
      explanation: "Profit Factor = Gross Winning Dollars / Gross Losing Dollars. Exceeding 1.50 across 100+ trades confirms meaningful edge over friction."
    },
    {
      question: "Why does the Sortino Ratio often provide clearer risk evaluation than the standard Sharpe Ratio for asymmetric trend systems?",
      options: [
        "Sortino omits brokerage commissions and negative swap financing from return streams.",
        "Sortino penalizes only harmful downside variance rather than large upside wins.",
        "Sharpe Ratio strictly fails to compute unless win percentages remain above eighty percent.",
        "Sortino ignores Drawdown depths completely and multiplies raw equity gains by leverage."
      ],
      correct: 1,
      explanation: "Classic Sharpe treats huge +5R winning spikes identically to losses as 'volatility'; Sortino isolates painful downside variance accurately."
    },
    {
      question: "What operational discipline enforces the 'Daily Invariant' closing principle in institutional governance?",
      options: [
        "Halting cleanly on daily targets or loss caps so Closing Equity ratchets up.",
        "Leaving risky open market trades unhedged past rollover until floating drawdowns disappear.",
        "Doubling lot sizes at 20:00 UTC if daily profit lags behind arbitrary monthly revenue targets.",
        "Running continuous overlapping Martingale grids to guarantee zero realized losing days."
      ],
      correct: 0,
      explanation: "Combining strict <8% max drawdown governance with hard daily stop limits protects compounded equity curves from behavioral tail risk."
    }
  ],
  39: [
    {
      question: "Which cognitive bias makes traders grab small wins prematurely while widening stop-losses on losing trades?",
      options: [
        "Survivorship Bias",
        "Loss Aversion",
        "Hindsight Bias",
        "Confirmation Bias"
      ],
      correct: 1,
      explanation: "Loss aversion makes realized losses feel roughly twice as painful as equivalent gains, prompting traders to lock small wins prematurely while hoping losers recover."
    },
    {
      question: "After two consecutive compliant 1.0% stop-outs in London Open, what is the disciplined protocol?",
      options: [
        "Increase risk to 4.0% on the next 1-minute breakout to recover the 2.0% drawdown fast.",
        "Remove hard stops on trade three so routine pullbacks cannot clip your entry.",
        "Trigger a mandatory cooldown lockout, preserving 98.0% equity from tilt.",
        "Switch to exotic cross pairs immediately mid-session to force quick wins."
      ],
      correct: 2,
      explanation: "Mandatory cooldowns after consecutive losses halt emotional tilt before a small -2% drawdown turns into account ruin."
    },
    {
      question: "What is the core objective of a mandatory 7-Point Pre-Trade Execution Checklist?",
      options: [
        "To enforce objective session, structure, news, and <=1-2% sizing verification.",
        "To guarantee 100% win rate on every trade taken across live sessions.",
        "To eliminate the need for post-trade journaling and 50-trade MAE audits.",
        "To permit discretionary lot doubling whenever confidence feels elevated."
      ],
      correct: 0,
      explanation: "Pre-trade checklists slow down impulsive reactions and force objective verification of structure, risk boundaries, and emotional composure."
    }
  ],
  40: [
    {
      question: "Why is 'Bad Process / Good Outcome' the most dangerous quadrant in a 2x2 post-trade journal audit?",
      options: [
        "It triggers an immediate automatic margin call on regulated brokerage feeds.",
        "Winning outcomes on any trade mathematically lower portfolio Profit Factor.",
        "Brokers retroactively claw back profits earned during rule-breaking trades.",
        "Profiting after breaking risk rules reinforces destructive habits toward ruin."
      ],
      correct: 3,
      explanation: "Randomly profiting from reckless execution creates dangerous overconfidence and trains the brain to repeat catastrophic risk violations."
    },
    {
      question: "Over 40 compliant trades (risking 1R = $25), a system logs 16 wins averaging +2.8R and 24 losses averaging -1.0R. What is Expectancy?",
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
      question: "How do Maximum Adverse Excursion (MAE) and Maximum Favorable Excursion (MFE) sharpen system rules?",
      options: [
        "MAE evaluates stop slack on winners while MFE tracks left-behind open profit.",
        "They forecast upcoming high-impact inflation prints with mathematical precision.",
        "They raise available account leverage automatically after fifty profitable tickets.",
        "They allow retroactive stop-loss adjustment on historical broker records."
      ],
      correct: 0,
      explanation: "Reviewing MAE/MFE across 50+ compliant trades exposes structural stop inefficiencies and optimal take-profit placement without curve-fitting."
    }
  ],
  41: [
    {
      question: "Why do traders relying solely on static FVGs and Order Blocks suffer stop-outs without Order Flow confirmation?",
      options: [
        "Static boxes show past price history, not live limit stacking or absorption.",
        "Fair Value Gaps function strictly on monthly sovereign equity futures.",
        "MetaTrader 5 deletes unmitigated Order Block drawings every four hours.",
        "Institutional Order Blocks reverse polarity automatically at DXY midnight open."
      ],
      correct: 0,
      explanation: "Historical boxes mark potential locations of interest, whereas live Order Flow reveals real-time passive liquidity stacking and aggressive buyer/seller defense."
    },
    {
      question: "In Auction Market Theory, how do Passive Liquidity and Aggressive Order Flow interact?",
      options: [
        "Passive liquidity uses market sweeps while aggressive flow rests deep limits.",
        "Passive liquidity runs strictly on weekends while aggressive flow runs in Asia.",
        "Both phrases classify differing tiers of overnight T+2 swap financing.",
        "Passive resting limits absorb flow on DOM; aggressive market orders move price."
      ],
      correct: 3,
      explanation: "Limit orders rest passively on the order book providing liquidity; market orders consume that liquidity aggressively and displace price."
    },
    {
      question: "How should an ICT Fair Value Gap or Order Block operate within a professional Order Flow workflow?",
      options: [
        "As a blind set-and-forget limit guarantee unaffected by session regimes.",
        "As an outdated retail indicator best replaced by 50-period moving averages.",
        "As a conditional Location POI verified live by Volume Profile, Heatmap, or Delta.",
        "As a cue to double lot exposure whenever interbank spreads widen sharply."
      ],
      correct: 2,
      explanation: "Combining ICT/SMC structural location with real-time Order Flow confirmation turns passive guesses into high-conviction institutional execution."
    }
  ],
  42: [
    {
      question: "What does the Point of Control (POC) represent on a horizontal Volume Profile?",
      options: [
        "The price holding peak traded volume, acting as consensus fair value.",
        "The highest intraday candlestick wick printed during New York trading.",
        "The lowest empty volume gap separating two consecutive trading sessions.",
        "The options strike price where institutional short contracts expire flat."
      ],
      correct: 0,
      explanation: "The POC marks maximum two-sided volume acceptance and frequently acts as a magnetic target or rotation hub."
    },
    {
      question: "Roughly what percentage of total session volume is enclosed between Value Area High (VAH) and Value Area Low (VAL)?",
      options: [
        "25%",
        "50%",
        "98%",
        "70%"
      ],
      correct: 3,
      explanation: "Standard Auction Market Theory defines the Value Area as the price band around the POC capturing approximately 70% (one standard deviation) of session volume."
    },
    {
      question: "Why does a Low Volume Node (LVN) overlapping an ICT Fair Value Gap make an ideal inflection zone?",
      options: [
        "LVNs represent dense balanced chop zones trapping markets sideways for days.",
        "LVNs mark fast rejection vacuums primed for crisp retests or fast continuation.",
        "LVNs waive futures exchange clearing commissions during peak overlap hours.",
        "LVNs eliminate stop-loss invalidation requirements on volatile gold setups."
      ],
      correct: 1,
      explanation: "LVNs highlight levels rejected rapidly during prior imbalance; pairing them with FVGs aligns Auction Market Theory with structural imbalance."
    }
  ],
  43: [
    {
      question: "On a Bookmap-style Liquidity Heatmap, what do bright horizontal bands represent?",
      options: [
        "Completed historical futures trades carried over from the prior month.",
        "Heavy concentrations of resting limit orders sitting on the DOM queue.",
        "Aggregated retail moving-average crossovers plotted onto real-time charts.",
        "Automatic broker stop-out threshold lines protecting retail equity margins."
      ],
      correct: 1,
      explanation: "Heatmaps plot pending limit order depth across price and time, revealing where major passive liquidity shelves rest."
    },
    {
      question: "Price rallies within 2 ticks of a bright 600-contract Ask wall above PDH, then the wall suddenly drops to 30 contracts. What happened?",
      options: [
        "Genuine passive institutional absorption began—short market immediately.",
        "Positive Net Gamma pinning pulled futures cleanly below Value Area Low.",
        "CME matching engines initiated an automatic fifteen-minute auction halt.",
        "Liquidity Pulling removed resistance, warning against fading the breakout."
      ],
      correct: 3,
      explanation: "Pulling occurs when resting limit orders are cancelled right before contact, leaving no real wall to absorb aggressive buying."
    },
    {
      question: "How do institutional algorithms treat genuine stacked Heatmap bands resting just beyond Equal Highs (EQH)?",
      options: [
        "They draw price into the band so resting stops and offers absorb large sells.",
        "They pause algorithmic routing completely during New York Open Killzones.",
        "They split minimum futures tick increments in half across order queues.",
        "They liquidate all open institutional positions prior to NY AM settlement."
      ],
      correct: 0,
      explanation: "Large passive walls attract price as liquidity magnets and, when stacked rather than pulled, absorb aggressive market sweeps."
    }
  ],
  44: [
    {
      question: "How is Volume Delta mathematically defined for a candlestick bar?",
      options: [
        "Candle Closing Price minus Candle Opening Price divided by daily ATR.",
        "Total cancelled limit orders divided by total intraday tick volume.",
        "Aggressive Ask buys minus aggressive Bid sells across that bar.",
        "Take-Profit target distance divided by protective Stop-Loss distance."
      ],
      correct: 2,
      explanation: "Volume Delta measures net aggressive execution urgency: market buys hitting the Ask minus market sells hitting the Bid."
    },
    {
      question: "Price makes a slight higher high above EQH while CVD prints a lower high and large positive trades stall. What happened?",
      options: [
        "Passive institutional sell absorption (Bearish Delta Divergence) trapped buyers.",
        "Clean bullish continuation with zero overhead institutional supply left.",
        "Negative Gamma trend acceleration pulling COMEX Gold vertically higher.",
        "Routine daily settlement rollover widening spot spreads smoothly."
      ],
      correct: 0,
      explanation: "When heavy aggressive buying fails to push price up and CVD diverges lower, passive limit sellers are absorbing buyers."
    },
    {
      question: "What does a 'Big Trades' institutional print at the extreme tip of a sweep wick signify when price closes back inside range?",
      options: [
        "Minimal institutional volume participated anywhere inside that candle.",
        "Urgent market buyers/sellers got trapped underwater at the worst extreme.",
        "All pending stop-loss orders paused across MT5 trading servers briefly.",
        "COMEX Gold entered a mandatory weekend Unfinished Auction lower."
      ],
      correct: 1,
      explanation: "Large aggressive prints trapped at the extreme tip of a rejection wick reveal urgent breakout or stop-triggered traders caught on the wrong side."
    }
  ],
  45: [
    {
      question: "In a Bid x Ask Footprint chart, how are Diagonal Imbalances evaluated?",
      options: [
        "Comparing Bid(P) horizontally against Bid(P) on the previous trading day.",
        "Subtracting the 50% Mean Threshold from current candle Open price.",
        "Comparing Ask(P) diagonally vs Bid(P - 1 tick) for >= 300% ratio.",
        "Dividing cumulative session VWAP by total hourly candlestick tick volume."
      ],
      correct: 2,
      explanation: "Because Ask trades sit one tick above Bid trades in the order book, Footprint imbalance logic compares Ask(P) diagonally with Bid(P - 1)."
    },
    {
      question: "What does a Stacked Sell Imbalance (3+ consecutive diagonal levels) inside a bearish displacement candle create?",
      options: [
        "An automatic margin call liquidation trigger across long positions.",
        "An objective supply defense zone often overlapping an FVG on retests.",
        "Proof that passive limit buyers dominate aggressive market executions.",
        "An Unfinished Auction guaranteeing an immediate rally above highs."
      ],
      correct: 1,
      explanation: "Stacked imbalances reveal sustained multi-tick institutional aggression; returning price often meets fresh limit defense at those levels."
    },
    {
      question: "On a Footprint candle extreme, how does a Finished Auction (0 x 40) differ from an Unfinished Auction (145 x 190)?",
      options: [
        "Finished prints zero on one side showing exhaustion; Unfinished invites revisits.",
        "Finished auctions form only on Weekly bars; Unfinished prints only on weekends.",
        "Unfinished Auctions guarantee price never revisits that intraday swing.",
        "Both Footprint signatures reflect identical positive delta absorption."
      ],
      correct: 0,
      explanation: "Zero opposite prints at a candle extreme indicate auction exhaustion, whereas non-zero two-sided volume signals incomplete price discovery."
    }
  ],
  46: [
    {
      question: "Why does a Positive Net Gamma Exposure (+GEX) regime suppress intraday volatility and promote mean reversion?",
      options: [
        "Because options dealers remain short gamma and chase every vertical breakout.",
        "Because +GEX bans institutional market execution during New York Open.",
        "Because Call Walls require central banks to freeze Treasury interest yields.",
        "Long-gamma dealers sell rallies and buy dips, pinning high-GEX strikes."
      ],
      correct: 3,
      explanation: "Counter-trend delta hedging by long-gamma dealers absorbs momentum on both sides, stabilizing price around high-GEX strikes."
    },
    {
      question: "What happens when a market breaks decisively below its Gamma Flip into Negative Gamma (-GEX)?",
      options: [
        "Intraday price locks tightly inside a quiet one-point sideways range.",
        "Overnight financing swaps convert immediately into positive carry yields.",
        "Dealers sell into drops and buy rallies, magnifying volatility and sweeps.",
        "All higher-timeframe Fair Value Gaps stop triggering pullback reactions."
      ],
      correct: 2,
      explanation: "In negative gamma, dealer hedging flows run *with* momentum rather than against it, fueling sharper range expansion."
    },
    {
      question: "How should playbook selection adapt when SPX/GC trades directly under a massive +GEX Call Wall?",
      options: [
        "Aggressively chase vertical breakouts directly underneath heavy Call resistance.",
        "Favor fade/mean-reversion confirmation when Heatmap Ask stacking and Delta align.",
        "Double leverage and cancel protective stops until price clears the option strike.",
        "Switch strictly to 1-minute diagonal trendlines ignoring dealer gamma flow."
      ],
      correct: 1,
      explanation: "Heavy positive call gamma near a Call Wall creates strong dealer selling resistance as price approaches, favoring disciplined fades over blind breakout chasing."
    }
  ],
  47: [
    {
      question: "In the 5-Layer Institutional Confluence Stack, what is the role of Layer 1 (GEX + Macro Regime)?",
      options: [
        "Trigger automatic market entries without checking intraday price charts.",
        "Replace protective hard stop-losses with flexible mental exit rules.",
        "Set expected volatility regime (+GEX pin vs -GEX expansion) and macro bias.",
        "Compute overnight triple-swap carrying expenses across spot commodities."
      ],
      correct: 2,
      explanation: "Regime awareness ensures you deploy mean-reversion fades in +GEX pinning markets and momentum continuation models in -GEX expansion markets."
    },
    {
      question: "A 15M Bearish FVG overlaps Prior Day VAH and a Volume Profile LVN during NY AM Killzone. What must Layers 3 & 4 confirm?",
      options: [
        "That the 14-period RSI indicator trades strictly above 95 on every timeframe.",
        "Heatmap Ask stacking plus Footprint/Delta absorption or Stacked Sell Imbalances.",
        "That three popular financial commentators posted matching bearish ideas.",
        "That daily overnight rollover spreads recently flared past ten pips."
      ],
      correct: 1,
      explanation: "Layers 3 and 4 prevent catching falling knives or stepping in front of runaway momentum by requiring real-time book intent and executed delta confirmation."
    },
    {
      question: "Even when all 5 layers align on an A+ Order Flow + ICT setup, what risk rule in Layer 5 remains non-negotiable?",
      options: [
        "Risking 25% of total account equity since five telemetry layers confirmed.",
        "Widening your protective stop loss slightly if price probes past the Heatmap wall.",
        "Layering automated martingale grid orders every ten pips against drawdown.",
        "Hard stop past the swept wall sized strictly at 1.0%-2.0% equity risk."
      ],
      correct: 3,
      explanation: "Order flow increases setup selectivity and precision, never certainty; strict invalidation and 1-2% risk caps remain mandatory on every trade."
    }
  ],
  48: [
    {
      question: "Why do professional Spot Gold traders analyze COMEX Gold Futures (GC) for Footprint, Volume Profile, and DOM?",
      options: [
        "MetaTrader 5 levies extra platform surcharge fees to display Spot Gold candlesticks.",
        "Spot CFDs show broker tick volume, while centralized CME GC prints real Bid/Ask DOM.",
        "XAUUSD and COMEX Gold Futures rarely correlate during New York morning hours.",
        "COMEX Gold Futures trade continuously across Saturday and Sunday retail sessions."
      ],
      correct: 1,
      explanation: "Centralized futures exchanges aggregate all market participants into a single transparent order book and volume tape, unlike decentralized OTC spot feeds."
    },
    {
      question: "COMEX GC Futures trades at $2,668.50 while Spot XAUUSD quotes $2,653.50 (+$15.00 EFP basis). Where does a GC $2,659.00 Bid Wall map on XAUUSD?",
      options: [
        "$2,674.00",
        "$2,659.00",
        "$2,644.00",
        "$2,683.50"
      ],
      correct: 2,
      explanation: "Subtract the +$15.00 futures-to-spot basis from the GC level: $2,659.00 - $15.00 = $2,644.00 on XAUUSD."
    },
    {
      question: "What core philosophy unites the entire 48-lesson Velarion curriculum from fundamentals through Order Flow and GEX?",
      options: [
        "Trading is a fast shortcut where lagged oscillators replace strict drawdown rules.",
        "Never waste session time practicing on demo feeds before using maximum leverage.",
        "Ignore higher-timeframe levels and trade every 1-minute candlestick breakout.",
        "Trading is a probabilistic skill combining structure, telemetry, and strict risk math."
      ],
      correct: 3,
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
      "1 Troy Ounce of Gold quotes directly in USD; central banks hold Gold as a non-fiat sovereign reserve asset.",
      "Peak liquidity occurs during the London and New York session overlap (12:00 - 16:00 UTC), driving the cleanest directional moves.",
      "Avoid opening fresh intraday trades during the 21:00 - 23:00 UTC daily rollover window when interbank spreads widen."
    ],
    proTip: "Always monitor US 10-Year TIPS real yields and the DXY Dollar Index; Gold typically moves inversely with US real interest rates."
  },
  2: {
    takeaways: [
      "Tier-1 commercial investment banks supply primary interbank liquidity via continuous two-way bid/ask quotes.",
      "Clustered retail stop-loss orders function as concentrated liquidity pools rather than hidden defensive walls.",
      "Equal Highs (EQH) and Equal Lows (EQL) act as structural magnets for institutional sweep wicks.",
      "Wait for a confirmed Market Structure Shift (MSS) displacement candle after a sweep before entering a reversal."
    ],
    proTip: "Never place blind limit orders directly inside obvious Equal Highs or Lows; let the sweep clear stops and confirm with displacement first."
  },
  3: {
    takeaways: [
      "In XAUUSD, Gold (XAU) is the Base Commodity (1 Troy Ounce) and USD is the Quote Currency.",
      "1.00 Standard Lot equals 100 Troy Ounces; 0.10 Mini Lot equals 10 oz; 0.01 Micro Lot equals 1 Troy Ounce.",
      "On most MT5 feeds, $0.01 equals 1 point and $0.10 equals 1 pip ($1.00 move = 10 pips).",
      "A 100-pip ($10.00) move yields $10.00 on 0.01 lot, $100.00 on 0.10 lot, and $1,000.00 on 1.00 standard lot."
    ],
    proTip: "Always verify Contract Size (100 oz) and Digit precision in MT5 Market Watch Specifications before sizing any new instrument."
  },
  4: {
    takeaways: [
      "Buy orders execute at the Ask price and exit at the Bid; sell orders enter at the Bid and exit at the Ask.",
      "Raw ECN spreads on active XAUUSD sessions tighten around 1.5 to 2.8 pips ($0.15 - $0.28) plus fixed round-turn commission.",
      "Size every position so a stop-out equals strictly 1.0% to 2.0% of account equity, never arbitrary lot guesses.",
      "Avoid scaling lot size upward during drawdowns; compounding belongs to positive equity growth phases."
    ],
    proTip: "Before clicking Buy or Sell, multiply your stop distance in dollars by your ounce exposure (0.01 lot = 1 oz) to know exact dollar risk."
  },
  5: {
    takeaways: [
      "At 1:500 leverage, 0.01 lot of Gold ($2,650 notional) requires only $5.30 margin, making over-leveraging temptingly easy.",
      "Higher leverage lowers margin requirements but does NOT reduce pip value or stop-out risk per ounce traded.",
      "Normal XAUUSD pullbacks span 20 to 40 pips; oversized lots turn routine noise into margin liquidations.",
      "Combine 1.0%-2.0% maximum risk per ticket with minimum 1:2 to 1:3 Reward-to-Risk asymmetry."
    ],
    proTip: "Target +60 pips with a -20 pip stop (1:3 R:R): losing 6 of 10 trades still leaves your account solidly net positive."
  },
  6: {
    takeaways: [
      "Standard FX pairs define 1 pip at the 4th decimal (0.0001); JPY crosses define 1 pip at the 2nd decimal (0.01).",
      "On XAUUSD, 1 point (smallest digit) is $0.01, 1 standard pip is $0.10 (10 points), and a $1.00 move equals 10 pips.",
      "Always verify exact pip value using: Pip Value = Lots * Contract Size * Pip Unit before placing stops.",
      "Convert all stops and targets into dollar-at-risk and R-multiples rather than relying blindly on raw pip counts across pairs."
    ],
    proTip: "On MT5 Crosshair mode, dragging between two prices shows 'Bars / Points / Price'—divide Gold points by 10 to read standard pips."
  },
  7: {
    takeaways: [
      "Standard Lot (1.00) = 100,000 FX units / 100 oz Gold; Mini (0.10) = 10,000 / 10 oz; Micro (0.01) = 1,000 / 1 oz.",
      "Notional Exposure drives actual P&L fluctuations regardless of how tiny your posted initial margin looks.",
      "Cent accounts (0.01 lot = 0.01 oz Gold / 10 FX units) allow mathematical 1% risk sizing on very small accounts.",
      "Never reuse a fixed lot size across setups with different stop distances; calculate exact lots from risk dollars every time."
    ],
    proTip: "Always compute lot size *last* from your structural stop distance: Lots = Risk Dollars / (Stop Pips * Pip Value per 1.00 Lot)."
  },
  8: {
    takeaways: [
      "Dealing-desk (B-Book) brokers internalize client flow; agency ECN/STP accounts route execution to external liquidity pools.",
      "Always match exact legal entity names and license numbers against official Tier-1/Tier-2 regulator databases.",
      "Segregated client accounts and negative balance protection shield capital from corporate insolvency or extreme market gaps.",
      "Distrust unrealistic zero-risk deposit bonuses and ultra-high leverage gimmicks."
    ],
    proTip: "Test withdrawal speed and live spreads with a small initial deposit on any broker before deploying meaningful trading capital."
  },
  9: {
    takeaways: [
      "All-in execution friction = Bid-Ask Spread + Round-Turn Commission + Overnight Swap Financing.",
      "Holding past Wednesday 21:00-22:00 UTC triggers triple rollover swap to cover Saturday/Sunday T+2 bank settlement.",
      "Avoid entering tight-stop setups within 30 minutes of the 21:00 UTC rollover spread-flare window.",
      "Check friction as a percentage of stop distance—an 8-pip total cost destroys a 15-pip scalp's expectancy."
    ],
    proTip: "Always inspect Contract Specifications -> Swap Long/Short in MT5 before swinging XAUUSD positions across midweek rollover."
  },
  10: {
    takeaways: [
      "Required Margin = (Lots * Contract Size * Entry Price) / Leverage; high leverage lowers deposit lockup but leaves risk unchanged.",
      "Equity = Balance + Floating P&L, while Free Margin = Equity - Used Margin dictates room for open drawdown.",
      "Margin Level = (Equity / Used Margin) * 100%; approaching 100% triggers a Margin Call warning.",
      "Stop-Out (commonly 30%-50%) automatically liquidates worst losing positions—strict 1-2% hard stops prevent ever reaching it."
    ],
    proTip: "Maintain Margin Level well above 1,000% by keeping risk per trade small; if you ever get close to 150%, you are severely over-leveraged."
  },
  11: {
    takeaways: [
      "Long trades profit from rising prices (buy at Ask, close at Bid); Short trades profit from falling prices (sell at Bid, close at Ask).",
      "Limit Orders seek better fills: Buy Limit *below* current price; Sell Limit *above* current price.",
      "Stop Orders trigger breakout/breakdown continuation: Buy Stop *above* price; Sell Stop *below* price.",
      "Use Limit Orders at Discount/Premium zones to avoid paying bad slippage during violent spikes."
    ],
    proTip: "Remember the simple spatial rule: Buy Limit & Sell Stop go *below* current price; Sell Limit & Buy Stop go *above* current price."
  },
  12: {
    takeaways: [
      "Market Watch (Ctrl+M) monitors Bid/Ask quotes, live Spread, and full Contract Specifications (contract size, swaps, stop level).",
      "Navigator (Ctrl+N) manages broker logins, Indicators, and automated Expert Advisors.",
      "Toolbox (Ctrl+T) tracks real-time Equity, Free Margin, active SL/TP tickets, and Account History reports.",
      "Press F9 for the Order Ticket and verify Symbol, Volume (Lots), Stop-Loss, and Take-Profit before execution."
    ],
    proTip: "Right-click columns in MT5 Market Watch and enable 'Spread' so you never accidentally execute into wide rollover spreads."
  },
  13: {
    takeaways: [
      "Place Stop-Losses strictly where your structural trade idea is invalidated—never at arbitrary dollar numbers.",
      "Include a 1-2 pip spread buffer beyond structural lows/highs so Ask/Bid spread does not stop you out early.",
      "Never widen a Stop-Loss under pressure; scale down trade risk before entry, never after entry.",
      "Anchor Take-Profits to logical opposing liquidity pools (PDH/PDL, EQH/EQL, FVGs) targeting minimum 1:2 to 1:3+ R:R."
    ],
    proTip: "Add current spread + 1-2 pips to the far side of your structural swing when calculating exact Buy/Sell stop placement."
  },
  14: {
    takeaways: [
      "Match Demo account balance realistically to the exact live capital tier you intend to trade.",
      "Inspect MT5 Market Watch spreads before placing your first demo ticket—avoid rollover spread spikes.",
      "Attach pre-calculated Stop-Loss and Take-Profit orders on every demo trade (strictly capping risk <=1-2%).",
      "Verify fills inside Trade and Account History tabs and archive before/after screenshots in your journal."
    ],
    proTip: "Graduate from Demo only after logging 30+ fully rule-compliant trades with zero fat-finger errors or stop violations."
  },
  15: {
    takeaways: [
      "Full candlestick bodies measure directional conviction and acceptance; long wicks expose rejection and stop sweeps.",
      "Treat a lone wick poking past a swing high/low as a potential Liquidity Sweep, not a confirmed Break of Structure.",
      "Require decisive candle body closes beyond key levels to validate structural Breaks of Structure (BOS).",
      "Strong institutional Displacement leaves clean expansive bodies and creates actionable Fair Value Gaps."
    ],
    proTip: "Always switch up to the 15M/1H close before concluding a breakout occurred—5M breakouts often resolve as 1H rejection wicks."
  },
  16: {
    takeaways: [
      "Draw Support and Resistance as liquidity Zones (body open/close to wick extreme) rather than rigid single-cent lines.",
      "Role Reversal occurs when decisively broken Support flips into overhead Resistance (or vice versa) on retests.",
      "Repeated rapid tests of Equal Lows/Support weaken resting bids while building dense retail sell-stops beneath.",
      "Prefer first/second fresh reactions at higher-timeframe zones over stale multi-touch levels."
    ],
    proTip: "Wait for price to either sweep below a crowded multi-touch support and reclaim, or break decisively with displacement before acting."
  },
  17: {
    takeaways: [
      "Objective trendlines connect structural swing points that actually drove confirmed Breaks of Structure.",
      "Parallel channels frame trend boundaries and alert traders to overextended channel thrusts.",
      "Textbook three-touch trendlines gather dense retail stop clusters (Sell-Side / Buy-Side Liquidity).",
      "Wait for a post-sweep Market Structure Shift instead of blindly resting limit orders directly on obvious diagonal lines."
    ],
    proTip: "Whenever highs become flatter while price hugs an ascending trendline tighter, step aside and prepare for a stop sweep."
  },
  18: {
    takeaways: [
      "Align three horizons: Macro Bias (Daily/4H) -> Session Levels & PD Arrays (1H/15M) -> Execution Trigger (5M/1M).",
      "Never take micro counter-trend entries straight into unmitigated higher-timeframe FVGs or Order Blocks.",
      "Market orders prioritize fill immediacy with slippage risk; Limit orders protect exact entry price with non-fill risk.",
      "Lower-timeframe MSS confirmation compresses stop distance while preserving 1:3+ higher-timeframe reward targets."
    ],
    proTip: "Stay off 1M/5M execution charts until you have marked your Daily/4H draw on liquidity and Killzone timing."
  },
  19: {
    takeaways: [
      "Uptrends print Higher Highs & Higher Lows (HH/HL); Downtrends print Lower Lows & Lower Highs (LL/LH).",
      "Break of Structure (BOS) confirms ongoing trend flow via decisive body close beyond the prior protected extreme.",
      "Market Structure Shift (MSS/CHoCH) warns of directional change when displacement breaks the opposite structural pivot.",
      "Inside Consolidation Ranges, avoid chasing boundary breakouts—wait for sweep + MSS or range expansion confirmation."
    ],
    proTip: "Never declare a trend reversed just because a fast pullback looks scary; until the protected HL breaks cleanly, uptrend flow remains intact."
  },
  20: {
    takeaways: [
      "Macro Tier (D1/H4) sets primary directional bias, Premium/Discount context, and multi-day liquidity targets.",
      "Intermediate Tier (H1/M15) refines intraday Points of Interest (FVGs, OBs, session highs/lows).",
      "Execution Tier (M5/M1) provides surgical post-sweep shift triggers with minimal stop-loss distance.",
      "Fractal alignment across all three tiers dramatically improves win-rate consistency and Risk-to-Reward."
    ],
    proTip: "Start every session clean: 5 minutes on Daily/4H, 5 minutes on 1H/15M, and only watch 5M/1M once price enters your marked POI."
  },
  21: {
    takeaways: [
      "Trend indicators (EMA 20/50/200) summarize historical flow—use them as dynamic bias context, not magic entry triggers.",
      "RSI (0-100) highlights momentum deceleration/divergence but stays 'overbought' far longer than expected in strong trends.",
      "ATR objectively measures intraday volatility range so stop distances respect normal XAUUSD breathing room.",
      "Never stack five redundant oscillators; market structure, liquidity, and risk math outrank cluttered chart templates."
    ],
    proTip: "In an explosive Gold trend, RSI > 70 signals *strength*, not an automatic short—wait for liquidity sweep + MSS before fading."
  },
  22: {
    takeaways: [
      "Central bank rate differentials and US Real Yields (TIPS) anchor medium-to-long-term macro flows on USD and Gold.",
      "Tier-1 macro catalysts: US CPI/Core PCE (Inflation), NFP/JOLTS (Employment), and FOMC Rate Decisions/Dots.",
      "It is the *surprise delta* versus consensus forecasts—not the headline number alone—that sparks violent repricing.",
      "Pair macro directional drivers with technical liquidity structures rather than guessing news headlines."
    ],
    proTip: "Never short Gold solely because inflation is high; watch how 10Y Real Yields and DXY react in the minutes *after* the print."
  },
  23: {
    takeaways: [
      "Red-Folder events (NFP, US CPI, Core PCE, FOMC) inject violent volatility, 5-10x spread widening, and heavy slippage.",
      "Pre-news straddle strategies (Buy/Sell Stops) routinely fail when wide bid/ask spreads trigger both legs into instant drawdown.",
      "Stand flat or trim risk before scheduled Red-Folder drops; never hold tight intraday stops blindly through release ticks.",
      "Allow 5-15 minutes post-release for initial liquidity sweeps to settle, then execute on genuine Market Structure Shifts."
    ],
    proTip: "Check Forex Factory / institutional calendars every morning and mark Red-Folder NY timestamps directly on your chart."
  },
  24: {
    takeaways: [
      "Asian Range frames overnight consolidation; London Killzone (02:00-05:00 EST) often initiates sweeps and Judas Swings.",
      "NY AM Killzone & London Overlap (07:00-10:00 EST / 12:00-16:00 UTC) drives peak macro volume and main expansions.",
      "External Range Liquidity (ERL) rests above swing highs / below swing lows; Internal Range Liquidity (IRL) sits inside FVGs.",
      "Price moves predictably from IRL -> ERL -> IRL; trade in sync with the active draw rather than mid-range noise."
    ],
    proTip: "If you miss the London sweep, wait patiently for the New York AM Killzone (12:00-15:00 UTC) retracement into 1H/15M IRL."
  },
  25: {
    takeaways: [
      "True Order Blocks show: (1) prior liquidity sweep, (2) structural BOS/MSS displacement, and (3) an overlapping FVG.",
      "Use the 50% Mean Threshold of the OB body to gauge defense; full body closes past 50% weaken/invalidate the thesis.",
      "Avoid stale Order Blocks already mitigated multiple times; prioritize fresh unmitigated OBs aligned with HTF bias.",
      "When an OB fails with violent opposite displacement after a sweep, monitor it as an opposing Breaker Block."
    ],
    proTip: "Never mark an Order Block unless you can physically point to both the liquidity it swept and the FVG displacement it caused."
  },
  26: {
    takeaways: [
      "Bullish FVG (BISI) = Candle 1 High < Candle 3 Low; Bearish FVG (SIBI) = Candle 1 Low > Candle 3 High.",
      "Consequent Encroachment (50% midpoint of an FVG) marks key equilibrium—respect supports trend continuation.",
      "BSL pools cluster above PDH/PWH/Equal Highs; SSL pools cluster below PDL/PWL/Equal Lows.",
      "Prioritize FVGs situated in structural Discount (for longs) or Premium (for shorts) after a clear liquidity sweep."
    ],
    proTip: "If price blasts completely through a Fair Value Gap with a strong body close, watch it flip into an Inversion FVG (IFVG) in the new direction."
  },
  27: {
    takeaways: [
      "Expectancy = (Win Rate * Average Win) - (Loss Rate * Average Loss); positive expectancy beats high win rates alone.",
      "Negative-skew strategies (risking 4R to win 1R) feel soothing at 75% win rate until one bad week wipes months of gains.",
      "Positive-skew targeting >= 1:2 to 1:3+ R:R breaks even at 25%-33% win rate and shines at 40%-50%.",
      "Protect net R:R on raw ECN execution—don't suffocate trades with ultra-tight stops where spread swallows edge."
    ],
    proTip: "Always compute net R:R *after* spread and commission; a '3:1' chart target shrinks rapidly if entry costs 0.4R."
  },
  28: {
    takeaways: [
      "A real Trading Plan defines permitted pairs/sessions, setup triggers, invalidation rules, 1-2% risk sizing, and daily loss caps.",
      "Record every ticket in standardized R-multiples (Profit or Loss divided by planned 1R dollar risk).",
      "Attach Before (setup expectation) and After (outcome/MAE/MFE) chart screenshots alongside emotional-state notes.",
      "Review every 20-50 trades to separate statistical variance (Good Process losses) from Execution Errors."
    ],
    proTip: "If you cannot summarize why a trade fits your written plan in one clean sentence before clicking, do not open the trade."
  },
  29: {
    takeaways: [
      "Exact Formula: Lot Size = Risk Dollars / (Stop Pips * Pip Value per 1.00 Standard Lot).",
      "Dynamic position sizing keeps real dollar risk steady (1.0%-2.0%) even as structural stop distances vary widely.",
      "Fixed-lot trading overexposes wide volatile stops and under-sizes tight high-R:R setups.",
      "If minimum 0.01 lot exceeds your 2% dollar cap on a wide stop, skip the trade cleanly or use Cent tiers."
    ],
    proTip: "Never let a setup's lot size dictate your stop distance; let structural invalidation set your stop, then solve for exact lots."
  },
  30: {
    takeaways: [
      "Portfolio Heat equals total dollar risk across all currently open trades—monitor combined USD/XAUUSD beta.",
      "Highly correlated long bets (EURUSD + GBPUSD, or Gold + Silver) stack duplicated directional risk into one macro shock.",
      "Never hedge your own directional thesis across inversely correlated pairs (e.g., Long EURUSD + Long USDCHF) at double spread cost.",
      "Install an unbreakable daily loss / consecutive-loss circuit breaker (e.g., -2% to -3% or 2 losses) to stop tilt."
    ],
    proTip: "Before adding a second simultaneous Gold or USD position, verify total combined Portfolio Heat stays strictly within <= 2.0%-3.0%."
  },
  31: {
    takeaways: [
      "Recovery Asymmetry (1/(1-L) - 1): a 10% loss needs +11.1%; 20% needs +25%; 50% needs +100%; 80% needs +400%.",
      "Capital preservation is offensive math: avoiding deep drawdowns keeps geometric compounding uninterrupted.",
      "On small $100 accounts at 0.01 lot, $0.10/pip means realistic multi-setup 200-pip objectives deliver $20 safely.",
      "Cut risk size temporarily (e.g., 1.0% -> 0.5%) during extended drawdown slumps until equity trends back above highs."
    ],
    proTip: "Drawdown defense wins the marathon: surviving a 10% slump easily recovers, whereas a 50% hole breaks most retail accounts."
  },
  32: {
    takeaways: [
      "Model 01 (Trend Pullback) buys Discount (<50%) retracements in confirmed trends aligned with FVGs/OBs and 5M BOS.",
      "Model 02 (Session Breakout) captures kinetic expansions breaking out of compressed low-volatility Asian boxes.",
      "Guard Model 02 strictly against Judas Swing false sweeps—demand genuine body displacement beyond the box.",
      "Every playbook model carries explicit disqualification regimes where standing aside preserves edge."
    ],
    proTip: "If the Asian range on XAUUSD already expanded past $25 before London Open, skip Model 02 breakouts and look for Model 01/03."
  },
  33: {
    takeaways: [
      "Turtle Soup 5-Step Flow: HTF Liquidity Pool -> Killzone Sweep Wick -> 5M/15M MSS Close -> FVG/OB Limit Retest -> Opposing Target.",
      "Never blindly catch falling knives; demand an actual opposing MSS body close proving trap confirmation first.",
      "Stop-loss rests safely above/below the swept wick high/low, giving clean invalidation.",
      "Bench mean reversion during runaway NFP/CPI macro trends or Negative Gamma momentum squeezes."
    ],
    proTip: "A true sweep leaves trapped breakout traders underwater fast—if price stalls gently *above* the swept level, stay out!"
  },
  34: {
    takeaways: [
      "Loss Aversion causes traders to panic-close winners early while refusing to honor protective stops on losers.",
      "Revenge Trading occurs when bruised ego chases low-quality setups with inflated lots to win money back fast.",
      "FOMO tricks traders into chasing late moves at terrible R:R—another clean Killzone setup always arrives tomorrow.",
      "Embrace Probabilistic Thinking: judge yourself strictly on adherence to rules over 100-trade samples, never single clicks."
    ],
    proTip: "When you feel frustrated, rushed, or desperate to recover today's P&L, your immediate best edge is locking your platform for 24 hours."
  },
  35: {
    takeaways: [
      "Define crystal-clear objective rules before scrolling back charts so hindsight bias does not rescue bad setups.",
      "Test across 100-200+ trades covering multiple market regimes (trends, ranges, quiet and volatile macro seasons).",
      "Always deduct realistic ECN spreads, commissions, swaps, and occasional news slippage from gross test curves.",
      "Protect against Curve-Fitting by testing simple structural rules and reserving untouched Out-of-Sample data for validation."
    ],
    proTip: "Split historical logs 70/30: tune rules only on the first 70% In-Sample, then verify whether edge holds intact on untouched final 30%."
  },
  36: {
    takeaways: [
      "Divide every structural impulse leg at 50% Equilibrium: buy only in Discount (<50%) and sell only in Premium (>50%).",
      "Optimal Trade Entry (OTE) highlights the 62%-79% retracement pocket—most potent when stacked with an FVG or Order Block.",
      "Combine ERL (sweeps at range extremes) -> MSS (structural displacement shift) -> IRL/OB inside OTE for precision entries.",
      "Never buy deep Premium highs or short deep Discount lows just because momentum looks temporarily excited."
    ],
    proTip: "Draw a simple Gann/Fib box (0%, 50%, 62%, 70.5%, 79%, 100%) across your active 1H/4H dealing range to forbid bad Premium buys instantly."
  },
  37: {
    takeaways: [
      "XAUUSD standard contract = 100 oz/lot; $0.01 = 1 point ($1/pt on 1.00 lot), $0.10 = 1 pip ($10/pip on 1.00 lot).",
      "XAUUSD averages $25-$60 daily swings—respect ATR so tight FX-style 8-pip stops do not get shaken out by routine gold noise.",
      "Track US 10Y TIPS Real Yields and DXY inversely; major divergences often warn of impending Gold reversals.",
      "Monitor LBMA 10:30 AM and 3:00 PM London auction windows alongside NY AM overlap for physical institutional volume flows."
    ],
    proTip: "Keep a split chart or watchlist pane tracking DXY and US10Y yields next to XAUUSD—never buy Gold straight into a surging DXY + yield breakout."
  },
  38: {
    takeaways: [
      "Core Audit Targets across 100+ trades: Profit Factor > 1.50, Payoff Ratio > 1.50:1, and Maximum Drawdown < 8%-10%.",
      "Use Sortino Ratio alongside Sharpe so asymmetric +3R/+5R upside winners are not wrongly penalized as downside risk.",
      "Audit Expected Value, Recovery Factor (Net Profit / Max DD), and Expectancy Score before scaling account size.",
      "Enforce the Daily Invariant: lock profits and halt immediately at daily risk ceilings so equity ratchets cleanly higher."
    ],
    proTip: "Never double live capital size solely after a hot 10-trade streak; wait until full 50-100 trade Profit Factor > 1.50 and Max DD < 8% hold."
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
      "Evaluate trades on a 50-trade sample minimum rather than judging any strategy on 1-3 outcomes.",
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
      "Even 5-layer A+ setups remain strictly capped at 1.0%-2.0% equity risk per ticket."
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
