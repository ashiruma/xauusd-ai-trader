# Gold M1 visual reconstruction

`GoldM1VisualRebuild.mq5` is a best-effort reconstruction from the supplied MT5 recording. The clip shows XAUUSD on M1, rapid entries in both directions, and an opposite stop order near an open position. It does not show the original source, indicator settings, or exit logic, so the entry rules below are inferred rather than recovered.

## Reconstructed behavior

- Faster M1 trend and pullback entries using EMA(3), EMA(8), and RSI(5). Entries are tick-driven by default and can re-enter on a still-valid signal after a two-second cooldown.
- Fixed 0.05 lot default, matching the larger lots shown repeatedly in the history screenshot. Set `InpFixedLots` to 0.01 to use the smaller visible size. The lot is fixed and is not increased after a loss.
- Initial protective stop at a configurable XAUUSD price distance.
- After 0.10 favorable price movement, a 0.06 trailing stop attempts to lock at least 0.08, matching the visible sell at 4063.29 with an opposite buy stop at 4063.37 while the position showed 0.14 floating profit.
- A single opposite stop order follows the protective stop on hedging accounts. It is disabled on netting accounts, where an equal-volume reverse order would net the open position instead of creating the separate trade shown in the recording.
- Up to 200 entries per broker day and a 15-minute maximum hold, alongside a 0.35 maximum spread and 3% daily loss lock. The EA keeps at most one open position at a time. Positions use a magic number and are managed separately from manual trades.

These assumptions are exposed as EA inputs. They are not claims about the lost EA's original code.

## Compile and run

1. Open `GoldM1VisualRebuild.mq5` in MetaEditor and compile it.
2. Copy the resulting EA into your terminal's `MQL5/Experts` folder if it was compiled elsewhere, then refresh Navigator.
3. Attach it to the broker's exact XAUUSD symbol on an M1 chart. The symbol is taken from the chart, including suffixes such as `.s`.
4. Start in Strategy Tester or demo mode. Confirm the broker's minimum stop distance, spread, volume step, and account mode before using it.

## Profit factor target

The requested PF of 2.05 is a tester target, not a promised result. In MT5 Strategy Tester, use the target broker's XAUUSD symbol, M1, and real-tick mode over multiple in-sample and out-of-sample periods. The EA's custom optimization criterion returns zero unless PF is at least 2.05 with at least 100 trades. The repository currently contains M15 historical bars, which are not suitable evidence for this M1 scalper, so the 2.05 target has not been validated here.
