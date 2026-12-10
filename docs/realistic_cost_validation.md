# Research-only MT5 cost validation

This workflow measures broker-side XAUUSD costs from a bounded MT5 export and
provides a tick-based bracket fill utility. It does not place orders, change
settings, alter the active strategy profile, or connect these results to the
production engine. The existing candle backtest remains an estimate until a
strategy research runner is explicitly wired to broker ticks.

## Export a bounded broker sample

Open the MT5 terminal that has the exact JustMarkets XAUUSD symbol available,
then run from the project root. The script makes read-only calls for symbol
metadata, quote ticks, and deal history. It does not call `order_send`.

    python scripts/export_mt5_cost_data.py --symbol XAUUSD --start 2026-12-08T00:00:00Z --end 2026-12-09T00:00:00Z

Use the exact symbol displayed by MT5, including any suffix. The export is
limited to 31 days per request and saved under `temp/mt5-cost-pilot/`, which is
ignored by Git. It contains `ticks.csv`, `deals.csv`, and `specs.json`. The
specification file includes the account currency (for example, USC) but omits
the account number, balance, server, and credentials. Empty history is
preserved as an empty CSV; a failed MT5 request is reported as a failure.

## Summarize observed costs

    python scripts/report_mt5_costs.py --input-dir temp/mt5-cost-pilot/XAUUSD_20261208T0000Z_20261209T0000Z

The report summarizes spread percentiles and UTC-hour variation, signed
commission/swap/fee/profit totals, and approximate execution-price deltas. The
deal delta compares the fill with the last exported quote at or before deal
time; without order-send timestamps it is an indicative execution delta, not a
pure slippage measurement. The exported tick value is the account's value at
export time; it may not equal historical currency conversion values.

## Simulate one bracket using ticks

    python scripts/simulate_mt5_bracket.py --input-dir temp/mt5-cost-pilot/XAUUSD_20261208T0000Z_20261209T0000Z --decision-time 2026-12-08T10:00:00Z --valid-until 2026-12-08T10:45:00Z --side BUY --lots 0.01 --stop-loss 4200.00 --take-profit 4210.00 --latency-ms 150 --slippage-ticks 0 --commission-per-lot-per-side 0 --swap-cashflow 0

The simulator enters at the first broker quote at or after signal time plus
latency. Buys execute at ask and sells at bid; bracket exits use the executable
side of the quote. Stop gaps use the observed quote plus adverse slippage. The
report separates mid-price movement, spread, slippage, per-side commission,
swap cash flow, other fees, and net P&L in the account currency. Latency,
slippage, commission, and swap are explicit inputs; none is silently guessed.

`swap-cashflow` is the signed total for the simulated position: negative is a
charge, positive is a credit. Supply a date-appropriate value for trades that
cross the broker rollover. Current symbol swap settings are not a historical
swap schedule.

## Limits and next integration step

This utility simulates one explicitly supplied bracket, not Velarion's full
signal, stop-management, pyramiding, or daily-risk pipeline. To validate an
edge, the broker tick tape must be joined to timestamped Velarion signal
intents, and the same stop manager must be replayed against every quote. A
separate research backtest should then compare the unchanged production
baseline with an order-flow variant on identical periods, reporting net
expectancy and risk after observed costs. No strategy parameters are changed
by this workflow.
