# Vercel Deployment

## 1. Prerequisites
- Supabase project set up with migrations run and owner created.
- Resend API key and verified sender.
- GitHub repository with this project.

## 2. Deploy
1. Push to GitHub.
2. Import the repo in Vercel.
3. Framework preset: Next.js. No special build command needed (`npm run build`).

## 3. Environment variables (Vercel Project Settings)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL` (verified sender)
- `NOTIFICATION_EMAIL` (owner recipient)
- `CRON_SECRET` (long random string)
- `APP_BASE_URL` (e.g. https://your-app.vercel.app)

## 4. Cron Jobs
`vercel.json` defines:
```json
{ "crons": [{ "path": "/api/cron/notifications", "schedule": "0 0 * * *" }] }
```
- `0 0 * * *` runs at 00:00 UTC daily = 08:00 Asia/Manila. The handler evaluates Manila-local date to decide which notifications apply (7/3/1/due/overdue reminders daily; advisory on 14th/29th; monthly summary on 1st).
- Vercel Cron sends the `Authorization: Bearer <CRON_SECRET>` header when `CRON_SECRET` is configured; the endpoint also accepts `x-cron-secret`.
- For a different send time, adjust the UTC schedule to match desired Manila time.

## 5. Verify
- Visit `/login` and sign in as owner.
- Create a debt, record a payment, confirm balances.
- Hit the cron endpoint manually: `curl -H "Authorization: Bearer $CRON_SECRET" https://your-app.vercel.app/api/cron/notifications` and confirm JSON response + notification logs.
- Trigger "Send Test Email" in Settings.

## 6. Security checklist
- No secrets in repo.
- Service role key only in Vercel env (server-side).
- RLS enabled.
- Cron endpoint protected by secret.
- Supabase Auth sign-up disabled / no sign-up UI.
