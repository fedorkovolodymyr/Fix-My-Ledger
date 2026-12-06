# Fix-My-Ledger

A zero-friction, offline-first shared expense tracker (Tricount analog) that settles group bills and answers **"who owes whom"** with strict fixed-point financial precision.

> **Project Status:** Specification & architecture finalized (pre-Phase 1). Application source scaffolding starts in Phase 1 (see [docs/SPEC.md](docs/SPEC.md)).

## Key Features
* **Zero-Friction Onboarding:** Create a group, share an invite link, and claim a participant profile via an `HttpOnly` device claim cookie—no account registration required.
* **Exact Financial Arithmetic:** All monetary values are stored in PostgreSQL `BIGINT` minor units and computed with `bigint` fixed-point math (no IEEE-754 floats), supporting ISO 4217 exponents (`UAH`, `USD`, `EUR`, `JPY`, `KWD`, etc.).
* **Multi-Currency & Flexible Splits:** Supports `EXPENSE`, `INCOME`, and `TRANSFER` transactions, multi-payer entries, deterministic penny-remainder distribution (`EQUAL`, `EXACT`, `PERCENTAGE`, `SHARES`), and a safe math expression evaluator (`+`, `-`, `*`, `/`, parentheses).
* **Debt Simplification & Audit Trail:** Greedy max-heap settlement suggestions (`<= N - 1` transfers) and full `activity_logs` history.
* **Offline-First & Mobile-First:** Responsive mobile-first UI (`360px+`) backed by TanStack Query and a Dexie.js IndexedDB cache/mutation queue with `idempotencyKey` deduplication and optimistic locking.

## Tech Stack & Architecture
* **Framework:** Next.js 16+ (App Router, Turbopack, REST Route Handlers) + React 19+ & TypeScript 5.5+ (`strict`)
* **UI:** Tailwind CSS v4, `shadcn/ui`, `lucide-react`, Zustand v5, TanStack Query v5, Dexie.js v4
* **Validation & Database:** Zod v4, PostgreSQL, Drizzle ORM `0.45+`
* **Testing:** Vitest v5 (unit/integration) + Playwright (E2E & `360px` layout verification; Lightpanda/Obscura over CDP for fast headless functional runs)

Codebase layers (see [AGENTS.md](AGENTS.md) for strict dependency boundaries):
* `src/core/` — Pure domain types, ISO 4217 currency metadata, fixed-point FX, safe math parser, remainder distribution, debt simplification, and Zod schemas (zero framework/DB imports).
* `src/services/` — Repository/provider interfaces, Drizzle adapters, IndexedDB storage, and composition container.
* `src/features/` — Self-contained UI modules (`groups`, `transactions`, `balances`).
* `src/shared/` — Design system primitives, responsive shells, and formatters.
* `src/app/` — Next.js App Router pages and thin REST Route Handlers (`/api/**`).

## Planned Environment Variables
When Phase 1 scaffolding is initialized, local development will require:
* `DATABASE_URL` — PostgreSQL connection string.
* `FX_API_KEY` *(optional)* — API key if an authenticated external FX rate provider is configured for `ICurrencyProvider`.

## Documentation
* [docs/SPEC.md](docs/SPEC.md) — Full domain model, PostgreSQL schema, financial invariants, algorithms, API contract, and phased roadmap.
* [AGENTS.md](AGENTS.md) — Architecture boundaries, financial precision guardrails, UI/UX standards, and engineering workflow.
