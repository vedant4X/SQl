# Human Action Required (`HUMAN_TODO.md`)

Everything we can automate in code, non-secret Vercel Preview env vars, and untracked secret generation has been completed on branch `debug/full-audit`. Because an AI agent cannot create external accounts, purchase hosting, or authenticate interactive CLI logins without you, the following steps require your action before **Phase 4** (Preview DB bootstrap) and **Phase 5** (Live Preview browser verification).

> [!CAUTION]
> - Never commit `.env.preview` or paste any secret values into chat, PRs, or logs.
> - Use a **separate Preview database** — do **not** touch production data or deploy to production yet.

---

## 1. Provision a Hosted MySQL 8.4 Instance (for Preview)
Quro requires **native MySQL 8.4** with **TLS/SSL enforced** and admin permissions (`CREATE USER`, `DROP USER`, `CREATE`, `DROP`, `GRANT OPTION`, `PROCESS`) so `npm run db:setup-users` and the SQL playground can dynamically manage `quro_*` users, `ds_*` schemas, and `play_*` sandbox users/schemas.

### Vercel Marketplace & Hosted MySQL Options
- **Vercel Marketplace status**: Vercel's native Marketplace database integrations (`Neon`, `Supabase`, `Upstash`, `Redis`) are **PostgreSQL / Redis** — none provide native MySQL 8.4. (Vitess/MySQL-compatible serverless offerings like PlanetScale do not support Quro's dynamic `CREATE USER` / `GRANT` / `play_*` per-sandbox schema lifecycle on standard plans.)
- **Recommended Hosted MySQL 8.4 Providers (choose any 1)**:
  1. **DigitalOcean Managed MySQL 8.4** — Basic 1 vCPU / 1 GB RAM starts around **\$15/mo** (supports SSL/TLS, downloadable CA cert, full admin user grants, and `max_connections >= 50`).
  2. **Aiven for MySQL 8.4** — Startup tier starts around **\$19/mo** (managed TLS + CA cert, MySQL 8.4, easy connection pool settings; offers free trial credits for new accounts).
  3. **AWS RDS for MySQL 8.4** — `db.t4g.micro` Single-AZ starts around **\$12–15/mo** (eligible under AWS Free Tier for 12 months on new accounts; supports TLS + full master user privileges).
  4. **Railway MySQL (MySQL 8.4 image)** — Usage-based (~**\$5/mo** starter hobby plan); confirm `MYSQL_SSL=true` TLS termination/public TCP proxy works with `rejectUnauthorized: true`.

Confirm your chosen instance has:
- Version **MySQL 8.4.x**
- **SSL/TLS enabled** (download the CA `.pem` if it uses a private/managed CA)
- **`max_connections >= 50`** (Vercel serverless pools default to `MYSQL_POOL_LIMIT=2` per lambda)

---

## 2. Create a Resend Account & Verified Sender
1. Sign up / sign in at [resend.com](https://resend.com).
2. Verify your sending domain (or configure a verified sender address) for `EMAIL_FROM` (e.g. `Quro <noreply@yourdomain.com>`).
3. Generate an API key (`re_...`) for `EMAIL_API_KEY`.

---

## 3. Fill In Untracked `.env.preview` Locally
An untracked file [`.env.preview`](file:///c:/NURO/.env.preview) (already ignored in [`.gitignore`](file:///c:/NURO/.gitignore)) has been created with:
- Pre-populated non-secret Preview values (`APP_BASE_URL`, `TRUST_PROXY`, `MYSQL_SSL`, `MYSQL_POOL_LIMIT`, `EMAIL_PROVIDER`, `MYSQL_APP_DATABASE`, `MYSQL_PORT`)
- Randomly generated `SESSION_SECRET`, `OTP_HMAC_SECRET`, and `CRON_SECRET` (`48` random bytes each)

Fill in the empty fields in `.env.preview`:
- `MYSQL_HOST` (and update `MYSQL_PORT` if your provider does not use `3306`)
- `MYSQL_SSL_CA` (optional — paste single-line/PEM or path if your provider requires a custom CA)
- `MYSQL_ADMIN_USER` and `MYSQL_ADMIN_PASSWORD`
- Strong passwords for `MYSQL_APP_PASSWORD`, `MYSQL_RO_PASSWORD`, `MYSQL_JUDGE_PASSWORD`, `MYSQL_RW_PASSWORD`, `MYSQL_SANDBOX_MGR_PASSWORD` (used by `npm run db:setup-users` to create the scoped MySQL roles)
- `EMAIL_API_KEY` and `EMAIL_FROM`

---

## 4. Sign In to Vercel CLI & Confirm Deployment Protection Preference
1. **Vercel CLI auth** (needed so the agent can pipe secrets from `.env.preview` via `stdin` to `vercel env add` without ever logging or passing secret values in MCP tool calls):
   Run once in your terminal:
   ```powershell
   npx vercel login
   ```
2. **Vercel Authentication / SSO Protection on Preview URL**:
   `quro-sql` currently has **`ssoProtection.enabled = true` (`all_except_custom_domains`)**. That means unauthenticated requests and the headless browser subagent will hit Vercel's SSO login gate at `https://quro-sql-git-debug-full-audit-vj-97c4.vercel.app`.
   Please let me know which option you prefer for Phase 5 live verification:
   - **(A)** Generate a **Vercel Protection Bypass for Automation** secret or a **shareable Preview link**, **or**
   - **(B)** Temporarily switch Preview Deployment Protection off (or to Standard Protection) during testing.

---

## 5. Reply When Ready
Once `.env.preview` is filled in, `npx vercel login` is done, and you tell me your Deployment Protection preference, I will proceed immediately with **Phase 4** (`db:setup-users`, `db:migrate`, `datasets:load`, `db:check`, pushing Preview env vars via stdin, redeploying `debug/full-audit`) and **Phase 5** (live Preview browser + health + cron verification).
