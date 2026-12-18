# Quro Security Hardening Report

## 1. Controls Verified & Hardened
- **Security Headers & Nonce CSP (`src/middleware.ts`, `next.config.mjs`)**:
  - `Content-Security-Policy-Report-Only` with cryptographic per-request nonce (`crypto.getRandomValues`), allowing `'self'`, `worker-src 'self' blob:` (Monaco workers), `accounts.google.com`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`.
  - Global headers on all routes: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, and `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` on HTTPS.
- **Session & OAuth Hardening (`src/server/auth/session.ts`, `src/server/auth/google.ts`)**:
  - Automatic upgrade to `__Host-quro_session` cookie prefix whenever `APP_BASE_URL` uses `https://` (`HttpOnly; Secure; SameSite=lax; Path=/`), preserving `quro_session` on `http://localhost`.
  - Mobile Google OAuth handoff uses PKCE (`S256`), AES-256-GCM sealed short-lived code (60s TTL), and single-use `jti` enforcement in `rate_limits`.
- **Strict Input Validation (Zod `.strict()`)**:
  - Enforced `.strict()` schemas rejecting unknown client-supplied fields (such as injected `solved: true`) on `/api/questions/[slug]/run`, `/submit`, `/hints/[n]`, `/solution`, `/draft`, `/api/playground/run`, `/draft`, and `/api/auth/google/mobile/exchange`.
- **SQL Sandbox & Grading Integrity (`src/server/judge/*`, `src/server/playground/*`)**:
  - Balanced parenthesis structural check added to `validateStudentSql` (`src/server/judge/validator.ts`).
  - Bounded per-owner (`5`) and global (`16`) concurrency semaphore (`src/server/judge/semaphore.ts`) on `/run`, `/submit`, and `/playground/run`.
  - HMAC-SHA256 grading attestation (`src/server/judge/signature.ts`) signed with `SESSION_SECRET` on `/submit` responses.
  - Secret-free structured `[SECURITY]` logging (`src/server/auth/security-log.ts`) for concurrency saturation and blocked sandbox escape payloads.
- **CI Security Pipeline (`.github/workflows/security.yml`, `.github/dependabot.yml`)**:
  - Configured SHA-pinned workflows for CodeQL, Semgrep (`p/owasp-top-ten`, `p/nodejs`, `p/react`), Gitleaks, `npm audit --audit-level=high`, Dependabot grouped updates, and preview-only OWASP ZAP baseline scan.

## 2. Dependency Audit Status (`npm audit --audit-level=high`)
- `npm audit` reports 14 vulnerabilities (8 moderate, 2 high, 4 critical) — `zod <4.6.6` (high), `postcss` via `next@15` (high), plus dev/transitive packages (`cross-spawn`, `tinypool`, `vite`, `@vitest/mocker`). Upgrading `next` to 16 or `zod` to 4 requires breaking major-version migration and is tracked via Dependabot rather than forced automatically.
- Note: Local `semgrep` and `gitleaks` CLIs are absent on this Windows host and run in GitHub Actions `.github/workflows/security.yml`.
