# Phase 0 Baseline (`pre-debug-backup` @ `802c29d` -> branch `debug/full-audit`)

Captured on `2026-12-06` (`Windows`, Node `v24.18.0`, `.nvmrc` = `22`, npm `11.18.0`, local MySQL `8.0.46`).

## 1. Repository & Curriculum Inventory

- **Source / Scripts / Migrations / Tests**:
  - `src/`: `122` files
  - `migrations/`: `3` files (`0001_init.sql`, `0002_playground_sandboxes.sql`, `0003_admin_audit_logs.sql`)
  - `scripts/`: `10` files
  - `tests/`: `45` files
- **Datasets (`datasets/`)**: `15` datasets (`45` schemas total across `sample`, `hidden1`, `hidden2`).
- **Curriculum Questions (`content/questions/`)**: **384 total** across 10 levels / 12 topics:
  - Level 1: `96` (`select-basics`, `where-filtering`, `distinct`)
  - Levels 2–10: `32` each (`ordering-pagination`, `aggregation-grouping`, `joins`, `subqueries-exists`, `ctes`, `ranking-windows`, `offset-aggregate-windows`, `case-strings-dates`, `query-optimization`)

## 2. Build Routes (`next build` = 49 route entries, 36 static generation workers)

- Pages: `/`, `/_not-found`, `/admin`, `/curriculum`, `/curriculum/[topic]`, `/dashboard`, `/forgot-password`, `/icon.svg`, `/login`, `/playground`, `/practice/[slug]`, `/privacy`, `/register`, `/reset-password`, `/settings`, `/terms` (`16` entries)
- API routes:
  - Admin: `/api/admin/overview`, `/api/admin/playgrounds`, `/api/admin/playgrounds/[id]`, `/api/admin/submissions`, `/api/admin/users` (`5`)
  - Auth: `/api/auth/forgot`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/api/auth/merge-guest`, `/api/auth/register`, `/api/auth/reset` (`7`)
  - Cron: `/api/cron/cleanup`, `/api/cron/cleanup-sandboxes` (`2`)
  - Curriculum & Solutions: `/api/levels`, `/api/topics/[slug]`, `/api/solutions`, `/api/solutions/[questionId]` (`4`)
  - Playground: `/api/playground`, `/api/playground/draft`, `/api/playground/provision`, `/api/playground/reset`, `/api/playground/run` (`5`)
  - Practice: `/api/questions/[slug]`, `/api/questions/[slug]/draft`, `/api/questions/[slug]/hints/[n]`, `/api/questions/[slug]/preview`, `/api/questions/[slug]/run`, `/api/questions/[slug]/save`, `/api/questions/[slug]/schema`, `/api/questions/[slug]/solution`, `/api/questions/[slug]/submit` (`9`)
  - Settings: `/api/settings` (`1`)

## 3. Clean Install & Verification Baseline

| Command | Exit | Duration | Summary |
| --- | --- | --- | --- |
| `npm ci` | `0` | `121.71s` | Added 433 packages; `npm audit` flagged **13 vulnerabilities** (8 moderate, 2 high, 3 critical). |
| `npm run typecheck` | `0` | included in verify | `tsc --noEmit` clean |
| `npm run lint` | `0` | included in verify | `eslint . --max-warnings 0` clean |
| `npm run test:unit` | `0` | `4.06s` | `16` test files, `137` tests passed |
| `npm run test:integration` | `0` | `27.24s` | `18` test files, `104` tests passed |
| `npm run content:validate` | `0` | included in verify | `384` questions validated across `sample`, `hidden1`, `hidden2` |
| `npm run check:grep` | `0` | included in verify | `0` violations |
| `npm run check:scripts` | `0` | included in verify | All script paths valid |
| `npm run build` | `0` | `10.5s` (compile) | `next build` succeeded (`49` routes / `36` static pages); total `npm run verify` = **`104.7s`** |
| `npx playwright test --reporter=list` | `1` | `679.46s` (11.2m) | `136` passed, **`3` failed**, `1` did not run (running against `npx next dev -p 3100`) |

### Baseline Playwright Failures (`next dev`)

1. `[desktop] tests/e2e/a11y-audit.spec.ts:20:3` — `Test timeout of 120000ms exceeded` navigating to `http://localhost:3100/forgot-password` during multi-route dark+light audit loop.
2. `[desktop] tests/e2e/a11y-audit.spec.ts:208:3` — `expect(locator('.monaco-editor').first()).toBeVisible()` timed out after `15000ms` on `/practice/select-all-departments`.
3. `[reduced-motion] tests/e2e/auth.spec.ts:207:3` — `Test timeout of 30000ms exceeded` navigating to `/reset-password?email=...`.
