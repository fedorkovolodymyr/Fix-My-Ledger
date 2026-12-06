# Project Progress

## Phase 0: Specification Audit & Project Initialization
**Status:** Completed (Branch: `feat/project-init`)

### Summary of Changes
* **Documentation & Architecture Alignment:**
  * Refined [docs/SPEC.md](../docs/SPEC.md), [AGENTS.md](../AGENTS.md), and [README.md](../README.md) for consistent `camelCase` API / `snake_case` DB naming, `INCOME` accounting semantics, foreign-currency multi-payer (`paid_original_minor`) and `EXACT` split reconciliation, per-group `HttpOnly` claim cookies (`fml_claim_<groupId>`), Zod v4 validation matrix (Section 4.6), and modern 2026 stack versions (Next.js 16, React 19, Tailwind CSS v4, Zod v4, Drizzle ORM 0.45+, Vitest v5, Moli CDP + Playwright).
* **Project Scaffolding & Tooling:**
  * Initialized [package.json](../package.json) with core runtime and dev dependencies (`next` 16.5.0, `react` 19.3.1, `zod` 4.6.7, `drizzle-orm` 0.45.4, `postgres` 4.2.0, `zustand` 5.1.0, `@tanstack/react-query` 5.108.5, `dexie` 4.4.7, `tailwindcss` 4.3.5, `vitest` 5.1.2, `@playwright/test` 1.65.2).
  * Configured strict TypeScript ([tsconfig.json](../tsconfig.json)), ESLint flat config with architectural layer boundary rules ([eslint.config.mjs](../eslint.config.mjs)), Prettier + Tailwind sorting ([prettier.config.mjs](../prettier.config.mjs)), Vitest ([vitest.config.mts](../vitest.config.mts)), Playwright + Moli CDP fixture ([playwright.config.ts](../playwright.config.ts), [e2e/test.ts](../e2e/test.ts)), and GitHub Actions CI ([.github/workflows/ci.yml](../.github/workflows/ci.yml)).
* **Local Deployment & Minimal App Skeleton:**
  * Added [docker-compose.yml](../docker-compose.yml), [.env.example](../.env.example), and [drizzle.config.ts](../drizzle.config.ts) for local PostgreSQL setup.
  * Added initial layered files: [src/core/types/currency.ts](../src/core/types/currency.ts), [src/core/validators/common.ts](../src/core/validators/common.ts), [src/core/__tests__/validators.test.ts](../src/core/__tests__/validators.test.ts), [src/services/repositories/db.ts](../src/services/repositories/db.ts), [src/services/repositories/schema.ts](../src/services/repositories/schema.ts), [src/shared/utils/cn.ts](../src/shared/utils/cn.ts), [src/app/globals.css](../src/app/globals.css), [src/app/layout.tsx](../src/app/layout.tsx), [src/app/page.tsx](../src/app/page.tsx), [src/app/api/health/route.ts](../src/app/api/health/route.ts), and [e2e/smoke.spec.ts](../e2e/smoke.spec.ts).

### CI checkout (SHA-256)
* **Cause:** `actions/checkout@v4` runs `git init` as SHA-1. This repo's object format is SHA-256 (`hash_algorithm: sha256`). The pull-request merge id is 64 hex chars and exists as `refs/pull/<n>/merge`, but fetching it into a SHA-1 repo fails with `fatal: couldn't find remote ref`.
* **Change:** Pin `actions/checkout@v7.0.1`, set `GIT_DEFAULT_HASH=sha256`, cancel superseded runs, and run Chromium smoke E2E in parallel with `npm run check` + `npm run build`. No devcontainer and no Postgres service in CI: nothing under test opens a database connection yet.
* **Local re-check after the workflow edit:** `npm run check` and `npm run build` passed on Node 22.15.0.

### Verified Checks
* `npm run typecheck` (`tsc --noEmit`) — Passed
* `npm run lint` (`eslint .`) — Passed
* `npm run format:check` (`prettier --check .`) — Passed
* `npm run test` (`vitest run`) — Passed (1 file, 6 tests)
* `npx next build --webpack` — Passed (Turbopack child-process loopback IPC hit `EPERM 127.0.0.1` inside sandbox)

---

## Phase 0.1: CI Stability & Devcontainer
**Status:** Completed

### Root cause of PR #2 CI failure
`actions/checkout@v4` initializes the repo as SHA-1. This project uses SHA-256 object format, so the 64-char PR merge commit ref (`be77dc54...`) cannot be fetched into a SHA-1 repo → `fatal: couldn't find remote ref`. The workflow was already on `v7.0.1`; the failed run used an earlier version that was present during PR #2.

### Changes
* **`.github/workflows/ci.yml`** — added a PostgreSQL 17 service container to the `e2e` job so `DATABASE_URL` is set and `/api/health` returns `db: "connected"` instead of `"unconfigured"`. Switched E2E `webServer` to `npm run build && npm start` path (build runs as a separate step before the test) for deterministic startup in CI.
* **`playwright.config.ts`** — `webServer.command` now uses `npm start` in CI and `npm run dev` locally.
* **`.devcontainer/devcontainer.json`** — devcontainer backed by `docker-compose.yml` + a devcontainer-specific overlay; Node 22, auto-installs deps and runs `db:push` on first open.
* **`.devcontainer/docker-compose.devcontainer.yml`** — adds the `app` service (Node 22 image) and references the shared `postgres` service from `docker-compose.yml` for consistent local DB config.

### Verified Checks (Node 22.15.0)
* `npm run check` — Passed (typecheck, lint, format, 6 Vitest tests)
* `npm run build` — Passed (Turbopack, 3 routes)
