Personal Finance & Debt Tracker

Private single-owner finance app built with Next.js (App Router), TypeScript, Bootstrap 5.3, Supabase, Resend, and Vercel Cron.

## Stack
- Next.js 14 (App Router) + TypeScript
- Bootstrap 5.3 + custom CSS (premium green fintech UI, no Tailwind)
- Supabase PostgreSQL + Supabase Auth + RLS
- Resend email delivery
- Vercel Cron Jobs
- Chart.js (react-chartjs-2)

## Core behavior
- Single-owner, login-only app (no public registration).
- Server-side financial mutations and recalculations.
- Ledger-based balances: principal + charges + interest entries - payment allocations.
- New debts use a fixed one-time upfront interest model:
  - `Interest Amount = Original Principal x (Interest Rate / 100)`
  - `Initial Total Owed = Original Principal + Interest Amount`
  - No monthly compounding and no recurring interest posting for new upfront-interest debts.
  - Original principal and interest remain recorded separately.
- Automatic due dates for new debts:
  - First due date = borrowing date + 1 calendar month (Manila timezone).
  - Next due date advances by monthly anniversary while balance remains.
  - Short months clamp to the last valid day (e.g., Jan 31 -> Feb 28/29), then continue from the original anchor.
  - Fully paid debts clear the next due date.
  - Due dates are system-generated tracking reminders unless confirmed by the creditor.
- Legacy debts/records remain supported; existing history is not recalculated.
- Asia/Manila timezone and PHP currency (`numeric(12,2)` storage).

## Quick start
1. `npm install`
2. Copy `.env.example` to `.env.local` and fill values.
3. Create a Supabase project and run SQL migrations in `supabase/migrations` in order (`001` through `008`).
4. Create the owner user in Supabase Auth (Dashboard > Authentication > Users). Do not enable public sign-up.
5. Insert/link the owner profile row as documented in `supabase/migrations/001_init.sql` / `docs/SETUP_SUPABASE.md`.
6. `npm run dev`
7. Open `http://localhost:3000/login`

## Scripts
- `npm run dev` - start dev server
- `npm run build` - production build
- `npm run start` - start production server
- `npm run lint` - lint
- `npm run typecheck` - TypeScript check
- `npm run test:upfront` - upfront-interest/due-date tests
- `npm run test:financial` - financial calculation tests
- `npm run test:preview` - payment preview tests

## Notifications
- Cron endpoint: `GET /api/cron/notifications`
- Requires `Authorization: Bearer $CRON_SECRET` (or matching `x-cron-secret`).
- The cron job posts due legacy interest (when applicable), then evaluates reminders/advisories/summary.
- Email delivery uses Resend (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`).
- Notification types: due reminders (7/3/1 days, due today, 1-day overdue), 14th/29th advisories, monthly summary, and Settings test email.
- Notification sends are logged with idempotency keys to prevent duplicate sends.

## Environment variables
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server only)
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL` (optional sender)
- `CRON_SECRET`
- `APP_BASE_URL`

## Documentation
- `docs/ARCHITECTURE.md` - system architecture and financial rules
- `docs/SETUP_SUPABASE.md` - Supabase setup and RLS/owner provisioning
- `docs/SETUP_RESEND.md` - Resend setup
- `docs/DEPLOYMENT_VERCEL.md` - Vercel + Cron deployment
- `docs/TESTING.md` - test checklist

## Notes
- No public registration route.
- Financial records are not hard-deleted by normal flows; corrections use void/correction records and audit logs.
- Apply the latest Supabase migrations before using new upfront-interest and due-date fields in production.
