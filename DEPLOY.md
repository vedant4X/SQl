# Quro Deployment Readiness, Verification & Operations Guide

## Google sign-in setup

Create a **Web application** client in [Google Auth Platform](https://console.cloud.google.com/auth/clients). Add the callback for each environment you plan to use under **Authorized redirect URIs**.

| Environment | Authorized redirect URI |
| --- | --- |
| Local | `http://localhost:3000/api/auth/google/callback` |
| Vercel Preview | `https://quro-sql-git-debug-full-audit-vj-97c4.vercel.app/api/auth/google/callback` |
| Vercel Production | `https://quro-sql.vercel.app/api/auth/google/callback` |

Set `APP_BASE_URL` to the matching origin, then set `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` in the server environment (`.env.local` or the matching Vercel scope). If the Google app is in Testing, add the accounts you will use under Audience → Test users. Run `npm run db:migrate` against that environment's database before enabling the credentials.

With both credentials set, Google handles new accounts and sign-in. If existing password users need time to migrate, set `GOOGLE_AUTH_MIGRATION_MODE=true` temporarily. Have them sign in and choose **Settings → Link Google account** using the same email address. Linking preserves their account, progress, and role, and removes their password credential. After users have linked, remove the migration flag to disable password login and reset for everyone. An active session can still link Google after the cutoff.

## 1. Current Environment & Blockers

- **Vercel CLI & Plugin**: Signed in to Vercel team `VJ` (`vj-97c4`, Hobby plan). Branch `debug/full-audit` has a **verified Preview deployment** (`dpl_HvTeikm5w35b8JwE1iHdTrdt5kVH`, `https://quro-sql-git-debug-full-audit-vj-97c4.vercel.app`) backed by hosted **Aiven MySQL `8.4.13`** (`quro_preview`, TLS `TLS_AES_256_GCM_SHA384`).
- **Remaining Production Blockers**:
  - **Production** (`hiddenProductionEnvCount: 0`, `quro-sql.vercel.app`, branch `master`) intentionally remains untouched until explicit user approval: a separate Production MySQL 8.4 database, fresh Production secrets, and a verified custom sending domain in Resend (`EMAIL_FROM` currently uses `onboarding@resend.dev` on Preview) are needed before deploying to Production.
  - Per `AGENTS.md`, security checks in `env.ts` remain strictly enforced.

---

## 2. Readiness & Verification Matrix

The current curriculum contains 480 questions, with 40 per topic and 120 in Level 1. The verification counts in the matrix record the original preview and readiness runs.

| Check Area | Status | Evidence |
| --- | --- | --- |
| Full local verification & production build (`npm run verify`) | **PASS** | `npm run verify`: `tsc --noEmit`, `eslint --max-warnings 0`, `16` unit files (`137` tests), `19` integration files (`108` tests), `384` questions validated via `content:validate`, `check:grep`, `check:scripts`, and `next build` (`50` routes / `36` static) all exited `0`. |
| Serverless pooling & connection bounds ([pools.ts](src/server/db/pools.ts)) | **PASS (Preview)** | Verified on Vercel `iad1` (`MYSQL_POOL_LIMIT=2`, `maxIdle: 1`, `connectTimeout: 10000`) against Aiven MySQL `8.4.13` (`max_connections=46`); `/api/health` (`200 OK`) and concurrent Preview flows succeeded cleanly. |
| Query timeouts ([runner.ts](src/server/judge/runner.ts), [playground/runner.ts](src/server/playground/runner.ts)) | **PASS (Local & Aiven Probe)** | Enforces `STATEMENT_TIMEOUT_MS` (`5000ms`), `PLAYGROUND_STATEMENT_TIMEOUT_MS` (`5000ms`), watchdog `KILL QUERY` (with same-user `KILL QUERY` fallback for managed MySQL without `CONNECTION_ADMIN`), `MAX_ROW_LIMIT=1000`, and `1 MB` caps; verified in `practice-judge.test.ts`, `playground-hostile.test.ts`, and live Aiven `KILL QUERY` probe. |
| SSL / TLS support & CA configuration ([env.ts](src/server/env.ts), [pools.ts](src/server/db/pools.ts), `scripts/*.mjs`) | **PASS (Preview 8.4)** / **FAIL (Local 8.0.46)** | Inline PEM `MYSQL_SSL_CA` verified across Vercel Serverless and CLI scripts against Aiven MySQL `8.4.13` (`Ssl_cipher: TLS_AES_256_GCM_SHA384`, `/api/health` `sslActive: true`). Localhost runs MySQL `8.0.46` without SSL. |
| Separate preview database & user grants ([db-setup-users.mjs](scripts/db-setup-users.mjs), [db-check-ready.mjs](scripts/db-check-ready.mjs)) | **PASS (Hosted Preview)** | `quro_preview` runs on isolated Aiven `8.4.13`; `db:setup-users`, `db:check` (all 4 role isolation checks `PASSED` under `partial_revokes=ON`), `content:validate` (`384` questions), and two-session playground isolation passed on Preview. |
| Client IP rate limiting, cookies & CSRF Origin checks ([ip.ts](src/server/auth/ip.ts), [session.ts](src/server/auth/session.ts), [guest.ts](src/server/auth/guest.ts), [csrf.ts](src/server/auth/csrf.ts)) | **PASS (Live Preview)** | Verified live on Preview (`POST /api/auth/login`, `/register`, `/practice/[slug]/submit`, `/playground/run`, `/api/auth/forgot`); `quro_session` sets `Path=/; Secure; HttpOnly; SameSite=lax`. |
| Migrations, user setup & dataset load on Preview | **PASS (Hosted Preview)** | Executed `db:setup-users`, `db:migrate` (`0001`–`0004`, `13` tables), `datasets:load` (`45` `ds_*` schemas), and `db:check` cleanly against `quro_preview`. |
| Email (`Resend`) & Vercel Cron ([email/index.ts](src/server/email/index.ts), [vercel.json](vercel.json), [cleanup/route.ts](src/app/api/cron/cleanup/route.ts)) | **PASS (Cron & API)** / **PARTIAL (Resend Domain)** | `/api/cron/cleanup?dryRun=true` & `/api/cron/cleanup-sandboxes?dryRun=true` returned `401` (missing/bad secret) and `200` (`Bearer CRON_SECRET`) on Preview. `/api/auth/forgot` returns generic `200` consistently (`5d09dd5`), while end-to-end inbox OTP receipt to arbitrary emails awaits verifying a custom Resend domain (`onboarding@resend.dev` fallback active). |
| Browser smoke tests (guest/user/admin, playground isolation, solve, dashboard, mobile, console errors) | **PASS (Live Preview)** | Verified on Preview desktop (`1440x900`) and mobile (`375x812`): `/api/health`, `/`, `/curriculum`, `/curriculum/select-basics`, `/practice/select-all-departments`, register, Run + Submit (`+20 XP` once, saved query persisted), `/dashboard`, `/admin` `403`, `/playground` isolation, logout/login, `0` console errors. *(Admin deletion flow tested locally in `admin-cleanup.spec.ts`; Preview non-admin block verified on `/admin`.)* |

---

## 3. Code Changes Added for Production & Preview Readiness

1. **SSL/CA Support Across Runtime & CLI Scripts**:
   - Added optional `MYSQL_SSL_CA` and `MYSQL_POOL_LIMIT` in [src/server/env.ts](src/server/env.ts) and [.env.example](.env.example).
   - Shared `getCliSslConfig()` / `loadCliEnv()` in [scripts/lib/mysql-cli.mjs](scripts/lib/mysql-cli.mjs) and wired TLS into [scripts/db-setup-users.mjs](scripts/db-setup-users.mjs), [scripts/db-migrate.mjs](scripts/db-migrate.mjs), [scripts/datasets-load.mjs](scripts/datasets-load.mjs), and [scripts/admin-promote.mjs](scripts/admin-promote.mjs).
   - Created read-only host readiness check [scripts/db-check-ready.mjs](scripts/db-check-ready.mjs) (`npm run db:check`) verifying MySQL `>= 8.4`, active `Ssl_cipher`, `max_connections`, required tables, dataset count, and cross-role least-privilege isolation.
2. **Serverless Connection Pooling**:
   - Updated [src/server/db/pools.ts](src/server/db/pools.ts) to cap serverless pools at `connectionLimit: 2` (`maxIdle: 1`, `idleTimeout: 30000`, `connectTimeout: 10000`, `enableKeepAlive: true`) when `VERCEL=1` (overrideable via `MYSQL_POOL_LIMIT`).
3. **Vercel Preview Origin & Proxy IP Handling**:
   - Updated [src/server/auth/csrf.ts](src/server/auth/csrf.ts) to permit exact `https://${VERCEL_URL}` and `https://${VERCEL_BRANCH_URL}` origins when `VERCEL=1` and `VERCEL_ENV=preview`, while rejecting any non-matching origin.
   - Updated [src/server/auth/ip.ts](src/server/auth/ip.ts) to fall back from `x-forwarded-for` to `x-vercel-forwarded-for` (always selecting the last trusted proxy hop) when `TRUST_PROXY=true`.

---

## 4. Preview Setup & Smoke Test Procedure (Once Credentials Are Provided)

1. **Provision Isolated Preview MySQL 8.4 Host**:
   - Enable TLS/SSL (`require_secure_transport=ON`).
   - Confirm `max_connections >= 50` (recommended `>= 100`) and confirm admin permissions to create `quro_*` users plus `ds_*` and `play_*` schemas.
2. **Initialize Preview Database Locally Against Preview Host Only** (using an untracked `.env.preview` or temporary shell env — never commit secrets):
   ```bash
   npm run db:setup-users
   npm run db:migrate
   npm run datasets:load
   npm run db:check
   ```
   Verify output reports MySQL `8.4.x`, active `Ssl_cipher`, `45` dataset schemas (`15 x 3`), and all 4 role isolation checks `PASSED`.
3. **Configure Vercel Preview Environment Variables**:
   - `NODE_ENV=production` (managed by Vercel), `APP_BASE_URL=https://<preview-domain>`, `TRUST_PROXY=true`
   - `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_SSL=true`, optional `MYSQL_SSL_CA`, `MYSQL_POOL_LIMIT=2`
   - `MYSQL_APP_DATABASE=quro_preview`, `MYSQL_ADMIN_USER`/`PASSWORD` (optional runtime omit if using `MYSQL_SANDBOX_MGR_USER`/`PASSWORD`), `MYSQL_APP_*`, `MYSQL_RO_*`, `MYSQL_JUDGE_*`, `MYSQL_RW_*`
   - `EMAIL_PROVIDER=resend`, `EMAIL_API_KEY=<resend-key>`, `EMAIL_FROM=<verified-domain-sender>`
   - `SESSION_SECRET`, `OTP_HMAC_SECRET`, `CRON_SECRET` (`>= 32` random bytes each)
4. **Deploy Preview Only (`npx vercel deploy` without `--prod`)**:
   - Run browser checks against the preview URL on desktop and mobile (375px):
     - Register a user -> Dashboard displays live XP/streak/accuracy.
     - Log out -> Log back in -> Verify cookie flags (`HttpOnly`, `Secure`, `SameSite=Lax`).
     - Trigger `/forgot-password` -> Confirm Resend delivery -> Reset password -> Verify old session invalidated.
     - Practice `/practice/select-all-departments` -> Run + Submit -> Earn XP once.
     - Playground isolation: open `/playground` in two distinct accounts/incognito sessions -> Create private tables in each -> Confirm neither can query the other (`SELECT` fails) and mobile layout renders cleanly with 0 console errors.
     - Non-admin visits `/admin` -> Sees `403 Admin Privileges Required` and all `/api/admin/*` routes return `403`.
   - Call cleanup routes manually (`GET /api/cron/cleanup?dryRun=true` and live `GET /api/cron/cleanup` with `Authorization: Bearer <CRON_SECRET>`) because Vercel Cron only runs automatically on production deployments.

---

## 5. Backup, Rollback & Production Steps

### Backup Strategy
- **Managed Snapshots & PITR**: Enable daily automated backups + binary log Point-In-Time Recovery on the managed MySQL 8.4 cluster before going live.
- **Pre-Migration Logical Backup** (before every schema migration, excluding ephemeral `play_*` scratch schemas):
  ```bash
  mysqldump -h "$MYSQL_HOST" -P "$MYSQL_PORT" -u "$MYSQL_ADMIN_USER" -p \
    --ssl-mode=REQUIRED --single-transaction --routines --triggers \
    "$MYSQL_APP_DATABASE" > "backup_${MYSQL_APP_DATABASE}_$(date -u +%Y%m%dT%H%M%SZ).sql"
  ```
- Datasets (`ds_*`) are deterministic and reproducible at any time via `npm run datasets:load`.

### Rollback Procedure
- **Application Rollback**: Use `vercel rollback <previous-deployment-url>` (or promote the prior immutable deployment in the Vercel Dashboard). Keep all database migrations **backward-compatible / additive** so previous application releases continue to function if a deployment is rolled back.
- **Database Rollback**:
  - Migrations tracked in `schema_migrations` are immutable (checksum-verified). Never edit an applied `.sql` file.
  - If a release fails after migration, either deploy a hotfix forward migration or restore from pre-migration `mysqldump` / provider PITR snapshot into a clean recovery point before shifting traffic.

### Production Cutover Steps (Only After All Preview Checks Pass)
1. Provision a **dedicated Production MySQL 8.4** host/cluster (never share databases or secrets with Preview).
2. Run `npm run db:setup-users`, `npm run db:migrate`, `npm run datasets:load`, and `npm run db:check` against Production.
3. Configure **Production-scoped** Vercel environment variables (distinct secrets, distinct DB credentials, `APP_BASE_URL=https://<prod-domain>`, `TRUST_PROXY=true`, `MYSQL_SSL=true`, `EMAIL_PROVIDER=resend`).
4. Deploy Production (`npx vercel deploy --prod` or merge to production branch), verify `/api/cron/cleanup` authorization returns `401` without secret and `200` with `Bearer CRON_SECRET`, and promote the first operator using `npm run admin:promote -- <admin-email>`.
