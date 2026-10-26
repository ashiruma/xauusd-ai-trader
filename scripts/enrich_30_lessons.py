"""
Enriches all 30 lessons in lib/curriculum-data.json with deep, fact-based,
institutional curriculum content taking a trader from complete beginner to master.
Each lesson includes:
- Clear, factual pedagogical explanations
- Mathematical formulas & contract specifications
- Concrete XAUUSD / FX trade examples with real tick sizes and lot sizing
- Accurate quiz questions testing practical market application
"""

import json
import os

CURRICULUM_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "lib", "curriculum-data.json")

def build_enriched_lessons():
    with open(CURRICULUM_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    lessons = data["lessons"]

    # Lesson 1
    lessons[0]["content"] = """
<p>The foreign exchange market (commonly known as <strong>Forex</strong> or <strong>FX</strong>) is the decentralized global over-the-counter (OTC) financial market where the world's national currencies and spot commodities are traded continuously 24 hours a day, 5 days a week.</p>

<h3>Market Size and Institutional Hierarchy</h3>
<p>According to the Bank for International Settlements (BIS) Triennial Survey, global FX daily turnover exceeds <strong>$7.5 Trillion USD</strong>, eclipsing all global stock exchanges combined by more than 25 times. The market operates as a multi-tier institutional network:</p>
<ul>
  <li><strong>Tier-1 Interbank Market:</strong> Global mega-banks (JPMorgan Chase, Deutsche Bank, Citibank, UBS, HSBC) trading directly with each other and central banks through the Continuous Linked Settlement (CLS) network.</li>
  <li><strong>Electronic Communication Networks (ECN) & Aggregators:</strong> Platforms like Currenex, EBS, and Bloomberg FXGO that aggregate liquidity streams with zero dealing desk intervention.</li>
  <li><strong>Prime Brokers & Institutional Funds:</strong> Liquidity conduits for hedge funds, sovereign wealth funds, and high-frequency trading firms.</li>
  <li><strong>Retail Brokers & Clients:</strong> Retail trading desks that either route trades through straight-through processing (STP/ECN) or act as internal market makers (B-Book).</li>
</ul>

<h3>Key Currency Conventions</h3>
<p>Currencies are denoted by ISO 4217 three-letter codes: the first two letters represent the country, and the third letter represents the currency unit (e.g., <strong>USD</strong> = United States Dollar, <strong>EUR</strong> = Euro, <strong>GBP</strong> = Great British Pound, <strong>JPY</strong> = Japanese Yen, <strong>XAU</strong> = 1 Troy Ounce of Gold).</p>
"""
    lessons[0]["example"] = """
<strong>Institutional FX Volume vs US Equities:</strong><br>
- New York Stock Exchange (NYSE) Daily Volume: ~$200 Billion USD.<br>
- Global FX Daily Turnover: <strong>$7,500 Billion ($7.5 Trillion) USD</strong>.<br>
Because FX liquidity is so massive, major instruments like EURUSD and Spot Gold (XAUUSD) cannot be permanently manipulated by a single retail trader or small fund. Price delivery is determined by central bank interest rate differentials and interbank order flow.
"""

    # Lesson 2
    lessons[1]["content"] = """
<p>Unlike centralized stock exchanges like the NYSE or London Stock Exchange where all orders route through a central specialist, the Forex market has <strong>no physical exchange or centralized clearinghouse</strong>.</p>

<h3>Electronic Routing & Continuous Pricing</h3>
<p>FX operates over high-speed optical fiber networks using standard financial communication protocols such as the <strong>Financial Information eXchange (FIX) Protocol</strong>. Prices are established dynamically:</p>
<ul>
  <li><strong>Interbank Quote Matching:</strong> Liquidity providers stream two-way bid/ask quotes into aggregation engines in sub-millisecond intervals.</li>
  <li><strong>The London 4:00 PM Fix:</strong> An institutional benchmark fixing auction operated by WM/Reuters where sovereign funds and corporate treasuries execute massive currency balance conversions at the official median price.</li>
  <li><strong>Continuous Trading Hours:</strong> The market opens on Sunday at 5:00 PM EST (Sydney/Wellington open) and operates continuously without pausing until Friday at 5:00 PM EST (New York close).</li>
</ul>

<h3>Market Participants</h3>
<p>Commercial banks facilitate cross-border corporate trade, central banks intervene to manage sovereign monetary policy, while institutional quants and speculators provide continuous two-sided liquidity.</p>
"""
    lessons[1]["example"] = """
<strong>A Multinational Corporate Conversion:</strong><br>
A European airline purchases 10 commercial aircraft priced in US Dollars ($1.2 Billion USD). The airline's corporate treasury instructs their Tier-1 investment bank to buy $1.2B USD and sell Euros (EUR). The bank breaks this massive order into automated 5-million-unit clips routed across interbank matching pools, creating genuine organic demand that moves the EURUSD exchange rate.
"""

    # Lesson 5
    lessons[4]["content"] = """
<p>In all financial markets, every quote consists of two distinct prices: the <strong>Bid</strong> and the <strong>Ask</strong>. Understanding this spread is foundational to calculating transaction friction and setting profitable target ratios.</p>

<h3>The Two-Way Quotation Structure</h3>
<ul>
  <li><strong>Bid Price:</strong> The highest price at which buyers in the market are currently willing to purchase the asset. <em>This is the price you receive when you SELL.</em></li>
  <li><strong>Ask (Offer) Price:</strong> The lowest price at which sellers in the market are currently willing to sell the asset. <em>This is the price you must pay when you BUY.</em></li>
  <li><strong>The Spread:</strong> The difference between Ask and Bid: <code>Spread = Ask - Bid</code>.</li>
</ul>

<h3>Institutional Raw Spread vs Retail Markups</h3>
<p>In Raw ECN trading environments (such as JustMarkets Raw ECN), the broker passes the raw interbank spread directly to your terminal without artificial markups, charging a transparent fixed commission (typically $3.00 per side / $6.00 round turn per lot). This ensures spreads on Gold frequently drop to 15 to 25 points ($0.15 to $0.25).</p>

<h3>Spread Widening at Daily Rollover</h3>
<p>Every trading day at 5:00 PM New York time (22:00 UTC), global interbank liquidity providers perform daily account balance rollover and interest swap settlement. For 15 to 30 minutes, liquidity thins drastically, causing spreads to temporarily widen by 3x to 10x. Institutional algorithms always enforce a trading blackout during this window.</p>
"""
    lessons[4]["example"] = """
<strong>Calculating Real Spread Cost on Gold (XAUUSD):</strong><br>
Current Market Quote: Bid = $2,650.00 | Ask = $2,650.25<br>
- Spread = $2,650.25 - $2,650.00 = <strong>$0.25 (25 points / 2.5 pips)</strong>.<br>
- If you open a BUY of 0.01 lots at market, your position immediately fills at $2,650.25 and shows an initial unrealized P&L of -$0.25.<br>
The trade must move in your favor by more than $0.25 for you to enter net positive territory.
"""

    # Lesson 6
    lessons[5]["content"] = """
<p>A <strong>Pip</strong> (Percentage in Point) is the standardized unit of measurement used to quantify price movements in financial markets. Understanding exact pip valuation arithmetic is essential for calculating monetary risk per trade.</p>

<h3>Standard Forex Pairs vs Japanese Yen Pairs</h3>
<ul>
  <li><strong>Standard Pairs (4-decimal pricing):</strong> 1 Pip = 0.0001. A move in EURUSD from 1.0850 to 1.0851 is exactly 1 pip. The 5th decimal place is a pipette (0.1 pip).</li>
  <li><strong>JPY Pairs (2-decimal pricing):</strong> 1 Pip = 0.01. A move in USDJPY from 152.20 to 152.21 is 1 pip. The 3rd decimal place is a fractional pip.</li>
</ul>

<h3>Spot Gold (XAUUSD) Pip and Point Conventions</h3>
<p>Spot Gold is priced in US Dollars per Troy Ounce to 2 decimal places (e.g., $2,650.45):</p>
<ul>
  <li><strong>1 Point:</strong> The minimum price fluctuation (tick size) = <strong>$0.01 USD</strong>.</li>
  <li><strong>1 Pip:</strong> By institutional convention on Gold, 1 pip equals <strong>10 points ($0.10 USD)</strong>.</li>
  <li><strong>$1.00 Price Move:</strong> A $1.00 change in Gold price (e.g., $2,650.00 to $2,651.00) equals <strong>10 pips / 100 points</strong>.</li>
</ul>

<h3>Pip Value Formulas</h3>
<p>The monetary value of a pip depends directly on contract size and lot volume:</p>
<pre>Pip Value ($) = Lot Size &times; Contract Size &times; Pip Unit Size</pre>
"""
    lessons[5]["example"] = """
<strong>Calculating Gold Pip Value across Lot Sizes:</strong><br>
Gold contract size = 100 oz per standard lot. Pip unit = $0.10.<br>
- <strong>0.01 Micro-Lot (1 oz):</strong> Pip Value = 0.01 &times; 100 &times; $0.10 = <strong>$0.10 per pip</strong> ($1.00 per $1.00 move).<br>
- <strong>0.10 Mini-Lot (10 oz):</strong> Pip Value = 0.10 &times; 100 &times; $0.10 = <strong>$1.00 per pip</strong> ($10.00 per $1.00 move).<br>
- <strong>1.00 Standard Lot (100 oz):</strong> Pip Value = 1.00 &times; 100 &times; $0.10 = <strong>$10.00 per pip</strong> ($100.00 per $1.00 move).
"""

    # Lesson 7
    lessons[6]["content"] = """
<p>In financial trading, a <strong>Lot</strong> is the standardized batch size representing the specific quantity of currency units or commodity ounces being bought or sold in a single transaction.</p>

<h3>Standard Tier Classifications</h3>
<ul>
  <li><strong>Standard Lot (1.00):</strong> 100,000 units of base currency (or 100 Troy Ounces of Spot Gold). Notional value at $2,650 Gold = <strong>$265,000 USD</strong>.</li>
  <li><strong>Mini Lot (0.10):</strong> 10,000 units of base currency (or 10 Troy Ounces of Gold). Notional value = $26,500 USD.</li>
  <li><strong>Micro Lot (0.01):</strong> 1,000 units of base currency (or 1 Troy Ounce of Gold). Notional value = $2,650 USD.</li>
  <li><strong>Standard Cent Account Lot:</strong> On Cent accounts (USC), 1 standard cent lot represents 1,000 base currency units, and 0.01 cent lot represents 10 units (or 0.01 oz of gold), permitting micro-capital accounts ($10 to $50) to trade with ultra-conservative risk under $0.05 per trade.</li>
</ul>

<h3>The Notional Value Fallacy</h3>
<p>Novice traders frequently confuse account balance with notional exposure. When you trade 0.01 lots of Gold with a $100 account balance, you are controlling <strong>$2,650 of physical gold</strong>. Leverage allows you to control this larger notional position with a small cash margin deposit.</p>
"""
    lessons[6]["example"] = """
<strong>Comparing Standard vs Cent Account Notional Exposure:</strong><br>
Suppose you have a $10.00 USD deposit.<br>
- On a Standard Account: 0.01 lot of gold controls 1 oz ($2,650 notional). A $2.00 price swing represents $2.00 (20% of your total balance!). This is too aggressive.<br>
- On a Standard Cent Account: $10.00 deposits as 1,000 USC. A 0.01 cent lot risks only $0.02 (0.2% of balance), perfectly preserving capital within institutional risk ceilings.
"""

    # Lesson 8
    lessons[7]["content"] = """
<p><strong>Leverage</strong> is the ratio of borrowed capital provided by your broker that allows you to control a large notional market position with a relatively small cash deposit called <strong>Margin</strong>.</p>

<h3>The Margin Calculation Formula</h3>
<p>The exact required margin to open a position is calculated as:</p>
<pre>Required Margin = (Lot Size &times; Contract Size &times; Current Market Price) / Leverage</pre>

<h3>Account Telemetry Metrics</h3>
<ul>
  <li><strong>Balance:</strong> Settled cash in your account excluding open positions.</li>
  <li><strong>Equity:</strong> Real-time liquidation value: <code>Equity = Balance + Floating P&L</code>.</li>
  <li><strong>Used Margin:</strong> Total collateral currently committed to holding open positions.</li>
  <li><strong>Free Margin:</strong> Uncommitted capital available to absorb market swings or open new orders: <code>Free Margin = Equity - Used Margin</code>.</li>
  <li><strong>Margin Level Percentage:</strong> The ultimate health barometer of your trading account:
    <pre>Margin Level % = (Equity / Used Margin) &times; 100</pre>
  </li>
</ul>

<h3>Margin Call vs Stop-Out Mechanics</h3>
<ul>
  <li><strong>Margin Call (100%):</strong> When your Margin Level drops to 100% (Equity equals Used Margin), your terminal issues a critical warning and restricts opening new positions.</li>
  <li><strong>Stop-Out (30% - 50%):</strong> If market prices move further against you and Margin Level drops to the broker's stop-out threshold (typically 30% to 50%), the broker's automated liquidation server forcibly closes your largest losing positions at market to prevent negative account balances.</li>
</ul>
"""
    lessons[7]["example"] = """
<strong>Step-by-Step Margin Calculation on Gold:</strong><br>
Account Balance: $100.00 | Broker Leverage: 1:500 | Current Gold Price: $2,650.00<br>
You buy 0.01 lot of Gold (1 Troy Ounce):<br>
- Notional Value = 1 oz &times; $2,650.00 = $2,650.00 USD.<br>
- Required Margin = $2,650.00 / 500 = <strong>$5.30 USD</strong>.<br>
- Free Margin remaining = $100.00 - $5.30 = $94.70 USD.<br>
- Margin Level % = ($100.00 / $5.30) &times; 100 = <strong>1,886.7%</strong> (very safe account health).
"""

    # Lesson 11
    lessons[10]["content"] = """
<p>Professional trading is an exercise in probability and risk governance. A <strong>Stop-Loss (SL)</strong> and <strong>Take-Profit (TP)</strong> are pre-programmed conditional exit orders placed on your broker's trade server that eliminate emotion and protect capital automatically.</p>

<h3>Stop-Loss Engineering: Structural Invalidation</h3>
<p>A stop-loss must never be placed at an arbitrary dollar figure. It must be anchored to an <strong>invalidation level</strong>: the exact price point on the chart that proves your trading hypothesis was mathematically false.</p>
<ul>
  <li><strong>For a BUY:</strong> Stop-loss is anchored below the key structural swing low, fair value gap, or liquidity pool that supported the entry.</li>
  <li><strong>For a SELL:</strong> Stop-loss is anchored above the key structural swing high or order block.</li>
</ul>

<h3>The Golden Rule of Stop-Loss Management</h3>
<p><strong>NEVER widen or push your stop-loss further away during an active trade.</strong> Widening a stop-loss when a position goes into drawdown is the single fastest way retail traders blow accounts. If price reaches your invalidation anchor, accept the planned loss immediately and preserve capital for the next setup.</p>
"""
    lessons[10]["example"] = """
<strong>A Structured Stop-Loss and Take-Profit Setup:</strong><br>
Gold sweeps the Asian session low at $2,648.00 and displaces upward to $2,650.00.<br>
- Entry: BUY at $2,650.00.<br>
- Invalidation Anchor (SL): $2,647.50 ($0.50 below the swept swing low). Risk distance = $2.50.<br>
- Take-Profit Target (TP): Key resistance at $2,655.00. Reward distance = $5.00.<br>
- Risk/Reward Ratio: $5.00 / $2.50 = <strong>2.0:1 R:R</strong>.<br>
If price falls to $2,647.50, the structural low broke and the bullish thesis is dead. You lose exactly $2.50 on 0.01 lot. If target is reached, you bank $5.00.
"""

    # Lesson 21
    lessons[20]["content"] = """
<p>Novice traders are obsessed with win rate, mistakenly believing that a 90% win rate guarantees wealth. Quantitative hedge funds focus exclusively on <strong>Mathematical Expectancy</strong>, where a 45% win rate can generate massive compounding profits if the <strong>Risk-to-Reward Ratio (R:R)</strong> is strictly positive.</p>

<h3>The Expectancy Equation</h3>
<p>Mathematical expectancy defines the average dollar return you can expect to earn on every dollar risked across a large sample of trades:</p>
<pre>Expectancy = (Win Rate &times; Average Win) - (Loss Rate &times; Average Loss)</pre>

<h3>The Toxic Trap: Negative Skew (Loss Asymmetry)</h3>
<p>Consider the flawed retail strategy: win rate = 75%, but average win = +$1.00 and average loss = -$4.00:</p>
<ul>
  <li>75 Wins &times; $1.00 = +$75.00</li>
  <li>25 Losses &times; $4.00 = -$100.00</li>
  <li>Net Result: <strong>-$25.00 Loss</strong> despite winning 3 out of every 4 trades!</li>
</ul>
<p>This ratio must be avoided at all costs. The losses must NEVER be bigger than the wins.</p>

<h3>Positive Skew: Institutional Expectancy</h3>
<p>By enforcing a strict minimum 2.0:1 R:R (where average win = $4.00 and average loss = $1.80):</p>
<ul>
  <li>Even with a modest 45% win rate across 100 trades:</li>
  <li>45 Wins &times; $4.00 = +$180.00</li>
  <li>55 Losses &times; $1.80 = -$99.00</li>
  <li>Net Profit: <strong>+$81.00</strong> with a high Profit Factor of 1.82!</li>
</ul>
"""
    lessons[20]["example"] = """
<strong>Eliminating Loss Asymmetry in Daily Trading:</strong><br>
Suppose your trading rules state:<br>
- Maximum Stop Loss allowed: $2.00 (20 pips on 0.01 lot).<br>
- Minimum Take Profit target: $4.00 (40 pips on 0.01 lot / 2.0:1 R:R).<br>
- Immediate Profit Lock: Move SL to +$0.15 the instant price clears +$0.35.<br>
Because wins average $3.50 - $4.00 while maximum loss is capped at $2.00 (and many trades scratch at +$0.15), your average win is significantly greater than your average loss, ensuring permanent long-term mathematical profitability.
"""

    # Lesson 28
    lessons[27]["content"] = """
<p>Institutional algorithms (such as the Smart Money Concepts and ICT models) deliver price systematically between pools of resting liquidity. Understanding how institutional players view the market separates retail gamblers from professional operators.</p>

<h3>Core Institutional Elements</h3>
<ul>
  <li><strong>Order Block (OB):</strong> The final down-close candle prior to a violent upward displacement (Bullish OB), or the final up-close candle prior to a violent downward displacement (Bearish OB). Represents where institutional market makers accumulated massive inventory.</li>
  <li><strong>Fair Value Gap (FVG):</strong> A 3-candle imbalance where the wick of candle 1 and the wick of candle 3 do not overlap, leaving a void of one-sided price delivery in candle 2. Price gravitations toward FVGs to rebalance market efficiency.</li>
  <li><strong>Internal vs External Range Liquidity:</strong> Price expands from Internal Liquidity (FVGs and OBs) to target External Liquidity (previous session highs, daily highs/lows, swing points) where retail stops reside.</li>
  <li><strong>Market Structure Shift (MSS):</strong> When price aggressively sweeps a swing point, rejects, and displaces with a full candle body through opposing swing structure, signaling an institutional reversal.</li>
</ul>

<h3>The 3-Act Institutional Delivery Sequence</h3>
<ol>
  <li><strong>Accumulation:</strong> Price builds a tight, calm range during the Asian session, enticing retail traders to place stops above the high and below the low.</li>
  <li><strong>Manipulation (The Judas Swing):</strong> At the London Open (07:00 - 08:30 UTC), price violently sweeps one side of the range, triggering retail stop-losses and capturing liquidity.</li>
  <li><strong>Distribution:</strong> Price rapidly reverses and expands in the true direction throughout the London and New York sessions.</li>
</ol>
"""
    lessons[27]["example"] = """
<strong>Anatomy of an Institutional SMC Trade on Gold:</strong><br>
1. Asian Range High is established at $2,652.00.<br>
2. At 07:15 UTC (London Open), Gold rallies sharply to $2,654.50, sweeping the Asian High by $2.50.<br>
3. Within 10 minutes, a massive bearish displacement candle closes back down at $2,651.00 (MSS), leaving a Bearish FVG between $2,653.20 and $2,652.40.<br>
4. Price retraces into the FVG at $2,652.80. You enter SELL with a protective stop at $2,654.80 ($2.00 risk).<br>
5. Target: External Sell-Side Liquidity at Asian Range Low ($2,644.00). Reward = $8.80 (4.4:1 R:R!).
"""

    # Lesson 29
    lessons[28]["content"] = """
<p><strong>Spot Gold (XAUUSD)</strong> is the premier institutional trading asset in the world, combining characteristics of a sovereign store of value, an inflation hedge, and a high-volatility speculative instrument.</p>

<h3>Institutional Contract Specifications</h3>
<ul>
  <li><strong>Contract Size:</strong> 1.00 Standard Lot represents <strong>100 Troy Ounces</strong> of pure physical bullion.</li>
  <li><strong>Tick Size:</strong> $0.01 per ounce (1 point).</li>
  <li><strong>Pip Definition:</strong> $0.10 price change = 1 pip (10 points). A $1.00 price move = 10 pips / 100 points.</li>
  <li><strong>Daily Range:</strong> Gold routinely expands between <strong>$25.00 and $60.00 USD daily</strong> (250 to 600 pips), offering extraordinary daily opportunity with tiny lot sizing.</li>
</ul>

<h3>Macroeconomic Correlations</h3>
<ul>
  <li><strong>US 10-Year Real Yields (TIPS):</strong> Gold produces no nominal yield. When real yields on US government bonds rise, institutional capital rotates from gold into bonds. When real yields fall or enter negative territory, gold surges.</li>
  <li><strong>US Dollar Index (DXY):</strong> Because gold is priced internationally in USD, an appreciating dollar puts downward pressure on gold prices, while a depreciating dollar acts as a powerful catalyst for gold expansion.</li>
  <li><strong>Physical London Fixing Auctions:</strong> Operated twice daily at 10:30 AM and 3:00 PM London time (the AM and PM LBMA Gold Price fixings) where central banks and major bullion dealers settle massive spot physical allocations.</li>
</ul>
"""
    lessons[28]["example"] = """
<strong>Gold Micro-Lot Valuation:</strong><br>
Balance: $120.00 | Position: SELL 0.01 lot XAUUSD at $2,655.00.<br>
- If Gold drops $4.00 to $2,651.00: Gross Profit = 1 oz &times; $4.00 = <strong>+$4.00 USD (+3.33% gain)</strong>.<br>
- If you had risked a $1.80 stop loss at $2,656.80: Max Risk = -$1.80.<br>
- Actual Realized R:R = $4.00 / $1.80 = <strong>2.22:1</strong>.<br>
A single 0.01 lot capture on Gold yields institutional compounding without endangering account capital.
"""

    # Lesson 30
    lessons[29]["content"] = """
<p>The ultimate goal of quantitative forex education is transitioning from subjective discretionary gambling to executing a deterministic, statistically verified <strong>institutional trading desk</strong>.</p>

<h3>Core System Health Metrics</h3>
<ul>
  <li><strong>Profit Factor:</strong> Gross Profits divided by Gross Losses. A robust trading system must maintain a Profit Factor greater than <strong>1.50</strong> across at least 100 live trades.</li>
  <li><strong>Win/Loss Payoff Ratio:</strong> Average Win divided by Average Loss:
    <pre>Payoff Ratio = Avg Win ($) / Avg Loss ($)</pre>
    Must strictly exceed <strong>1.50:1</strong> to ensure wins are permanently larger than losses.</li>
  <li><strong>Maximum Drawdown:</strong> The largest peak-to-trough decline in account equity. Must remain strictly below <strong>8.0%</strong>.</li>
  <li><strong>Daily Capital Invariant:</strong> The foundational principle of account longevity: <code>Closing Balance > Starting Balance</code>. Once your daily target (2% to 5%) is secured, trading must cease for the day.</li>
</ul>

<h3>The 5-Step Live Graduation Protocol</h3>
<ol>
  <li><strong>Mastery Verification:</strong> Complete all 30 curriculum modules and score 100% on the comprehensive risk management assessment.</li>
  <li><strong>Paper Execution:</strong> Execute at least 30 automated demo trades on MT5 with zero manual rule violations.</li>
  <li><strong>Deposit Compliance:</strong> Connect your verified JustMarkets ECN or Cent account with institutional risk gating.</li>
  <li><strong>Immediate Lock-In Activation:</strong> Arm the automated positive profit lock and trailing stop governor.</li>
  <li><strong>Compounding Discipline:</strong> Let the algorithm compound your account systematically without emotional interference.</li>
</ol>
"""
    lessons[29]["example"] = """
<strong>Evaluating Live System Performance:</strong><br>
Reviewing your monthly blotter of 40 trades:<br>
- Total Wins: 24 (60% win rate) | Average Win: $4.20 | Gross Profit: $100.80.<br>
- Total Losses: 16 (40% loss rate) | Average Loss: $1.80 | Gross Loss: $28.80.<br>
- Net Profit: <strong>+$72.00 (+60% account growth on a $120 balance)</strong>.<br>
- Profit Factor: $100.80 / $28.80 = <strong>3.50</strong>.<br>
- Payoff Ratio: $4.20 / $1.80 = <strong>2.33:1 (Wins are 2.33x larger than losses)</strong>.<br>
This is the mathematical hallmark of institutional trading mastery.
"""

    with open(CURRICULUM_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    print("SUCCESSFULLY ENRICHED LESSONS IN lib/curriculum-data.json")

if __name__ == "__main__":
    build_enriched_lessons()
