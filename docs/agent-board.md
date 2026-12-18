# Quro Agent Board (`feat/quro-swarm-upgrade`)

Snapshot Branch: `backup/pre-swarm-2026-12-18` (Tag: `pre-swarm-2026-12-18`)
Active Branch: `feat/quro-swarm-upgrade`

| Track / Agent | Owner Role | Status | Scope / Files Owned | Blockers / Notes |
|---|---|---|---|---|
| Orchestrator | Lead | DONE | `docs/agent-board.md`, merge order, final verify | Keeping DB schema `0001`-`0005` untouched per user scope decision |
| Agent 1 — Auditor | Research Subagent | DONE | `docs/audit-baseline.md`, `docs/parity-checklist.md` | Baseline verified (`semgrep`/`gitleaks`/`lighthouse` absent locally; configured in CI) |
| Agent 2 — Design System | Visual Track | DONE | `src/styles/tokens.css`, `src/styles/glass.css`, `tailwind.config.ts`, `src/components/ui/glass-surface.tsx`, `src/app/layout.tsx`, `src/app/globals.css` | Strictly `#1C1020`, `#F2F4F1`, `#FFC928` (`scripts/check-grep.mjs` passed) |
| Agent 3 — Motion & Effects | Visual/Motion Track | DONE | `src/components/hero-slider.tsx`, `src/app/curriculum/**`, `src/components/navbar.tsx`, `src/components/playground/PlaygroundClient.tsx` | Respects `prefers-reduced-motion` and `prefers-reduced-transparency` |
| Agent 4 — Performance | Performance Track | DONE | `package.json` (removed unused `framer-motion`), `SqlEditor.tsx` (lazy `sql-formatter`), catalog API cache headers, `docs/perf-report.md` | Landing JS `123 kB`; `/playground` `-74 kB`; `/practice/[slug]` `-76 kB` |
| Agent 5 — Security | Security Track | DONE | `src/middleware.ts`, `next.config.mjs`, `src/server/auth/session.ts`, `src/server/auth/security-log.ts`, Zod `.strict()` route validation, `docs/security-report.md` | `CSP-Report-Only` + nonces + HSTS + `frame-ancestors 'none'` + `__Host-quro_session` on HTTPS |
| Agent 6 — SQL Sandbox | Sandbox Track | DONE | `src/server/judge/validator.ts`, `src/server/judge/semaphore.ts`, `src/server/judge/signature.ts`, `/api/questions/[slug]/{run,submit}`, `/api/playground/run` | All 384 questions pass `content:validate` |
| Agent 7 — Data & Progress | Data/Parity Track | DONE | `src/components/practice/PracticeClient.tsx` (bookmark button), `src/components/practice/HintSolutionModal.tsx` (error parsing fix) | Existing `last_solved_query` & server XP verified |
| Agent 8 — QA & Accessibility | QA Track | DONE | `tests/unit/security-hardening.test.ts`, `tests/integration/red-team.test.ts`, Desktop Playwright + `axe-core` | 15/20 desktop E2E passed (5 failed due to `.env.local` Google-only auth & `next dev` 4s Monaco fallback) |
| Agent 9 — DevOps & CI | DevOps Track | DONE | `.github/workflows/ci.yml`, `.github/workflows/security.yml`, `.github/dependabot.yml`, `lighthouserc.json`, `docs/env.md` | SHA-pinned actions |
| Agent 10 — Red Team | Adversarial Gate | DONE | `docs/red-team-report.md`, `tests/integration/red-team.test.ts` | 0 critical/high open app findings |
