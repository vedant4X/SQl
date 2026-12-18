# Quro Performance Report

## 1. Before & After Bundle Measurements (`next build`, Next.js 15.5.29)

| Route | Baseline First Load JS | Post-Upgrade First Load JS | Delta | Page JS (Before → After) |
|---|---|---|---|---|
| `/` (Landing) | `122 kB` | `123 kB` | `+1 kB` (added `GlassSurface` lens & specular support; **under `150 kB` budget**) | `10.6 kB` → `11.5 kB` |
| `/curriculum` | `113 kB` | `114 kB` | `+1 kB` | `1.61 kB` → `2.63 kB` |
| `/curriculum/[topic]` | `113 kB` | `114 kB` | `+1 kB` | `1.61 kB` → `2.63 kB` |
| `/playground` | **`198 kB`** | **`124 kB`** | **`-74 kB` (-37.4%)** | `4.15 kB` → `5.11 kB` |
| `/practice/[slug]` | **`203 kB`** | **`127 kB`** | **`-76 kB` (-37.4%)** | `8.19 kB` → `8.49 kB` |
| Shared JS | `105 kB` | `105 kB` | `0 kB` | `46.2 kB` + `54.2 kB` chunks |

## 2. Optimizations Implemented
1. **Lazy-Loaded SQL Formatter** (`src/components/editor/SqlEditor.tsx`): Moved `sql-formatter` from top-level static import to dynamic `import("sql-formatter")` on Format button click, reducing `/playground` and `/practice/[slug]` First Load JS by ~75 kB each.
2. **Removed Unused `framer-motion`** (`package.json`): Audited 0 imports across `src/`, `tests/`, `scripts/` and uninstalled cleanly (recorded in `docs/deletion-log.md`).
3. **Self-Hosted iOS-Aligned Fonts** (`src/app/layout.tsx`, `tailwind.config.ts`): `Inter` and `JetBrains Mono` self-hosted via `next/font/google` with `display: "swap"`; Apple devices resolve `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display"` with zero external font CDN calls.
4. **Backdrop-Filter GPU Budget** (`src/components/ui/glass-surface.tsx`, `src/styles/glass.css`): Capped active `backdrop-filter` blur layers (`glass-blur-layer`) to focal toolbars/headers (`<= 3` per viewport) while dense card grids use translucent glass tint + specular border without overlapping blur passes.
5. **Public Catalog Caching**: Added `Cache-Control: public, s-maxage=300, stale-while-revalidate=600` to read-only `/api/levels`, `/api/topics`, and `/api/datasets`. User progress, submissions, and dashboard remain strictly `force-dynamic` / uncached.

## 3. Open Measurement Items
- `lighthouse` CLI is not installed on this Windows host; `lighthouserc.json` budgets (`script <= 150KB`, `LCP <= 2500ms`, `CLS <= 0.1`) and CI integration (`treosh/lighthouse-ci-action`) are configured in `.github/workflows/ci.yml` for preview URL runs.
