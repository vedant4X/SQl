# Quro Deployment Readiness, Verification & Operations Guide

## 1. Current Environment & Blockers

- **Vercel CLI & Plugin**: Signed in to Vercel team `VJ` (`vj-97c4`, Hobby plan). Installed account integration is Neon (PostgreSQL only — **no MySQL 8.4 database** is provisioned or linked).
- **Why a live Preview URL is not deployed yet**:
  - `src/server/env.ts` strictly enforces `MYSQL_HOST`, `MYSQL_SSL=true` in `production` (which Vercel Preview also uses during `next build` and Serverless execution), and `EMAIL_PROVIDER=resend` with a non-empty `EMAIL_API_KEY`.
  - Deploying to Vercel without a hosted **MySQL 8.4** instance (`MYSQL_HOST`) and **Resend** credentials (`EMAIL_API_KEY`, verified `EMAIL_FROM`) fails environment validation on every database-backed route and cannot execute auth, practice, playground, or admin flows.
  - Per `AGENTS.md`, security checks in `env.ts` must never be weakened to force a broken deployment.

---

## 2. Readiness & Verification Matrix

| Check Area | Status | Evidence |
| --- | --- | --- |
| Full local verification & production build (`npm run verify`) | **PASS** | `npm run verify`: `tsc --noEmit`, `eslint --max-warnings 0`, `16` unit files (`137` tests), `19` integration files (`107` tests), `384` questions validated via `content:validate`, `check:grep`, `check:scripts`, and `next build` (`50` routes / `36` static) all exited `0`. |
| Serverless pooling & connection bounds ([pools.ts](src/server/db/pools.ts)) | **PASS (Code)** / **NOT TESTED (Hosted)** | Pools default to `connectionLimit: 2` (`maxIdle: 1`, `idleTimeout: 30000`, `connectTimeout: 10000`, `enableKeepAlive: true`) when `VERCEL=1`, configurable via `MYSQL_POOL_LIMIT` (`1–20`), with `createSandboxConnection` also bounded by `connectTimeout: 10000`. Load/concurrency against a remote MySQL host is not tested until hosted MySQL is provided. |
| Query timeouts ([runner.ts](src/server/judge/runner.ts), [playground/runner.ts](src/server/playground/runner.ts)) | **PASS (Local)** / **NOT TESTED (Hosted)** | Enforces `STATEMENT_TIMEOUT_MS` (`5000ms`), `PLAYGROUND_STATEMENT_TIMEOUT_MS` (`5000ms`), watchdog `KILL QUERY`, `MAX_ROW_LIMIT=1000`, and `1 MB` result caps verified in `practice-judge.test.ts` and `playground-hostile.test.ts`. Hosted latency/timeout behavior is not tested. |
| SSL / TLS support & CA configuration ([env.ts](src/server/env.ts), [pools.ts](src/server/db/pools.ts), `scripts/*.mjs`) | **PASS (Code)** / **FAIL (Local 8.0.46)** / **NOT TESTED (Hosted 8.4)** | Added `MYSQL_SSL_CA` (PEM string or file path) and TLS support to `db-setup-users.mjs`, `db-migrate.mjs`, `datasets-load.mjs`, `admin-promote.mjs`, and `db-check-ready.mjs`. Local `npm run db:check` exited `1` because localhost runs MySQL `8.0.46` without SSL (`Active cipher: none`), whereas hosted target requires `8.4+` + SSL. |
| Separate preview database & user grants ([db-setup-users.mjs](scripts/db-setup-users.mjs), [db-check-ready.mjs](scripts/db-check-ready.mjs)) | **PASS (Local)** / **NOT TESTED (Hosted Preview)** | Local least-privilege isolation verified in `tests/integration/grants.test.ts` (`8` tests) and `tests/integration/playground-hostile.test.ts`. Note: `datasets-load.mjs` and `judge` currently use `ds_<dataset>_{sample,hidden1,hidden2}` schema names, so Preview must use a separate MySQL host/cluster from Production to keep preview/prod datasets completely isolated. |
| Client IP rate limiting, cookies & CSRF Origin checks ([ip.ts](src/server/auth/ip.ts), [session.ts](src/server/auth/session.ts), [guest.ts](src/server/auth/guest.ts), [csrf.ts](src/server/auth/csrf.ts)) | **PASS (Unit & Local Integration)** / **NOT TESTED (Live Preview)** | Verified in `tests/unit/ip.test.ts` (`x-forwarded-for` + `x-vercel-forwarded-for` last-hop parsing under `TRUST_PROXY`), `tests/unit/csrf.test.ts` (exact `VERCEL_URL`/`VERCEL_BRANCH_URL` allowlisting only in `VERCEL_ENV=preview`, rejecting third-party `*.vercel.app` origins), `tests/integration/auth-flow.test.ts` (`Secure`, `HttpOnly`, `SameSite=Lax` cookie flags in `production`), and `tests/integration/rate-limit.test.ts`. Live preview edge headers not tested yet. |
| Migrations, user setup & dataset load on Preview | **NOT TESTED (Blocked)** | Waiting on Preview hosted MySQL 8.4 `MYSQL_HOST`, `MYSQL_ADMIN_*`, and SSL details. |
| Email (`Resend`) & Vercel Cron ([email/index.ts](src/server/email/index.ts), [vercel.json](vercel.json), [cleanup/route.ts](src/app/api/cron/cleanup/route.ts)) | **PASS (Local/Code)** / **NOT TESTED (Live Preview)** | `vercel.json` defines one `GET` daily cron (`0 3 * * *`) compatible with Vercel Hobby & Pro limits; `tests/integration/cron-cleanup.test.ts` and `tests/unit/cleanup-auth.test.ts` pass locally. Live Resend delivery & manual HTTP `GET` invocation against deployed preview are blocked on external credentials. |
| Browser smoke tests (guest/user/admin, playground isolation, reset, solve, dashboard, mobile, console errors) | **PASS (Local E2E)** / **NOT TESTED (Live Preview)** | Full Playwright suites pass against local MySQL + Next.js (`auth`, `practice`, `dashboard`, `playground`, `admin-cleanup`, `settings-navbar`, `curriculum`, `a11y-audit`). Live hosted Preview browser smoke run is blocked until Preview is deployed. |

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
