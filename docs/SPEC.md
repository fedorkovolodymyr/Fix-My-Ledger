# Project Specification: Expense Splitting App (Tricount Analog)

## 1. System Overview & Core Philosophy
**Goal:** Build a cross-platform (Web + Mobile PWA) collaborative expense-splitting application.
**Core UX Principle (Zero-Friction Onboarding):** Users must be able to create an expense group, add participants by name, and share a unique URL. Invited users can open the link, claim an existing participant profile (bound via secure `HttpOnly` cookie / device claim token), and immediately view/add expenses *without* mandatory account registration.
**Architectural Paradigm:** Offline-first capable, relational ACID integrity, strict financial precision, and modular clean architecture.

---

## 2. Tech Stack & Constraints (Agent Guardrails)
*   **Framework:** Next.js 15+ (App Router, Route Handlers, Server Actions) with TypeScript (`strict: true`).
*   **Frontend / PWA:** Tailwind CSS, `shadcn/ui` (Radix Primitives), `lucide-react`, Zustand (ephemeral UI state), TanStack Query (server cache & optimistic updates), Dexie.js (IndexedDB for offline persistence & mutation queue).
*   **Validation:** Zod (shared schemas in `core/validators/` for client forms and API boundaries).
*   **Database:** PostgreSQL (mandatory for ACID compliance and transactional invariants).
*   **ORM:** Drizzle ORM or Prisma (abstracted behind `services/interfaces/`).
*   **CRITICAL FINANCIAL RULE:** **NEVER** use `float`, `double`, or IEEE-754 floating-point math for monetary values, splits, or currency conversions.
    *   Store all monetary amounts in PostgreSQL as `BIGINT` in the currency's smallest minor unit (e.g., `100.50 UAH` -> `10050`, `1000 JPY` -> `1000`).
    *   In TypeScript, represent minor units as validated safe integers (`Number.isSafeInteger(v)`) or `bigint`, and use scaled integer arithmetic for percentages (basis points `0..10000`) and exchange rates (`DECIMAL(18, 8)` / `10^8` micro-units).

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
*   `user_id`: `UUID` (Nullable; reserved for optional future registered accounts)
*   `name`: `VARCHAR(50)` (Not Null)
*   `device_claim_token_hash`: `VARCHAR(128)` (Nullable; SHA-256 hash of the device claim secret—never store or return raw tokens in list endpoints)
*   `claimed_at`: `TIMESTAMPTZ` (Nullable)
*   `is_active`: `BOOLEAN` (Not Null, Default `true`; `false` = soft-deleted)
*   `created_at`: `TIMESTAMPTZ` (Not Null, Default `now()`)
*   **Indexes:** `(group_id, is_active)`, `(group_id, device_claim_token_hash)`

### `transactions`
*   `id`: `UUID` (PK; client may supply UUIDv4/v7 for offline creation)
*   `group_id`: `UUID` (FK -> `groups.id`, `ON DELETE CASCADE`)
*   `created_by_participant_id`: `UUID` (FK -> `participants.id`, `ON DELETE RESTRICT`)
*   `idempotency_key`: `UUID` (Nullable; Unique per `group_id` when non-null to prevent duplicate offline-sync retries)
*   `type`: `ENUM('EXPENSE', 'INCOME', 'TRANSFER')` (Not Null)
*   `title`: `VARCHAR(150)` (Not Null)
*   `amount_minor`: `BIGINT` (Not Null; `CHECK (amount_minor > 0)`)
*   `currency`: `CHAR(3)` (ISO 4217 uppercase code, Not Null)
*   `exchange_rate`: `DECIMAL(18, 8)` (Not Null, Default `1.00000000`; `CHECK (exchange_rate > 0)`)
*   `base_amount_minor`: `BIGINT` (Not Null; `CHECK (base_amount_minor > 0)`; converted to `group.base_currency` minor units)
*   `category`: `VARCHAR(50)` (Not Null, Default `'other'`; e.g., `'food'`, `'transport'`, `'accommodation'`, `'utilities'`, `'entertainment'`, `'transfer'`, `'other'`)
*   `receipt_url`: `TEXT` (Nullable; validated `https://` URL or managed storage key)
*   `transaction_date`: `TIMESTAMPTZ` (Not Null)
*   `version`: `INTEGER` (Not Null, Default `1`; incremented on update for optimistic concurrency control)
*   `deleted_at`: `TIMESTAMPTZ` (Nullable; soft-delete preserves audit/sync integrity)
*   `created_at`: `TIMESTAMPTZ` (Not Null, Default `now()`)
*   `updated_at`: `TIMESTAMPTZ` (Not Null, Default `now()`)
*   **Indexes:** `(group_id, transaction_date DESC, id DESC) WHERE deleted_at IS NULL`, `UNIQUE (group_id, idempotency_key) WHERE idempotency_key IS NOT NULL`

### `transaction_payers` (Supports single & multiple payers)
*   `id`: `UUID` (PK)
*   `transaction_id`: `UUID` (FK -> `transactions.id`, `ON DELETE CASCADE`)
*   `participant_id`: `UUID` (FK -> `participants.id`, `ON DELETE RESTRICT`)
*   `paid_amount_minor`: `BIGINT` (Not Null; `CHECK (paid_amount_minor >= 0)`; in `group.base_currency`; sum across transaction MUST equal `transactions.base_amount_minor`)
*   **Constraints:** `UNIQUE (transaction_id, participant_id)`

### `transaction_splits` (Who owes / receives what for this transaction)
*   `id`: `UUID` (PK)
*   `transaction_id`: `UUID` (FK -> `transactions.id`, `ON DELETE CASCADE`)
*   `participant_id`: `UUID` (FK -> `participants.id`, `ON DELETE RESTRICT`)
*   `split_type`: `ENUM('EQUAL', 'EXACT', 'PERCENTAGE', 'SHARES')` (Not Null)
*   `split_value`: `BIGINT` (Not Null, Default `0`; exact minor units for `EXACT`, basis points `0..10000` for `PERCENTAGE`, integer weight for `SHARES`, `1` or `0` for `EQUAL`)
*   `owed_amount_minor`: `BIGINT` (Not Null; `CHECK (owed_amount_minor >= 0)`; in `group.base_currency`; sum across transaction MUST equal `transactions.base_amount_minor`)
*   **Constraints:** `UNIQUE (transaction_id, participant_id)`

### `activity_logs` (Audit trail)
*   `id`: `UUID` (PK)
*   `group_id`: `UUID` (FK -> `groups.id`, `ON DELETE CASCADE`)
*   `actor_participant_id`: `UUID` (Nullable; FK -> `participants.id`, `ON DELETE SET NULL`)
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
2. `exchange_rate` expresses **1 major unit of `transaction.currency` in major units of `group.base_currency`** (if `currency === base_currency`, `exchange_rate` MUST be `1` and `base_amount_minor === amount_minor`).
3. Convert using exact integer/BigInt fixed-point math (scale rate by $10^8$, adjust by exponent difference $10^{\text{base\_exp} - \text{orig\_exp}}$, and apply deterministic half-up rounding):
   $$\text{base\_amount\_minor} = \text{roundHalfUp}\!\left(\frac{\text{amount\_minor} \times \text{rate\_scaled} \times 10^{\text{base\_exp}}}{10^8 \times 10^{\text{orig\_exp}}}\right)$$

### 4.2. Transaction Type Accounting Semantics
Every active (`deleted_at IS NULL`) transaction MUST satisfy:
$$\sum \text{paid\_amount\_minor} = \sum \text{owed\_amount\_minor} = \text{base\_amount\_minor}$$
And for every participant $P_i$:
$$\text{NetBalance}(P_i) = \sum \text{paid\_amount\_minor}(P_i) - \sum \text{owed\_amount\_minor}(P_i)$$
To preserve the zero-sum invariant ($\sum \text{NetBalance}(P_i) = 0$) uniformly across all transaction types:
*   **`EXPENSE`:** Payer(s) fronted money (`paid_amount_minor`); split participants consumed the value (`owed_amount_minor`). Payers gain credit (`+`), consumers incur debt (`-`).
*   **`TRANSFER` (Settle Up):** Sender pays recipient (`paid_amount_minor` belongs to sender; `owed_amount_minor` belongs to recipient, `split_type = EXACT`). Sender's balance increases (`+`), recipient's balance decreases (`-`).
*   **`INCOME` (Group Refund / Shared Revenue):** Recipient(s) received money on behalf of the group (`owed_amount_minor` belongs to recipient(s) because they now hold group cash); beneficiary split participants are recorded in `paid_amount_minor` (they are owed their share of the income).

### 4.3. Remainder Distribution Rule (The Penny Problem)
All splitting modes (`EQUAL`, `EXACT`, `PERCENTAGE`, `SHARES`) MUST output non-negative integers summing exactly to `base_amount_minor`:
1.  **`EQUAL`:** For $N \ge 1$ included participants sorted deterministically by `participant_id` ascending:
    *   `base = floor(base_amount_minor / N)`, `rem = base_amount_minor % N`.
    *   First `rem` participants receive `base + 1`; the rest receive `base`.
    *   *Example (`1000` among `3`):* `[334, 333, 333]`, sum = `1000`.
2.  **`SHARES` & `PERCENTAGE` (Largest Remainder / Hamilton Method):**
    *   For `PERCENTAGE`, inputs are integer basis points (`0..10000`) whose sum MUST equal `10000` (`100.00%`).
    *   For `SHARES`, inputs are non-negative integers with `sum(weights) > 0`.
    *   Compute each participant's exact numerator `total * weight_i`, floor quotient `floor(total * weight_i / totalWeight)`, and fractional remainder `(total * weight_i) % totalWeight`.
    *   Compute `leftover = total - sum(quotients)`. Distribute `+1` to the top `leftover` participants sorted by `(remainder DESC, participant_id ASC)`.
3.  **`EXACT`:** Validate every amount is an integer `>= 0` and `sum(amounts) === base_amount_minor`.

### 4.4. Debt Simplification Algorithm (Settle Up)
**Objective:** Compute a minimal set of suggested transfers (at most $N - 1$ transfers via greedy max-heap matching) to settle all group balances.
**Steps:**
1.  Compute `NetBalance(P_i)` for all participants from non-deleted transactions. Verify invariant: $\sum \text{NetBalance}(P_i) = 0$.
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
The amount input evaluator (`+`, `-`, `*`, `/`, `(`, `)`) MUST use a deterministic parser (e.g., Shunting-yard / recursive descent) with division-by-zero guards and overflow bounds—**NEVER** `eval()` or `new Function()`.

---

## 5. API Endpoints Specification (MVP)

> **Auth & Error Contract:**
> * Device claim tokens are transmitted via `HttpOnly; SameSite=Lax; Secure` cookies (scoped per group or signed multi-group session cookie).
> * All mutating endpoints validate payloads with Zod and return a standard error envelope: `{ error: { code: string, message: string, details?: unknown } }`.

### Groups & Participants
*   `POST /api/groups` — Create a new group + initial participants (`>= 1` participant). Generates high-entropy `invite_code`, optionally claims creator's participant profile and sets cookie. Returns `201`.
*   `GET /api/groups/:inviteCode` — Fetch group metadata, active/historical participants (without exposing `device_claim_token_hash`), and per-participant summary balances (`paid`, `owed`, `net`).
*   `PATCH /api/groups/:inviteCode` — Update group `title` / `description` (requires valid claimed participant in group).
*   `POST /api/groups/:inviteCode/participants` — Add a new participant to the group (also used by "Add me as a new participant" during onboarding).
*   `PATCH /api/groups/:inviteCode/participants/:participantId` — Rename or soft-deactivate (`is_active: false`, only if `NetBalance === 0` or explicitly confirmed).
*   `POST /api/groups/:inviteCode/claim` — Bind current client cookie to an unclaimed `participant_id` (or create-and-claim). Returns `409 Conflict` if already claimed by another device unless an explicit force-reclaim flag is confirmed.

### Transactions & Balances
*   `GET /api/groups/:inviteCode/transactions` — Cursor-paginated list (`cursor`, `limit`, default `30`, max `100`) of active transactions ordered by `(transaction_date DESC, id DESC)`, including payers and splits.
*   `POST /api/groups/:inviteCode/transactions` — Create `EXPENSE` | `INCOME` | `TRANSFER` inside a DB transaction. Supports `idempotency_key` (returns existing record with `200`/`201` on duplicate retry). Validates financial invariants and writes to `activity_logs`.
*   `PUT /api/transactions/:id` — Update transaction with optimistic concurrency check (`version`), verify group membership via claim cookie, re-validate invariants, and record before/after diff in `activity_logs`. Returns `409 Conflict` on version mismatch.
*   `DELETE /api/transactions/:id` — Soft-delete transaction (`deleted_at = now()`), verify group membership, and write to `activity_logs`.
*   `GET /api/groups/:inviteCode/settlements` — Execute Debt Simplification algorithm and return suggested transfers.
*   `GET /api/groups/:inviteCode/activities` — Cursor-paginated audit feed from `activity_logs`.

---

## 6. UI/UX Views & Components Checklist
1.  **Home View:** List of recently visited/claimed groups (non-secret metadata stored in `localStorage`/IndexedDB: `invite_code`, `title`, `participant_name`), `"Create Group"` button, `"Join via Code"` input.
2.  **Group Onboarding / Claim Modal:** Triggered when opening an `invite_code` without an active claim cookie for that group. Displays *"Who are you?"* with unclaimed participants, clearly marks already-claimed participants, and offers *"Add me as a new participant"*.
3.  **Group Workspace (Tabbed Layout):**
    *   **Tab 1: Expenses:** Chronological feed grouped by date, category icons, total group spend vs. personal spend summary, sticky/FAB (`+`) button, offline/sync status indicator.
    *   **Tab 2: Balances:** Horizontal diverging bar chart (debt left, credit right) with `tabular-nums`, `"Suggested Settlements"` list with `"Mark as Paid"` button (triggers `POST /transactions` with `type: TRANSFER`).
    *   **Tab 3 / Drawer: Activity:** Audit log showing who created, edited, or deleted transactions.
4.  **Add/Edit Transaction Modal (Drawer on mobile, Dialog on desktop):**
    *   Segmented control: `Expense` | `Income` | `Transfer`.
    *   Amount input with safe math evaluator (`+`, `-`, `*`, `/`).
    *   Currency selector (live rate via `ICurrencyProvider` or manual override, locked to `1` when matching `base_currency`).
    *   `"Paid by"` selector (single or multi-payer with exact amounts; hidden/contextualized for `Transfer` as `"From -> To"`).
    *   `"Split"` tabs: `Equally` (checkboxes), `Exact Amounts` (live remaining counter), `Percentages` (inputs summing to `100%`), `Shares` (`1x`, `2x` steppers).

---

## 7. Phased Implementation Plan (For Agent Execution)
*   **Phase 1 (Core Domain & Database):** Initialize Next.js + TypeScript + testing setup; implement `core/` types, currency exponents, safe math parser, remainder distribution, and debt simplification with comprehensive Vitest unit tests; setup PostgreSQL schema + migrations + repository interfaces.
*   **Phase 2 (API & Validation):** Implement repository adapters and REST Route Handlers with Zod validation, `HttpOnly` claim cookies, `idempotency_key` handling, optimistic locking, and integration tests verifying financial invariants.
*   **Phase 3 (Frontend MVP):** Build Home View, Group Creation, Onboarding/Claim Modal, Transaction Feed, and Add/Edit Transaction Drawer/Dialog (`Equal` & `Exact` splits first, then `Percentage` & `Shares`).
*   **Phase 4 (Balances, Audit & Offline PWA):** Implement Balance diverging chart, Settle Up (`TRANSFER`) flow, Activity Logs view, Dexie.js offline cache & mutation queue, and mobile/desktop Playwright E2E tests.
