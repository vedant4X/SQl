# Quro Baseline Security, Performance & Code Audit

Captured on `2026-12-18` against branch `backup/pre-swarm-2026-12-18` (tag `pre-swarm-2026-12-18`).

## 1. Summary of Baseline Posture
- **Routes Audited**: 15 Next.js App Router pages (`src/app/**/page.tsx`) and 42 API routes (`src/app/api/**/route.ts`).
- **Dangerous Pattern Scan (`src/`)**:
  - `dangerouslySetInnerHTML`: **0 occurrences**
  - `eval(...)` / `new Function(...)` / `child_process`: **0 occurrences**
  - Outbound `fetch`: Only hardcoded `https://api.resend.com/emails` (`src/server/email/index.ts:75`) and `google-auth-library` OAuth verification (`src/server/auth/google.ts`). **0 SSRF vectors**.
  - Dynamic SQL identifiers: Allowlist-verified against `information_schema.TABLES` (`/api/questions/[slug]/preview`), catalog-validated (`ds_${dataset}_${variant}`), or CSPRNG-generated sandbox identifiers (`play_[0-9a-f]{12,32}` / `qp_[0-9a-f]{16}`). `scripts/check-grep.mjs` enforces zero raw `${...}` SQL interpolation.
- **Bundle & Build Baseline (`next build`, Next.js 15.5.29)**:
  - `/` (Landing): `10.6 kB` page JS, **`122 kB` First Load JS** (`105 kB` shared).
  - `/playground`: `4.15 kB` page JS, `198 kB` First Load JS (Monaco lazy-loaded via `next/dynamic(..., { ssr: false })`).
  - `/practice/[slug]`: `8.19 kB` page JS, `203 kB` First Load JS.
  - Unused dependency detected: `framer-motion` (`^12.4.7` in `package.json`, 0 imports across `src/`, `tests/`, `scripts/`).
  - `sql-formatter` statically imported in `src/components/editor/SqlEditor.tsx` instead of lazy-loaded on Format click.

## 2. Audit Findings & Severity

| ID | Severity | Area | Finding | Remediation Plan |
|---|---|---|---|---|
| AUD-01 | **High** | HTTP Security Headers | No `src/middleware.ts` and no global `headers()` in `next.config.mjs`. Missing `Content-Security-Policy` (or `Report-Only`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security`. | Add `src/middleware.ts` with per-request nonce `Content-Security-Policy-Report-Only` (allowing `'self'`, `blob:` Monaco workers, Google sign-in) + global security headers in `next.config.mjs` & `middleware.ts`. |
| AUD-02 | **High** | Dependency CVEs (`npm audit`) | `npm audit --audit-level=high` reports 14 vulnerabilities (8 moderate, 2 high, 4 critical): `zod <4.6.6` (high), `postcss` in `next@15` (high), `cross-spawn`, `tinypool`, `vite`, `@vitest/mocker` (dev/transitive). | Document in `docs/security-report.md`, configure Dependabot + `npm audit` CI gate, and avoid unsafe major breaking overrides (`next@16` / `zod@4`) without regression testing. |
| AUD-03 | **Medium** | Cookie Prefix Hardening | Session cookie uses `quro_session` even when `APP_BASE_URL` is `https://` (`__Host-` prefix used only for `quro_google` OAuth flow cookie). | Support `__Host-quro_session` when `APP_BASE_URL` is HTTPS while keeping `quro_session` fallback for HTTP dev/tests. |
| AUD-04 | **Medium** | Input Validation Consistency | Mutating routes `/api/questions/[slug]/run`, `/submit`, `/hints/[n]`, `/solution`, `/draft`, `/api/playground/run`, `/draft` use manual type checks instead of strict Zod schemas rejecting unknown fields. | Add Zod `.strict()` schemas on all mutating payloads. |
| AUD-05 | **Medium** | Concurrency & Grading Integrity | `/api/questions/[slug]/run` and `/submit` enforce DB rate limits but have no in-process concurrency semaphore; `submit` verdict lacks HMAC attestation helper. | Add bounded per-user & global concurrency semaphore + HMAC grading attestation helper. |
| AUD-06 | **Medium** | UI / Parity Gaps | `PracticeClient.tsx` has no Bookmark/Save button despite `POST/DELETE /api/questions/[slug]/save` existing; `HintSolutionModal.tsx:73,109` reads `data.error.message` when API returns `{ error, message }`. | Wire Save/Bookmark button in `PracticeClient.tsx` and fix error message extraction in `HintSolutionModal.tsx`. |
| AUD-07 | **Low** | Performance & Dead Deps | `framer-motion` is unused in `package.json`; `sql-formatter` is eagerly imported; public catalog routes `/api/levels`, `/api/topics`, `/api/datasets` send no `Cache-Control`. | Remove `framer-motion`, dynamically import `sql-formatter`, add `s-maxage=300, stale-while-revalidate=600` to read-only catalog APIs. |
| AUD-08 | **Low** | Local Tooling Absence | `semgrep`, `gitleaks`, and `lighthouse` CLI binaries are not installed on this Windows host. | Configure CodeQL, Semgrep, Gitleaks, OWASP ZAP, and Lighthouse CI in `.github/workflows/security.yml` pinned to commit SHAs. |
| AUD-09 | **Info** | `/privacy` Route Copy | `src/app/privacy/page.tsx:103,111-115` mentions `GET /api/profile/export` and self-service account deletion; neither exists. | Recorded in parity checklist & open risks (requires future schema/product confirmation). |
