# Quro Feature Parity Checklist

Every existing route, button, form, and flow verified before and after the upgrade on branch `feat/quro-swarm-upgrade`.

## Global Shell & Navigation
- [x] Skip-to-content link (`#main-content`) — verified in Playwright (`a11y-audit.spec.ts`)
- [x] Navbar links: Brand (`/`), `Curriculum` (`/curriculum`), `Playground` (`/playground`), `Datasets` (`/#datasets`), `Dashboard`, `Admin`, `Settings` (`src/components/navbar.tsx`)
- [x] `ThemeToggle` (`dark` / `light`, sets `quro_theme` cookie & `data-theme`) — verified in Playwright (`phase1.spec.ts`)
- [x] `MuteToggle` (`quro_mute` in `localStorage`) — verified in Playwright (`phase1.spec.ts`)
- [x] Mobile navigation drawer (`Escape` close + `Tab` focus trap) (`src/components/navbar.tsx`)
- [x] `Log out` (`POST /api/auth/logout` -> `/`) — verified in `tests/integration/auth-flow.test.ts`
- [x] Footer links (`/curriculum`, `/playground`, `/dashboard`, `/privacy`, `/terms`) — verified in `phase1.spec.ts`

## Public Pages
- [x] `/` Landing: HeroSlider (3 slides, Prev/Next, `Start practicing` -> `/curriculum`, `Try a sample question`), HeroBlobs (`prefers-reduced-motion` safe), Lenis smooth scroll, 3 grading cards, 15 dataset cards (`#datasets`), 10 curriculum level cards — verified in Playwright (`phase1.spec.ts`)
- [x] `/curriculum`: Level 1 active modules (3 topics, 120 questions) + all 10 mastery tiers with `GlassSurface` cards — verified via `next build` & `curriculum-api.test.ts`
- [x] `/curriculum/[topic]`: Topic header, authenticated progress counter, ordered question list with `GlassSurface` rows — verified via `next build` & `curriculum-api.test.ts`
- [x] `/privacy` and `/terms`: Accessible static legal pages + cross-links — verified in Playwright (`phase1.spec.ts`)

## Practice IDE (`/practice/[slug]`)
- [x] Prompt markdown rendering, difficulty/dataset/compare tags — verified in Playwright (`practice.spec.ts`)
- [x] SchemaExplorer (`GET /api/questions/[slug]/schema`) + 10-row `Preview` modal (`POST /api/questions/[slug]/preview`) — verified in Playwright (`practice.spec.ts`)
- [x] `SqlEditor`: Monaco lazy-loaded (`ssr: false`), `quro-dark` / `quro-light` themes, lazy-loaded `sql-formatter`, `Reset`, `Plain Mode` fallback, `Ctrl/Cmd+Enter` (Run), `Ctrl/Cmd+Shift+Enter` (Submit) — verified in Playwright (`practice.spec.ts`)
- [x] Guest localStorage draft autosave & authenticated `PUT /api/questions/[slug]/draft`
- [x] `Run (Sample)` (`POST /api/questions/[slug]/run`) -> `ResultsPanel` output table & SQL error display — verified in Playwright (`practice.spec.ts`) & `practice-api.test.ts`
- [x] `Submit` (`POST /api/questions/[slug]/submit` with UUID idempotency) -> hidden tests (3/3), `+XP`, `last_solved_query` persistence — verified in `practice-api.test.ts` & `hidden-leak.test.ts`
- [x] `HintSolutionModal`: sequential Hints 1–3 (`-20% XP`) and Reference Solution with confirmation dialog (`0 XP`) — verified in `practice-api.test.ts`
- [x] `GuestSubmitModal`: prompt guest to sign in when submitting or unlocking hints/solutions (`practice.spec.ts` verified Google-auth mode vs password mode)
- [x] Bookmark / Save question (`POST` / `DELETE /api/questions/[slug]/save`) wired into `PracticeClient.tsx`

## SQL Playground (`/playground`)
- [x] Lazy sandbox provisioning (`GET /api/playground`, `POST /api/playground/provision`)
- [x] Quota pills (`tableCount / maxTables`, `storageBytesUsed / maxBytes`) inside `GlassSurface` toolbar
- [x] Multi-statement SQL execution (`POST /api/playground/run`) + statement outcomes + tabular results — verified in `playground-hostile.test.ts`
- [x] Sandbox Schema Explorer + 10-row table preview
- [x] Reset Schema confirmation modal (`POST /api/playground/reset`) — verified in `playground-hostile.test.ts`

## Account, Auth, Dashboard & Admin
- [x] `/login` & `/login/google/complete`: Google Sign-In (`POST /api/auth/google` -> callback -> `/dashboard`) — verified in `google-auth.test.ts`
- [x] `/dashboard`: XP, Level, Day Streak, Accuracy, Attempts, Recommended Next, `SavedQuestionsPanel`, `SolutionsPanel` — verified in `dashboard-stats.test.ts`
- [x] `/settings`: Display Name, Timezone, Theme, Practice Mode (`PATCH /api/settings`) — verified in `settings.test.ts`
- [x] `/admin`: 403 block for non-admin; admin overview, user/submission/playground lookup & deletion — verified in `admin-api.test.ts` & `red-team.test.ts`
- [x] Mobile API routes (`/api/topics`, `/api/datasets`, `/api/dashboard`, `/api/auth/methods`, `/api/auth/google/mobile*`) — verified in `mobile-api.test.ts`
