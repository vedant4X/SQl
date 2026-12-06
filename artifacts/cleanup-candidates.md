# Cleanup Candidates (For Approval Only — Nothing Deleted)

Per mission rules, no files, dependencies, exports, or features were deleted. Review and approve any items you want removed later:

1. **Unused dependency `framer-motion`** (`package.json:33`, `"^12.4.7"`): `0` imports anywhere in `src/`, `tests/`, or `scripts/`.
2. **Unused pool export `getRwPool()`** (`src/server/db/pools.ts`): exported and cached, never imported/called (`createSandboxConnection` + `getSandboxMgrPool` handle playground execution).
3. **Unused error class `AdminForbiddenError`** (`src/server/auth/admin.ts:11-16`): exported, never imported/thrown anywhere.
4. **Redundant cron route `src/app/api/cron/cleanup-sandboxes/route.ts`**: `GET /api/cron/cleanup` already runs `cleanupExpiredSandboxes()` via `runAllCleanups()`, and `vercel.json` only schedules `/api/cron/cleanup`. (`cleanup-sandboxes` is only referenced in `tests/integration/playground-hostile.test.ts`.)
5. **Duplicated streaming/byte-counting logic**: `estimateCellBytes` and bounded row/byte stream collector are duplicated across `src/server/judge/runner.ts` and `src/server/playground/runner.ts` (can be extracted into a shared helper).
6. **Duplicated `TOPIC_ICONS` / `TopicMeta.icon`**: `src/app/curriculum/page.tsx` defines `TOPIC_ICONS` separately from `KNOWN_TOPICS[*].icon` in `src/server/curriculum/catalog.ts`.
7. **Unused prop & custom event**:
   - `starterQuery?: string` prop in `src/components/editor/SqlEditor.tsx` (never destructured/used).
   - `quro_mute_change` custom `window` event in `src/components/mute-toggle.tsx` (no listener in `src/lib/audio/chime.ts`).
8. **Duplicated E2E DB/env helpers**: `loadLocalEnv()` and `getAppConnection()` are duplicated across 5 files (`tests/e2e/{auth,admin-cleanup,dashboard,settings-navbar,playground}.spec.ts`).
9. **Stale copy in `src/app/privacy/page.tsx`**: lines `101, 108-113` reference `GET /api/profile/export` and self-service account deletion, which do not currently exist.
10. **Duplicate `npm run test:integration` in `.github/workflows/ci.yml:72-73`**: `npm run verify` on line 70 already runs `npm run test:integration`.
