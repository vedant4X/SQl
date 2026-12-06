# Human Action Required (`HUMAN_TODO.md`)

Everything that can be fixed in code, config, tests, and local verification has been completed on branch `debug/full-audit`. Because an AI agent cannot create external accounts, purchase hosting, or paste secrets into dashboards, the following infrastructure steps require your action before live Vercel Preview E2E verification can run.

> [!CAUTION]
> - Never commit `.env*` files or paste secrets into chat/issues/PRs.
> - Use a **separate Preview database** — do NOT touch production data or deploy to production yet.

---

## 1. Provision Hosted MySQL 8.4 (Preview Database)
1. Provision a **MySQL 8.4** instance (e.g. DigitalOcean Managed MySQL 8.4, AWS RDS MySQL 8.4, or Railway/Aiven MySQL 8.4 — **not** Neon/PostgreSQL, and **not** MySQL 8.0).
2. Confirm the provider:
   - Requires/supports **SSL/TLS** (`MYSQL_SSL=true`). If it uses a custom CA certificate, download the `.pem` file (base64-encode or paste it into `MYSQL_SSL_CA` if needed).
   - Allows at least **30–50 concurrent connections** (Vercel serverless functions default to `MYSQL_POOL_LIMIT=2` per lambda).
   - Grants `CREATE USER`, `DROP USER`, `CREATE`, `DROP`, `GRANT OPTION` to your admin user (`MYSQL_ADMIN_USER` / `MYSQL_SANDBOX_MGR_USER`) so `db:setup-users` and the SQL playground can manage `play_*` sandbox users/schemas.

---

## 2. Bootstrap & Verify Preview Database (From Your Terminal)
1. Create an untracked `.env.preview` file locally (never commit it) based on [`.env.example`](file:///c:/NURO/.env.example) with your **Preview** MySQL host/port/credentials, `MYSQL_SSL=true`, and freshly generated 32+ byte random secrets:
   ```bash
   node -e "const c=require('crypto'); console.log('SESSION_SECRET='+c.randomBytes(32).toString('hex')); console.log('OTP_HMAC_SECRET='+c.randomBytes(32).toString('hex')); console.log('CRON_SECRET='+c.randomBytes(32).toString('hex'));"
   ```
2. Run the bootstrap scripts **against Preview only** (`DOTENV_CONFIG_PATH=.env.preview` or temporarily loading `.env.preview`):
   ```powershell
   $env:ENV_FILE = ".env.preview" # or load vars into shell before running:
   npm run db:setup-users
   npm run db:migrate
   npm run datasets:load
   npm run db:check
   ```
3. Confirm `npm run db:check` reports MySQL `8.4.x`, SSL active, all 4 migrations applied (`0001`–`0004`), and all 15 datasets (45 `ds_*` schemas) loaded.

---

## 3. Configure Resend Email
1. Create or sign in to a **Resend** account.
2. Verify your sending domain (or configure a verified sender address for `EMAIL_FROM`, e.g. `Quro <noreply@yourdomain.com>`).
3. Create a Resend API key (`re_...`) for `EMAIL_API_KEY`.

---

## 4. Configure Vercel Preview Environment Variables
In the Vercel Dashboard (**Project `quro-sql` -> Settings -> Environment Variables**, scope **Preview** only — do NOT set Production yet unless ready):
Add every variable listed in [`artifacts/ENV_CHECKLIST.md`](file:///c:/NURO/artifacts/ENV_CHECKLIST.md):
- `APP_BASE_URL` = your Preview URL (e.g. `https://quro-sql-git-debug-full-audit-<team>.vercel.app`)
- `TRUST_PROXY` = `true`
- `MYSQL_HOST`, `MYSQL_PORT` (usually `3306` or provider port), `MYSQL_SSL` = `true`, `MYSQL_SSL_CA` (if provider requires custom CA)
- `MYSQL_APP_DATABASE`, `MYSQL_APP_USER`, `MYSQL_APP_PASSWORD`
- `MYSQL_RO_USER`, `MYSQL_RO_PASSWORD`
- `MYSQL_SANDBOX_MGR_USER`, `MYSQL_SANDBOX_MGR_PASSWORD`
- `MYSQL_POOL_LIMIT` = `2`
- `EMAIL_PROVIDER` = `resend`, `EMAIL_FROM`, `EMAIL_API_KEY`
- `SESSION_SECRET`, `OTP_HMAC_SECRET`, `CRON_SECRET` (each >= 32 random bytes, different from local)

---

## 5. Promote an Admin User on Preview
1. Once the Preview deployment is live (`GET /api/health` returns `200 OK` with all 5 checks `true`), register a test account in the browser on the Preview URL.
2. Promote that user to admin using:
   ```powershell
   npm run admin:promote -- your-preview-email@example.com
   ```

---

## 6. Optional: Add GitHub MCP Server
- Vercel MCP (`vercel-plugin_vercel`) is already connected and working.
- No GitHub MCP server or `gh` CLI is currently installed in this environment. If you want future sessions to open PRs and inspect GitHub Actions directly, add the official **GitHub MCP** (`@modelcontextprotocol/server-github` or `https://api.githubcopilot.com/mcp/`) in Antigravity MCP settings.
