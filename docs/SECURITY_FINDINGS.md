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
| **SEC-04** | Hardcoded Fallback Master Admin Token | P1 (High) | `app/**/page.tsx` | REMEDIATION SCHEDULED |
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
