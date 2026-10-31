# Presentation Script: `useAccountStatus` Polling Architecture

## Slide 1 — The problem we are solving

**Speaker notes:**

The member dashboard needs to answer one focused question: is the authenticated member’s linked MT5 account currently connected to the VPS bridge?

That answer is not static. It can change while the dashboard is open, the browser tab can be hidden for long periods, and a temporary network error should not turn into a misleading permanent disconnect. We therefore need a small, reusable polling boundary between the authenticated API route and the account-status UI.

## Slide 2 — The architecture

```text
Supabase profile
      │
      │ authenticated mt5_account_id
      ▼
GET /api/accounts/status
      │
      │ exact account match + heartbeat freshness
      ▼
useAccountStatus
      │
      │ normalized UI state
      ▼
TerminalAccountStatus
      │
      ├── Overview card
      └── Future accounts/terminal surfaces
```

**Speaker notes:**

The server route remains the security boundary. It reads the account from the authenticated profile, queries the bridge, requires an exact account match, and normalizes freshness and bridge failures. The hook consumes that safe response and turns it into a predictable client state. The component only renders the state.

## Slide 3 — Why extract a hook?

**Speaker notes:**

Before extraction, the component owned fetching, timer management, error handling, and display logic at the same time. That made it harder to reuse and easier to accidentally create a second polling implementation.

The hook gives us one polling implementation that can later power the overview card, terminal header, accounts page, and connection confirmation flow. The UI component can focus on labels, colors, accessibility, and layout.

## Slide 4 — The normalized state model

| API state | Hook state | User-facing meaning |
|---|---|---|
| `CONNECTED` | `connected` | The authenticated account matches a fresh bridge account |
| `STALE` | `stale` | The account signal is older than the freshness threshold |
| `DISCONNECTED` | `disconnected` | The bridge responds, but the account is not connected or does not match |
| `RECONNECTING` | `reconnecting` | A transient request failure occurred while recovery is possible |
| `UNAVAILABLE` | `unavailable` | The bridge is unreachable and there is no recent heartbeat |
| `NOT_LINKED` | `not_linked` | The member has no linked MT5 account |

**Speaker notes:**

The key product benefit is that the dashboard never has to infer state from a collection of booleans. It receives one explicit state with a clear visual treatment and a clear recovery path.

## Slide 5 — Polling lifecycle

```text
Mount
  │
  ├── Fetch immediately
  │
  ├── Schedule next poll for 8 seconds
  │
  ├── On timer: abort any previous request, fetch again
  │
  ├── On hidden tab: clear timer
  │
  ├── On visible tab: refresh immediately and restart timer
  │
  └── On unmount: clear timer, abort request, remove listener
```

**Speaker notes:**

The eight-second interval is deliberately conservative for dashboard telemetry. The visibility listener prevents a user who returns to the tab after several minutes from waiting for the next timer. Cleanup is equally important: timers and network requests must not update state after the component has unmounted.

## Slide 6 — AbortController safety

```ts
controllerRef.current?.abort();

const controller = new AbortController();
controllerRef.current = controller;

const response = await fetch('/api/accounts/status', {
  cache: 'no-store',
  signal: controller.signal,
});

// Cleanup
controllerRef.current?.abort();
```

**Speaker notes:**

Only one account-status request should be active at a time. A visibility refresh, a timer, or a prop change can overlap with an earlier request. Aborting the previous request avoids races where an older response arrives after a newer one and overwrites the UI with stale data.

## Slide 7 — Visibility-aware behavior

**Speaker notes:**

When the document becomes hidden, polling stops. This reduces unnecessary requests while the user cannot see the card. When the document becomes visible again, the hook performs an immediate refresh instead of waiting for the next scheduled interval.

The behavior is both more efficient and more accurate: the first frame the user sees after returning reflects a fresh bridge check.

## Slide 8 — Overview card behavior

```text
CONNECTED       → green border and “Connected”
STALE           → amber border and “Stale heartbeat”
RECONNECTING    → amber border and “Reconnecting”
DISCONNECTED    → red border and account mismatch explanation
UNAVAILABLE     → red border and bridge availability explanation
NOT_LINKED      → amber border and link-account guidance
```

**Speaker notes:**

The account card does not claim that automation is active or that orders are permitted. It reports telemetry only. Environment, automation, and risk guard remain separate overview cards.

## Slide 9 — Benefits

**Speaker notes:**

This architecture gives us six practical benefits:

1. One reusable polling implementation.
2. Server-side account authorization remains intact.
3. Exact account matching prevents cross-account false positives.
4. Visibility-aware polling reduces waste and improves return-to-tab freshness.
5. Abort cleanup prevents race conditions and post-unmount updates.
6. Explicit states make UI testing and incident diagnosis straightforward.

## Slide 10 — Verification plan

**Speaker notes:**

Before committing, run the typecheck and production build. Then manually verify the six state paths: not linked, connected, stale, disconnected, reconnecting, and unavailable.

For the hook specifically, verify that a hidden tab stops the timer, returning to the tab triggers an immediate request, unmount aborts the request, and a delayed older response cannot overwrite the latest account state.

```powershell
npm run typecheck
npm run build
git diff --check
```

## Slide 11 — Future multi-account extension

**Speaker notes:**

The hook intentionally consumes a member-scoped endpoint. When the VPS bridge begins sending an account-indexed heartbeat array, the route can select the authenticated profile’s account entry and keep the same response contract.

That means the frontend hook does not need to know whether the bridge has one account or fifty. The server preserves the authorization boundary and continues returning one normalized status for the current member.

## Closing

**Speaker notes:**

The central design decision is separation of responsibility: the bridge reports telemetry, the authenticated route authorizes and normalizes it, the hook manages lifecycle and polling, and the card renders the result. That separation lets us extend the system without making the dashboard responsible for broker security or VPS orchestration.