# Databento historical pilot

This command is for historical COMEX Gold data only. It does not create a live
Databento connection, change the active strategy profile, or place trading
orders.

## Quote one session

From the project root, run a quote-only request first:

    python scripts/databento_historical_pilot.py --start 2026-12-09T00:00:00Z --end 2026-12-10T00:00:00Z

Defaults are GLBX.MDP3, GC.n.0, mbp-10, continuous symbology, and a maximum
24-hour interval. Timestamps must be UTC and aligned to 10-minute boundaries.
The quote uses Databento's historical metadata cost endpoint; it does not
download records.

The command reads ORDERFLOW__DATABENTO_API_KEY or DATABENTO_API_KEY from the
process environment, then those names from the project .env file. It never
prints the key.

## Download within remaining credits

Check the current credit balance in Databento Billing. Then pass that exact
remaining balance as the cap:

    python scripts/databento_historical_pilot.py --start 2026-12-09T00:00:00Z --end 2026-12-10T00:00:00Z --download --credit-budget-usd 125

The download is refused when the estimate exceeds the cap or the output file
already exists. Files go under temp/databento-pilot/ by default, which is
ignored by Git. Use a lower cap if the Billing page shows fewer than USD 125
credits remaining. The cap prevents this script from intentionally requesting
a sample above the stated credit balance; Databento bills historical data by
actual bytes transmitted.

## What this pilot can establish

A successful download verifies historical access and provides a real MBP-10
sample for parser/replay checks. It does not establish a trading edge. The
current replay feed is verification-only, and the strategy backtest is not
connected to replay data. An edge test for broker XAUUSD also needs matching
historical broker bid/ask data and a research-only event-driven backtest that
accounts for basis, spread, slippage, and latency.