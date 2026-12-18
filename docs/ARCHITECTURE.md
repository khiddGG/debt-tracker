# System Architecture & Financial Specification

## 1. Overview
Single-owner personal finance system. All financial mutations run server-side (Next.js Server Actions / Route Handlers) using Supabase service-role client only after verifying the authenticated owner. Frontend reads via server components using the user session client constrained by RLS.

## 2. Architecture
- **UI**: Next.js App Router, server components for data fetching, client components only for forms/modals/charts.
- **Auth**: Supabase Auth (email+password). No sign-up UI. Middleware protects all `/(app)` routes; `/login` is the only public page. Owner is enforced by RLS (`profiles.is_owner = true` and `auth.uid() = id`) and by server-side `requireOwner()` guard.
- **Data access**: `lib/supabase/server.ts` (session-bound, for reads) and `lib/supabase/admin.ts` (service role, for mutations after owner check). RLS enabled on all tables; policies allow only the owner.
- **Business logic**: pure functions in `lib/calculations/*` (money math, interest, balances, schedule). DB mutations in `lib/data/*` compose validation + calculation + transactional writes.
- **Notifications**: Vercel Cron hits `GET /api/cron/notifications` (Bearer `CRON_SECRET`). Handler loads notification preferences, evaluates due reminders (7/3/1/0/overdue+1), 14th/29th advisory, and 1st-of-month summary in Asia/Manila. Sends via Resend and logs to `notification_logs` with a unique idempotency key to prevent duplicates.
- **Timezone**: all schedule logic uses `Asia/Manila` via `date-fns-tz`. Cron runs at a UTC time that maps to the configured Manila send time (default 08:00 PHT = 00:00 UTC); handler also verifies Manila date/time windows.

## 3. Financial Model (Ledger-Based)
Money stored as `numeric(12,2)`. All math uses integer centavos (BigInt) helpers in `lib/calculations/money.ts` to avoid float errors.

**Debt balance formula (reconstructable):**
`outstanding = principal + sum(interest_entries.amount where not voided) + sum(debt_charges.amount where not voided) - sum(payment_allocations.amount where payment not voided)`

Cached `debts.current_balance` is updated transactionally whenever a mutation affects a debt, but can always be recomputed from ledger.

### Interest rules
- Types: `none | fixed_amount | percentage`.
- Frequency: `one_time | monthly | yearly`.
- Calculation base: `original_principal | remaining_principal`.
- Method: `simple` (default) or `compounded` (explicit; compounds on remaining including prior interest only when selected). No compounding unless configured.
- Accrual: generated once per billing period. `interest_entries` has a unique key `(debt_id, period_start, period_end, rule_id)` so generation is idempotent. Generation runs on-demand when viewing/mutating a debt and also during daily cron; it only creates entries for periods whose end date <= today (Manila). Never generated on dashboard render without the idempotency guard.
- `one_time` generates a single entry for its configured period if not already present.

### Payments
- Recorded as `payments` (immutable core fields) + `payment_allocations` rows (principal/interest/charge).
- Allocation modes: `interest_first` (default), `principal_first`, `manual`. Engine computes allocation against current outstanding components in deterministic order.
- Partial/full/advance supported (advance = payment exceeding current due; reduces outstanding/principal balance).
- Corrections: no hard delete. `payments.voided_at`, `void_reason`, `corrected_by` used; a correction creates a reversing/adjusting record. Balances recomputed transactionally.
- Overpayment beyond total outstanding is rejected with validation error.

### Schedules
`schedules` table holds next/recurring due dates (one_time/weekly/biweekly/monthly) with `amount_due` (nullable if not configured). Calendar and reminders read from schedules + debt due_date. Status: upcoming / due_today / overdue / paid (for a period, based on allocations vs scheduled amount).

## 4. Notification Rules
- Types: `due_7`, `due_3`, `due_1`, `due_today`, `overdue_1`, `advisory_14`, `advisory_29`, `monthly_summary`, `test`.
- Idempotency key: `(type, debt_id nullable, due_date nullable, period_key)` unique in `notification_logs`. Insert-before-send pattern; skip if exists/sent.
- Reminders only for active debts with remaining balance > 0 and a valid due/schedule date. After partial payment, future reminders reflect current outstanding.
- Advisory (14th & 29th Manila): lists overdue, due within N days (default 15, configurable), upcoming; priority Critical (overdue or <=3 days), High (<=7), Medium (<=15), Low (>15). Feb fallback: configurable, default last day of month. Informational only.
- Monthly summary: sent 1st of month for previous month totals.
- All sends logged with status/error; failures retry on next cron run (no sent log written on failure).

## 5. Database (Supabase/Postgres)
Tables: `profiles`, `debt_categories`, `debts`, `interest_rules`, `interest_entries`, `debt_charges`, `payment_schedules`, `payments`, `payment_allocations`, `incomes`, `expenses`, `expense_categories`, `budgets`, `savings_goals`, `savings_transactions`, `notification_preferences`, `notification_logs`, `app_settings`, `audit_logs`.
- FK constraints, indexes on owner_id/debt_id/due_date/period keys.
- `numeric(12,2)` for money, `date` for calendar dates, `timestamptz` for timestamps.
- Unique constraints: interest entry period per debt/rule; notification idempotency; one profile per auth user.
- RLS: owner-only (`auth.uid() = owner_id`) for all tables; profiles restricted to self.

## 6. Security
- No public sign-up. Owner seeded via Supabase Auth admin + profile row.
- Middleware + server `requireOwner()` on every mutation.
- Service role key used only server-side.
- Cron endpoint requires `CRON_SECRET` bearer.
- Input validation with Zod on server.
- Audit log for debt/payment/interest/setting mutations.
