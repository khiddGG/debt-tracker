# Testing Checklist

## Automated
- `npm run typecheck` - TypeScript must pass.
- `npm run lint` - ESLint must pass.
- `npm run build` - production build must succeed.

## Financial calculations (manual)
1. **Debt create**: create debt with principal 10000, no interest; balance = 10000.
2. **Fixed interest (monthly, original principal)**: 10000 principal, 500 monthly fixed, simple, monthly. After 1 period accrued -> interest 500, outstanding 10500. Run accrual again: no duplicate entry (idempotent). After 3 periods -> 1500 interest, 11500 outstanding.
3. **Percentage interest**: 10000, 5% monthly on original principal -> 500/month.
4. **Remaining-principal base**: principal 10000, 5% monthly on remaining. Pay 2000 principal, next period interest = 5% of 8000 = 400.
5. **Partial payment**: outstanding 10500, pay 2000 (interest_first) -> interest 500 paid, principal 1500 paid, remaining 8500.
6. **Full payment**: pay exact outstanding -> balance 0, status becomes fully_paid, reminders stop.
7. **Overpayment rejected**: paying more than outstanding returns validation error.
8. **Void/correction**: void a payment with reason -> balance reconstructed correctly; audit log entry exists.
9. **Charges**: add processing fee 100 -> outstanding increases by 100; allocation respects configured order.
10. **Idempotency**: re-run interest generation and cron endpoint multiple times; no duplicate interest_entries or notification_logs.

## Notifications
- Set a debt due in 7/3/1/0 days; run cron; confirm one email per type per debt/due date and log rows created.
- Mark debt fully paid; cron should not send further reminders.
- 14th/29th: run cron on those Manila dates; advisory includes overdue/due-soon debts with priorities and totals. Feb fallback follows setting.
- Monthly summary on 1st: totals match records.
- Duplicate prevention: re-run same day -> "skipped" in response, no duplicate sends.
- Cron without secret -> 401.

## Security / auth
- Unauthenticated access to any app route redirects to /login.
- No /register route exists.
- RLS: anon/user cannot read other user's rows (verify with Supabase SQL as different user).
- Service role key not present in client bundle.

## UI/responsive
- Desktop: fixed sidebar, content scrolls.
- Tablet/mobile widths: sidebar collapses to menu toggle, tables become stacked cards, no horizontal overflow.
- No emojis/icons/images in UI or emails.

## Reports/exports
- CSV export downloads and matches filtered records.
- Reports totals match dashboard totals for same period.
