# Production & Preview Environment Checklist

Set these variables in **Vercel -> Project Settings -> Environment Variables** for the indicated scopes (never commit or paste secret values).
Note: Vercel sets `NODE_ENV=production` on both **Production** and **Preview**, so `src/server/env.ts` enforces `MYSQL_SSL=true` and `EMAIL_PROVIDER=resend` + `EMAIL_API_KEY` on both scopes.

## 1. Environment Variables (Names, Format & Scopes Only)

| Variable | Required | Format / Expected Value | Scopes | Purpose |
| --- | --- | --- | --- | --- |
| `APP_BASE_URL` | Yes | `https://<domain>` (no trailing slash) | Production, Preview | Canonical URL for CSRF `Origin`/`Referer` checks (`Preview` also accepts exact `VERCEL_URL` / `VERCEL_BRANCH_URL`). |
| `TRUST_PROXY` | Yes (hosted) | `true` | Production, Preview | Enables reading last hop of `x-forwarded-for` / `x-vercel-forwarded-for` for IP rate limiting. |
| `MYSQL_HOST` | Yes | Hosted MySQL 8.4 hostname | Production, Preview | Primary MySQL 8.4 endpoint (use separate instances/DBs for Preview vs Production). |
| `MYSQL_PORT` | Yes | `3306` (or provider port) | Production, Preview | MySQL TCP port. |
| `MYSQL_SSL` | Yes | `true` | Production, Preview | Enforces TLS (`rejectUnauthorized: true`). Required when `NODE_ENV=production`. |
| `MYSQL_SSL_CA` | Optional | Inline PEM (`-----BEGIN CERTIFICATE-----...`) | Production, Preview | Required only if managed MySQL uses a custom/private CA certificate. |
| `MYSQL_POOL_LIMIT` | Optional | Integer `1..20` (omit or `2`) | Production, Preview | Overrides per-pool `connectionLimit` (defaults to `2` when `VERCEL=1`). |
| `MYSQL_APP_DATABASE` | Yes | e.g. `quro_app` / `quro_preview` | Production, Preview | Application schema holding users, sessions, submissions, playgrounds, audit logs. |
| `MYSQL_ADMIN_USER` | Yes* | Admin username | Production, Preview | Used by `db:*` / `datasets:load` CLI scripts and fallback for sandbox manager. |
| `MYSQL_ADMIN_PASSWORD` | Yes* | Strong random password | Production, Preview | Admin password (omit at runtime only after `env.ts` allows `MYSQL_SANDBOX_MGR_*` alone). |
| `MYSQL_SANDBOX_MGR_USER` | Recommended | Scoped sandbox manager user | Production, Preview | Least-privilege account (`CREATE USER`, `PROCESS`, `play_%` grants) for playground provisioning/watchdogs. |
| `MYSQL_SANDBOX_MGR_PASSWORD` | Recommended | Strong random password | Production, Preview | Password for `MYSQL_SANDBOX_MGR_USER`. |
| `MYSQL_APP_USER` / `MYSQL_APP_PASSWORD` | Yes | `quro_app_user` + strong password | Production, Preview | App CRUD privileges scoped strictly to `MYSQL_APP_DATABASE.*`. |
| `MYSQL_RO_USER` / `MYSQL_RO_PASSWORD` | Yes | `quro_ro_user` + strong password | Production, Preview | Student `SELECT` privileges scoped strictly to `ds_%_sample.*`. |
| `MYSQL_JUDGE_USER` / `MYSQL_JUDGE_PASSWORD` | Recommended | `quro_judge_user` + strong password | Production, Preview | Judge `SELECT` privileges on `ds_%_sample.*`, `ds_%_hidden1.*`, `ds_%_hidden2.*`. |
| `MYSQL_RW_USER` / `MYSQL_RW_PASSWORD` | Yes | `quro_rw_user` + strong password | Production, Preview | Legacy/shared RW account scoped strictly to `play_%.*`. |
| `SESSION_SECRET` | Yes | >= 32 random bytes (`openssl rand -base64 32`) | Production, Preview | HKDF key material for AES-256-GCM encryption of `playgrounds.db_password_enc`. |
| `OTP_HMAC_SECRET` | Yes | >= 32 random bytes (`openssl rand -base64 32`) | Production, Preview | HMAC-SHA256 key for password reset OTP hashes (`email_otps`). |
| `CRON_SECRET` | Yes | >= 32 random bytes (`openssl rand -base64 32`) | Production, Preview | Bearer token for `GET /api/cron/cleanup` (sent automatically by Vercel Cron in Production). |
| `EMAIL_PROVIDER` | Yes | `resend` | Production, Preview | Email provider (`console` and `file` are rejected in `production`). |
| `EMAIL_API_KEY` | Yes | `re_...` | Production, Preview | Resend API key for transactional password-reset OTPs. |
| `EMAIL_FROM` | Yes | Verified domain sender (e.g. `noreply@yourdomain.com`) | Production, Preview | Verified Resend sender address. |
| `STATEMENT_TIMEOUT_MS` | Optional | `5000` | Production, Preview | Max runtime (ms) for student/judge `SELECT` queries. |
| `MAX_ROW_LIMIT` | Optional | `1000` | Production, Preview | Max rows returned per query. |
| `MAX_QUERY_LENGTH` | Optional | `10000` | Production, Preview | Max SQL length in characters. |
| `PLAYGROUND_STATEMENT_TIMEOUT_MS` | Optional | `5000` | Production, Preview | Watchdog timeout (ms) for playground statements. |
| `PLAYGROUND_MAX_STATEMENTS` | Optional | `20` | Production, Preview | Max statements per playground execution. |
| `PLAYGROUND_USER_MAX_BYTES` | Optional | `10485760` (10 MB) | Production, Preview | Storage quota for signed-in user sandboxes. |
| `PLAYGROUND_GUEST_MAX_BYTES` | Optional | `2097152` (2 MB) | Production, Preview | Storage quota for guest sandboxes. |
| `PLAYGROUND_USER_MAX_TABLES` | Optional | `15` | Production, Preview | Table quota for signed-in user sandboxes. |
| `PLAYGROUND_GUEST_MAX_TABLES` | Optional | `5` | Production, Preview | Table quota for guest sandboxes. |

`NEXT_PUBLIC_*` variables: **None used.**

---

## 2. `/api/health` Specification (Secret-Free)

- **Route**: `GET /api/health` (`export const dynamic = "force-dynamic"`, `Cache-Control: no-store`).
- **Response (`200` healthy / `503` degraded)**:
  ```json
  {
    "ok": true,
    "checks": {
      "dbReachable": true,
      "sslActive": true,
      "mysqlVersionOk": true,
      "emailConfigured": true,
      "migrationsApplied": true
    }
  }
  ```
- **Security**: Never returns hostnames, ports, usernames, env values, raw SQL/Zod error strings, or stack traces.
