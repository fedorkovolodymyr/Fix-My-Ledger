# Project Progress

## Phase 0: Specification Audit & Project Initialization
**Status:** Completed (Branch: `feat/project-init`)

### Summary of Changes
* **Documentation & Architecture Alignment:**
  * Refined [docs/SPEC.md](../docs/SPEC.md), [AGENTS.md](../AGENTS.md), and [README.md](../README.md) for consistent `camelCase` API / `snake_case` DB naming, `INCOME` accounting semantics, foreign-currency multi-payer (`paid_original_minor`) and `EXACT` split reconciliation, per-group `HttpOnly` claim cookies (`fml_claim_<groupId>`), Zod v4 validation matrix (Section 4.6), and modern 2026 stack versions (Next.js 16, React 19, Tailwind CSS v4, Zod v4, Drizzle ORM 0.45+, Vitest v5, Playwright + Lightpanda/Obscura CDP option).
* **Project Scaffolding & Tooling:**
  * Initialized [package.json](../package.json) with core runtime and dev dependencies (`next` 16.5.0, `react` 19.3.1, `zod` 4.6.7, `drizzle-orm` 0.45.4, `postgres` 4.2.0, `zustand` 5.1.0, `@tanstack/react-query` 5.108.5, `dexie` 4.4.7, `tailwindcss` 4.3.5, `vitest` 5.1.2, `@playwright/test` 1.65.2).
  * Configured strict TypeScript ([tsconfig.json](../tsconfig.json)), ESLint flat config with architectural layer boundary rules ([eslint.config.mjs](../eslint.config.mjs)), Prettier + Tailwind sorting ([prettier.config.mjs](../prettier.config.mjs)), Vitest ([vitest.config.mts](../vitest.config.mts)), Playwright with desktop + `360px` mobile projects ([playwright.config.ts](../playwright.config.ts)), and GitHub Actions CI ([.github/workflows/ci.yml](../.github/workflows/ci.yml)).
* **Local Deployment & Minimal App Skeleton:**
  * Added [docker-compose.yml](../docker-compose.yml), [.env.example](../.env.example), and [drizzle.config.ts](../drizzle.config.ts) for local PostgreSQL setup.
  * Added initial layered files: [src/core/types/currency.ts](../src/core/types/currency.ts), [src/core/validators/common.ts](../src/core/validators/common.ts), [src/core/__tests__/validators.test.ts](../src/core/__tests__/validators.test.ts), [src/services/repositories/db.ts](../src/services/repositories/db.ts), [src/services/repositories/schema.ts](../src/services/repositories/schema.ts), [src/shared/utils/cn.ts](../src/shared/utils/cn.ts), [src/app/globals.css](../src/app/globals.css), [src/app/layout.tsx](../src/app/layout.tsx), [src/app/page.tsx](../src/app/page.tsx), [src/app/api/health/route.ts](../src/app/api/health/route.ts), and [e2e/smoke.spec.ts](../e2e/smoke.spec.ts).

### Verified Checks
* `npm run typecheck` (`tsc --noEmit`) — Passed
* `npm run lint` (`eslint .`) — Passed
* `npm run format:check` (`prettier --check .`) — Passed
* `npm run test` (`vitest run`) — Passed (1 file, 6 tests)
* `npx next build --webpack` — Passed (Turbopack child-process loopback IPC hit `EPERM 127.0.0.1` inside sandbox)
