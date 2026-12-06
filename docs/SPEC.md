# Project Specification: Expense Splitting App (Tricount Analog)

## 1. System Overview & Core Philosophy
**Goal:** Build a cross-platform (Web + Mobile PWA) collaborative expense-splitting application.
**Core UX Principle (Zero-Friction Onboarding):** Users must be able to create an expense group, add participants by name, and share a unique URL. Invited users can open the link, claim an existing participant profile (bound via secure `HttpOnly` cookie / device claim token), and immediately view/add expenses *without* mandatory account registration.
**Architectural Paradigm:** Offline-first capable, relational ACID integrity, strict financial precision, and modular clean architecture.

---

## 2. Tech Stack & Constraints (Agent Guardrails)
*   **Framework:** Next.js 16+ (App Router, Turbopack, async Request APIs, `proxy.ts`, REST Route Handlers) with React 19+ and TypeScript 5.5+ (`strict: true`, `noImplicitAny: true`, `noUncheckedIndexedAccess: true`).
*   **Frontend / PWA:** Tailwind CSS v4 (CSS-first `@theme` + custom properties in `globals.css`), `shadcn/ui` (Radix Primitives), `lucide-react`, Zustand v5 (ephemeral UI state), TanStack Query v5 (server cache & optimistic updates), Dexie.js v4 (IndexedDB for offline persistence & mutation queue).
*   **Validation & Naming:** Zod v4 (shared schemas in `core/validators/` for client forms and API boundaries; use top-level `z.uuid()`, `z.url()`, `z.iso.datetime()`). JSON API payloads and TypeScript use `camelCase`; PostgreSQL columns use `snake_case`.
*   **Database & ORM:** PostgreSQL (mandatory for ACID compliance and transactional invariants) with Drizzle ORM `0.45+` (abstracted behind `services/interfaces/`).
*   **Testing Stack:**
    *   **Primary — Unit, Integration & UI Logic:** Vitest v5 (`core/` math, splits, FX, debt simplification, Zod v4 schemas, repository/API integration tests, and component tests). Runs on every `npm run check` and CI job.
    *   **Fast Local E2E — Moli (`lexmount/moli`) over CDP:** Use **Moli** (`moli serve --layout` on `http://127.0.0.1:9222`, `npm run test:e2e:moli`) as the lightweight local headless browser via the shared `e2e/test.ts` Playwright CDP fixture (`MOLI_CDP_URL`). Moli supports V8 JS, Servo CSS cascade, on-demand layout/geometry, cookies, `localStorage`, and IndexedDB (Dexie). All `e2e/*.spec.ts` files MUST import `{ expect, test } from "./test"` (not directly from `@playwright/test`) and use standard Web/Playwright APIs so every test works seamlessly on both Moli and Chromium.
    *   **CI Smoke — Playwright Chromium:** Every pull request runs the lean `e2e/*.spec.ts` suite on Chromium (desktop + `360px`) via `npm run test:e2e`. These specs stay small and use the shared `./test` fixture.
    *   **Rare Final Verification — Playwright WebKit / PWA:** Reserve WebKit and full PWA/offline passes for phase sign-off (Drawer/Dialog parity, service worker). Do not add them to the default CI job. *(Optional: Testomat.io can be integrated later as a TMS/reporting dashboard if formal QA tracking is needed, without replacing Vitest/Playwright.)*
*   **FX Rates (`ICurrencyProvider`):** Fetch spot rates when online and cache latest known rates in IndexedDB/`localStorage` for offline fallback; users can always override `exchangeRate` manually in the transaction form.
*   **CRITICAL FINANCIAL RULE:** **NEVER** use `float`, `double`, or IEEE-754 floating-point math for monetary values, splits, math expressions, or currency conversions.
    *   Store all monetary amounts in PostgreSQL as `BIGINT` in the currency's smallest minor unit (e.g., `100.50 UAH` -> `10050`, `1000 JPY` -> `1000`).
    *   In TypeScript and JSON APIs, represent minor units as validated bounded safe integers (`Number.isSafeInteger(v)` with `0 <= v <= MAX_MINOR_UNITS`, e.g., `1_000_000_000_000`), and use `bigint` for all intermediate fixed-point/rational calculations (FX conversion, percentages in basis points `0..10000`, exchange rates scaled by `10^8`, and safe math evaluation). Never use `parseFloat` or `Number(...)` to scale decimal rate strings.

---

## 3. Database Schema (Entity-Relationship Model)

> **General DB Rules:**
> * All timestamps MUST use `TIMESTAMPTZ` stored in UTC.
> * Financial foreign keys referencing `participants` MUST use `ON DELETE RESTRICT` (soft-delete participants via `is_active = false` so historical ledgers remain intact).

### `groups`
*   `id`: `UUID` (PK)
*   `invite_code`: `VARCHAR(16)` (Unique, indexed; cryptographically random URL-safe slug, >= 10 chars / >= 60 bits entropy to prevent enumeration)
*   `title`: `VARCHAR(100)` (Not Null)
*   `description`: `TEXT` (Nullable)
*   `base_currency`: `CHAR(3)` (ISO 4217 uppercase code, e.g. `'UAH'`, `'EUR'`, `'USD'`)
*   `created_at`: `TIMESTAMPTZ` (Not Null, Default `now()`)
*   `updated_at`: `TIMESTAMPTZ` (Not Null, Default `now()`)

### `participants`
*   `id`: `UUID` (PK)
*   `group_id`: `UUID` (FK -> `groups.id`, `ON DELETE CASCADE`)
*   `user_id`: `UUID` (Nullable; unused in MVP, reserved for optional future registered accounts)
*   `name`: `VARCHAR(50)` (Not Null)
*   `device_claim_token_hash`: `VARCHAR(128)` (Nullable; SHA-256 hex digest of the device claim secret—never store or return raw tokens or hashes in API responses)
*   `claimed_at`: `TIMESTAMPTZ` (Nullable)
*   `is_active`: `BOOLEAN` (Not Null, Default `true`; `false` = soft-deleted)
*   `created_at`: `TIMESTAMPTZ` (Not Null, Default `now()`)
*   **Indexes:** `(group_id, is_active)`, `(group_id, device_claim_token_hash)`

### `transactions`
*   `id`: `UUID` (PK; client may supply UUIDv4/v7 for offline creation)
*   `group_id`: `UUID` (FK -> `groups.id`, `ON DELETE CASCADE`)
*   `created_by_participant_id`: `UUID` (FK -> `participants.id`, `ON DELETE RESTRICT`; derived server-side from verified claim cookie)
*   `idempotency_key`: `UUID` (Nullable; Unique per `group_id` when non-null to prevent duplicate offline-sync retries)
*   `type`: `ENUM('EXPENSE', 'INCOME', 'TRANSFER')` (Not Null)
*   `title`: `VARCHAR(150)` (Not Null)
*   `amount_minor`: `BIGINT` (Not Null; `CHECK (amount_minor > 0)`)
*   `currency`: `CHAR(3)` (ISO 4217 uppercase code, Not Null)
*   `exchange_rate`: `DECIMAL(18, 8)` (Not Null, Default `1.00000000`; `CHECK (exchange_rate > 0)`)
*   `base_amount_minor`: `BIGINT` (Not Null; `CHECK (base_amount_minor > 0)`; converted to `group.base_currency` minor units)
*   `category`: `VARCHAR(50)` (Not Null, Default `'other'`; canonical enum in `core/`: `'food' | 'transport' | 'accommodation' | 'utilities' | 'entertainment' | 'shopping' | 'transfer' | 'other'`)
*   `receipt_url`: `TEXT` (Nullable; optional validated `https://` URL—file upload UI deferred post-MVP)
*   `transaction_date`: `TIMESTAMPTZ` (Not Null)
*   `version`: `INTEGER` (Not Null, Default `1`; incremented on update for optimistic concurrency control)
*   `deleted_at`: `TIMESTAMPTZ` (Nullable; soft-delete preserves audit/sync integrity)
*   `created_at`: `TIMESTAMPTZ` (Not Null, Default `now()`)
*   `updated_at`: `TIMESTAMPTZ` (Not Null, Default `now()`)
*   **Indexes:** `(group_id, transaction_date DESC, id DESC) WHERE deleted_at IS NULL`, `UNIQUE (group_id, idempotency_key) WHERE idempotency_key IS NOT NULL`

### `transaction_payers` (Primary counterparty: payers for `EXPENSE`, sender for `TRANSFER`, recipients for `INCOME`)
*   `id`: `UUID` (PK)
*   `transaction_id`: `UUID` (FK -> `transactions.id`, `ON DELETE CASCADE`)
*   `participant_id`: `UUID` (FK -> `participants.id`, `ON DELETE RESTRICT`)
*   `paid_original_minor`: `BIGINT` (Not Null; `CHECK (paid_original_minor > 0)`; in `transaction.currency`; sum across transaction MUST equal `transactions.amount_minor`)
*   `paid_amount_minor`: `BIGINT` (Not Null; `CHECK (paid_amount_minor >= 0)`; in `group.base_currency`; sum across transaction MUST equal `transactions.base_amount_minor`)
*   **Constraints:** `UNIQUE (transaction_id, participant_id)`

### `transaction_splits` (Split allocation: consumers for `EXPENSE`, receiver for `TRANSFER`, beneficiaries for `INCOME`)
*   `id`: `UUID` (PK)
*   `transaction_id`: `UUID` (FK -> `transactions.id`, `ON DELETE CASCADE`)
*   `participant_id`: `UUID` (FK -> `participants.id`, `ON DELETE RESTRICT`)
*   `split_type`: `ENUM('EQUAL', 'EXACT', 'PERCENTAGE', 'SHARES')` (Not Null)
*   `split_value`: `BIGINT` (Not Null; `CHECK (split_value > 0)`; exact minor units in `transaction.currency` for `EXACT`, basis points `1..10000` for `PERCENTAGE`, integer weight `>= 1` for `SHARES`, `1` for `EQUAL`—only participating members have rows)
*   `owed_amount_minor`: `BIGINT` (Not Null; `CHECK (owed_amount_minor >= 0)`; in `group.base_currency`; sum across transaction MUST equal `transactions.base_amount_minor`)
*   **Constraints:** `UNIQUE (transaction_id, participant_id)`

### `activity_logs` (Audit trail)
*   `id`: `UUID` (PK)
*   `group_id`: `UUID` (FK -> `groups.id`, `ON DELETE CASCADE`)
*   `actor_participant_id`: `UUID` (Nullable; FK -> `participants.id`, `ON DELETE SET NULL`; derived server-side from claim cookie)
*   `action`: `ENUM('CREATE', 'UPDATE', 'DELETE', 'CLAIM')` (Not Null)
*   `entity_type`: `VARCHAR(50)` (Not Null; e.g. `'TRANSACTION'`, `'PARTICIPANT'`, `'GROUP'`)
*   `entity_id`: `UUID` (Not Null)
*   `diff_payload`: `JSONB` (Not Null; before/after snapshot)
*   `created_at`: `TIMESTAMPTZ` (Not Null, Default `now()`)
*   **Indexes:** `(group_id, created_at DESC)`

---

## 4. Core Business Logic & Algorithms

### 4.1. Currency Exponents & Fixed-Point Conversion
1. Maintain an ISO 4217 minor-unit exponent map in `core/` (e.g., `USD/EUR/UAH -> 2`, `JPY/KRW/VND -> 0`, `KWD/BHD/OMR -> 3`).
2. `exchange_rate` expresses **1 major unit of `transaction.currency` in major units of `group.base_currency`** (if `currency === base_currency`, `exchange_rate` MUST be `"1.00000000"` and `base_amount_minor === amount_minor`).
3. Parse decimal rate strings directly into `10^8`-scaled `bigint` (rejecting non-positive or >8 decimal places). Compute using `bigint` arithmetic with deterministic half-up rounding (`(num + den / 2n) / den`):
   $$\text{base\_amount\_minor} = \text{roundHalfUp}\!\left(\frac{\text{amount\_minor} \times \text{rate\_scaled} \times 10^{\text{base\_exp}}}{10^8 \times 10^{\text{orig\_exp}}}\right)$$
   If `base_amount_minor === 0`, reject with a validation error (`422`) because `base_amount_minor` MUST be `> 0`.
4. **Multi-Payer & `EXACT` Split Conversion:** When `currency !== base_currency`, `paid_original_minor` (in `transaction_payers`) and `EXACT` `split_value` (in `transaction_splits`) are supplied in `transaction.currency` summing to `amount_minor`. Convert them into `paid_amount_minor` and `owed_amount_minor` (in `group.base_currency`) using Largest Remainder (Section 4.3) with `total = base_amount_minor` and `weights = originalAmounts` so that sums always match `base_amount_minor` with zero rounding drift.

### 4.2. Transaction Type Accounting Semantics
Every active (`deleted_at IS NULL`) transaction MUST satisfy:
$$\sum \text{paid\_original\_minor} = \text{amount\_minor} \quad\text{and}\quad \sum \text{paid\_amount\_minor} = \sum \text{owed\_amount\_minor} = \text{base\_amount\_minor}$$
For every participant $P_i$, net balance is computed across all active transactions (`deleted_at IS NULL`) by transaction type:
$$\text{NetBalance}(P_i) = \sum_{t \in \{\text{EXPENSE},\, \text{TRANSFER}\}} \big(\text{paid}(t, P_i) - \text{owed}(t, P_i)\big) + \sum_{t \in \{\text{INCOME}\}} \big(\text{owed}(t, P_i) - \text{paid}(t, P_i)\big)$$
This keeps `transaction_payers` uniformly as the primary actor and `transaction_splits` uniformly as the split participants (`EQUAL`, `EXACT`, `PERCENTAGE`, `SHARES`), while strictly preserving the zero-sum invariant ($\sum \text{NetBalance}(P_i) = 0$):
*   **`EXPENSE`:** Payer(s) in `transaction_payers` (`>= 1`) fronted money (`+`); consumers in `transaction_splits` (`>= 1`) owe their split (`-`).
*   **`TRANSFER` (Settle Up):** Exactly 1 sender in `transaction_payers` (`+`) pays exactly 1 distinct recipient (`senderId !== recipientId`) in `transaction_splits` (`-`, `split_type = EXACT`, `split_value = amount_minor`).
*   **`INCOME` (Group Refund / Shared Revenue):** Recipient(s) who received cash on behalf of the group are recorded in `transaction_payers` (`>= 1`, their balance decreases `-` because they hold group cash); beneficiary split participants are recorded in `transaction_splits` (`>= 1`, using any `split_type`, their balance increases `+` by their share).

### 4.3. Remainder Distribution Rule (The Penny Problem)
All splitting modes (`EQUAL`, `EXACT`, `PERCENTAGE`, `SHARES`) MUST output non-negative integers (using `bigint` internally) summing exactly to `targetTotal` (`base_amount_minor` for base amounts, or `amount_minor` for `EXACT` in `transaction.currency`):
1.  **`EQUAL`:** For $N \ge 1$ included participants (`split_value = 1`) sorted deterministically by `participant_id` ascending:
    *   `base = floor(targetTotal / N)`, `rem = targetTotal % N`.
    *   First `rem` participants receive `base + 1`; the rest receive `base`.
    *   *Example (`1000` among `3`):* `[334, 333, 333]`, sum = `1000`.
2.  **`SHARES` & `PERCENTAGE` (Largest Remainder / Hamilton Method):**
    *   For `PERCENTAGE`, inputs are positive integer basis points (`1..10000`) whose sum MUST equal `10000` (`100.00%`).
    *   For `SHARES`, inputs are positive integers (`>= 1`) with `sum(weights) > 0`.
    *   Compute each participant's exact `bigint` numerator `targetTotal * weight_i`, floor quotient `floor(targetTotal * weight_i / totalWeight)`, and remainder `(targetTotal * weight_i) % totalWeight`.
    *   Compute `leftover = targetTotal - sum(quotients)`. Distribute `+1` to the top `leftover` participants sorted by `(remainder DESC, participant_id ASC)`.
3.  **`EXACT`:** Validate every input is a positive integer (`> 0`) summing to `amount_minor` (if `currency !== base_currency`, convert to `base_amount_minor` via Hamilton method as described in 4.1).

### 4.4. Debt Simplification Algorithm (Settle Up)
**Objective:** Compute a minimal set of suggested transfers (at most $N - 1$ transfers via greedy max-heap matching) to settle all group balances.
**Steps:**
1.  Compute `NetBalance(P_i)` for all participants with transactions (including inactive participants if any hold a non-zero balance, though deactivation normally requires `NetBalance === 0`). Verify invariant: $\sum \text{NetBalance}(P_i) = 0$.
2.  Partition participants with `NetBalance != 0` into two max-heaps (tie-broken deterministically by `participant_id ASC`):
    *   `Debtors`: `(participant_id, amount = -NetBalance)` where `NetBalance < 0`.
    *   `Creditors`: `(participant_id, amount = NetBalance)` where `NetBalance > 0`.
3.  While both heaps are non-empty:
    *   Pop max debtor $D$ (owes $d$) and max creditor $C$ (owed $c$).
    *   Settlement amount $X = \min(d, c)$.
    *   Emit suggested transfer: $D \rightarrow C$ for amount $X$.
    *   If $d - X > 0$, push $(D, d - X)$ back into `Debtors`.
    *   If $c - X > 0$, push $(C, c - X)$ back into `Creditors`.

### 4.5. Safe Amount Expression Evaluator
The amount input evaluator (`+`, `-`, `*`, `/`, `(`, `)`) MUST use a deterministic parser (Shunting-yard or recursive descent) operating on **exact `bigint` rational/decimal arithmetic** (never `eval()`, `new Function()`, or IEEE-754 floats), with division-by-zero guards, expression length/depth limits, and overflow bounds, rounding half-up to the selected currency's minor-unit exponent.

### 4.6. Data Validation & Domain Invariants (`core/validators/`)
All client forms and REST Route Handler inputs (params, query, JSON body) MUST be validated with Zod v4 before reaching `services/` or PostgreSQL, returning `400`/`422` instead of DB constraint crashes (`500`):
*   **Identifiers & Strings:** `inviteCode` matches `^[A-Za-z0-9_-]{10,16}$`; UUID fields use `z.uuid()`; `group.title` (`1..100` chars), `group.description` (`<= 1000` chars), `participant.name` (`1..50` chars), and `transaction.title` (`1..150` chars) are trimmed and non-empty.
*   **Currencies & FX:** `baseCurrency` and `currency` MUST exist in the ISO 4217 map in `core/` (reject unknown 3-letter codes). `amountMinor` MUST be a safe integer in `1..MAX_MINOR_UNITS` (`1_000_000_000_000`). `exchangeRate` MUST match `^\d{1,10}(\.\d{1,8})?$` with parsed value `> 0n` (and MUST equal `1` when `currency === baseCurrency`).
*   **URLs, Dates & Pagination:** `receiptUrl` (when non-null) MUST parse as `https:` only (reject `http:`, `javascript:`, `data:`). `transactionDate` MUST be a valid ISO 8601 datetime. Cursor pagination validates `limit` (`1..100`, default `30`) and strictly validates/decodes `cursor` (`400` on malformed cursor).
*   **Cross-Field Transaction Invariants (`.superRefine` + Server DB Checks):**
    *   Reject duplicate `participantId` entries inside `payers` or `splits` arrays before hitting DB `UNIQUE` constraints.
    *   `sum(payers.paidOriginalMinor) === amountMinor`.
    *   `EXPENSE` / `INCOME`: `>= 1` payer and `>= 1` split; `EXACT` `splitValue`s sum to `amountMinor`; `PERCENTAGE` basis points sum to `10000`; `SHARES` weights are integers `>= 1`.
    *   `TRANSFER`: exactly 1 payer (`paidOriginalMinor === amountMinor`) and 1 distinct split (`payer.participantId !== split.participantId`, `splitType === 'EXACT'`, `splitValue === amountMinor`).
    *   **Server Membership Check:** All `participantId` values must belong to the target `groupId` and have `is_active = true` (when editing an existing transaction, already-referenced inactive participants may remain only if unchanged).

---

## 5. API Endpoints Specification (MVP)

> **Auth, Threat Model & Error Contract:**
> * **Link-Based Capability Model:** Possessing the high-entropy `inviteCode` grants access to view and join the group. Claiming a participant issues a random 256-bit secret token stored in a per-group `HttpOnly; SameSite=Lax; Secure` cookie named `fml_claim_<groupId>` with `Path=/` (avoiding cross-tab cookie overwrites and ensuring delivery to all `/api/groups/:inviteCode/...` routes), while storing only its SHA-256 hash (`device_claim_token_hash`) in PostgreSQL.
> * **Authorization Rules:** Endpoints marked **[Claim Required]** require a valid claim cookie matching an active (`is_active = true`) participant in that group (`401`/`403` otherwise), and derive `actor_participant_id` / `created_by_participant_id` strictly from that cookie.
> * **Validation & Errors:** All mutating endpoints validate `camelCase` JSON payloads with Zod and return a standard error envelope: `{ error: { code: string, message: string, details?: unknown } }`.

### System
*   `GET /api/health` — Liveness & DB connectivity check.

### Groups & Participants
*   `POST /api/groups` — Create a new group + initial participants (`>= 1` participant). Generates high-entropy `inviteCode`, optionally claims creator's participant profile and sets claim cookie. Returns `201`.
*   `GET /api/groups/:inviteCode` — Fetch group metadata, `currentParticipantId` (resolved server-side from the `HttpOnly` claim cookie, or `null`), active/historical participants (including `isClaimed: boolean` without ever exposing `device_claim_token_hash`), and per-participant summary balances (`paid`, `owed`, `net`).
*   `PATCH /api/groups/:inviteCode` **[Claim Required]** — Update group `title` / `description`.
*   `POST /api/groups/:inviteCode/participants` — Add a new participant to the group (allowed for link-holders during onboarding `"Add me as a new participant"`, or claimed members).
*   `PATCH /api/groups/:inviteCode/participants/:participantId` **[Claim Required]** — Rename participant or soft-deactivate (`isActive: false`; returns `409 Conflict` if `NetBalance !== 0` so deactivated participants never leave dangling debts).
*   `POST /api/groups/:inviteCode/claim` — Bind current device cookie to a `participantId` (or create-and-claim). Returns `409 Conflict` if already claimed by another device unless `forceReclaim: true` is confirmed (which rotates `device_claim_token_hash`, invalidating the prior device's claim).
*   `POST /api/groups/:inviteCode/unclaim` — Clear the current device's `fml_claim_<groupId>` cookie for this group.

### Transactions & Balances
*   `GET /api/groups/:inviteCode/transactions` — Cursor-paginated list (`cursor`, `limit`, default `30`, max `100`) of active transactions (`deleted_at IS NULL`) ordered by `(transaction_date DESC, id DESC)`, including payers and splits.
*   `POST /api/groups/:inviteCode/transactions` **[Claim Required]** — Create `EXPENSE` | `INCOME` | `TRANSFER` inside a DB transaction. Supports client-supplied `id` and `idempotencyKey` (returns existing record with `200 OK` on duplicate retry; `201 Created` on new). Validates active group participants, financial invariants, and writes to `activity_logs`.
*   `PUT /api/groups/:inviteCode/transactions/:id` **[Claim Required]** — Update active transaction (`404` if missing or soft-deleted) with optimistic concurrency check (`version`), re-validate invariants, increment `version`, and record before/after diff in `activity_logs`. Returns `409 Conflict` on version mismatch.
*   `DELETE /api/groups/:inviteCode/transactions/:id` **[Claim Required]** — Soft-delete active transaction (`deleted_at = now()`, `404` if already deleted) and write to `activity_logs`.
*   `GET /api/groups/:inviteCode/settlements` — Execute Debt Simplification algorithm and return suggested transfers.
*   `GET /api/groups/:inviteCode/activities` — Cursor-paginated audit feed from `activity_logs`.

---

## 6. UI/UX Views & Components Checklist
1.  **Home View:** List of recently visited/claimed groups (non-secret metadata stored in `localStorage`/IndexedDB: `inviteCode`, `title`, `participantName`), `"Create Group"` button, `"Join via Code"` input.
2.  **Group Onboarding / Claim Modal:** Triggered when `currentParticipantId === null` on opening an `inviteCode`. Displays *"Who are you?"* with unclaimed participants, clearly marks already-claimed participants (with confirmation warning on reclaim), and offers *"Add me as a new participant"*.
3.  **Group Workspace (Tabbed Layout):**
    *   **Tab 1: Expenses:** Chronological feed grouped by date, category icons, total group spend vs. personal spend summary, sticky/FAB (`+`) button, offline/sync status & conflict resolution indicator (surfacing `409`/`404` sync failures from the Dexie queue for user review).
    *   **Tab 2: Balances:** Horizontal diverging bar chart (debt left, credit right) with `tabular-nums`, `"Suggested Settlements"` list with `"Mark as Paid"` button (triggers `POST /api/groups/:inviteCode/transactions` with `type: 'TRANSFER'`).
    *   **Tab 3 / Drawer: Activity:** Audit log showing who created, edited, deleted, or claimed.
4.  **Add/Edit Transaction Modal (Drawer on mobile, Dialog on desktop):**
    *   Segmented control: `Expense` | `Income` | `Transfer`.
    *   Amount input with safe math evaluator (`+`, `-`, `*`, `/`, `(`, `)`).
    *   Currency selector (live rate via `ICurrencyProvider` with cached offline fallback or manual override; locked to `1` when matching `baseCurrency`).
    *   Counterparty & Split labels contextualized by type:
        *   `Expense`: `"Paid by"` (single/multi-payer) + `"Split"` (`Equally`, `Exact Amounts`, `Percentages`, `Shares`).
        *   `Income`: `"Received by"` (single/multi-recipient) + `"Shared among"` (`Equally`, `Exact Amounts`, `Percentages`, `Shares`).
        *   `Transfer`: `"From -> To"` (single sender to distinct single recipient).

---

## 7. Phased Implementation Plan (For Agent Execution)
*   **Phase 1 (Core Domain & Database):** Initialize Next.js + TypeScript + testing setup; implement `core/` types, currency exponents, safe math parser, remainder distribution, and debt simplification with comprehensive Vitest unit tests; setup PostgreSQL schema + migrations + repository interfaces.
*   **Phase 2 (API & Validation):** Implement repository adapters and REST Route Handlers with Zod validation, `HttpOnly` claim cookies, `idempotency_key` handling, optimistic locking, and integration tests verifying financial invariants.
*   **Phase 3 (Frontend MVP):** Build Home View, Group Creation, Onboarding/Claim Modal, Transaction Feed, and Add/Edit Transaction Drawer/Dialog (`Equal` & `Exact` splits first, then `Percentage` & `Shares`).
*   **Phase 4 (Balances, Audit & Offline PWA):** Implement Balance diverging chart, Settle Up (`TRANSFER`) flow, Activity Logs view, Dexie.js offline cache & mutation queue, and lean E2E tests in `e2e/` using the shared `./test` fixture (verified locally via **Moli** `moli serve --layout` + final Chromium `360px`/desktop pass).
