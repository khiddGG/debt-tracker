# Supabase Setup

## 1. Create project
- Create a new Supabase project (PostgreSQL).
- Note: Project URL, anon key, service role key (Settings > API).

## 2. Run migrations
- Open SQL Editor and run `supabase/migrations/001_init.sql`, `002_rls.sql`, `003_functions.sql`, and `004_performance.sql` in order.
- `004_performance.sql` adds reporting indexes and the `get_dashboard_summary` RPC; reapply it if an older project does not have it.
- Alternatively use Supabase CLI: `supabase db push` (if configured).

## 3. Create the owner (single account)
1. In Supabase Dashboard > Authentication > Users > "Add user" create the owner with email+password.
2. Copy the user's UUID.
3. Run in SQL Editor (replace values):

```sql
insert into public.profiles (id, email, full_name, is_owner)
values ('<AUTH_USER_UUID>', 'owner@example.com', 'Owner Name', true)
on conflict (id) do update set is_owner = true, email = excluded.email;

insert into public.notification_preferences (owner_id, recipient_email)
values ('<AUTH_USER_UUID>', 'owner@example.com')
on conflict (owner_id) do nothing;
```

4. Confirm "Email signups" are disabled (Authentication > Providers > Email: disable "Confirm email" auto-signup as needed; do not expose any sign-up UI). The app has no registration page.

## 4. RLS
- RLS is enabled on all tables by the migration. Policies restrict rows to `owner_id = auth.uid()` and require the profile to be `is_owner = true`.
- Verify in Table Editor > Policies.

## 5. Auth redirect / URL config
- Add `http://localhost:3000` and your Vercel domain to Authentication > URL Configuration (Site URL / Redirect URLs).

## 6. Backups
- Use Supabase backups (Pro) or export via SQL/CSV from Reports. The app provides CSV export for key records.
