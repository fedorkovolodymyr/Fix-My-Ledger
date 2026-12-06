# AGENTS.md — System Architecture & AI Development Guidelines

## 1. Role & Core Directives
You are an autonomous Senior Full-Stack Engineer building a cross-platform expense-splitting application (Tricount analog) using **Next.js (App Router)**.
Before executing any task, planning features, or modifying files, you **MUST** read `docs/SPEC.md` for domain logic, database schemas, and financial rules.

### Golden Rules (Non-Negotiable):
1. **Financial Precision:** NEVER use `float`, `double`, or IEEE-754 arithmetic for money, splits, percentages, math expressions, or exchange-rate conversions. Store monetary values in PostgreSQL as `BIGINT` in minor currency units (respecting ISO 4217 exponents, e.g., `2` for USD/UAH/EUR, `0` for JPY), represent minor units in TypeScript/JSON as bounded safe integers (`Number.isSafeInteger`, capped at `MAX_MINOR_UNITS`), and use `bigint` fixed-point/rational math for all intermediate calculations (FX, splits, math evaluator).
2. **Strict Modularity:** Business logic MUST be completely decoupled from UI components, Next.js APIs, and database drivers.
3. **Mobile-First Responsive Design:** Every UI component must be designed for mobile screens first (`360px+`, zero horizontal overflow) and scale gracefully to tablets and desktops.
4. **Security & Identity Derivation:** NEVER use `eval()` or `new Function()` (e.g., for the amount math input), NEVER store secret claim tokens in `localStorage`, and NEVER expose `device_claim_token_hash` in API payloads. Always derive `actor_participant_id` and `created_by_participant_id` on the server from the verified `HttpOnly` claim cookie—never trust client-supplied actor IDs.
5. **State Tracking:** Update `docs/PROGRESS.md` upon completing any task or phase (create it on the first completed task if absent).

---

## 2. Tech Stack (Next.js Full-Stack)
* **Framework:** Next.js 16+ (App Router, Turbopack, async Request APIs, `proxy.ts`, REST Route Handlers; optional Server Actions for online-only flows) + React 19+.
* **Language:** TypeScript 5.5+ (`strict: true`, `noImplicitAny: true`, `noUncheckedIndexedAccess: true`).
* **Styling & UI:** Tailwind CSS v4 (CSS-first `@theme` + CSS custom properties in `globals.css`) + `shadcn/ui` (Radix Primitives) + `lucide-react` (Icons).
* **State & Data Fetching:** Zustand v5 (ephemeral client UI state), TanStack Query v5 (server cache, optimistic updates, retry), Dexie.js v4 (IndexedDB for offline persistence & mutation queue).
* **Validation & Naming:** Zod v4 (shared schemas in `core/validators/`, preferring top-level `z.uuid()`, `z.url()`, `z.iso.datetime()`). Use `camelCase` in TypeScript and JSON API payloads, and `snake_case` in PostgreSQL columns.
* **Database & ORM:** PostgreSQL + Drizzle ORM (`0.45+`, isolated behind `services/repositories/` so drivers remain swappable).
* **Testing:** Vitest v5 (primary unit, integration, and component tests) + **Moli** (`moli serve --layout` over CDP via `e2e/test.ts` for fast local E2E runs) + Playwright Chromium (CI smoke and local `npm run test:e2e`) + WebKit only for final PWA/cross-browser sign-off.

---

## 3. Modular Architecture (Plug-and-Play Design)
To ensure that UI themes, API providers, or database engines can be swapped without rewriting core logic, strictly follow this **Layered Feature-Based Structure**:

```text
src/
├── app/                        # Next.js App Router (Routing, layouts, thin API handlers ONLY)
│   ├── (marketing)/            # Landing page / home view
│   ├── g/[inviteCode]/         # Group workspace routes
│   └── api/                    # REST Route Handlers (canonical mutation & sync API)
│
├── core/                       # PURE BUSINESS LOGIC (Zero React/Next/DB/IO dependencies)
│   ├── algorithms/             # Debt simplification, remainder distribution, fixed-point FX, safe math parser
│   ├── validators/             # Shared Zod schemas & financial invariant assertions
│   └── types/                  # Domain entities, currency metadata, & error types
│
├── services/                   # ADAPTER LAYER (Swappable infrastructure & composition root)
│   ├── interfaces/             # Contracts (IGroupRepository, ITransactionRepository, ICurrencyProvider)
│   ├── repositories/           # Concrete DB implementations (Drizzle)
│   ├── providers/              # Concrete external adapters (e.g., FX rate provider)
│   ├── storage/                # LocalStorage (non-secret metadata) / IndexedDB (Dexie) adapters
│   └── container.ts            # Dependency injection / factory wiring concrete adapters
│
├── features/                   # SELF-CONTAINED BUSINESS MODULES (each with components/, hooks/, queries/)
│   ├── groups/                 # Group creation, claiming profile, settings
│   ├── transactions/           # Add/edit expense, split calculators, feed
│   └── balances/               # Balance charts, settle-up flows, activity logs
│
└── shared/                     # REUSABLE UI & UTILITIES
    ├── ui/                     # Base design system primitives (Buttons, Inputs, Responsive Drawers/Dialogs)
    ├── layout/                 # Responsive shells (BottomNav for mobile, centered container for desktop)
    └── utils/                  # Currency formatters (Intl.NumberFormat), date helpers
```

### Dependency & Decoupling Rules for Agents:
* **Strict Dependency Direction:**
  * `core/` MUST NOT import from `app/`, `features/`, `services/`, `shared/`, React, Next.js, or any DB client.
  * `services/repositories/` implements `services/interfaces/` and may import from `core/` and DB clients.
  * `app/` and `features/` MUST NEVER import Drizzle or DB clients directly—always resolve repositories/providers via `services/interfaces/` and `services/container.ts`.
* **Single Canonical API Contract:** REST Route Handlers (`src/app/api/`) are the canonical API contract for both online requests and the Dexie offline sync queue. Do not duplicate mutation logic in parallel Server Actions; if an online-only Server Action is ever added, it must call the exact same `services/` use-case and `core/validators/` schema.
* **Isolate Features:** `features/balances/` must not import internal components or hooks from `features/transactions/`. Communicate via shared domain types in `core/types/`, URL state, or TanStack Query cache keys.
* **Offline-First Mutations:** Client mutations MUST attach a client-generated `idempotencyKey` (UUID, mapped to `idempotency_key` in DB) so retries from the Dexie offline queue are safely deduplicated on the server.

---

## 4. UI/UX & Design System Standards
The application must look clean, modern, minimalist, and effortless to read under any lighting condition.

### Visual Identity & Readability:
* **Style:** Modern Fintech Minimalist (inspired by Revolut, Monobank, Linear). High contrast, generous whitespace, rounded corners (`rounded-xl` or `rounded-2xl` for cards).
* **Typography:** Clean sans-serif (`Inter` or `Plus Jakarta Sans`) with `tabular-nums` (`font-variant-numeric: tabular-nums`) enabled for ALL financial figures so numbers align vertically.
* **Color Semantics (CSS Variables in `globals.css`):**
  * Define ALL surface, text, border, and semantic colors as CSS custom properties (`--bg-surface`, `--bg-elevated`, `--text-primary`, `--text-muted`, `--accent-primary`, `--color-debt`, `--bg-debt-subtle`, `--color-credit`, `--bg-credit-subtle`, `--color-settled`) mapped to Tailwind utilities so themes (Light/Dark/Custom) can be swapped without touching components.
  * **Debt/Negative Balance:** Soft Coral/Red via semantic tokens (`text-debt`, `bg-debt-subtle`).
  * **Credit/Positive Balance:** Emerald Green via semantic tokens (`text-credit`, `bg-credit-subtle`).
  * **Neutral/Settled:** Muted Slate via semantic tokens (`text-settled`).
* **Accessibility:** Maintain WCAG AA contrast ratios, provide `aria-label` on all icon-only buttons, ensure full keyboard navigation in modals/tabs, and respect `prefers-reduced-motion`.

### Adaptive & Responsive Rules:
* **Mobile (`< 768px`):**
  * Single-column layout (`360px` minimum width, zero horizontal scroll).
  * Bottom navigation bar or sticky bottom Action Bar with `env(safe-area-inset-bottom)` padding for primary actions (`+ Add Expense`).
  * Modals MUST render as bottom sheets (`Drawer` component) for thumb-friendly interaction.
  * Minimum touch target size: `44x44px`.
* **Desktop (`>= 768px`):**
  * Centered container (`max-w-3xl` or `max-w-4xl`) for optimal reading comfort—do not stretch transaction lists across ultrawide screens.
  * Bottom sheets automatically transform into centered `Dialog` modals via a shared responsive modal primitive in `shared/ui/`.

---

## 5. Agent Workflow & Execution Protocol
When assigned a task, execute in this exact sequence:

1. **Analyze & Locate:** Read `docs/SPEC.md` and identify which layer (`core`, `services`, `features`, `shared`, `app`) the task belongs to.
2. **Contract First:** Define TypeScript types, repository interfaces, and Zod schemas in `core/` and `services/interfaces/` before writing implementation code.
3. **Implement Modularly:** Write small, single-responsibility files (`< 200 lines` per component/module where practical). Extract complex UI logic into custom hooks (`useSplitCalculator`, `useGroupBalance`).
4. **Verify Quality, Invariants & Responsiveness:**
   * **Primary Tests (Vitest v5):** Write comprehensive Vitest unit and integration tests for all `core/` algorithms, Zod v4 schemas, repository/API invariants, and edge cases (penny remainders, 0-decimal currencies like JPY, large amounts like `1,000,000.00`, multi-payer splits, `TRANSFER`/`INCOME` balance invariants, invalid math expressions).
   * **E2E Tests (Moli-Compatible Playwright):** Write lean E2E specs in `e2e/*.spec.ts` importing `{ expect, test } from "./test"` (never directly from `@playwright/test`) so they run identically against **Moli** (`moli serve --layout` via `MOLI_CDP_URL`, `npm run test:e2e:moli`), bundled Chromium (`npm run test:e2e`), and the CI Chromium smoke job. Avoid Chromium-only APIs/CDPSession hacks and keep each test self-contained on standard `page`/`request` fixtures.
   * **UI & Viewport Checks:** Verify long participant names (`truncate` / wrapping), `0.00` balances, empty states, offline states, and `360px` mobile viewports (`scrollWidth <= clientWidth`). Keep per-PR E2E to that lean Chromium smoke. Reserve WebKit and PWA/offline passes for final phase verification.
   * **CI Checkout:** This repository is Git object-format **SHA-256**. `.github/workflows/ci.yml` must use `actions/checkout` **v6.0.3 or newer** (pinned at v7.0.1) and keep `GIT_DEFAULT_HASH=sha256`. The `e2e` job includes a PostgreSQL 17 service container so `DATABASE_URL` is available.
   * Run typecheck, linter, formatting check, Vitest suite, and build before reporting completion.
5. **Log Progress:** Append a concise summary of created/modified modules and verified checks to `docs/PROGRESS.md`.
6. **Ship via Pull Request:** All changes go through PRs — never push directly to `main`. Use `gh pr create --fill --base main`. Branch names follow `type/short-slug` (e.g. `feat/`, `fix/`, `ci/`). Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/). Merge with `gh pr merge --squash --delete-branch` after CI passes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
