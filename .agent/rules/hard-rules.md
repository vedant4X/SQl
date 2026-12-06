# Quro Workspace Hard Rules

1. Follow `AGENTS.md`, `DEPLOY.md`, and `CONTENT_PROGRESS.md` on every task.
2. **Never print, log, commit, or ask the user to paste secrets.** Secrets belong only in untracked `.env.*` files and Vercel Environment Variables.
3. **Never weaken, bypass, or loosen `src/server/env.ts`** or any security check (CSRF, rate limits, sandbox restrictions, SSL requirement, auth guards) to make an error disappear. Fix configuration, not validation.
4. **No deleting** files, questions (384 validated), datasets (15 datasets = 45 schemas), migrations, tests, or features without explicit user approval.
5. **Migrations are additive and checksum-immutable**: never edit an already-applied `.sql` file; add a new numbered migration.
6. **No destructive SQL** (`DROP`, `TRUNCATE`, data-losing `ALTER`) against any real database.
7. **No** `ts-ignore`, `eslint-disable`, `ignoreBuildErrors`, `ignoreDuringBuilds`, or skipped/deleted tests.
8. **Branch discipline**: do not commit debug work directly to `master`, never force-push, and never rewrite history.
9. **Terminal & workflow policy**: ask before running terminal commands that push to git remotes, execute database setup/migration/dataset scripts against remote hosts, or edit `.env.*` files; auto-run read-only checks.
10. **Model & verification discipline**: use the strongest reasoning model for database, security, and consolidation reviews, and a faster model for repetitive test runs/screenshots; never claim a check passes without real command/screenshot evidence.
