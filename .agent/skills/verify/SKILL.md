---
name: verify
description: Run the full Quro Phase 5 verification checklist (`npm ci`, `npm run verify`, Playwright E2E, and route/question/dataset count comparison against `artifacts/baseline.md`).
---

# `/verify` — Full Quro Verification Workflow

Run every check below in order and report exact pass/fail counts with real output. Never skip or weaken any check.

1. **Clean Install**:
   ```bash
   npm ci
   ```
2. **Full Static, Test & Build Suite**:
   ```bash
   npm run verify
   ```
   Confirm:
   - `tsc --noEmit` exits `0`
   - `eslint . --max-warnings 0` exits `0`
   - `vitest run tests/unit` and `vitest run tests/integration` pass `100%`
   - `npm run content:validate` validates exactly `480` questions across `sample`, `hidden1`, `hidden2`
   - `npm run check:grep` and `npm run check:scripts` pass
   - `next build` builds `>= 36` static/route entries cleanly
3. **Count Comparison vs `artifacts/baseline.md`**:
   - Questions count `480`
   - Datasets count `= 15` (`45` schemas)
   - Built routes `>= 49` (no route removed)
4. **Playwright E2E on Production Build**:
   ```bash
   PLAYWRIGHT_USE_PROD=1 npx playwright test --reporter=list
   ```
5. **Database Readiness Check** (against target `.env.*`):
   ```bash
   npm run db:check
   ```
