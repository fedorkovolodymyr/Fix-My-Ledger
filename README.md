# Fix-My-Ledger

A zero-friction, offline-first shared expense tracker (Tricount analog) that settles group bills and answers **"who owes whom"** with strict fixed-point financial precision.

> **Project Status:** Project initialized (Phase 0 complete: Next.js 16, strict TypeScript, Tailwind CSS v4, ESLint, Prettier, Vitest, Playwright, Drizzle + PostgreSQL local setup). Domain implementation begins in Phase 1 (see [docs/SPEC.md](docs/SPEC.md)).

## Key Features
* **Zero-Friction Onboarding:** Create a group, share an invite link, and claim a participant profile via an `HttpOnly` device claim cookie—no account registration required.
* **Exact Financial Arithmetic:** All monetary values are stored in PostgreSQL `BIGINT` minor units and computed with `bigint` fixed-point math (no IEEE-754 floats), supporting ISO 4217 exponents (`UAH`, `USD`, `EUR`, `JPY`, `KWD`, etc.).
* **Multi-Currency & Flexible Splits:** Supports `EXPENSE`, `INCOME`, and `TRANSFER` transactions, multi-payer entries, deterministic penny-remainder distribution (`EQUAL`, `EXACT`, `PERCENTAGE`, `SHARES`), and a safe math expression evaluator (`+`, `-`, `*`, `/`, parentheses).
* **Debt Simplification & Audit Trail:** Greedy max-heap settlement suggestions (`<= N - 1` transfers) and full `activity_logs` history.
* **Offline-First & Mobile-First:** Responsive mobile-first UI (`360px+`) backed by TanStack Query and a Dexie.js IndexedDB cache/mutation queue with `idempotencyKey` deduplication and optimistic locking.

## Tech Stack & Architecture
* **Framework:** Next.js 16+ (App Router, Turbopack, REST Route Handlers) + React 19+ & TypeScript (`strict`)
* **UI:** Tailwind CSS v4, `shadcn/ui`, `lucide-react`, Zustand v5, TanStack Query v5, Dexie.js v4
* **Validation & Database:** Zod v4, PostgreSQL, Drizzle ORM
* **Testing:** Vitest v5 (primary unit/integration) + **Moli** (`moli serve --layout` over CDP for fast local E2E) + Playwright Chromium (CI smoke and local desktop + `360px`)

Codebase layers (see [AGENTS.md](AGENTS.md) for strict dependency boundaries):
* `src/core/` — Pure domain types, ISO 4217 currency metadata, fixed-point FX, safe math parser, remainder distribution, debt simplification, and Zod v4 schemas (zero framework/DB imports).
* `src/services/` — Repository/provider interfaces, Drizzle adapters, IndexedDB storage, and composition container.
* `src/features/` — Self-contained UI modules (`groups`, `transactions`, `balances`).
* `src/shared/` — Design system primitives, responsive shells, and formatters.
* `src/app/` — Next.js App Router pages and thin REST Route Handlers (`/api/**`).

## Local Development

### 1. Environment & Database
```bash
cp .env.example .env
docker compose up -d
```

### 2. Install & Run
```bash
npm install
npm run dev
```
App runs at `http://localhost:3000` (health check at `http://localhost:3000/api/health`).

### 3. Checks & Testing
```bash
npm run typecheck      # TypeScript strict check
npm run lint           # ESLint (Next.js 16 + layer boundaries)
npm run format:check   # Prettier + Tailwind class sorting
npm run test           # Vitest unit tests
npm run check          # All static checks + unit tests
npm run build          # Production Next.js build
npm run test:e2e:moli  # Fast local E2E via Moli (requires `moli serve --layout` on :9222)
npm run test:e2e       # Playwright Chromium E2E (desktop + 360px; also the CI smoke job)
```

Requires **Node.js 22**. The Git repository uses object format **SHA-256** (`git rev-parse --show-object-format`). GitHub Actions must check it out with `actions/checkout` v6.0.3 or newer. `actions/checkout@v4` initializes a SHA-1 repo, then `git fetch` of the 64-character pull-request merge commit fails with `fatal: couldn't find remote ref`.

CI (`.github/workflows/ci.yml`) runs `npm run check`, `npm run build`, and Chromium `npm run test:e2e` in parallel and cancels a superseded run on the same ref. Local PostgreSQL stays in `docker-compose.yml`. CI does not start it: `/api/health` returns `db: "unconfigured"` when `DATABASE_URL` is unset. Add the database service to CI only when a test executes SQL.

#### Local E2E with Moli (Optional Fast Headless Browser)
Install the [`lexmount/moli`](https://github.com/lexmount/moli) binary, start it with on-demand layout enabled, and run E2E specs over CDP:
```bash
moli serve --layout --port 9222
npm run test:e2e:moli
```

## Documentation
* [docs/SPEC.md](docs/SPEC.md) — Full domain model, PostgreSQL schema, financial invariants, algorithms, API contract, and phased roadmap.
* [AGENTS.md](AGENTS.md) — Architecture boundaries, financial precision guardrails, UI/UX standards, and engineering workflow.
* [docs/PROGRESS.md](docs/PROGRESS.md) — Completed phases and verified checks log.
