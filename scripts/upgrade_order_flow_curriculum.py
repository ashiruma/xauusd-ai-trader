"""
Upgrade Velarion Academy curriculum:
1. Complete all 7 remaining draft lessons (8, 9, 17, 18, 32, 39, 40) with full
   institutional content, worked market examples, inline SVG diagrams, and quizzes.
2. Add Stage 06: Order Flow, Microstructure & GEX (Lessons 41-48) covering
   Auction Market Theory, Volume Profile (POC/VAH/VAL/LVN), Liquidity Heatmaps,
   Volume Delta / CVD & Big Trades, Footprint Charts (Bid/Ask Clusters & Imbalances),
   Net Gamma Exposure (GEX) & Dealer Hedging, Unified ICT + Order Flow Confluence,
   and Cross-Market Futures (ES/SPX/GC) to Spot Gold (XAUUSD) Execution.
3. Expand the institutional glossary with 24 Order Flow, Footprint, Volume Profile,
   and Options Gamma terms.
4. Regenerate lib/curriculum-summary.json strictly with summary projection fields.
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "lib" / "curriculum-data.json"
SUMMARY_PATH = ROOT / "lib" / "curriculum-summary.json"


def svg_box(inner: str, view_box: str = "0 0 600 140") -> str:
    return (
        f'\n<svg viewBox="{view_box}" style="width:100%; height:auto; max-height:160px;">'
        f'\n  <rect width="600" height="{view_box.split()[-1]}" rx="6" fill="#0B1914" stroke="#2A4035" stroke-width="1"/>'
        f"\n{inner}\n</svg>\n"
    )


COMPLETED_DRAFTS = {
    8: {
        "isDraft": False,
        "title": "Broker Types & Regulation",
        "summary": "Differentiate dealing-desk (B-Book) vs. agency/ECN broker execution, verify Tier-1 regulatory licenses, and audit client fund segregation before opening any account.",
        "objectives": [
            "Compare Dealing-Desk (Market Maker / B-Book) and Agency (STP / ECN / A-Book) routing architectures.",
            "Verify genuine regulatory oversight (FCA, ASIC, CySEC, FSCA, CMA) versus unregulated offshore shells.",
            "Evaluate client fund segregation, negative balance protection, and execution transparency."
        ],
        "content": """
<p>Before studying chart patterns or indicators, a trader must understand the counterparty executing every order. Your broker is not merely a charting app—it is your access gateway to interbank or internalized liquidity.</p>

<h3>Execution Models: Dealing Desk vs. STP / ECN</h3>
<ul>
  <li><strong>Market Maker (Dealing Desk / B-Book):</strong> The broker internalizes client orders and takes the opposite side of your trade. If a market maker operates unethically, your loss is their direct revenue, creating an incentive for artificial spread widening or delayed fills during volatile sessions.</li>
  <li><strong>Straight Through Processing (STP) &amp; ECN (A-Book):</strong> Client orders are routed electronically to external Tier-1 liquidity providers or matching pools. The broker earns a fixed commission or transparent small markup per lot regardless of whether your trade wins or loses.</li>
  <li><strong>Hybrid Models:</strong> Most regulated multi-asset brokers internalize micro-lot flow while hedging larger net exposure directly with prime liquidity desks.</li>
</ul>

<h3>Regulatory Verification Checklist</h3>
<ol>
  <li><strong>License Lookup:</strong> Verify the exact legal entity name and license number directly on the regulator registry (e.g., FCA UK, ASIC Australia, CySEC Cyprus, FSCA South Africa, CMA Kenya), not merely from a footer badge.</li>
  <li><strong>Segregated Client Accounts:</strong> Client deposits must be held in segregated Tier-1 bank accounts separate from the broker's corporate operating capital.</li>
  <li><strong>Negative Balance Protection:</strong> Retail accounts should guarantee that extreme market gaps cannot push account equity below zero into broker debt.</li>
</ol>
""",
        "example": """
<strong>Broker Audit Comparison on Spot Gold (XAUUSD):</strong><br>
- <strong>Unregulated Offshore Entity:</strong> Offers 1:2000 leverage and a 100% deposit bonus, but imposes hidden withdrawal conditions, 4.5-pip gold markups, and no external dispute arbitrator.<br>
- <strong>Regulated Multi-Jurisdiction ECN/Raw Broker (e.g., JustMarkets):</strong> Segregates client deposits, publishes raw spread &amp; commission schedules upfront, supports least-privilege read-only investor passwords, and routes live orders without withdrawal lockups.
""",
        "diagram": svg_box("""
  <rect x="20" y="20" width="260" height="100" rx="5" fill="#13261F" stroke="#F43F5E" stroke-width="1.3"/>
  <text x="150" y="44" fill="#FDA4AF" font-size="11" font-weight="700" text-anchor="middle">B-BOOK / DEALING DESK</text>
  <text x="150" y="66" fill="#CBD5E1" font-size="10" text-anchor="middle">Broker acts as direct counterparty</text>
  <text x="150" y="84" fill="#CBD5E1" font-size="10" text-anchor="middle">Conflict risk on stop hunts &amp; slippage</text>
  <text x="150" y="102" fill="#F43F5E" font-size="10" font-weight="600" text-anchor="middle">Client Loss = Internal Desk Profit</text>

  <rect x="320" y="20" width="260" height="100" rx="5" fill="#13261F" stroke="#10B981" stroke-width="1.3"/>
  <text x="450" y="44" fill="#6EE7B7" font-size="11" font-weight="700" text-anchor="middle">ECN / STP AGENCY ROUTING</text>
  <text x="450" y="66" fill="#CBD5E1" font-size="10" text-anchor="middle">Orders matched to external LPs</text>
  <text x="450" y="84" fill="#CBD5E1" font-size="10" text-anchor="middle">Raw spread + fixed transparent fee</text>
  <text x="450" y="102" fill="#10B981" font-size="10" font-weight="600" text-anchor="middle">Aligned Execution &amp; Segregated Custody</text>
"""),
        "quiz": {
            "question": "Why does true ECN/STP agency execution reduce broker conflict of interest compared to an opaque dealing desk?",
            "options": [
                "Because ECN brokers guarantee every trade will end in profit.",
                "Because ECN brokers route orders to external liquidity pools and earn a transparent fee or commission regardless of whether the trader wins or loses.",
                "Because ECN accounts eliminate market volatility during CPI and NFP releases.",
                "Because ECN brokers waive margin collateral requirements."
            ],
            "correct": 1,
            "explanation": "In an agency/ECN model, the broker does not profit from client losses; revenue comes from transparent volume-based commissions or spread markups."
        }
    },
    9: {
        "isDraft": False,
        "title": "Swaps, Commission & Holding Costs",
        "summary": "Compute true all-in transaction friction across bid-ask spread, per-lot commission, and overnight rollover swap rates including triple-swap Wednesday.",
        "objectives": [
            "Calculate the complete all-in transaction cost formula: Spread + Round-Turn Commission + Overnight Swap.",
            "Understand tom-next rollover financing and why triple swaps are applied on Wednesday.",
            "Evaluate how friction drag erodes high-frequency scalping or tight stop-loss systems."
        ],
        "content": """
<p>Many retail traders evaluate a strategy purely on chart entries while ignoring execution drag. Over 100 or 500 trades, transaction costs often determine whether a mildly positive edge finishes profitable or net negative.</p>

<h3>The Three Components of All-In Cost</h3>
<ul>
  <li><strong>Bid-Ask Spread:</strong> Paid immediately upon opening and closing a position. On Spot Gold (XAUUSD), a 20-cent ($0.20) spread on 1.00 Standard Lot (100 oz) costs $20.00 upfront.</li>
  <li><strong>Round-Turn Commission:</strong> Raw-spread accounts charge a fixed dollar fee per lot opened and closed (for example, $6 to $7 per 1.00 standard lot round-turn) in exchange for near-zero spreads.</li>
  <li><strong>Overnight Swap (Rollover Interest):</strong> When holding a leveraged CFD past the 21:00–22:00 UTC rollover settlement, you pay or earn the overnight interest differential between the two instruments plus broker financing.</li>
</ul>

<h3>Triple-Swap Wednesday &amp; Rollover Widening</h3>
<p>Because spot FX and bullion settle on a T+2 banking schedule, holding a position across Wednesday rollover incurs <strong>three days of swap</strong> at once to account for weekend bank settlement. Additionally, interbank liquidity thins dramatically between 21:00 and 22:00 UTC, widening spreads temporarily—a hazard for tight intraday stops.</p>
""",
        "example": """
<strong>All-In Cost Audit on 0.10 Lot XAUUSD (10 Troy Ounces):</strong><br>
- Entry: Buy 0.10 lot Gold at $2,650.00, held for 2 nights (including Wednesday triple swap).<br>
- <strong>Spread Cost (2.0 pips = $0.20):</strong> 10 oz &times; $0.20 = <strong>$2.00</strong>.<br>
- <strong>Raw ECN Commission ($7/lot round turn):</strong> 0.10 &times; $7.00 = <strong>$0.70</strong>.<br>
- <strong>Overnight Swap (-$18.00/lot/night):</strong> 0.10 &times; -$18.00 &times; (1 + 3 nights) = <strong>$7.20</strong>.<br>
- <strong>Total Friction Drag:</strong> $2.00 + $0.70 + $7.20 = <strong>$9.90</strong> (nearly 10 pips of movement required just to break even).
""",
        "diagram": svg_box("""
  <rect x="25" y="24" width="165" height="92" rx="5" fill="#13261F" stroke="#F59E0B" stroke-width="1.3"/>
  <text x="107" y="48" fill="#FDE68A" font-size="11" font-weight="700" text-anchor="middle">1. SPREAD COST</text>
  <text x="107" y="70" fill="#CBD5E1" font-size="10" text-anchor="middle">Ask minus Bid at entry</text>
  <text x="107" y="90" fill="#F59E0B" font-size="10" font-weight="600" text-anchor="middle">Paid instantly on fill</text>

  <text x="206" y="74" fill="#FDE68A" font-size="18" font-weight="700" text-anchor="middle">+</text>

  <rect x="222" y="24" width="165" height="92" rx="5" fill="#13261F" stroke="#38BDF8" stroke-width="1.3"/>
  <text x="304" y="48" fill="#7DD3FC" font-size="11" font-weight="700" text-anchor="middle">2. COMMISSION</text>
  <text x="304" y="70" fill="#CBD5E1" font-size="10" text-anchor="middle">Fixed fee per lot (ECN)</text>
  <text x="304" y="90" fill="#38BDF8" font-size="10" font-weight="600" text-anchor="middle">Predictable round-turn</text>

  <text x="403" y="74" fill="#FDE68A" font-size="18" font-weight="700" text-anchor="middle">+</text>

  <rect x="418" y="24" width="160" height="92" rx="5" fill="#13261F" stroke="#F43F5E" stroke-width="1.3"/>
  <text x="498" y="48" fill="#FDA4AF" font-size="11" font-weight="700" text-anchor="middle">3. ROLLOVER SWAP</text>
  <text x="498" y="70" fill="#CBD5E1" font-size="10" text-anchor="middle">21:00 UTC overnight rate</text>
  <text x="498" y="90" fill="#F43F5E" font-size="10" font-weight="600" text-anchor="middle">3x applied on Wednesday</text>
"""),
        "quiz": {
            "question": "Why are three days of overnight swap charges typically applied to positions held through Wednesday rollover?",
            "options": [
                "Because brokers charge a weekend penalty fee exclusively to retail traders on Wednesdays.",
                "Because spot FX and bullion settle on a T+2 banking cycle, making Wednesday rollover cover Saturday and Sunday bank settlement.",
                "Because global central banks double interest rates every Wednesday afternoon.",
                "Because Wednesday trading hours are three times longer than Monday trading hours."
            ],
            "correct": 1,
            "explanation": "Due to standard T+2 settlement conventions in spot banking markets, positions carried past Wednesday 21:00–22:00 UTC roll across the weekend settlement dates."
        }
    },
    17: {
        "isDraft": False,
        "title": "Trendlines, Channels & Chart Structures",
        "summary": "Construct objective trendlines and parallel channels anchored to confirmed structural swings, and recognize when retail trendlines become institutional liquidity traps.",
        "objectives": [
            "Draw valid trendlines anchored only to structural swing highs/lows that generated a Break of Structure.",
            "Identify parallel price channels and momentum deceleration prior to structural shifts.",
            "Distinguish genuine dynamic support from retail 'trendline liquidity' engineered for sweeps."
        ],
        "content": """
<p>Retail traders routinely draw dozens of subjective diagonal lines across price charts until one fits their bias. In institutional market analysis, a trendline is only valid if its anchor points produced genuine structural continuation.</p>

<h3>Rules for Objective Trendline Construction</h3>
<ol>
  <li><strong>Structural Anchor Requirement:</strong> An ascending trendline connects consecutive Higher Lows (HL) only after each low has produced a confirmed Higher High body close. Never force a line by cutting through candle bodies.</li>
  <li><strong>Parallel Channel Symmetry:</strong> Cloning the primary structural trendline and projecting it onto the opposing swing high forms a channel—exposing overextended momentum when price pushes above the upper boundary and stalls.</li>
  <li><strong>Compression &amp; Deceleration:</strong> When successive swings make shallower highs while retesting the trendline faster, institutional order flow is absorbing buyers and preparing a breakdown.</li>
</ol>

<h3>The Institutional Caveat: Trendline Liquidity</h3>
<p>Because thousands of retail traders place stop-loss orders cleanly beneath a textbook three-touch ascending trendline, those diagonal stops form an attractive pool of <strong>Sell-Side Liquidity (SSL)</strong>. Algorithms frequently sweep violently through the trendline to harvest those resting stops before continuing—making structural confirmation far more reliable than blind diagonal touches.</p>
""",
        "example": """
<strong>Trendline Liquidity Trap on XAUUSD (1H):</strong><br>
- Spot Gold climbs cleanly along an ascending 1H trendline with touches at $2,615, $2,624, and $2,633.<br>
- Retail traders buy the fourth touch at $2,642 with stops tucked right at $2,639.<br>
- During early London Open, price spikes down to $2,635.50, sweeping all trendline stops and tapping an unmitigated 1H Order Block, then immediately rallies to $2,668 (+325 pips).
""",
        "diagram": svg_box("""
  <line x1="60" y1="118" x2="430" y2="45" stroke="#F59E0B" stroke-width="1.5" stroke-dasharray="5,3"/>
  <circle cx="110" cy="108" r="4" fill="#10B981"/>
  <circle cx="215" cy="87" r="4" fill="#10B981"/>
  <circle cx="320" cy="67" r="4" fill="#10B981"/>
  <path d="M 85 112 L 110 108 L 160 65 L 215 87 L 265 44 L 320 67 L 365 28 L 415 82 L 455 24" fill="none" stroke="#E2E8F0" stroke-width="2"/>
  <circle cx="415" cy="82" r="5" fill="#F43F5E"/>
  <text x="415" y="102" fill="#FDA4AF" font-size="10" font-weight="700" text-anchor="middle">TRENDLINE SWEEP (SSL)</text>
  <text x="190" y="30" fill="#FDE68A" font-size="11" font-weight="700">3-TOUCH RETAIL TRENDLINE = RESTING STOPS</text>
"""),
        "quiz": {
            "question": "Why do institutional algorithms frequently spike price cleanly through an obvious three-touch ascending trendline before resuming higher?",
            "options": [
                "Because diagonal trendlines automatically trigger central bank interest rate hikes.",
                "Because retail stop-loss orders cluster tightly beneath the obvious trendline, creating a Sell-Side Liquidity pool to fill institutional buy size.",
                "Because trendlines are mathematically invalid on any timeframe below Monthly.",
                "Because brokers erase candle wicks after every third touch."
            ],
            "correct": 1,
            "explanation": "Obvious multi-touch trendlines attract dense clusters of retail stop losses right beneath the line; sweeping those sell stops delivers counterparty liquidity for larger buy orders."
        }
    },
    18: {
        "isDraft": False,
        "title": "Chart Timeframes & Execution Alignment",
        "summary": "Synchronize higher-timeframe narrative bias with lower-timeframe execution triggers while controlling bid-ask slippage and order routing behavior.",
        "objectives": [
            "Map the institutional timeframe hierarchy: HTF Narrative (Daily/4H) -> Structure & Liquidity (1H) -> Trigger (15M/5M).",
            "Eliminate timeframe conflict where traders short a 5M pullback against a 4H impulsive trend.",
            "Select limit versus market orders strategically to minimize slippage during volatile session opens."
        ],
        "content": """
<p>A common reason promising setups fail is <strong>timeframe dissonance</strong>: spotting a textbook 5-minute sell signal directly into a 4-hour bullish expansion leg. Multi-timeframe alignment ensures your micro execution rides macro institutional capital flow rather than fighting it.</p>

<h3>The Three-Horizon Alignment Framework</h3>
<ul>
  <li><strong>Macro Narrative (Daily / 4H):</strong> Defines the primary directional bias, major External Range Liquidity targets (Previous Day High/Low, Weekly highs), and whether price sits in Discount or Premium.</li>
  <li><strong>Session Structure (1H / 15M):</strong> Identifies active Killzone liquidity pools, unmitigated Fair Value Gaps, and Order Blocks aligned with the HTF draw on liquidity.</li>
  <li><strong>Execution Trigger (5M / 1M):</strong> Confirms a clean Market Structure Shift (MSS) after liquidity is swept, shrinking your required stop-loss distance without sacrificing invalidation logic.</li>
</ul>

<h3>Order Book Slippage &amp; Order Type Selection</h3>
<p>Market orders guarantee immediate execution speed but absorb whatever liquidity exists across the order book during news spikes—exposing you to negative slippage. Limit orders guarantee your entry price or better, preventing chased fills, though fast displacement moves can leave limit orders unfilled if set too conservatively.</p>
""",
        "example": """
<strong>Top-Down Alignment on Spot Gold (XAUUSD):</strong><br>
- <strong>4H Narrative:</strong> Bullish trend; price sweeps Previous Day Low ($2,628) inside 4H Discount FVG.<br>
- <strong>15M Structure:</strong> Aggressive bullish displacement candle closes above $2,635, confirming 15M MSS.<br>
- <strong>5M Execution:</strong> Limit Buy placed at 5M FVG midpoint ($2,632.50) with stop at $2,627.00 (55 pips) targeting 4H PDH at $2,665.50 (+330 pips = 1:6.0 R:R).
""",
        "diagram": svg_box("""
  <rect x="20" y="22" width="170" height="96" rx="5" fill="#13261F" stroke="#F59E0B" stroke-width="1.3"/>
  <text x="105" y="46" fill="#FDE68A" font-size="11" font-weight="700" text-anchor="middle">1. DAILY / 4H BIAS</text>
  <text x="105" y="68" fill="#CBD5E1" font-size="10" text-anchor="middle">Draw on Liquidity (DOL)</text>
  <text x="105" y="86" fill="#CBD5E1" font-size="10" text-anchor="middle">Premium vs. Discount</text>

  <line x1="190" y1="70" x2="215" y2="70" stroke="#F59E0B" stroke-width="2"/>

  <rect x="215" y="22" width="170" height="96" rx="5" fill="#13261F" stroke="#38BDF8" stroke-width="1.3"/>
  <text x="300" y="46" fill="#7DD3FC" font-size="11" font-weight="700" text-anchor="middle">2. 1H / 15M ZONES</text>
  <text x="300" y="68" fill="#CBD5E1" font-size="10" text-anchor="middle">Killzone Liquidity Pools</text>
  <text x="300" y="86" fill="#CBD5E1" font-size="10" text-anchor="middle">Key FVG / Order Blocks</text>

  <line x1="385" y1="70" x2="410" y2="70" stroke="#10B981" stroke-width="2"/>

  <rect x="410" y="22" width="170" height="96" rx="5" fill="#13261F" stroke="#10B981" stroke-width="1.3"/>
  <text x="495" y="46" fill="#6EE7B7" font-size="11" font-weight="700" text-anchor="middle">3. 5M / 1M TRIGGER</text>
  <text x="495" y="68" fill="#CBD5E1" font-size="10" text-anchor="middle">Post-Sweep MSS Close</text>
  <text x="495" y="86" fill="#10B981" font-size="10" font-weight="600" text-anchor="middle">Limit Entry + Tight Stop</text>
"""),
        "quiz": {
            "question": "In the institutional three-horizon alignment workflow, what is the primary purpose of dropping to the 5M/1M timeframe?",
            "options": [
                "To contradict the Daily trend whenever a single opposite candle closes.",
                "To confirm a post-sweep Market Structure Shift and refine entry precision with a tighter structural stop loss aligned to the 4H/1H narrative.",
                "To trade 50 times per hour regardless of market session liquidity.",
                "To disable spread and slippage protection on MT5."
            ],
            "correct": 1,
            "explanation": "Lower timeframes refine entry timing and compress stop-loss distance only after the higher-timeframe narrative and key liquidity level are already aligned."
        }
    },
    32: {
        "isDraft": False,
        "title": "Trend Pullback & Session Breakout Models",
        "summary": "Master the complete mechanical rulebooks, qualifying market regimes, entry triggers, and documented failure modes for Model 01 (Trend Pullback) and Model 02 (Session Breakout).",
        "objectives": [
            "Execute Model 01 (Trend Pullback) across aligned 1H/15M swings into Discount/Premium FVG confluence.",
            "Execute Model 02 (Session Breakout) out of tight Asian range compression during London/NY openings.",
            "Diagnose each model's exact invalidation conditions and historical failure modes before entering."
        ],
        "content": """
<p>Systematic execution demands clear playbooks that define not only when a setup is valid, but exactly which market regimes render it invalid. Models 01 and 02 cover directional continuation and volatility expansion.</p>

<h3>Model 01: Trend Pullback Strategy</h3>
<ul>
  <li><strong>Qualifying Regime:</strong> Clear Higher-High / Higher-Low (bullish) or Lower-Low / Lower-High (bearish) expansion on 1H/4H with clean displacement.</li>
  <li><strong>Entry Trigger:</strong> Wait for a counter-trend pullback into Discount (&lt;50% of impulse leg) or Premium (&gt;50%), aligning with an unmitigated 15M FVG/OB or Fibonacci OTE (61.8%–78.6%). Confirm momentum resumption via a 5M BOS.</li>
  <li><strong>Failure Mode:</strong> Late-trend exhaustion after multiple targets are swept, or choppy balanced ranges where pullbacks slice straight through internal structure.</li>
</ul>

<h3>Model 02: Session Breakout Strategy</h3>
<ul>
  <li><strong>Qualifying Regime:</strong> Tight Asian Session range (&le; $12–$15 range on XAUUSD) building compressed resting stops above and below the boundary prior to London (07:00–10:00 UTC) or NY Open (12:00–15:00 UTC).</li>
  <li><strong>Entry Trigger:</strong> A solid 15M displacement candle closing outside the Asian range boundary with volume expansion, or a pullback retest of the broken boundary that holds as flipped structure.</li>
  <li><strong>Failure Mode:</strong> Judas Swing stop runs that poke outside the Asian range solely to trap breakout buyers before snapping violently back inside the range.</li>
</ul>
""",
        "example": """
<strong>Model 01 vs. Model 02 Decision on XAUUSD:</strong><br>
- <strong>Scenario A (Asian Range = $2,640 to $2,649 — tight $9 box):</strong> At 07:15 UTC London Open, a strong 15M candle closes at $2,653.50 with expanding volume. Model 02 triggers Long on a shallow retest at $2,650.00, SL at $2,644.50, TP at $2,666.50 (1:3.0 R:R).<br>
- <strong>Scenario B (4H Trend already up +$28, pulling back into 15M FVG):</strong> Wait for pullback to $2,658.00 OTE/FVG zone rather than chasing highs, triggering Model 01 on 5M MSS confirmation.
""",
        "diagram": svg_box("""
  <rect x="20" y="20" width="265" height="100" rx="5" fill="#13261F" stroke="#10B981" stroke-width="1.3"/>
  <text x="152" y="42" fill="#6EE7B7" font-size="11" font-weight="700" text-anchor="middle">MODEL 01: TREND PULLBACK</text>
  <polyline points="45,100 105,45 145,78 220,32" fill="none" stroke="#10B981" stroke-width="2"/>
  <circle cx="145" cy="78" r="4.5" fill="#F59E0B"/>
  <text x="152" y="106" fill="#CBD5E1" font-size="9.5" text-anchor="middle">Enter Discount OTE/FVG Pullback + 5M MSS</text>

  <rect x="315" y="20" width="265" height="100" rx="5" fill="#13261F" stroke="#F59E0B" stroke-width="1.3"/>
  <text x="447" y="42" fill="#FDE68A" font-size="11" font-weight="700" text-anchor="middle">MODEL 02: SESSION BREAKOUT</text>
  <rect x="340" y="60" width="90" height="30" fill="rgba(96,165,250,0.16)" stroke="#60A5FA" stroke-dasharray="3,2"/>
  <polyline points="345,75 375,68 405,82 430,72 475,38 525,30" fill="none" stroke="#F59E0B" stroke-width="2"/>
  <text x="447" y="106" fill="#CBD5E1" font-size="9.5" text-anchor="middle">Asian Compression -&gt; London/NY Expansion</text>
"""),
        "quiz": {
            "question": "What is the primary documented failure mode of Model 02 (Session Breakout) during early London Open?",
            "options": [
                "Overnight swap rates automatically closing trades at 08:00 UTC.",
                "A deceptive 'Judas Swing' stop sweep that triggers breakout orders outside the Asian range before reversing violently back inside.",
                "Spreads tightening to zero pips during news events.",
                "Asian ranges lasting longer than 48 continuous hours."
            ],
            "correct": 1,
            "explanation": "Session Breakout setups must filter against Judas Swing liquidity sweeps, where price pokes past the Asian range only to harvest stop orders before reversing."
        }
    },
    39: {
        "isDraft": False,
        "title": "Cognitive Biases & Pre-Trade Checklists",
        "summary": "Neutralize recency bias, loss aversion, overconfidence, and revenge-trading tilt using a mandatory mechanical pre-trade checklist and automated lockout thresholds.",
        "objectives": [
            "Recognize the four deadliest cognitive biases in live execution: Loss Aversion, Recency Bias, Confirmation Bias, and Revenge Tilt.",
            "Install a hard 7-item Pre-Trade Execution Checklist before every click.",
            "Implement mandatory daily loss circuit breakers and cooldown protocols after two consecutive losses."
        ],
        "content": """
<p>Even an institutional-grade strategy fails if an impulsive human operator overrides its rules mid-session. Behavioral finance research proves human brains are wired for survival in social environments—not probabilistic decision-making under uncertainty.</p>

<h3>Four Cognitive Traps That Destroy Equity</h3>
<ul>
  <li><strong>Loss Aversion:</strong> Pain from a $100 loss feels roughly twice as intense as pleasure from a $100 gain—driving traders to cut winners early (ratcheting profits) while widening or removing stops on losers.</li>
  <li><strong>Recency Bias:</strong> Assuming the last two winning or losing trades predict the immediate next trade, prompting oversized lots after wins or skipping valid A+ setups after two normal losses.</li>
  <li><strong>Confirmation Bias:</strong> Ignoring opposing HTF levels or negative order flow because you desperately want to enter a trade.</li>
  <li><strong>Revenge Trading (Tilt):</strong> Doubling lot sizes after a loss to "win back" equity immediately—the fastest path to breaching daily drawdown limits.</li>
</ul>

<h3>The 7-Point Mandatory Pre-Trade Checklist</h3>
<p>No order is submitted until every item receives a deliberate YES: (1) Active Killzone / high-liquidity session? (2) HTF narrative &amp; volatility regime verified? (3) Liquidity sweep or structural trigger confirmed? (4) Order flow / invalidation boundary clear? (5) No high-impact CPI/FOMC/NFP event within 15 minutes? (6) Position size strictly &le; 1.0%–2.0% equity risk and R:R &ge; 1:2.0? (7) Emotional state calm, zero urge to recover prior losses?</p>
""",
        "example": """
<strong>Preventing Tilt After Two Consecutive Losses:</strong><br>
A trader loses two disciplined 1.0% trades (-2.0% daily drawdown) during a choppy London open. Heart rate rises and the urge to double to 2.0% risk on a random 1M candle spikes.<br>
<strong>Protocol Action:</strong> Rule 6 of the Pre-Trade Checklist triggers an automatic <strong>Session Cooldown Lockout</strong>—closing the terminal for the morning session, preserving 98.0% of capital for the next clean New York or next-day opportunity.
""",
        "diagram": svg_box("""
  <rect x="20" y="20" width="175" height="100" rx="5" fill="#13261F" stroke="#F43F5E" stroke-width="1.3"/>
  <text x="107" y="44" fill="#FDA4AF" font-size="11" font-weight="700" text-anchor="middle">EMOTIONAL IMPULSE</text>
  <text x="107" y="66" fill="#CBD5E1" font-size="10" text-anchor="middle">Loss Aversion &amp; FOMO</text>
  <text x="107" y="84" fill="#CBD5E1" font-size="10" text-anchor="middle">Recency &amp; Revenge Tilt</text>
  <text x="107" y="102" fill="#F43F5E" font-size="10" font-weight="600" text-anchor="middle">Over-sizing &amp; Rule Breaking</text>

  <line x1="195" y1="70" x2="225" y2="70" stroke="#F59E0B" stroke-width="2"/>

  <rect x="225" y="20" width="165" height="100" rx="5" fill="#13261F" stroke="#F59E0B" stroke-width="1.3"/>
  <text x="307" y="44" fill="#FDE68A" font-size="11" font-weight="700" text-anchor="middle">7-POINT CHECKLIST</text>
  <text x="307" y="66" fill="#CBD5E1" font-size="10" text-anchor="middle">Session + Structure + Risk</text>
  <text x="307" y="84" fill="#CBD5E1" font-size="10" text-anchor="middle">Hard 1-2% Max Equity Cap</text>
  <text x="307" y="102" fill="#F59E0B" font-size="10" font-weight="600" text-anchor="middle">Mechanical Gatekeeper</text>

  <line x1="390" y1="70" x2="420" y2="70" stroke="#10B981" stroke-width="2"/>

  <rect x="420" y="20" width="160" height="100" rx="5" fill="#13261F" stroke="#10B981" stroke-width="1.3"/>
  <text x="500" y="44" fill="#6EE7B7" font-size="11" font-weight="700" text-anchor="middle">PROBABILITY MINDSET</text>
  <text x="500" y="66" fill="#CBD5E1" font-size="10" text-anchor="middle">Any single trade = random</text>
  <text x="500" y="84" fill="#CBD5E1" font-size="10" text-anchor="middle">Edge plays out over N=50+</text>
  <text x="500" y="102" fill="#10B981" font-size="10" font-weight="600" text-anchor="middle">Consistent Rule Execution</text>
"""),
        "quiz": {
            "question": "How does Loss Aversion typically distort a trader's execution when managing open positions?",
            "options": [
                "It forces traders to strictly follow a 1:3 mechanical take-profit plan.",
                "It tempts traders to close winning trades prematurely to lock small gains while holding or widening stops on losing trades to avoid realizing pain.",
                "It eliminates spread and commission costs during volatile sessions.",
                "It automatically triggers a 2% daily circuit breaker."
            ],
            "correct": 1,
            "explanation": "Because financial losses hurt roughly twice as intensely as equivalent gains feel pleasurable, traders feel compelled to grab tiny profits quickly while hoping losers recover."
        }
    },
    40: {
        "isDraft": False,
        "title": "Post-Trade Auditing & Long-Term Expectancy Review",
        "summary": "Conduct structured 50-trade statistical audits using the Process-vs-Outcome matrix, R-multiple distributions, and MAE/MFE telemetry to refine edge without curve-fitting.",
        "objectives": [
            "Separate execution errors from normal statistical variance using the 2x2 Process-vs-Outcome Matrix.",
            "Measure real system health over 50+ trade samples using R-multiples, Profit Factor, and Expectancy.",
            "Track Maximum Adverse Excursion (MAE) and Maximum Favorable Excursion (MFE) to optimize stop and target placement."
        ],
        "content": """
<p>A single winning trade does not prove a strategy works, and a single losing trade does not mean a strategy is broken. Professional trading desks evaluate performance strictly across statistically meaningful samples (50 to 100 trades minimum).</p>

<h3>The Process-vs-Outcome 2x2 Audit Matrix</h3>
<ul>
  <li><strong>Good Process / Good Outcome:</strong> Earned success. Replicate setup parameters.</li>
  <li><strong>Good Process / Bad Outcome:</strong> Normal probabilistic variance. Never alter system rules over a clean loss.</li>
  <li><strong>Bad Process / Good Outcome (The Deadliest Trap):</strong> Being rewarded for breaking rules—such as over-leveraging or moving a stop loss—reinforces catastrophic habits. Flag these immediately as execution failures.</li>
  <li><strong>Bad Process / Bad Outcome:</strong> Direct discipline leak. Identify the exact checklist step bypassed.</li>
</ul>

<h3>MAE, MFE &amp; R-Multiple Expectancy</h3>
<p>Log every trade in <strong>R-multiples</strong> (where 1R equals your initial dollar stop risk). Track <strong>Maximum Adverse Excursion (MAE)</strong>—how far trades dip into drawdown before winning—and <strong>Maximum Favorable Excursion (MFE)</strong>—how far winners run before reversing. If 80% of your winning trades never draw down past -0.45R before hitting +3.0R, your stop architecture has real mathematical efficiency.</p>
""",
        "example": """
<strong>50-Trade Expectancy &amp; Error Audit:</strong><br>
Across 50 trades risking $20 (1R):<br>
- 42 Rule-Compliant Trades: 19 wins (+2.8R avg), 23 losses (-1.0R avg) = <strong>+30.2R (+$604)</strong>.<br>
- 8 Impulsive/Revenge Trades: 2 wins (+0.8R avg), 6 losses (-2.1R avg) = <strong>-11.0R (-$220)</strong>.<br>
<strong>Audit Finding:</strong> The trading model has an elite +0.72R expectancy per trade; removing the 8 non-compliant emotional trades immediately boosts net returns by 57%.
""",
        "diagram": svg_box("""
  <rect x="40" y="18" width="245" height="50" rx="4" fill="rgba(16,185,129,0.14)" stroke="#10B981" stroke-width="1.2"/>
  <text x="162" y="38" fill="#6EE7B7" font-size="10.5" font-weight="700" text-anchor="middle">GOOD PROCESS + WIN</text>
  <text x="162" y="54" fill="#CBD5E1" font-size="9.5" text-anchor="middle">Earned Alpha — Replicate Setup</text>

  <rect x="315" y="18" width="245" height="50" rx="4" fill="rgba(56,189,248,0.12)" stroke="#38BDF8" stroke-width="1.2"/>
  <text x="437" y="38" fill="#7DD3FC" font-size="10.5" font-weight="700" text-anchor="middle">GOOD PROCESS + LOSS</text>
  <text x="437" y="54" fill="#CBD5E1" font-size="9.5" text-anchor="middle">Normal Variance — Stay Disciplined</text>

  <rect x="40" y="76" width="245" height="50" rx="4" fill="rgba(245,158,11,0.14)" stroke="#F59E0B" stroke-width="1.2"/>
  <text x="162" y="96" fill="#FDE68A" font-size="10.5" font-weight="700" text-anchor="middle">BAD PROCESS + WIN (TRAP)</text>
  <text x="162" y="112" fill="#CBD5E1" font-size="9.5" text-anchor="middle">Dangerous Habit — Audit As Failure</text>

  <rect x="315" y="76" width="245" height="50" rx="4" fill="rgba(244,63,94,0.14)" stroke="#F43F5E" stroke-width="1.2"/>
  <text x="437" y="96" fill="#FDA4AF" font-size="10.5" font-weight="700" text-anchor="middle">BAD PROCESS + LOSS</text>
  <text x="437" y="112" fill="#CBD5E1" font-size="9.5" text-anchor="middle">Discipline Leak — Enforce Lockout</text>
"""),
        "quiz": {
            "question": "In the Process-vs-Outcome 2x2 audit matrix, which quadrant represents the most dangerous long-term trap for a trader's development?",
            "options": [
                "Good Process paired with a Good Outcome.",
                "Good Process paired with a Bad Outcome.",
                "Bad Process paired with a Good Outcome, because winning after breaking rules reinforces destructive habits.",
                "Never taking any trades during the Asian session."
            ],
            "correct": 2,
            "explanation": "Being financially rewarded for violating risk or entry rules builds false confidence and almost guarantees eventual account blowup when variance normalizes."
        }
    },
}


STAGE_6_LESSONS = [
    {
        "id": "of1",
        "level": "advanced",
        "levelTitle": "Institutional: Order Flow & Microstructure",
        "lessonNum": 1,
        "globalNum": 41,
        "stageNum": 6,
        "stageTitle": "Order Flow, Microstructure & GEX",
        "isDraft": False,
        "title": "Why Static ICT Boxes Fail Without Order Flow",
        "summary": "Bridge structural price action (ICT/SMC) with real-time Auction Market Theory and Order Flow—understanding why static FVGs and Order Blocks are locations, not blind triggers.",
        "objectives": [
            "Explain why trading static Fair Value Gaps and Order Blocks blindly creates high retail failure rates.",
            "Distinguish between passive resting limit liquidity and aggressive market order flow.",
            "Apply Auction Market Theory to filter structural zones using real transaction intent."
        ],
        "content": """
<p>Most aspiring traders spend months memorizing Fair Value Gaps (FVGs), Order Blocks (OBs), and support lines, yet still experience frustrating stop-outs. Why? Because an unconfirmed box drawn on a candlestick chart only records <em>where price moved in the past</em>—it reveals nothing about whether institutional buyers or sellers are actively defending that price <strong>right now</strong>.</p>

<h3>The Illusion of Static Boxes vs. Live Auction Mechanics</h3>
<p>Financial markets are not driven by rectangles on TradingView; they operate as continuous <strong>two-way auctions</strong> governed by two distinct types of orders:</p>
<ul>
  <li><strong>Passive Liquidity (Limit Orders):</strong> Resting buy and sell orders sitting on the Depth of Market (DOM) waiting to be filled at a specific price. Passive orders absorb momentum and create structural floors or ceilings.</li>
  <li><strong>Aggressive Order Flow (Market Orders):</strong> Urgent buy and sell orders that cross the bid-ask spread to execute immediately. Aggressive orders drive price movement and break market structure.</li>
</ul>

<h3>Location vs. Confirmation</h3>
<p>Trading is a technical skill—never a get-rich-quick formula sold by hype influencers. Smart Money Concepts and ICT teach you <strong>where</strong> liquidity rests (location). Institutional Order Flow tools—<strong>Liquidity Heatmaps, Volume Profile, Delta, Footprint Charts, and Net Gamma Exposure (GEX)</strong>—show you <strong>who</strong> is in control when price arrives at that location. Traders who combine structural location with real order flow confirmation eliminate guesswork and gain a measurable edge over single-layer chart traders.</p>
""",
        "example": """
<strong>Why Two Identical FVGs Behave Differently:</strong><br>
- <strong>Unfiltered FVG (Retail Trap):</strong> Price retraces into a 15M Bearish FVG, but aggressive buying delta surges (+2,400 net contracts), no resting sell wall exists on the heatmap, and options dealers sit in Negative Gamma. Price slices straight through the FVG.<br>
- <strong>Order-Flow Validated FVG (Institutional Setup):</strong> Price taps the exact same FVG aligned with a Low Volume Node (LVN), hits a stacked Ask wall on the Heatmap, and prints negative Delta Divergence on the Footprint chart—confirming real absorption before reversing.
""",
        "diagram": "",
        "quiz": {
            "question": "In institutional market microstructure, what is the critical functional difference between an ICT Fair Value Gap and Order Flow telemetry?",
            "options": [
                "An FVG guarantees reversal 100% of the time, whereas Order Flow only measures broker commissions.",
                "ICT/SMC identifies structural locations of potential interest, while Order Flow measures real-time passive liquidity and aggressive buyer/seller intent at that location.",
                "Order Flow replaces stop losses so traders never take losing positions.",
                "Fair Value Gaps only exist in Spot Forex while Order Flow only exists in cryptocurrency."
            ],
            "correct": 1,
            "explanation": "Structural boxes define where liquidity or imbalances formed historically; Order Flow reveals whether institutional participants are actively absorbing or driving price at that exact moment."
        }
    },
    {
        "id": "of2",
        "level": "advanced",
        "levelTitle": "Institutional: Order Flow & Microstructure",
        "lessonNum": 2,
        "globalNum": 42,
        "stageNum": 6,
        "stageTitle": "Order Flow, Microstructure & GEX",
        "isDraft": False,
        "title": "Volume Profile & Auction Market Theory (POC, VAH/VAL & LVNs)",
        "summary": "Read horizontal Volume Profile distributions—identifying the Point of Control (POC), 70% Value Area (VAH/VAL), High Volume Nodes, and Low Volume Nodes for precision entries.",
        "objectives": [
            "Differentiate horizontal Volume Profile (volume at price) from standard vertical volume bars (volume over time).",
            "Map Point of Control (POC), Value Area High (VAH), and Value Area Low (VAL) across session and composite profiles.",
            "Use Low Volume Nodes (LVNs) and Naked POCs (nPOCs) to validate Fair Value Gaps and institutional inflection levels."
        ],
        "content": """
<p>Standard volume histograms beneath a chart only show how much volume traded during a given time interval. <strong>Volume Profile</strong> rotates that histogram onto the vertical price axis—exposing the exact price levels where institutions built positions versus prices the market violently rejected.</p>

<h3>Core Anatomy of a Volume Profile</h3>
<ul>
  <li><strong>Point of Control (POC):</strong> The single price level with the highest traded volume in the session or range. It represents peak consensus fair value and frequently acts as a magnetic target. Unvisited prior-day POCs are called <strong>Naked POCs (nPOCs)</strong>.</li>
  <li><strong>Value Area (VAH &amp; VAL):</strong> The price zone encompassing roughly <strong>70% of total traded volume</strong> around the POC, bounded by the Value Area High (VAH) and Value Area Low (VAL).</li>
  <li><strong>High Volume Nodes (HVNs):</strong> Bulges on the profile indicating price acceptance and two-sided balance. Avoid initiating breakout trades inside dense HVNs where chop thrives.</li>
  <li><strong>Low Volume Nodes (LVNs):</strong> Thin valleys on the profile where price moved rapidly with minimal transaction agreement. LVNs frequently align precisely with ICT Fair Value Gaps and act as crisp rejection or acceleration zones.</li>
</ul>

<h3>Auction Rotations &amp; Anchored VWAP</h3>
<p>According to Auction Market Theory, price alternates between <strong>Balance</strong> (rotating inside VAH–VAL) and <strong>Imbalance</strong> (trending cleanly through LVNs toward a new Value Area). Pairing session Volume Profiles with <strong>Anchored VWAP</strong> (anchored to session opens, CPI prints, or major sweep lows) gives an objective institutional average cost benchmark.</p>
""",
        "example": """
<strong>Volume Profile + FVG Synergy on Gold Futures (GC) / XAUUSD:</strong><br>
- Prior Day Value Area sits between <strong>$2,634.00 (VAL)</strong> and <strong>$2,648.00 (VAH)</strong>, with POC at $2,641.50.<br>
- Overnight London sweeps up to $2,654.00, then breaks down through a thin LVN between $2,649.00 and $2,646.00.<br>
- When price retraces back to $2,647.50, three independent factors align: Prior Day VAH + Low Volume Node + 15M Bearish FVG—producing a high-conviction short down toward the $2,641.50 nPOC.
""",
        "diagram": "",
        "quiz": {
            "question": "In Volume Profile analysis, why do Low Volume Nodes (LVNs) frequently provide sharp rejection entries when aligned with a Fair Value Gap?",
            "options": [
                "Because LVNs represent maximum fair-value consolidation where institutions trade sideways for days.",
                "Because LVNs mark price zones of unfairness where aggressive volume pushed through rapidly, leaving minimal accepted liquidity and high likelihood of fast rejection or traversal.",
                "Because brokers charge zero spread inside Low Volume Nodes.",
                "Because an LVN automatically triggers a margin call on short sellers."
            ],
            "correct": 1,
            "explanation": "Low Volume Nodes indicate prices the market previously rejected or traversed impulsively; when price returns to an LVN, institutions often defend the imbalance rather than accepting value there."
        }
    },
    {
        "id": "of3",
        "level": "advanced",
        "levelTitle": "Institutional: Order Flow & Microstructure",
        "lessonNum": 3,
        "globalNum": 43,
        "stageNum": 6,
        "stageTitle": "Order Flow, Microstructure & GEX",
        "isDraft": False,
        "title": "Liquidity Heatmaps & Depth of Market (DOM)",
        "summary": "Visualize live resting limit orders across price and time using Liquidity Heatmaps—distinguishing genuine institutional absorption walls from pulled orders and spoofing.",
        "objectives": [
            "Read Depth of Market (DOM) Liquidity Heatmaps where color intensity maps resting limit order size over time.",
            "Distinguish authentic Liquidity Stacking from deceptive Liquidity Pulling and spoofing behavior.",
            "Combine heatmap resting liquidity shelves with ICT Equal Highs/Lows to verify sweep exhaustion."
        ],
        "content": """
<p>Candlestick charts only show trades that have <em>already executed</em>. A <strong>Liquidity Heatmap</strong> (such as Bookmap-style order book visualization) reveals the hidden half of the market: <strong>limit orders currently resting on the exchange order book</strong> waiting to be hit.</p>

<h3>Reading the Heatmap Canvas</h3>
<ul>
  <li><strong>Bright Liquidity Bands:</strong> Horizontal bright amber, red, or cyan bands show massive resting limit bids (below price) or resting limit offers (above price) sitting on the Depth of Market (DOM).</li>
  <li><strong>Resting Liquidity as a Magnet:</strong> Large institutions need counterparty liquidity to fill multi-hundred-lot positions. Price naturally gravitates toward large resting heatmap bands, especially when they sit just behind obvious swing highs or lows.</li>
</ul>

<h3>Stacking vs. Pulling &amp; Spoofing</h3>
<ol>
  <li><strong>Liquidity Stacking (Genuine Defense):</strong> As price approaches a bright Ask wall, additional limit sell orders keep adding to the book without flinching. When aggressive buyers hit that wall and price stalls, institutional passive absorption is underway.</li>
  <li><strong>Liquidity Pulling (Breakout Fuel):</strong> Right before price touches a bright offer wall, those resting limit orders suddenly vanish (darkening on the heatmap). Pulling reveals the wall was passive bait or defensive retreat—allowing price to slice right through.</li>
</ol>
""",
        "example": """
<strong>Reading Heatmap Behavior at Previous Day High (PDH):</strong><br>
- ES / Gold Futures approaches PDH where <strong>480 resting Ask contracts</strong> illuminate brightly 3 ticks above the high.<br>
- <strong>Scenario 1 (Pulling):</strong> 2 ticks away, the 480 contracts vanish down to 40 contracts. Do NOT short the PDH—momentum breaks upward cleanly.<br>
- <strong>Scenario 2 (Stacking &amp; Absorption):</strong> The 480-contract band swells to 720 contracts as price sweeps PDH, hundreds of market buys print into the wall, yet price cannot tick higher—signaling clean institutional sell absorption.
""",
        "diagram": "",
        "quiz": {
            "question": "If a bright resting Ask liquidity wall on a Liquidity Heatmap suddenly vanishes right before price reaches it, what does that 'pulling' behavior signify?",
            "options": [
                "Guaranteed reversal resistance that should be shorted immediately with a tight stop.",
                "That the resting limit supply was withdrawn or spoofed, reducing overhead resistance and increasing the odds of upward breakout continuation.",
                "That the exchange has closed for the weekend.",
                "That net gamma exposure has flipped instantaneously to zero."
            ],
            "correct": 1,
            "explanation": "When resting limit orders pull away as price approaches, the opposing liquidity barrier disappears, often allowing aggressive market orders to push price straight through."
        }
    },
    {
        "id": "of4",
        "level": "advanced",
        "levelTitle": "Institutional: Order Flow & Microstructure",
        "lessonNum": 4,
        "globalNum": 44,
        "stageNum": 6,
        "stageTitle": "Order Flow, Microstructure & GEX",
        "isDraft": False,
        "title": "Aggressive Delta, Cumulative Volume Delta & Big Trades",
        "summary": "Measure real buyer versus seller urgency using Bar Delta, Cumulative Volume Delta (CVD), Big Trades institutional prints, and Absorption Divergences.",
        "objectives": [
            "Compute Volume Delta (Aggressive Ask Volume minus Aggressive Bid Volume) and track Cumulative Volume Delta (CVD).",
            "Spot Delta Divergence and Passive Absorption at liquidity sweeps to catch trapped breakout traders.",
            "Interpret Big Trades bubbles to differentiate institutional initiative drive from retail stop-run exhaustion."
        ],
        "content": """
<p>Every trade requires both a buyer and a seller, yet markets move based on <strong>who is more urgent</strong>. <strong>Volume Delta</strong> measures net execution aggression: contracts traded via market buys at the Ask minus contracts traded via market sells at the Bid.</p>

<h3>Bar Delta, CVD &amp; Big Trades</h3>
<ul>
  <li><strong>Positive vs. Negative Delta:</strong> Positive delta means aggressive buyers dominated market orders; negative delta means aggressive sellers hit the bid more heavily.</li>
  <li><strong>Cumulative Volume Delta (CVD):</strong> A running cumulative line of delta across the session, showing whether aggressive order flow confirms price structure or diverges from it.</li>
  <li><strong>Big Trades (Institutional Prints):</strong> Large single-sweep or block market orders plotted as scaled bubbles directly on the chart—exposing exact prices where major players executed urgent size.</li>
</ul>

<h3>Two Critical Order Flow Signals</h3>
<ol>
  <li><strong>Delta Divergence (Trap Detection):</strong> Price pushes to a slightly higher high above Equal Highs, yet CVD prints a visibly lower high—revealing exhausted buying and heavy passive limit sellers absorbing market buys.</li>
  <li><strong>Passive Absorption:</strong> Massive positive Big Trades delta hits a key resistance or Bearish OB, yet the candle fails to advance and closes weak—proving resting institutional limit sellers absorbed every aggressive buyer before driving price down.</li>
</ol>
""",
        "example": """
<strong>Spotting Trapped Buyers with Big Trades Delta:</strong><br>
- At 08:30 EST, price sweeps 8 ticks above Asian High.<br>
- <strong>Big Trades Indicator:</strong> Prints an oversized green bubble showing <strong>+920 net contracts</strong> lifting the Ask at the exact high tick.<br>
- Despite massive aggressive buying, the 5M candle closes back below the Asian High with a long upper wick, and CVD drops sharply negative on the next bar—trapping all 920 breakout contracts underwater and fueling a sharp downward expansion.
""",
        "diagram": "",
        "quiz": {
            "question": "If price breaks slightly above a swing high while Cumulative Volume Delta (CVD) makes a lower high and large positive Big Trades fail to push price higher, what is occurring?",
            "options": [
                "Unchecked bullish trend momentum with zero overhead supply.",
                "Passive institutional limit selling is absorbing aggressive breakout buyers (Delta Divergence / Absorption), signaling high reversal risk.",
                "All limit orders have been converted into overnight swap fees.",
                "The asset is guaranteed to double in value within 24 hours."
            ],
            "correct": 1,
            "explanation": "Heavy positive aggressive delta accompanied by price stalling or failing to expand indicates passive limit sellers absorbing demand, trapping late buyers at the high."
        }
    },
    {
        "id": "of5",
        "level": "advanced",
        "levelTitle": "Institutional: Order Flow & Microstructure",
        "lessonNum": 5,
        "globalNum": 45,
        "stageNum": 6,
        "stageTitle": "Order Flow, Microstructure & GEX",
        "isDraft": False,
        "title": "Footprint Charts & Bid/Ask Cluster Anatomy",
        "summary": "X-ray inside every candlestick using Bid x Ask Footprint clusters—spotting 300%+ Diagonal Imbalances, Stacked Imbalances, Candle POCs, and Unfinished Auctions.",
        "objectives": [
            "Read a Bid x Ask Footprint candle (Volume traded at Bid on left vs. Ask on right).",
            "Identify 300%+ Diagonal Imbalances and Stacked Imbalances (3+ consecutive levels) as institutional defense zones.",
            "Distinguish Finished Auctions (0 print at extreme) from Unfinished Auctions (magnet levels for retests)."
        ],
        "content": """
<p>A standard candlestick only displays four numbers: Open, High, Low, and Close. A <strong>Footprint Chart</strong> opens up the inside of the candle, displaying the exact volume traded at the Bid (left) and at the Ask (right) at every single price tick.</p>

<h3>Diagonal Imbalances &amp; Stacked Imbalances</h3>
<ul>
  <li><strong>Diagonal Comparison:</strong> Because buyers execute at the Ask (one tick higher) and sellers hit the Bid (one tick lower), Footprint algorithms compare <code>Ask(P)</code> diagonally against <code>Bid(P - 1 tick)</code>. When one side exceeds the other by <strong>300% or more</strong>, a Buying or Selling Imbalance lights up.</li>
  <li><strong>Stacked Imbalances:</strong> When <strong>3 or more consecutive price ticks</strong> print diagonal imbalances in the same direction inside a displacement candle, it proves sustained institutional urgency. Stacked imbalances often sit directly inside ICT Fair Value Gaps and act as high-probability retest zones.</li>
</ul>

<h3>Candle Extremes: Finished vs. Unfinished Auctions</h3>
<p>At a clean swing high reversal, you want to see a <strong>Finished Auction</strong> (for example, <code>0 x 35</code> at the very top tick—no remaining aggressive sellers or complete exhaustion) accompanied by heavy trapped positive delta just below the wick tip. Conversely, an <strong>Unfinished Auction</strong> (non-zero prints on both Bid and Ask at the candle extreme) frequently acts like an open magnet that price returns to clear.</p>
""",
        "example": """
<strong>Footprint Confirmation Inside a Sweep Candle:</strong><br>
- Candle 1 sweeps resistance: High tick shows <code>0 x 42</code> (exhaustion), one tick lower shows <code>110 x 680</code> (trapped late buyers), total candle delta flips negative (-340).<br>
- Candle 2 displaces downward: Prints <strong>4 consecutive Stacked Sell Imbalances</strong> (e.g., <code>420 x 85</code>, <code>390 x 70</code>, <code>510 x 95</code>, <code>460 x 80</code>) overlapping a 5M Bearish FVG.<br>
- Trader enters short on the FVG / Stacked Imbalance retest with objective invalidation directly above Candle 1's sweep high.
""",
        "diagram": "",
        "quiz": {
            "question": "In a Bid x Ask Footprint chart, how is a Diagonal Buying Imbalance calculated between adjacent price ticks?",
            "options": [
                "By dividing the candle's closing price by the 200-period moving average.",
                "By comparing Bid volume at price P against Bid volume two days earlier.",
                "By comparing aggressive Ask volume at price P diagonally against Bid volume one tick lower (P - 1 tick), typically flagging ratios of 300% or higher.",
                "By subtracting overnight swap charges from the candle's high price."
            ],
            "correct": 2,
            "explanation": "Because the Ask sits one tick above the Bid in an active order book, Footprint charts compare Ask volume diagonally against the Bid volume one tick below."
        }
    },
    {
        "id": "of6",
        "level": "advanced",
        "levelTitle": "Institutional: Order Flow & Microstructure",
        "lessonNum": 6,
        "globalNum": 46,
        "stageNum": 6,
        "stageTitle": "Order Flow, Microstructure & GEX",
        "isDraft": False,
        "title": "Options Mechanics & Net Gamma Exposure (GEX)",
        "summary": "Decode options market-maker delta hedging via Net Gamma Exposure (GEX)—identifying Positive Gamma pinning regimes, Negative Gamma volatility expansions, Gamma Flips, and Call/Put Walls.",
        "objectives": [
            "Understand why options market makers hedge dynamically and how their flows stabilize or destabilize price.",
            "Contrast Positive Gamma (+GEX) mean-reversion/pinning regimes against Negative Gamma (-GEX) trend acceleration.",
            "Locate the Gamma Flip level, Call Walls, and Put Walls on SPX and Gold (GC/GLD) options chains to select the right strategy."
        ],
        "content": """
<p>In modern equity indices (SPX/ES) and major commodities (COMEX Gold <code>GC</code> and <code>GLD</code> ETF options), options market makers control massive notional hedging flows. Because dealers seek to remain <strong>delta-neutral</strong> rather than predicting direction, their forced hedging creates predictable volatility regimes quantified by <strong>Net Gamma Exposure (GEX)</strong>.</p>

<h3>Positive Gamma (+GEX) vs. Negative Gamma (-GEX) Regimes</h3>
<ul>
  <li><strong>Positive Gamma Regime (+GEX — Above Gamma Flip):</strong> Dealers are net long gamma. As price rises, dealer delta increases, forcing them to <strong>sell</strong> underlying futures/spot; as price falls, they must <strong>buy</strong>. This counter-trend hedging dampens volatility, causes breakouts to fail, and pins price toward major <strong>Call Walls</strong> or high-GEX strikes—ideal for <em>Mean Reversion and fading sweep extremes</em>.</li>
  <li><strong>Negative Gamma Regime (-GEX — Below Gamma Flip):</strong> Dealers are net short gamma. As price drops, dealers are forced to <strong>sell even more</strong> into weakness; as price rises, they must <strong>buy into strength</strong>. Hedging flows amplify directional moves, producing explosive breakouts, wide intraday ranges, and deep stop runs—ideal for <em>Momentum and Trend Displacement models</em>.</li>
</ul>

<h3>Key Structural GEX Levels</h3>
<p>Map three daily anchors before the New York open: (1) <strong>Gamma Flip (Zero Gamma):</strong> The regime boundary separating calm pinning from volatile expansion; (2) <strong>Call Wall:</strong> The strike with peak positive call gamma, acting as strong overhead pinning/resistance; (3) <strong>Put Wall:</strong> Major downside gamma concentration acting as a volatility magnet or support floor.</p>
""",
        "example": """
<strong>Applying GEX Regime Filtering to Intraday Execution:</strong><br>
- <strong>SPX GEX Morning Read:</strong> Spot SPX opens at 6,010, well <em>above</em> the 5,975 Gamma Flip, with a massive +GEX Call Wall at 6,030.<br>
- <strong>Tactical Adjustment:</strong> Instead of chasing a breakout above 6,028 expecting a 100-point rally, the trader respects the +GEX dampening regime, watches Heatmap Ask stacking + Delta Divergence at 6,030, and fades back toward the Session POC.<br>
- <strong>Gold (GC / GLD) Parallel:</strong> When COMEX Gold options sit heavily long-gamma around a round strike like $2,650 or $2,700 before NY expiry, Spot Gold frequently pins near that level until options roll off.
""",
        "diagram": "",
        "quiz": {
            "question": "How do options market-maker hedging flows affect price action when the market trades inside a Positive Net Gamma (+GEX) regime?",
            "options": [
                "Dealers must buy into rallies and sell into drops, creating explosive runaway volatility.",
                "Dealers sell into rallies and buy into dips to stay delta-neutral, suppressing volatility and promoting mean reversion and strike pinning.",
                "Options contracts are cancelled automatically until the next calendar month.",
                "Brokers widen FX spreads to 50 pips regardless of session hours."
            ],
            "correct": 1,
            "explanation": "In a +GEX regime, dealers' hedging trades oppose directional moves (buying dips, selling rips), dampening volatility and pinning price toward high-gamma strikes like the Call Wall."
        }
    },
    {
        "id": "of7",
        "level": "advanced",
        "levelTitle": "Institutional: Order Flow & Microstructure",
        "lessonNum": 7,
        "globalNum": 47,
        "stageNum": 6,
        "stageTitle": "Order Flow, Microstructure & GEX",
        "isDraft": False,
        "title": "The Unified Confluence Stack: ICT + Order Flow + GEX",
        "summary": "Synthesize all five professional edge pillars—GEX Volatility Regime, ICT Liquidity/Killzones, Volume Profile LVN/POC, Heatmap Depth, and Footprint/Delta Absorption—into one cohesive execution protocol.",
        "objectives": [
            "Execute the 5-Layer Confluence Checklist from macro regime down to tick-level footprint trigger.",
            "Filter out low-probability standalone ICT setups when order flow and GEX regimes disagree.",
            "Enforce mathematical stop placement behind absorbed liquidity walls with strict 1%–2% risk caps."
        ],
        "content": """
<p>Single-tool traders constantly suffer blind spots: pure chartists cannot see absorption inside a candle, while pure DOM scalpers often lose perspective of higher-timeframe liquidity draws. Combining <strong>ICT Structure</strong> with <strong>Order Flow and GEX</strong> gives you full-spectrum market vision.</p>

<h3>The 5-Layer Institutional Confluence Stack</h3>
<ol>
  <li><strong>Layer 1 — Volatility &amp; Macro Regime (GEX + Yields/DXY):</strong> Determine whether +GEX (fade extremes / mean revert) or -GEX (ride displacement / breakouts) governs the session, alongside US 10Y real yields for Gold.</li>
  <li><strong>Layer 2 — Structural Location (ICT + Volume Profile):</strong> Wait exclusively at high-probability zones during London or NY Killzones where an HTF Liquidity Pool, FVG, or Order Block overlaps a Volume Profile LVN, VAH/VAL, or Naked POC.</li>
  <li><strong>Layer 3 — Resting Intent (Liquidity Heatmap):</strong> Verify whether genuine passive limit orders are stacked at the zone—and cancel any fade idea if resting walls pull away.</li>
  <li><strong>Layer 4 — Execution Trigger (Delta, Big Trades &amp; Footprint):</strong> Demand real-time proof inside the sweep or retest candle: Delta Divergence, Big Trades absorption without follow-through, and a 300%+ Stacked Imbalance confirming directional shift.</li>
  <li><strong>Layer 5 — Capital Governance (Math &amp; Invalidation):</strong> Place structural stop loss cleanly behind the swept liquidity/heatmap wall, size at &le; 1.0%–2.0% equity risk, and target the opposing POC or External Liquidity Pool for &ge; 1:2.5 R:R.</li>
</ol>
""",
        "example": """
<strong>Full 5-Layer Trade Walkthrough (NY AM Killzone):</strong><br>
- <strong>Layer 1 (Regime):</strong> +GEX regime below Call Wall; DXY tapping HTF resistance.<br>
- <strong>Layer 2 (Location):</strong> London High swept; 15M Bearish FVG aligns with Prior Day VAH &amp; LVN.<br>
- <strong>Layer 3 (Heatmap):</strong> Bright Ask liquidity stacked at the sweep high without pulling.<br>
- <strong>Layer 4 (Trigger):</strong> Footprint prints <code>0 x 38</code> finished auction at top, negative delta divergence, and a 3-level Stacked Sell Imbalance down.<br>
- <strong>Layer 5 (Execution):</strong> Short on retest of Stacked Imbalance/FVG, 1.0% risk, SL above sweep high, TP at Session POC (+3.4R winner).
""",
        "diagram": "",
        "quiz": {
            "question": "In the 5-Layer Unified Confluence Stack, what is the required sequence before committing capital at an ICT Liquidity Pool or FVG?",
            "options": [
                "Place blind limit orders at every FVG on the 1M chart without checking session time or volume.",
                "Verify the GEX/macro regime, confirm structural alignment with Volume Profile (LVN/VAH/VAL), observe resting Heatmap depth, and wait for Footprint/Delta absorption before sizing with strict 1–2% risk.",
                "Wait until a trade is already +200 pips away and double lot sizes manually.",
                "Disable stop losses whenever Cumulative Volume Delta is positive."
            ],
            "correct": 1,
            "explanation": "The 5-Layer stack filters static chart zones through regime (GEX), location (ICT + Volume Profile), resting intent (Heatmap), and live execution proof (Footprint/Delta) under strict risk governance."
        }
    },
    {
        "id": "of8",
        "level": "advanced",
        "levelTitle": "Institutional: Order Flow & Microstructure",
        "lessonNum": 8,
        "globalNum": 48,
        "stageNum": 6,
        "stageTitle": "Order Flow, Microstructure & GEX",
        "isDraft": False,
        "title": "Cross-Market Tape Reading Lab: Futures (ES/SPX/GC) & Spot Gold",
        "summary": "Translate centralized CME Futures Order Flow (COMEX GC Gold & E-mini ES/SPX) and SPX GEX context into disciplined Spot Gold (XAUUSD) execution on MT5 with EFP basis mapping.",
        "objectives": [
            "Understand why OTC Spot FX/MT5 lacks centralized depth-of-market data and why professionals read CME Futures (GC/ES).",
            "Compute the Exchange-for-Physical (EFP) basis offset to translate COMEX GC Volume Profile and Heatmap levels accurately onto XAUUSD.",
            "Execute a repeatable 15-minute Pre-Session Institutional Preparation Routine before London and New York opens."
        ],
        "content": """
<p>Spot Gold (<code>XAUUSD</code>) and Forex CFDs on MetaTrader 5 trade Over-the-Counter (OTC), meaning MT5 only displays broker <em>tick volume</em> rather than a centralized exchange order book. To unlock true Depth of Market, Footprint, and Volume Profile data for Gold, institutional traders read centralized <strong>CME COMEX Gold Futures (<code>GC</code>)</strong> alongside <strong>E-mini S&amp;P 500 (<code>ES</code>) / SPX GEX</strong>.</p>

<h3>Mapping COMEX GC Futures to Spot XAUUSD (The Basis Offset)</h3>
<p>COMEX Gold Futures typically trade at a modest premium (the <strong>EFP / Futures Basis</strong>, driven by interest rates and storage/delivery carry) above Spot Gold. Before each session, compute the exact offset:</p>
<p><code>Basis Offset = Current GC Futures Price - Current XAUUSD Spot Price</code></p>
<p>Subtract that offset from any institutional <code>GC</code> POC, Value Area High/Low, or Heatmap wall to project the exact level onto your MT5 <code>XAUUSD</code> chart.</p>

<h3>The 15-Minute Pre-Session Institutional Routine</h3>
<ol>
  <li><strong>Macro &amp; GEX Check:</strong> Note SPX Gamma Flip / Call-Put Walls (overall market risk appetite) and US 10Y TIPS / DXY trend.</li>
  <li><strong>Profile Levels:</strong> Mark Prior Day VAH, VAL, nPOC, and key LVNs on <code>GC</code> and translate via EFP basis to <code>XAUUSD</code>.</li>
  <li><strong>Killzone Execution:</strong> Watch <code>GC</code> Heatmap and Footprint Delta exclusively during London (07:00–10:00 UTC) and NY AM (12:00–15:00 UTC), executing cleanly on MT5 within your 1% risk &amp; 3% daily loss governor.</li>
</ol>
""",
        "example": """
<strong>Pre-NY Basis Translation (GC Futures -&gt; MT5 XAUUSD):</strong><br>
- At 11:45 UTC: COMEX <code>GC</code> trades at <strong>$2,664.20</strong> while Spot <code>XAUUSD</code> trades at <strong>$2,650.00</strong> &rarr; Basis Offset = <strong>+$14.20</strong>.<br>
- On COMEX <code>GC</code>, a massive resting Heatmap Ask wall + Prior Day VAH + LVN sits at <strong>$2,672.50</strong>.<br>
- Translated Spot Level = $2,672.50 - $14.20 = <strong>$2,658.30 on XAUUSD</strong>.<br>
- When Spot spikes to $2,658.50 during NY Open while <code>GC</code> prints Big Trades absorption and Stacked Sell Imbalances at $2,672.70, you execute Short on MT5 with precision backed by real exchange telemetry.
""",
        "diagram": "",
        "quiz": {
            "question": "If COMEX Gold Futures (GC) trades at $2,665.00 while Spot Gold (XAUUSD) trades at $2,651.00 (a +$14.00 futures basis), where does a GC Volume Profile Naked POC at $2,644.00 map onto your MT5 XAUUSD chart?",
            "options": [
                "$2,658.00",
                "$2,630.00",
                "$2,644.00",
                "$2,679.00"
            ],
            "correct": 1,
            "explanation": "Subtract the +$14.00 futures basis offset from the GC level: $2,644.00 - $14.00 = $2,630.00 on Spot XAUUSD."
        }
    },
]


NEW_GLOSSARY_TERMS = [
    {
        "term": "Order Flow",
        "category": "Order Flow & Volume Profile",
        "definition": "The real-time study of executed market orders (aggressive buyers and sellers) interacting with resting limit orders on the order book (passive liquidity), revealing institutional absorption, urgency, and trapped participants.",
        "example": "Rather than shorting a resistance line blindly, waiting for negative Delta Divergence and resting Ask absorption on the order flow.",
        "relatedLessonId": "of1"
    },
    {
        "term": "Auction Market Theory (AMT)",
        "category": "Order Flow & Volume Profile",
        "definition": "The foundational market framework viewing financial markets as continuous two-way auctions that alternate between periods of balance (fair-value consolidation) and imbalance (directional price discovery).",
        "example": "Price rotating sideways inside a Value Area represents balance; an impulsive move through a Low Volume Node represents imbalance.",
        "relatedLessonId": "of2"
    },
    {
        "term": "Volume Profile",
        "category": "Order Flow & Volume Profile",
        "definition": "A horizontal volume histogram plotted along the price axis rather than time, displaying exactly how many contracts traded at each price level over a session or swing.",
        "example": "Using the prior day's Volume Profile to mark VAH, POC, and VAL before the New York open.",
        "relatedLessonId": "of2"
    },
    {
        "term": "Point of Control (POC)",
        "category": "Order Flow & Volume Profile",
        "definition": "The single price level on a Volume Profile or inside a Footprint candle where the highest volume of contracts traded during the selected period, acting as peak consensus fair value.",
        "example": "Price sweeping a session high and reverting directly back to the Session POC.",
        "relatedLessonId": "of2"
    },
    {
        "term": "Naked Point of Control (nPOC)",
        "category": "Order Flow & Volume Profile",
        "definition": "A Point of Control from a previous trading session that price has not yet revisited in subsequent sessions, frequently serving as a high-probability institutional draw on liquidity.",
        "example": "Targeting yesterday's untouched nPOC at $2,641.50 after a bearish sweep reversal.",
        "relatedLessonId": "of2"
    },
    {
        "term": "Value Area (VAH / VAL)",
        "category": "Order Flow & Volume Profile",
        "definition": "The price range containing approximately 70% of total traded volume around the Point of Control, bounded at the top by Value Area High (VAH) and at the bottom by Value Area Low (VAL).",
        "example": "Fading a failed breakout above VAH back into the Value Area toward the POC.",
        "relatedLessonId": "of2"
    },
    {
        "term": "High Volume Node (HVN)",
        "category": "Order Flow & Volume Profile",
        "definition": "A pronounced volume peak on a Volume Profile representing heavy two-sided trade acceptance and balance where price tends to slow down and consolidate.",
        "example": "Avoiding breakout entries directly inside a dense HVN cluster.",
        "relatedLessonId": "of2"
    },
    {
        "term": "Low Volume Node (LVN)",
        "category": "Order Flow & Volume Profile",
        "definition": "A thin volume valley on a Volume Profile where price previously traversed rapidly with minimal two-sided agreement; LVNs often align with Fair Value Gaps and act as crisp rejection zones.",
        "example": "Entering a pullback where a 15M FVG overlaps a Volume Profile LVN.",
        "relatedLessonId": "of2"
    },
    {
        "term": "Anchored VWAP",
        "category": "Order Flow & Volume Profile",
        "definition": "Volume-Weighted Average Price anchored from a specific significant starting bar (such as a major swing low, FOMC print, or session open) rather than a fixed daily reset.",
        "example": "Anchoring VWAP to a CPI spike low to track institutional average entry cost across the trend.",
        "relatedLessonId": "of2"
    },
    {
        "term": "Liquidity Heatmap",
        "category": "Order Flow & Volume Profile",
        "definition": "A Bookmap-style time-by-price visual map displaying the size and persistence of resting limit orders across the Depth of Market (DOM) as color-intensity heat bands.",
        "example": "Spotting a bright 500-contract resting Ask wall three ticks above Previous Day High.",
        "relatedLessonId": "of3"
    },
    {
        "term": "Depth of Market (DOM)",
        "category": "Order Flow & Volume Profile",
        "definition": "The live electronic order book displaying pending limit buy (Bid) and limit sell (Ask) quantities queued at each discrete price level.",
        "example": "Observing bid sizes stacking on the DOM ladder as price approaches structural support.",
        "relatedLessonId": "of3"
    },
    {
        "term": "Liquidity Stacking & Pulling",
        "category": "Order Flow & Volume Profile",
        "definition": "Stacking occurs when resting limit orders increase as price approaches a level (signaling real defense), whereas Pulling occurs when resting orders are cancelled right before contact (often fueling a breakout).",
        "example": "Cancelling a short trade when a large Ask wall pulls away two ticks before touch.",
        "relatedLessonId": "of3"
    },
    {
        "term": "Volume Delta",
        "category": "Footprint & Delta",
        "definition": "The net difference between aggressive buying volume executed at the Ask and aggressive selling volume executed at the Bid within a candle or price level (Ask Volume minus Bid Volume).",
        "example": "A candle closing down despite +450 positive delta suggests buyers were absorbed at the highs.",
        "relatedLessonId": "of4"
    },
    {
        "term": "Cumulative Volume Delta (CVD)",
        "category": "Footprint & Delta",
        "definition": "A continuous running sum of Volume Delta across candles, plotting net aggressive buyer versus seller pressure throughout a trading session.",
        "example": "Comparing CVD swings against price swings to identify hidden institutional absorption.",
        "relatedLessonId": "of4"
    },
    {
        "term": "Delta Divergence",
        "category": "Footprint & Delta",
        "definition": "A directional discrepancy where price makes a new swing high (or low) while Cumulative Volume Delta fails to confirm with a higher high (or lower low), exposing absorption of aggressive market orders.",
        "example": "Price ticks above Equal Highs while CVD prints a sharply lower high, preceding a bearish MSS.",
        "relatedLessonId": "of4"
    },
    {
        "term": "Passive Absorption",
        "category": "Footprint & Delta",
        "definition": "A microstructure event where large resting limit orders absorb heavy aggressive market orders at a key level without allowing price to advance further, frequently preceding sharp reversals.",
        "example": "Hundreds of aggressive buy contracts hitting a stacked Ask wall at resistance with zero upward price displacement.",
        "relatedLessonId": "of4"
    },
    {
        "term": "Big Trades (Institutional Prints)",
        "category": "Footprint & Delta",
        "definition": "Large single or clustered market orders exceeding a high contract threshold, plotted on charts to pinpoint where urgent institutional volume entered or got trapped.",
        "example": "A massive green Big Trades print trapped inside the upper wick of a liquidity sweep candle.",
        "relatedLessonId": "of4"
    },
    {
        "term": "Footprint Chart (Bid x Ask Cluster)",
        "category": "Footprint & Delta",
        "definition": "An internal candlestick visualization showing the exact contract volume executed at the Bid (left column) versus the Ask (right column) at every price tick inside each candle.",
        "example": "Inspecting a 5M Footprint candle to verify selling imbalances and negative delta inside an FVG.",
        "relatedLessonId": "of5"
    },
    {
        "term": "Diagonal & Stacked Imbalance",
        "category": "Footprint & Delta",
        "definition": "A Diagonal Imbalance occurs when Ask(P) exceeds Bid(P - 1 tick) by 300%+ (or vice versa); three or more consecutive imbalances form a Stacked Imbalance that acts as strong institutional defense.",
        "example": "Waiting for price to retest a 4-level Stacked Sell Imbalance inside a Bearish FVG.",
        "relatedLessonId": "of5"
    },
    {
        "term": "Unfinished Auction",
        "category": "Footprint & Delta",
        "definition": "A Footprint condition where both Bid and Ask print non-zero volume at the exact high or low tick of a candle, indicating incomplete two-sided price discovery that markets frequently revisit.",
        "example": "Marking an Unfinished Auction low on the 15M Footprint as an intraday target magnet.",
        "relatedLessonId": "of5"
    },
    {
        "term": "Net Gamma Exposure (GEX)",
        "category": "Options & GEX",
        "definition": "The aggregate net gamma positioning of options dealers across strikes, determining whether dynamic delta hedging dampens volatility (+GEX) or amplifies directional swings (-GEX).",
        "example": "Checking SPX daily GEX before NY Open to decide between mean-reversion fades and trend breakouts.",
        "relatedLessonId": "of6"
    },
    {
        "term": "Gamma Flip (Zero Gamma)",
        "category": "Options & GEX",
        "definition": "The underlying price threshold where dealer Net Gamma Exposure transitions from positive (+GEX, volatility suppression) to negative (-GEX, volatility expansion).",
        "example": "Treating breaks below the SPX Gamma Flip as confirmation for wider trend displacement.",
        "relatedLessonId": "of6"
    },
    {
        "term": "Call Wall & Put Wall",
        "category": "Options & GEX",
        "definition": "The option strike prices holding the largest net positive call gamma (Call Wall, major overhead resistance/pin) or negative put gamma concentration (Put Wall, downside magnet/support).",
        "example": "Taking profit on long setups into a major Call Wall where dealer selling pressure intensifies.",
        "relatedLessonId": "of6"
    },
    {
        "term": "EFP (Exchange for Physical) Basis",
        "category": "Options & GEX",
        "definition": "The price spread between centralized commodity futures (such as COMEX GC Gold Futures) and OTC Spot price (XAUUSD), used to translate Futures Volume Profile and Heatmap levels accurately onto spot charts.",
        "example": "Subtracting a +$14.20 GC-to-XAUUSD basis offset to align a Futures POC onto an MT5 Gold chart.",
        "relatedLessonId": "of8"
    },
]


def main() -> None:
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    lessons = data.get("lessons", [])
    glossary = data.get("glossary", [])

    # 1. Update existing 40 lessons: complete all 7 draft placeholders
    lesson_map = {lesson["globalNum"]: lesson for lesson in lessons}
    for num, patch in COMPLETED_DRAFTS.items():
        if num not in lesson_map:
            raise KeyError(f"Expected Lesson {num} in curriculum-data.json")
        lesson_map[num].update(patch)

    # 2. Upsert Stage 06 lessons (41-48)
    for new_lesson in STAGE_6_LESSONS:
        gnum = new_lesson["globalNum"]
        if gnum in lesson_map:
            lesson_map[gnum].update(new_lesson)
        else:
            lessons.append(new_lesson)
            lesson_map[gnum] = new_lesson

    lessons.sort(key=lambda l: l["globalNum"])
    data["lessons"] = lessons

    # 3. Upsert glossary terms (prevent duplicates by term name)
    existing_terms = {g["term"].lower(): idx for idx, g in enumerate(glossary)}
    for term_obj in NEW_GLOSSARY_TERMS:
        key = term_obj["term"].lower()
        if key in existing_terms:
            glossary[existing_terms[key]] = term_obj
        else:
            glossary.append(term_obj)
            existing_terms[key] = len(glossary) - 1

    data["glossary"] = glossary
    DATA_PATH.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    # 4. Regenerate curriculum-summary.json strictly with summary projection fields
    summary_lessons = [
        {
            "id": l["id"],
            "level": l["level"],
            "levelTitle": l["levelTitle"],
            "lessonNum": l["lessonNum"],
            "globalNum": l["globalNum"],
            "title": l["title"],
            "summary": l["summary"],
        }
        for l in lessons
    ]
    SUMMARY_PATH.write_text(
        json.dumps({"lessons": summary_lessons, "glossary": []}, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )

    draft_count = sum(1 for l in lessons if l.get("isDraft"))
    print(f"Updated {DATA_PATH}: {len(lessons)} lessons ({draft_count} drafts), {len(glossary)} glossary terms.")
    print(f"Updated {SUMMARY_PATH}: {len(summary_lessons)} summary lessons.")


if __name__ == "__main__":
    main()
