-- 002_rls.sql
-- Row Level Security: owner-only access

alter table public.profiles enable row level security;
alter table public.debt_categories enable row level security;
alter table public.debts enable row level security;
alter table public.interest_rules enable row level security;
alter table public.interest_entries enable row level security;
alter table public.debt_charges enable row level security;
alter table public.payment_schedules enable row level security;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.incomes enable row level security;
alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;
alter table public.budgets enable row level security;
alter table public.savings_goals enable row level security;
alter table public.savings_transactions enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_logs enable row level security;
alter table public.app_settings enable row level security;
alter table public.audit_logs enable row level security;

-- Helper: is owner
create or replace function public.is_owner(uid uuid)
returns boolean language sql stable as $$
  select exists(select 1 from public.profiles p where p.id = uid and p.is_owner = true);
$$;

-- Profiles: user can read/update own profile only
create policy "profiles_select_own" on public.profiles for select using (id = auth.uid() and is_owner = true);
create policy "profiles_update_own" on public.profiles for update using (id = auth.uid() and is_owner = true);
create policy "profiles_insert_own" on public.profiles for insert with check (id = auth.uid() and is_owner = true);

-- Generic owner policies macro pattern (explicit per table)
create policy "debt_categories_owner" on public.debt_categories for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "debts_owner" on public.debts for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "interest_rules_owner" on public.interest_rules for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "interest_entries_owner" on public.interest_entries for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "debt_charges_owner" on public.debt_charges for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "payment_schedules_owner" on public.payment_schedules for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "payments_owner" on public.payments for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "payment_allocations_owner" on public.payment_allocations for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "incomes_owner" on public.incomes for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "expense_categories_owner" on public.expense_categories for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "expenses_owner" on public.expenses for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "budgets_owner" on public.budgets for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "savings_goals_owner" on public.savings_goals for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "savings_transactions_owner" on public.savings_transactions for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "notification_preferences_owner" on public.notification_preferences for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "notification_logs_owner" on public.notification_logs for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "app_settings_owner" on public.app_settings for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));

create policy "audit_logs_owner" on public.audit_logs for all
  using (owner_id = auth.uid() and public.is_owner(auth.uid()))
  with check (owner_id = auth.uid() and public.is_owner(auth.uid()));
