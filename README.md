Personal Finance & Debt Tracker

Private single-owner finance app built with Next.js (App Router), TypeScript, Bootstrap 5.3, Supabase, Resend, and Vercel Cron.

## Stack
- Next.js 14 (App Router) + TypeScript
- Bootstrap 5.3 + custom CSS (no Tailwind, no icon libraries)
- Supabase PostgreSQL + Supabase Auth + RLS
- Resend email delivery
- Vercel Cron Jobs
- Chart.js (react-chartjs-2)

## Core principles
- Server-side financial mutations and recalculations
- Ledger-based balances (principal + charges + interest entries - payment allocations)
- Idempotent interest generation and notification delivery
- Asia/Manila timezone for schedules and display
- PHP currency, numeric(12,2) money storage

## Quick start
1. `npm install`
2. Copy `.env.example` to `.env.local` and fill values.
3. Create a Supabase project and run SQL migrations in `supabase/migrations` in order.
4. Create the owner user in Supabase Auth (Dashboard > Authentication > Users). Do not enable public sign-up.
5. Insert the owner profile row (see `supabase/migrations/001_init.sql` comments / setup guide).
6. `npm run dev`
7. Open `http://localhost:3000/login`

## Scripts
- `npm run dev` - start dev server
- `npm run build` - production build
- `npm run start` - start production server
- `npm run lint` - lint
- `npm run typecheck` - TypeScript check

## Documentation
- `docs/ARCHITECTURE.md` - system architecture and financial rules
- `docs/SETUP_SUPABASE.md` - Supabase setup and RLS/owner provisioning
- `docs/SETUP_RESEND.md` - Resend setup
- `docs/DEPLOYMENT_VERCEL.md` - Vercel + Cron deployment
- `docs/TESTING.md` - manual test checklist

## Notes
- No public registration. Login only.
- Cron endpoint `/api/cron/notifications` requires `Authorization: Bearer $CRON_SECRET`.
- Financial records are never hard-deleted by normal flows; corrections use void/correction records and audit logs.
