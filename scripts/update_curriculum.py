import json

with open("lib/curriculum-data.json", "r", encoding="utf-8") as f:
    data = json.load(f)

lessons = data.get("lessons", [])

# Map by globalNum
lesson_map = {l["globalNum"]: l for l in lessons}

# --- LESSON 5: Understanding Bid, Ask and Spread (Photon Trading & ECN Mechanics) ---
if 5 in lesson_map:
    l5 = lesson_map[5]
    l5["summary"] = "Learn how the bid-ask spread works, how dealing desks exploit retail markups, and why ECN raw spread execution on JustMarkets protects your capital."
    l5["objectives"] = [
        "Define Bid, Ask, and the Spread as your immediate transaction cost.",
        "Differentiate between dealing-desk B-book broker markups and True ECN interbank raw spreads.",
        "Understand how spread volatility during rollover and high-impact news triggers premature stop-outs."
    ]
    l5["content"] = """
<p>In foreign exchange and spot commodities trading, every quote displays two distinct prices: the <strong>Bid</strong> (the price at which you can sell immediately) and the <strong>Ask</strong> (the price at which you can buy immediately). The difference between these two prices is the <strong>Spread</strong>.</p>

<h3>The Real Mechanics of the Spread</h3>
<p>The spread is not an arbitrary fee; it represents the immediate cost of entering a position. When you buy at the Ask price and instantly liquidate at the Bid price, you incur the spread cost. In institutional markets, this spread is measured in fractions of a pip (pipettes).</p>
<ul>
  <li><strong>Interbank Raw Spread (0.0 - 0.2 pips):</strong> What Tier-1 institutions and Prime Brokers pay on high-liquidity instruments like EURUSD and Spot Gold.</li>
  <li><strong>Dealing-Desk (B-Book) Spread (1.8 - 3.5 pips):</strong> What retail market-maker brokers charge by adding an artificial markup over the real price. In extreme volatility, B-book desks artificially widen this spread to trigger retail stop losses.</li>
  <li><strong>True ECN STP Architecture:</strong> Electronic Communication Networks that route client orders directly to interbank liquidity pools without dealing-desk intervention. Traders pay raw interbank spreads plus a transparent, fixed commission per lot.</li>
</ul>

<h3>Why Spread Awareness Is Critical for Your Edge</h3>
<p>If you execute a 1:3 risk-to-reward strategy with a 15-pip stop loss, a 2.5-pip broker markup represents nearly <strong>17% of your entire stop distance</strong>. By switching to a raw-spread ECN broker account (such as JustMarkets MT5 Raw Spread), your spread on major pairs drops to 0.0 to 0.2 pips, preventing premature stop hunts and saving hundreds of dollars in friction costs over an annual trading sample.</p>
"""
    l5["example"] = """
<strong>The ECN Advantage on Spot Gold (XAUUSD):</strong><br>
Suppose Gold is trading at <strong>$2,650.00</strong>.<br>
- <strong>Standard Dealing Desk Broker:</strong> Bid 2,649.80 / Ask 2,650.25 (Spread = 45 cents / 4.5 pips). If your buy stop is at 2,649.50, an artificial spread flare during London open will trigger your stop loss even if the interbank price never touched your level.<br>
- <strong>JustMarkets Raw ECN Account:</strong> Bid 2,649.95 / Ask 2,650.05 (Spread = 10 cents / 1.0 pip). Your stop loss remains safe, and your trade execution is routed straight to liquidity providers with zero conflict of interest.
"""

# --- LESSON 13: Stop-Loss and Take-Profit (Photon Trading Mechanical Invalidation) ---
if 13 in lesson_map:
    l13 = lesson_map[13]
    l13["summary"] = "Master the mechanical invalidation framework from Photon Trading: setting objective stop losses beyond structural invalidation points and targeting institutional liquidity."
    l13["objectives"] = [
        "Define your stop loss objectively based on market structure invalidation, never arbitrary dollar amounts.",
        "Calculate the structural buffer (1-2 pips + spread) to prevent wick-hunt stop outs.",
        "Anchor take-profit targets to opposing liquidity pools for minimum 1:2 and 1:3 Risk-to-Reward expectancy."
    ]
    l13["content"] = """
<p>Professional traders treat the <strong>Stop-Loss (SL)</strong> not as an emotional admission of failure, but as a mathematical boundary where their trade hypothesis is objectively disproven. A <strong>Take-Profit (TP)</strong> is the predetermined structural destination where liquidity will be available to absorb their exit orders.</p>

<h3>The Photon Trading Mechanical Stop-Loss Rule</h3>
<p>Beginners frequently make the mistake of setting a 'round dollar' stop loss (e.g., 'I will risk $50') or an arbitrary round-pip stop (e.g., 'always use 20 pips'). This guarantees failure because the market does not care about your account balance.</p>
<ul>
  <li><strong>The Invalidation Point:</strong> Look at the swing point that confirmed your market structure. If you are entering on a bullish Fair Value Gap following a break of structure, your trade is only invalidated if the candle body closes below the low of that Order Block.</li>
  <li><strong>The Spread Buffer:</strong> Always add 1 to 2 pips plus your broker's current spread below the invalidation wick. This prevents normal interbank market depth fluctuations from prematurely kicking you out of a winning trade.</li>
  <li><strong>Never Move Your Stop Away:</strong> Moving a stop loss further into loss is the number one cause of blown trading accounts. Once placed, a stop loss can only be moved in one direction: trailing into profit.</li>
</ul>

<h3>Targeting Opposing Institutional Liquidity</h3>
<p>Your Take-Profit should never be an arbitrary guess. It must target where liquidity is resting on the higher timeframe: equal highs (EQH), previous day's high (PDH), or an unmitigated Fair Value Gap. This ensures a consistent 1:2, 1:3, or higher Risk-to-Reward ratio.</p>
"""
    l13["example"] = """
<strong>Mechanical Execution Checklist on EURUSD (15m):</strong><br>
- <strong>Structural Low (Invalidation):</strong> 1.08200.<br>
- <strong>Broker Spread on ECN:</strong> 0.2 pips.<br>
- <strong>Buffer:</strong> 1.5 pips.<br>
- <strong>Calculated Stop Loss:</strong> 1.08200 - 0.00017 = <strong>1.08183</strong>.<br>
- <strong>Target (Opposing Buy-side Liquidity):</strong> 1.08783 (+60 pips).<br>
- <strong>Risk:</strong> 20 pips | <strong>Reward:</strong> 60 pips | <strong>R:R:</strong> 1:3.0.<br>
If price sweeps 1.08205 with a sharp wick, your buffer protects your position, allowing you to capture the full 60-pip expansion.
"""

# --- LESSON 15: Candlestick Charts (Photon & ICT Candle Anatomy) ---
if 15 in lesson_map:
    l15 = lesson_map[15]
    l15["summary"] = "Read institutional candlestick anatomy: why candle bodies reveal true volume displacement while wicks expose liquidity sweeps and price rejection."
    l15["objectives"] = [
        "Dissect the difference between candlestick bodies (displacement) and wicks (liquidity probes).",
        "Understand why candle body closes confirm structural breaks while wicks signify liquidity sweeps.",
        "Identify high-conviction institutional displacement candles that confirm smart money participation."
    ]
    l15["content"] = """
<p>Japanese candlesticks are the fundamental visual language of technical price charts. While traditional textbooks focus on memorizing dozens of arbitrary candlestick patterns, institutional price action traders view candlesticks through a simpler, mechanical lens: <strong>Bodies represent volume and conviction; Wicks represent rejection and liquidity absorption.</strong></p>

<h3>Displacement Bodies vs. Rejection Wicks</h3>
<ul>
  <li><strong>Candle Body:</strong> The distance between the Open and Close. A large, full-bodied candle with minimal wicks is known as an <strong>Institutional Displacement Candle</strong>. It indicates that algorithms aggressively re-priced the market with heavy interbank volume, overwhelming resting liquidity.</li>
  <li><strong>Candle Wick (Shadow):</strong> The highest and lowest extremes reached during the candle period. When price drives aggressively above a resistance level but retracts before the candle closes, leaving a long upper wick, that is a <strong>Liquidity Sweep (Stop Hunt)</strong>. Smart money used retail buy orders to fill their institutional sell orders.</li>
</ul>

<h3>The Body Close Rule</h3>
<p>In mechanical trading, a break of structure (BOS) is <strong>never confirmed by a wick alone</strong>. A wick breaching a previous swing high simply takes liquidity. Only when a candle <em>body closes</em> beyond the key swing point is the structural shift validated, signaling true directional continuation.</p>
"""

# --- LESSON 24: Liquidity and Market Sessions (ICT Killzones & Judas Swing) ---
if 24 in lesson_map:
    l24 = lesson_map[24]
    l24["summary"] = "Master the ICT algorithmic timing framework: London and New York Killzones, Asian range liquidity sweeps (Judas Swing), and internal vs external liquidity flow."
    l24["objectives"] = [
        "Map the high-probability ICT Killzones: London Open (02:00-05:00 EST) and New York AM (07:00-10:00 EST).",
        "Identify the classic Asian Session 'Judas Swing' liquidity sweep.",
        "Distinguish between Internal Range Liquidity (Fair Value Gaps) and External Range Liquidity (Swing Highs/Lows)."
    ]
    l24["content"] = """
<p>In algorithmic currency markets, <strong>time is more important than price</strong>. High-frequency algorithms and interbank order matching engines do not operate at random hours; they execute large liquidity-clearing cycles during specific windows known as <strong>ICT Killzones</strong>.</p>

<h3>The Major Algorithmic Killzones</h3>
<ul>
  <li><strong>Asian Consolidation (07:00 PM - 00:00 AM EST):</strong> Often characterizes lower volume, establishing the initial trading range of the day (Asian High and Asian Low).</li>
  <li><strong>London Open Killzone (02:00 AM - 05:00 AM EST / 07:00 - 10:00 GMT):</strong> The start of the European trading day. London provides massive interbank volume and frequently forms the High or Low of the day (Low of the Day in a bullish trend, High of the Day in a bearish trend).</li>
  <li><strong>The Judas Swing:</strong> A deceptive, aggressive move during early London open that drives price in the opposite direction of the true daily trend to sweep Asian range liquidity and trap breakout traders before the true expansion begins.</li>
  <li><strong>New York AM Killzone (07:00 AM - 10:00 AM EST / 12:00 - 15:00 GMT):</strong> The London-New York overlap. This is the highest volume session in global finance, ideal for trading major pairs and Spot Gold (XAUUSD).</li>
</ul>

<h3>Internal vs. External Range Liquidity</h3>
<p>Price operates like a pendulum: it expands from <strong>Internal Range Liquidity</strong> (Fair Value Gaps inside the swing leg) toward <strong>External Range Liquidity</strong> (previous swing highs and lows where stop orders rest). Once external liquidity is swept, price delivers back into internal inefficiencies.</p>
"""

# --- LESSON 25: Order Blocks & Institutional Displacement (COMPLETE LESSON) ---
if 25 in lesson_map:
    l25 = lesson_map[25]
    l25["isDraft"] = False
    l25["title"] = "Order Blocks & Institutional Displacement"
    l25["summary"] = "Identify genuine institutional Order Blocks formed before explosive displacement legs, evaluate the 50% Mean Threshold, and trade high-probability mitigation entries."
    l25["objectives"] = [
        "Define an institutional Order Block (OB) and distinguish it from retail support and resistance.",
        "Verify the 3 mandatory criteria of a valid Order Block: Liquidity sweep, impulsive displacement, and Fair Value Gap creation.",
        "Apply the 50% Mean Threshold mitigation rule for surgical entry with strict structural invalidation."
    ]
    l25["content"] = """
<p>An <strong>Order Block (OB)</strong> is a specific candlestick or cluster of candlesticks where large institutional participants (central banks, sovereign funds, Tier-1 investment desks) placed massive volume before initiating an impulsive price displacement.</p>

<h3>The 3 Mandatory Criteria for a Valid Order Block</h3>
<p>Retail traders often mark every green or red candle as an order block and wonder why they fail. To qualify as a high-probability institutional Order Block, three strict conditions must be met:</p>
<ol>
  <li><strong>Liquidity Sweep:</strong> The candle must have swept liquidity (e.g., cleared previous session highs/lows or equal highs/lows) to collect counterparty volume.</li>
  <li><strong>Aggressive Displacement:</strong> The candle must immediately be followed by an energetic, large displacement move with little to no hesitation, breaking prior market structure (MSS).</li>
  <li><strong>Fair Value Gap Creation:</strong> The displacement must leave behind an unmitigated 3-candle Fair Value Gap (imbalance), proving institutional urgency.</li>
</ol>

<h3>Bullish vs. Bearish Order Blocks</h3>
<ul>
  <li><strong>Bullish Order Block (+OB):</strong> The lowest down-close candle (or consecutive down candles) prior to the impulsive upward displacement that broke market structure. When price retraces to this level, smart money mitigates remaining buy orders.</li>
  <li><strong>Bearish Order Block (-OB):</strong> The highest up-close candle prior to the impulsive downward displacement that broke market structure to the downside.</li>
</ul>

<h3>The 50% Mean Threshold Rule</h3>
<p>The midpoint of the Order Block body is called the <strong>Mean Threshold (MT)</strong>. In a healthy trending market, price frequently wicks into the Mean Threshold and rejects sharply. If a candle body <em>closes beyond the Mean Threshold</em>, the Order Block is compromised and the trade setup is invalidated.</p>
"""
    l25["example"] = """
<strong>Live Spot Gold (XAUUSD) 15m Execution:</strong><br>
1. <strong>Liquidity Sweep:</strong> Asian session high at $2,648.50 is swept during London open by a spike to $2,651.00.<br>
2. <strong>Displacement:</strong> Price immediately plunges 120 pips down to $2,639.00 in two large 15m candles, breaking structural higher lows and leaving an unmitigated Fair Value Gap.<br>
3. <strong>Bearish Order Block:</strong> The last up-close candle at $2,648.00 - $2,650.50 before the plunge.<br>
4. <strong>Entry:</strong> Limit sell order placed at $2,649.00 (Order Block open / FVG confluence).<br>
5. <strong>Stop Loss:</strong> $2,651.80 (2.5 pips above the swing high + spread buffer).<br>
6. <strong>Take Profit:</strong> $2,625.00 (Asian Low Sell-side Liquidity).<br>
- <strong>Risk:</strong> 28 pips | <strong>Reward:</strong> 240 pips | <strong>R:R:</strong> 1:8.5.
"""
    l25["quiz"] = {
        "question": "What is the Mean Threshold of an Order Block, and what does a candle body close beyond it indicate?",
        "options": [
            "It is the 200-period moving average; closing above it confirms a golden cross.",
            "It is the exact 50% midpoint of the Order Block body; a candle body closing beyond it invalidates the setup.",
            "It is the broker's spread fee; closing beyond it means commission is waived.",
            "It is the highest wick of the day; closing beyond it guarantees infinite continuation."
        ],
        "correct": 1,
        "explanation": "The Mean Threshold represents the 50% equilibrium level of the institutional Order Block. If a candle body closes beyond this midpoint, the order flow absorption thesis is compromised and the setup is invalidated."
    }

# --- LESSON 26: Fair Value Gaps & Liquidity Pools (COMPLETE LESSON) ---
if 26 in lesson_map:
    l26 = lesson_map[26]
    l26["isDraft"] = False
    l26["title"] = "Fair Value Gaps & Liquidity Pools"
    l26["summary"] = "Master 3-candle Fair Value Gaps (FVG), Consequent Encroachment (50%), and map Buy-side and Sell-side Liquidity pools where retail stop orders cluster."
    l26["objectives"] = [
        "Identify 3-candle Fair Value Gaps (imbalances) and understand why algorithms return to rebalance them.",
        "Calculate Consequent Encroachment (CE) as an institutional entry level.",
        "Locate Buy-side Liquidity (BSL) above equal highs and Sell-side Liquidity (SSL) below equal lows."
    ]
    l26["content"] = """
<p>Modern electronic markets are governed by algorithmic pricing engines designed to deliver fair value and two-sided liquidity. When an aggressive market order flow enters the market, price moves so rapidly that liquidity is delivered on only one side (Buy-side only or Sell-side only). This leaves behind an inefficiency known as a <strong>Fair Value Gap (FVG)</strong>.</p>

<h3>The 3-Candle Anatomy of a Fair Value Gap</h3>
<p>An FVG is strictly identified across three consecutive candlesticks:</p>
<ul>
  <li><strong>Bullish FVG (BISI - Buy-Side Imbalance, Sell-Side Inefficiency):</strong> Formed when Candle 1's high does not touch Candle 3's low. The empty price void between Candle 1's high and Candle 3's low represents price delivered solely to the upside with no opposing sell orders filled.</li>
  <li><strong>Bearish FVG (SIBI - Sell-Side Imbalance, Buy-Side Inefficiency):</strong> Formed when Candle 1's low does not touch Candle 3's high. An empty void is left where only sell liquidity was delivered.</li>
</ul>

<h3>Consequent Encroachment (CE)</h3>
<p>The precise 50% midpoint of the Fair Value Gap void is called <strong>Consequent Encroachment (CE)</strong>. Price algorithms frequently retrace precisely to the CE to rebalance the order book before continuing in the direction of the dominant trend.</p>

<h3>Buy-side Liquidity (BSL) vs. Sell-side Liquidity (SSL)</h3>
<p>Where does price travel after rebalancing an FVG? It seeks out <strong>Liquidity Pools</strong>:</p>
<ul>
  <li><strong>Buy-side Liquidity (BSL):</strong> A cluster of buy stop orders resting above obvious swing highs, double tops (Equal Highs - EQH), or previous daily highs. Short sellers place their stop losses here, and breakout traders place buy stops. Smart money runs price into BSL to sell their positions.</li>
  <li><strong>Sell-side Liquidity (SSL):</strong> A cluster of sell stop orders resting below obvious swing lows, double bottoms (Equal Lows - EQL), or session lows.</li>
</ul>
"""
    l26["example"] = """
<strong>Trading the FVG Consequent Encroachment on EURUSD:</strong><br>
- <strong>Candle 1:</strong> High reaches 1.0840.<br>
- <strong>Candle 2:</strong> Large bearish displacement candle drives from 1.0845 down to 1.0780.<br>
- <strong>Candle 3:</strong> Pulls back but its highest wick only reaches 1.0810.<br>
- <strong>Fair Value Gap:</strong> The void between Candle 1 low (1.0840) and Candle 3 high (1.0810) = 30 pips.<br>
- <strong>Consequent Encroachment (50%):</strong> 1.0825.<br>
- <strong>Execution:</strong> Trader places limit sell at 1.0825 with stop loss at 1.0845. Target is Sell-side Liquidity at 1.0750 (+75 pips).
"""
    l26["quiz"] = {
        "question": "What is the Consequent Encroachment (CE) of a Fair Value Gap?",
        "options": [
            "The 50% mathematical midpoint of the price void between Candle 1 and Candle 3.",
            "The 200 EMA crossing the middle candle.",
            "The time at which the New York Stock Exchange opens.",
            "The point at which a broker charges negative swap fees."
        ],
        "correct": 0,
        "explanation": "Consequent Encroachment is the exact 50% midpoint of the Fair Value Gap imbalance, acting as an algorithmic equilibrium level where institutional entries are frequently triggered."
    }

# --- LESSON 27: Risk-to-Reward Ratio (Photon Mechanical Expectancy & Affiliate Alignment) ---
if 27 in lesson_map:
    l27 = lesson_map[27]
    l27["summary"] = "Master mathematical expectancy: why a 1:3 asymmetric Risk-to-Reward ratio makes you profitable with only a 35% win rate, and how raw ECN spreads preserve your mathematical edge."
    l27["objectives"] = [
        "Calculate mathematical expectancy across a 100-trade mechanical sample.",
        "Understand why asymmetric 1:2 and 1:3 setups outperform fragile 90% win-rate scalping systems.",
        "Protect your mathematical edge against spread friction through true ECN broker routing."
    ]

# --- LESSON 33: Liquidity Sweep & Mean Reversion Models (COMPLETE LESSON) ---
if 33 in lesson_map:
    l33 = lesson_map[33]
    l33["isDraft"] = False
    l33["title"] = "Liquidity Sweep & Mean Reversion Models"
    l33["summary"] = "The complete rulebook for Model 03 (Liquidity Sweep / Turtle Soup) and Model 04 (Mean Reversion): identifying stop runs, confirming MSS with displacement, and executing high-R:R reversals."
    l33["objectives"] = [
        "Identify high-probability liquidity sweep setups at key session highs/lows and external liquidity pools.",
        "Confirm Market Structure Shift (MSS) on the execution timeframe using displacement candle bodies.",
        "Execute surgical limit entries at the retest of the Fair Value Gap or Order Block with protected stops."
    ]
    l33["content"] = """
<p>The <strong>Liquidity Sweep Model</strong> (often called the ICT Turtle Soup or False Breakout Reversal) is one of the highest-probability trading setups in algorithmic market structure. It exploits the exact moment retail breakout traders are trapped and stop-loss orders are consumed by institutional liquidity providers.</p>

<h3>The 5-Step Execution Rulebook</h3>
<ol>
  <li><strong>Step 1 - High-Timeframe Key Level Identification:</strong> Identify an obvious liquidity pool on the 1H or 4H chart: previous daily high/low (PDH/PDL), Asian session high/low, or distinct Equal Highs (EQH).</li>
  <li><strong>Step 2 - The Liquidity Sweep:</strong> During a major Killzone (London Open or New York AM), price accelerates aggressively beyond the key level, triggering retail buy/sell stops. Price must fail to close with a solid body beyond the level, printing a long rejection wick.</li>
  <li><strong>Step 3 - Market Structure Shift (MSS):</strong> Drop to the 5m or 15m timeframe. Price must reverse violently, printing an energetic displacement candle whose body closes below the most recent higher low (for a bearish reversal).</li>
  <li><strong>Step 4 - Imbalance Retest:</strong> As price retraces into the Fair Value Gap or Order Block created by the displacement move, place your limit entry order.</li>
  <li><strong>Step 5 - Invalidation & Target:</strong> Stop loss is placed 1.5 to 2 pips beyond the sweep extreme wick plus spread buffer. Take profit targets the opposing liquidity pool (Equal Lows or session low).</li>
</ol>

<h3>Why Broker Execution Matters on Liquidity Sweeps</h3>
<p>Because liquidity sweeps occur at peak market volatility (during London and New York opens), retail traders on dealing-desk brokers often suffer slippage of 3 to 6 pips or get filled at artificial prices. Executing through an institutional ECN broker like JustMarkets ensures direct market access, sub-millisecond fill speeds, and raw 0.0 pip spreads, protecting your entry precision.</p>
"""
    l33["example"] = """
<strong>Model 03 Execution on Spot Gold (XAUUSD):</strong><br>
- <strong>HTF Level:</strong> Yesterday's High at $2,642.00.<br>
- <strong>Sweep:</strong> At 08:15 New York time, Gold spikes to $2,645.20, sweeping all resting buy stops.<br>
- <strong>MSS:</strong> The 5m chart prints a 35-pip red displacement candle closing at $2,638.00, breaking the prior swing low at $2,640.00.<br>
- <strong>FVG Retest:</strong> Fair Value Gap rests between $2,641.50 and $2,643.00.<br>
- <strong>Entry:</strong> Short at $2,642.00.<br>
- <strong>Stop Loss:</strong> $2,646.00 (above the sweep high + buffer). Risk = 40 pips.<br>
- <strong>Take Profit:</strong> Asian Low at $2,618.00. Reward = 240 pips.<br>
- <strong>Result:</strong> 1:6.0 Risk-to-Reward winner executed with zero emotional hesitation.
"""
    l33["quiz"] = {
        "question": "In the Liquidity Sweep model, what is the crucial requirement for confirming a valid Market Structure Shift (MSS)?",
        "options": [
            "A moving average crossover on the daily chart.",
            "An energetic displacement candle whose body closes decisively beyond the recent swing point.",
            "A social media sentiment indicator signaling oversold.",
            "Waiting for the daily candle to close before taking any action."
        ],
        "correct": 1,
        "explanation": "A valid Market Structure Shift requires an aggressive displacement candle whose real body closes beyond the key swing point, confirming that institutional volume has taken control."
    }

# --- LESSON 36: Advanced Market Structure (Premium vs Discount & OTE) ---
if 36 in lesson_map:
    l36 = lesson_map[36]
    l36["summary"] = "Master advanced institutional market structure: Premium versus Discount pricing arrays, Equilibrium (50%), and Optimal Trade Entry (OTE 62%-79% retracement)."
    l36["objectives"] = [
        "Divide any structural trading range into Premium (>50%) and Discount (<50%) zones.",
        "Understand why institutions only buy in Discount and only sell in Premium.",
        "Calculate Optimal Trade Entry (OTE) using the 62% to 79% Fibonacci retracement sweet spot."
    ]

# Save back to curriculum-data.json
with open("lib/curriculum-data.json", "w", encoding="utf-8") as f:
    json.dump(data, f, indent=2, ensure_ascii=False)

print("Curriculum data successfully enriched with ICT & Photon Trading institutional features!")
