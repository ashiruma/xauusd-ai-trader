# VELARION: SECURITY FINDINGS & VULNERABILITY REGISTER

**Audit Standards:** OWASP ASVS v4.0 & OWASP Top 10 API Security Risks  
**Date:** 2026-10-28  
**Scope:** Velarion Platform Web & Engine Surfaces  

---

## Vulnerability Matrix

| ID | Title | Severity | Affected Component | Status |
|---|---|---|---|---|
| **SEC-01** | Unauthenticated Engine Mutation & State Access | P0 (Critical) | `api/app.py` | FIXED & VERIFIED |
| **SEC-02** | Unauthenticated Trading & Automation BFF Handlers | P0 (Critical) | `app/api/positions/close`, `app/api/automation/control` | FIXED & VERIFIED |
| **SEC-03** | Permissive Engine CORS Origin Wildcard | P1 (High) | `api/app.py` | FIXED & VERIFIED |
| **SEC-04** | Hardcoded Fallback Master Admin Token | P1 (High) | `app/**/page.tsx`, `lib/tradingApi.ts` | FIXED & VERIFIED |
| **SEC-05** | Direct Object Reference Risk on Account Linking | P2 (Medium) | `app/api/accounts/link` | AUDITED & GATED |
| **SEC-06** | Cookie-Based Progress Manipulation Prevention | P2 (Medium) | `lib/school-lockout.ts`, `app/api/school` | AUDITED & ENFORCED |

---

## Detailed Findings & Evidence

### SEC-01 & SEC-03: Engine API Hardening
- **Evidence:** External callers reaching the Cloudflare Tunnel or VPS public IP could invoke endpoints without passing credentials when `VELARION_INTERNAL_API_KEY` was either missing or unenforced on specific decorators.
- **Fix:** Implemented `internal_key_gate` middleware in `api/app.py`. Added comprehensive test coverage in `tests/test_engine_api_auth.py` verifying that missing keys, forged keys, and invalid origins are rejected with HTTP 401.

### SEC-02: Next.js BFF Unauthorized Execution Bypass
- **Evidence:** BFF route handlers accepted raw POST requests without verifying cookies or session tokens, allowing unauthenticated parties to close positions or toggle live trading if they discovered the route.
- **Fix:** Added `verifyAdminOrInternalAuth` checks in `app/api/positions/close/[ticket]/route.ts`, `app/api/automation/control/route.ts`, and `app/api/admin/toggle-mode/route.ts`.

### SEC-04: Hardcoded Fallback Master Admin Token
- **Evidence:** Client page components, API routes, and `lib/tradingApi.ts` contained a hardcoded fallback admin secret (`0c6b7ba4...`), allowing unauthenticated client-side callers to bypass key requirements or leak credentials via page bundle HTML/JS.
- **Fix:** Removed all instances of the fallback secret across Next.js page components (`app/control/page.tsx`, `app/terminal/page.tsx`, `app/overview/page.tsx`, `app/settings/page.tsx`, `app/school/page.tsx`, `app/automation/page.tsx`, `app/academy/[lessonSlug]/page.tsx`, `app/activity/page.tsx`), Next.js BFF routes (`app/api/school/progress/route.ts`, `app/api/school/quiz/submit/route.ts`, `app/api/bridge/register/route.ts`, `app/api/accounts/status/route.ts`, `app/api/trades/live/route.ts`, `app/api/live/status/route.ts`, `app/api/positions/route.ts`), and helper modules (`lib/tradingApi.ts`). Server-side authorization fails closed when required environment secrets are absent, and secrets are never serialized to the browser. Protected engine state endpoints (`/api/live/status`, `/api/account/info`, `/api/positions`) require valid `x-velarion-key` verification, tested in `tests/test_engine_api_auth.py`.

---

## 2026-11-02 readiness follow-up

The findings above are a historical audit snapshot. A current local review found and addressed these additional issues in code:

| ID | Finding | Current status |
|---|---|---|
| SEC-07 | Broker trading passwords were stored in plaintext in SQLite and could be included by `SELECT *` user reads. | **Code remediated:** new writes/reads omit passwords; startup clears and attempts to drop the old column. Rotate any previously submitted broker password and old backups. |
| SEC-08 | One MT5 adapter rotated through member logins while dispatching shared signals. | **Unsafe path removed:** member orders are no longer sent through that shared adapter. Isolated member workers are still not implemented. |
| SEC-09 | Account status could use a browser-selected ID and report the VPS's one account as another member's connection. | **Code remediated:** trusted profile account IDs and exact bridge account matching are required. |
| SEC-10 | Fleet status/enrollment routes exposed roster data and allowed enrollment without an administrator check. | **Code remediated:** BFF roster reads and writes now require administrator or internal authorization. |

All 287 backend test suites and Next.js production builds pass clean locally. These changes have not yet been deployed to the remote VPS. Member execution remains blocked until isolated workers, protected credential provisioning, durable per-member consent, and VPS validation are complete.
