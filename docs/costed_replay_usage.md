# Velarion costed replay setup

This is a research-only overlay on the configured Velarion M15 backtest. It does
not change a production strategy profile, execute orders, or connect to MT5.

## 1. Export a bounded JustMarkets sample

Open the MT5 terminal with the exact XAUUSD symbol selected and run this from
the project root:

    python scripts/export_mt5_cost_data.py --symbol XAUUSD --start 2026-12-08T00:00:00Z --end 2026-12-09T00:00:00Z

Replace the symbol if MT5 displays a suffix. The exporter reads symbol
specifications, bid/ask quote ticks, M15 candles, and deal history. It submits
no orders. It writes into a new folder under temp/mt5-cost-pilot and refuses to
overwrite a non-empty folder.

The export includes 400 M15 warm-up bars where the broker has history, plus
ticks.csv, deals.csv, candles_m15.csv, and specs.json. The export omits account
number and balance.

## 2. Run the cost overlay

    python scripts/run_mt5_cost_overlay.py --input-dir temp/mt5-cost-pilot/XAUUSD_20261208T0000Z_20261209T0000Z --initial-balance 951.87 --latency-ms 150 --slippage-ticks 0 --commission-per-lot-per-side 0 --output temp/mt5-cost-pilot/costed-replay.json

The values above are examples only. Supply the starting balance for the replay
period in the account currency, and explicit latency, adverse slippage, and
commission assumptions. The runner defaults to the configured engine profile;
an optional --profile can select a research comparison without changing
production configuration.

For USC/CENT accounts, the balance is converted to USD for risk sizing, while
simulated trade cashflows use the broker's tick value in the account currency.
The runner uses actual exported contract and volume specifications. Risk sizing
includes the exported period's 95th percentile spread, and the explicit round
turn commission and slippage allowance. Fill costs use the bid/ask quote at
each simulated fill.

## What the result means

The JSON gives per-trade and aggregate mid-price P&L, spread, slippage,
commission, net P&L before swap, unresolved exits, and positions still open at
the end of the export. It also includes the historical deal-cost report as a
reference.

This is a first costed overlay, not a closed-loop tick replay. Signal generation
and stop management still use M15 OHLC bars. Costed P&L does not feed back into
later trade selection or risk decisions. Historical swap is not modeled, and
current tick value may differ from historical currency conversion. The report
marks these limits and will not claim a verified edge from an incomplete
sample. The CURRENT profile's order-flow component is not validated by this
broker quote dataset; it needs historical CME order-book and aggressor data.

Do not compare its simulated results to the real account as exact realized
performance. It is an execution-cost sensitivity report on the selected
strategy profile. A complete edge evaluation still needs multiple out-of-sample
periods, dated swap schedules, and a closed-loop replay or forward demo results.

