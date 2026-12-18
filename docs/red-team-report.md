# Quro Red Team & Final Gate Report

Date: `2026-12-18`
Branch: `feat/quro-swarm-upgrade` (Snapshot rollback: `backup/pre-swarm-2026-12-18`, tag `pre-swarm-2026-12-18`)

## 1. Attack Vectors Tested (`tests/integration/red-team.test.ts` & `tests/unit/security-hardening.test.ts`)

| Attack Vector | Target | Expected Outcome | Observed Result |
|---|---|---|---|
| Anonymous access to protected endpoints | `GET /api/dashboard`, `/api/settings`, `/api/solutions`, `/api/admin/overview` | `401 UNAUTHORIZED` | **PASS** (all returned `401`) |
| Non-admin privilege escalation | `GET /api/admin/overview` with standard `user` session | `403 FORBIDDEN` | **PASS** (`403`) |
| IDOR across users | User B requesting User A's solved solution (`GET /api/solutions/select-all-departments`) | `404` / zero cross-user leakage | **PASS** (`200` for User A, `404` for User B) |
| Client-injected grading/schema fields | `POST /api/questions/[slug]/run` (`extraField: true`), `/submit` (`solved: true`) | `400` rejected by Zod `.strict()` | **PASS** (`400` on both) |
| Sandbox escape payloads | `ds_employeedb_hidden1.departments`, `SELECT 1; DROP TABLE users;`, `/*!50000 1 */`, `SLEEP(5)`, `@@version`, `SELECT (1` | Blocked before MySQL execution (`success: false`) | **PASS** (all 6 blocked & logged via `[SECURITY] SANDBOX_BLOCKED`) |
| Playground cross-sandbox isolation & DoS | Sandbox A vs B, `KILL QUERY` timeout, table/storage quotas | Isolated & aborted cleanly | **PASS** (`tests/integration/playground-hostile.test.ts`: 5/5 passed) |
| Grading attestation tampering | Modified `xpAwarded` / `userId` / signature in `verifyGradingOutcome` | Rejected (`false`) | **PASS** (`tests/unit/security-hardening.test.ts`) |
| Concurrency burst saturation | Exceeding `acquireExecutionSlot` per-owner/global lease | Rejected cleanly with `429` | **PASS** |
| Hidden dataset & referenceQuery leak | `GET /api/questions/[slug]`, failing `/submit` against hidden1/hidden2 | Zero hidden schema/row/referenceQuery exposure | **PASS** (`tests/integration/hidden-leak.test.ts`: 3/3 passed) |

## 2. Open Risks & Gate Status
- **Critical / High open findings in application code**: **0** (all auth, IDOR, CSRF, sandbox, strict validation, and hidden-leak probes passed).
- **Pre-existing dependency CVEs (`npm audit --audit-level=high`)**: `next@15` (`postcss`), `zod@3.24` (high), and dev/transitive deps (`vite`, `tinypool`, `cross-spawn`, `@vitest/mocker`) remain tracked via `.github/dependabot.yml` to avoid unverified breaking major bumps (`next@16` / `zod@4`).
- **CI-Only Scanners**: CodeQL, Semgrep, Gitleaks, OWASP ZAP baseline (Preview), and Lighthouse CI are wired in `.github/workflows/security.yml` and `.github/workflows/ci.yml` (unavailable locally on Windows host).
- **Desktop E2E under `.env.local` Google Auth**: Password-auth E2E/integration flows (`register`, `#identifier` login) return `410` when `GOOGLE_OAUTH_CLIENT_ID` is active without `GOOGLE_AUTH_MIGRATION_MODE=true`; non-password desktop E2E (landing, theme/mute toggles, hero slider, `axe-core` on landing, plain-mode editor, Lenis teardown, schema preview modal, guest run) passed (`15/20` desktop tests).
