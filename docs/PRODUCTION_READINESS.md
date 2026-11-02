# Production Readiness

**Assessment date:** 2026-11-02  
**Status:** NOT READY for public member execution or unattended real-money operation

## Current release behavior

- The web release policy keeps account linking, course delivery, automation, and trading disabled (`lib/release-policy.ts`).
- The engine starts in PAPER mode with the emergency stop enabled.
- The Cloudflare gateway code uses the named API hostname and loopback-bound engine. A healthy VPS connector and actual remote heartbeat were not verified in this review.
- The account roster is metadata only. It does not mean that an MT5 worker exists or that an account can receive orders.

## Changes in this readiness pass

- Removed the legacy path that rotated a single MT5 terminal through multiple member logins.
- Retired `/api/account/connect`; it no longer accepts member credentials, switches the terminal, or enables LIVE mode.
- Removed broker passwords from user reads and new writes. On startup, the SQLite migration clears and attempts to drop the legacy `broker_password` column. Users must rotate any broker password previously entered into this system; old database backups and copies are outside that migration.
- Order submission, position close, and stop modification now require the connected terminal login to match the login configured for that worker.
- Account status now requires an exact account match. A shared terminal's heartbeat cannot make another member appear connected.
- The member terminal and admin roster now report that member execution is unavailable until isolated workers are provisioned.
- Restricted the fleet roster API to administrators and internal callers.
- Replaced the affiliate-rate placeholder with wording that points to Velarion's current written JustMarkets partner agreement.

## Blockers before member trading

1. **Isolated workers are not implemented.** Each member needs a separate worker process and MT5 terminal data directory, a configured expected account ID, independent risk state, and its own heartbeat. The current engine has one shared coordinator and one MT5 adapter.
2. **Credential authorization is unresolved.** This release rejects broker passwords and does not provide a broker-approved delegated trading credential flow. Do not enable a member worker until the chosen credential method is supported by JustMarkets and stored only in the dedicated worker's protected Windows credential store.
3. **Per-member consent and eligibility are not complete.** The existing `is_automation_enabled` flag was implicitly enabled in old data and has no auditable consent record. It is now forced off. A durable consent record, eligibility checks, and member-scoped authorization are needed before orders can be sent.
4. **VPS deployment is unverified.** Deploy this reviewed code to the VPS, confirm the named Cloudflare Tunnel is healthy, confirm the engine key and exact MT5 login configuration, and confirm the engine is still PAPER with the emergency stop active.
5. **Execution validation has not been performed on this change.** No test or build suite was run in this pass. Validate isolated account identity, account-level heartbeat, order rejection on login mismatch, kill switch behavior, and the full demo flow before considering a real account.

## Affiliate rate wording

The public disclosure does not state an invented commission percentage. It says that applicable rates and qualifying activity come from Velarion's current written JustMarkets agreement. Do not replace that wording with a numeric rate until the signed agreement confirms it.