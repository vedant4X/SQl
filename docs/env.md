# Environment Variables Registry (Names Only — Never Commit Values)

All secret values live exclusively in untracked `.env.local` / `.env.preview` and Vercel Environment Variables (marked **Sensitive**). Never prefix secrets with `NEXT_PUBLIC_`.

| Variable | Scope | Sensitive | Owner | Rotation Cadence | Purpose |
|---|---|---|---|---|---|
| `NODE_ENV` | Runtime / Build | No | Platform | N/A | `development`, `test`, or `production` |
| `APP_BASE_URL` | Server | No | DevOps | On domain change | Canonical origin for CSRF & OAuth callbacks |
| `TRUST_PROXY` | Server | No | DevOps | N/A | Enable trusted `x-forwarded-for` / `x-vercel-forwarded-for` IP parsing |
| `GOOGLE_OAUTH_CLIENT_ID` | Server | Yes | Auth Owner | 180 days | Google OAuth 2.0 Web client ID |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Server | Yes | Auth Owner | 180 days | Google OAuth 2.0 Web client secret |
| `GOOGLE_AUTH_MIGRATION_MODE` | Server | No | Auth Owner | Temporary flag | Allow existing password accounts to link Google in Settings |
| `MYSQL_HOST` | Server / CLI | Yes | DB Owner | On host migration | MySQL 8.4 hostname |
| `MYSQL_PORT` | Server / CLI | No | DB Owner | On host migration | MySQL 8.4 TCP port |
| `MYSQL_SSL` | Server / CLI | No | DB Owner | Always `true` in prod | Require TLS transport to MySQL |
| `MYSQL_SSL_CA` | Server / CLI | Yes | DB Owner | On CA renewal | Inline PEM or path to MySQL CA cert |
| `MYSQL_POOL_LIMIT` | Server | No | DB Owner | N/A | Serverless connection pool cap (default 2 on Vercel) |
| `MYSQL_APP_DATABASE` | Server / CLI | No | DB Owner | N/A | Primary application database (`quro_app` / `quro_preview`) |
| `MYSQL_ADMIN_USER` / `MYSQL_ADMIN_PASSWORD` | CLI Scripts Only | Yes | DB Owner | 90 days | Bootstrap/migration/dataset admin credentials (omit from runtime when using `MYSQL_SANDBOX_MGR_*`) |
| `MYSQL_APP_USER` / `MYSQL_APP_PASSWORD` | Server | Yes | DB Owner | 90 days | Least-privilege app user (`quro_app` only) |
| `MYSQL_RO_USER` / `MYSQL_RO_PASSWORD` | Server | Yes | DB Owner | 90 days | Student sample read-only user (`ds_%_sample` only) |
| `MYSQL_JUDGE_USER` / `MYSQL_JUDGE_PASSWORD` | Server | Yes | DB Owner | 90 days | Hidden grading judge user (`ds_%_sample`, `_hidden1`, `_hidden2` only) |
| `MYSQL_RW_USER` / `MYSQL_RW_PASSWORD` | Server | Yes | DB Owner | 90 days | Playground sandbox user (`play_%` only) |
| `MYSQL_SANDBOX_MGR_USER` / `MYSQL_SANDBOX_MGR_PASSWORD` | Server | Yes | DB Owner | 90 days | Dedicated runtime manager for `play_%` sandboxes |
| `SESSION_SECRET` | Server | Yes | Security Owner | 90 days | HMAC/encryption key (>= 32 chars) for OAuth flow, mobile handoff, grading attestation |
| `OTP_HMAC_SECRET` | Server | Yes | Security Owner | 90 days | HMAC key (>= 32 chars) for password reset OTP hashing |
| `CRON_SECRET` | Server | Yes | DevOps | 90 days | Bearer secret (>= 32 chars) for `/api/cron/cleanup*` |
| `EMAIL_PROVIDER` | Server | No | Auth Owner | N/A | `console`, `file`, or `resend` (must be `resend` in production) |
| `EMAIL_API_KEY` | Server | Yes | Auth Owner | 90 days | Resend API key |
| `EMAIL_FROM` | Server | No | Auth Owner | N/A | Verified sender email address |
| `STATEMENT_TIMEOUT_MS` | Server | No | Sandbox Owner | N/A | Practice query timeout (default `5000` ms) |
| `MAX_ROW_LIMIT` | Server | No | Sandbox Owner | N/A | Max result rows returned before truncation (default `1000`) |
| `MAX_QUERY_LENGTH` | Server | No | Sandbox Owner | N/A | Max SQL character count (default `10000`) |
| `PLAYGROUND_STATEMENT_TIMEOUT_MS` | Server | No | Sandbox Owner | N/A | Playground statement timeout (default `5000` ms) |
| `PLAYGROUND_MAX_STATEMENTS` | Server | No | Sandbox Owner | N/A | Max statements per playground run (default `20`) |
| `PLAYGROUND_USER_MAX_BYTES` / `PLAYGROUND_GUEST_MAX_BYTES` | Server | No | Sandbox Owner | N/A | Playground storage quotas |
| `PLAYGROUND_USER_MAX_TABLES` / `PLAYGROUND_GUEST_MAX_TABLES` | Server | No | Sandbox Owner | N/A | Playground table count quotas |
