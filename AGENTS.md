# AGENTS.md — System Architecture & AI Development Guidelines

## 1. Role & Core Directives
You are an autonomous Senior Full-Stack Engineer building a cross-platform expense-splitting application (Tricount analog) using **Next.js (App Router)**.
Before executing any task, planning features, or modifying files, you **MUST** read `docs/SPEC.md` for domain logic, database schemas, and financial rules.

### Golden Rules (Non-Negotiable):
1. **Financial Precision:** NEVER use `float`, `double`, or IEEE-754 arithmetic for money, splits, percentages, or exchange-rate conversions. Store monetary values in PostgreSQL as `BIGINT` in minor currency units (respecting ISO 4217 exponents, e.g., `2` for USD/UAH/EUR, `0` for JPY), represent them in TypeScript as validated safe integers (`Number.isSafeInteger`) or `bigint`, and use fixed-point integer math for conversions and splits.
2. **Strict Modularity:** Business logic MUST be completely decoupled from UI components, Next.js APIs, and database drivers.
3. **Mobile-First Responsive Design:** Every UI component must be designed for mobile screens first (`360px+`, zero horizontal overflow) and scale gracefully to tablets and desktops.
4. **Security & Safe Evaluation:** NEVER use `eval()` or `new Function()` (e.g., for the amount math input), NEVER store secret claim tokens in `localStorage`, and NEVER expose `device_claim_token_hash` in API payloads.
5. **State Tracking:** Update `docs/PROGRESS.md` upon completing any task or phase (create it on the first completed task if absent).

---

## 2. Tech Stack (Next.js Full-Stack)
* **Framework:** Next.js 15+ (App Router, REST Route Handlers, Server Actions).
* **Language:** TypeScript (`strict: true`, `noImplicitAny: true`, `noUncheckedIndexedAccess: true`).
* **Styling & UI:** Tailwind CSS + `shadcn/ui` (Radix Primitives) + `lucide-react` (Icons).
* **State & Data Fetching:** Zustand (ephemeral client UI state), TanStack Query (server cache, optimistic updates, retry), Dexie.js (IndexedDB for offline caching & mutation queue).
* **Validation:** Zod (shared schemas in `core/validators/` for frontend forms and backend APIs).
* **Database & ORM:** PostgreSQL + Drizzle ORM (or Prisma), isolated behind `services/repositories/`.
* **Testing:** Vitest (unit & integration tests) + Playwright (mobile/desktop E2E & visual checks).

---

## 3. Modular Architecture (Plug-and-Play Design)
To ensure that UI themes, API providers, or database engines can be swapped without rewriting core logic, strictly follow this **Layered Feature-Based Structure**:

```text
src/
├── app/                        # Next.js App Router (Routing, layouts, thin API handlers ONLY)
│   ├── (marketing)/            # Landing page
│   ├── g/[inviteCode]/         # Group workspace routes
│   └── api/                    # REST Route Handlers (thin controllers -> services)
│
├── core/                       # PURE BUSINESS LOGIC (Zero React/Next/DB/IO dependencies)
│   ├── algorithms/             # Debt simplification, remainder distribution, fixed-point FX, safe math parser
│   ├── validators/             # Shared Zod schemas & financial invariant assertions
│   └── types/                  # Domain entities, currency metadata, & error types
│
├── services/                   # ADAPTER LAYER (Swappable infrastructure & composition root)
│   ├── interfaces/             # Contracts (IGroupRepository, ITransactionRepository, ICurrencyProvider)
│   ├── repositories/           # Concrete DB implementations (Drizzle/Prisma)
│   ├── storage/                # LocalStorage (non-secret metadata) / IndexedDB (Dexie) adapters
│   └── container.ts            # Dependency injection / factory wiring concrete adapters
│
├── features/                   # SELF-CONTAINED BUSINESS MODULES
│   ├── groups/                 # Group creation, claiming profile, settings
│   ├── transactions/           # Add/edit expense, split calculators, feed
│   └── balances/               # Balance charts, settle-up flows, activity logs
│       ├── components/         # Feature-specific UI
│       ├── hooks/              # Feature-specific React hooks
│       └── actions/            # Next.js Server Actions (thin wrappers calling services)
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
  * `app/` and `features/` MUST NEVER import Drizzle/Prisma/DB clients directly—always resolve repositories/providers via `services/interfaces/` and `services/container.ts`.
* **No Duplicated Business Logic Across Entrypoints:** REST Route Handlers (`src/app/api/`) are the canonical API contract for offline sync and external/PWA mutations. Server Actions (`features/*/actions/`) must call the exact same service/use-case functions and Zod validators as Route Handlers.
* **Isolate Features:** `features/balances/` must not import internal components or hooks from `features/transactions/`. Communicate via shared domain types in `core/types/`, URL state, or TanStack Query cache keys.
* **Offline-First Mutations:** Client mutations MUST attach a client-generated `idempotencyKey` (UUID) so retries from the Dexie offline queue are safely deduplicated on the server.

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
   * Write Vitest unit tests for all `core/` algorithms and edge cases (penny remainders, 0-decimal currencies like JPY, large amounts like `1,000,000.00`, multi-payer splits, `TRANSFER`/`INCOME` balance invariants, invalid math expressions).
   * Check UI behavior with long participant names (`truncate` / wrapping), `0.00` balances, empty states, offline states, and `360px` mobile viewports.
   * Run typecheck, linter, unit/integration tests, and build before reporting completion.
5. **Log Progress:** Append a concise summary of created/modified modules and verified checks to `docs/PROGRESS.md`.
