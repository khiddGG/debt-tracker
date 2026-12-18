-- 001_init.sql
-- Personal Finance & Debt Tracker - initial schema
create extension if not exists pgcrypto;

-- updated_at trigger
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Profiles (owner only)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text,
  is_owner boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

-- Debt categories
create table if not exists public.debt_categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique(owner_id, name)
);

-- Debts
create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  category_id uuid references public.debt_categories(id) on delete set null,
  name text not null,
  creditor_name text not null,
  principal_original numeric(12,2) not null check (principal_original >= 0),
  principal_remaining numeric(12,2) not null default 0 check (principal_remaining >= 0),
  current_balance numeric(12,2) not null default 0 check (current_balance >= 0),
  borrowed_date date not null,
  due_date date,
  status text not null default 'active' check (status in ('active','fully_paid','overdue','archived')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists debts_owner_id_idx on public.debts(owner_id);
create index if not exists debts_due_date_idx on public.debts(due_date);
create index if not exists debts_status_idx on public.debts(status);
create trigger debts_updated_at before update on public.debts
for each row execute function public.set_updated_at();

-- Interest rules (one active rule per debt for simplicity; history via is_active)
create table if not exists public.interest_rules (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references public.debts(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  interest_type text not null check (interest_type in ('none','fixed_amount','percentage')),
  rate_percent numeric(8,4),
  fixed_amount numeric(12,2),
  frequency text not null check (frequency in ('one_time','monthly','yearly')),
  calculation_base text not null default 'original_principal' check (calculation_base in ('original_principal','remaining_principal')),
  calculation_method text not null default 'simple' check (calculation_method in ('simple','compounded')),
  start_date date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint interest_rule_value_check check (
    (interest_type = 'none')
    or (interest_type = 'fixed_amount' and fixed_amount is not null and fixed_amount >= 0)
    or (interest_type = 'percentage' and rate_percent is not null and rate_percent >= 0)
  )
);
create index if not exists interest_rules_debt_idx on public.interest_rules(debt_id);
create trigger interest_rules_updated_at before update on public.interest_rules
for each row execute function public.set_updated_at();

-- Interest entries (ledger)
create table if not exists public.interest_entries (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references public.debts(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  rule_id uuid references public.interest_rules(id) on delete set null,
  period_start date not null,
  period_end date not null,
  amount numeric(12,2) not null check (amount >= 0),
  is_void boolean not null default false,
  void_reason text,
  created_at timestamptz not null default now(),
  constraint interest_period_order check (period_end >= period_start)
);
-- Idempotency: one entry per debt/rule/period
create unique index if not exists interest_entries_unique_period
  on public.interest_entries(debt_id, rule_id, period_start, period_end);
create index if not exists interest_entries_debt_idx on public.interest_entries(debt_id);

-- Debt charges
create table if not exists public.debt_charges (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references public.debts(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  charge_type text not null,
  amount numeric(12,2) not null check (amount >= 0),
  charge_date date not null default current_date,
  notes text,
  is_void boolean not null default false,
  void_reason text,
  created_at timestamptz not null default now()
);
create index if not exists debt_charges_debt_idx on public.debt_charges(debt_id);

-- Payment schedules
create table if not exists public.payment_schedules (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references public.debts(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  schedule_type text not null check (schedule_type in ('one_time','weekly','biweekly','monthly')),
  amount_due numeric(12,2) check (amount_due is null or amount_due >= 0),
  next_due_date date not null,
  day_of_month int check (day_of_month between 1 and 31),
  weekday int check (weekday between 0 and 6),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payment_schedules_debt_idx on public.payment_schedules(debt_id);
create index if not exists payment_schedules_due_idx on public.payment_schedules(next_due_date);
create trigger payment_schedules_updated_at before update on public.payment_schedules
for each row execute function public.set_updated_at();

-- Payments
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references public.debts(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  payment_date date not null,
  method text not null,
  reference_number text,
  notes text,
  allocation_mode text not null default 'interest_first' check (allocation_mode in ('interest_first','principal_first','manual')),
  voided_at timestamptz,
  void_reason text,
  corrected_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists payments_debt_idx on public.payments(debt_id);
create index if not exists payments_date_idx on public.payments(payment_date);

-- Payment allocations
create table if not exists public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  debt_id uuid not null references public.debts(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  allocation_type text not null check (allocation_type in ('principal','interest','charge')),
  target_id uuid,
  amount numeric(12,2) not null check (amount >= 0),
  created_at timestamptz not null default now()
);
create index if not exists payment_allocations_payment_idx on public.payment_allocations(payment_id);
create index if not exists payment_allocations_debt_idx on public.payment_allocations(debt_id);

-- Incomes
create table if not exists public.incomes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  source text not null,
  category text not null,
  amount numeric(12,2) not null check (amount >= 0),
  received_date date not null,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists incomes_owner_date_idx on public.incomes(owner_id, received_date);

-- Expense categories
create table if not exists public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique(owner_id, name)
);

-- Expenses
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  category_id uuid references public.expense_categories(id) on delete set null,
  name text not null,
  amount numeric(12,2) not null check (amount >= 0),
  expense_date date not null,
  payment_method text,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists expenses_owner_date_idx on public.expenses(owner_id, expense_date);

-- Budgets
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  month date not null, -- first day of month
  category text not null,
  amount numeric(12,2) not null check (amount >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id, month, category)
);
create trigger budgets_updated_at before update on public.budgets
for each row execute function public.set_updated_at();

-- Savings goals
create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  target_amount numeric(12,2) not null check (target_amount >= 0),
  current_amount numeric(12,2) not null default 0,
  target_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger savings_goals_updated_at before update on public.savings_goals
for each row execute function public.set_updated_at();

-- Savings transactions
create table if not exists public.savings_transactions (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.savings_goals(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  transaction_date date not null,
  transaction_type text not null check (transaction_type in ('deposit','withdrawal')),
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists savings_tx_goal_idx on public.savings_transactions(goal_id);

-- Notification preferences
create table if not exists public.notification_preferences (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  recipient_email text not null,
  reminders_enabled boolean not null default true,
  reminder_days int[] not null default array[7,3,1],
  advisory_14_enabled boolean not null default true,
  advisory_29_enabled boolean not null default true,
  advisory_window_days int not null default 15,
  monthly_summary_enabled boolean not null default true,
  monthly_summary_day int not null default 1,
  feb29_fallback text not null default 'last_day' check (feb29_fallback in ('last_day','skip')),
  send_hour_manila int not null default 8 check (send_hour_manila between 0 and 23),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger notification_preferences_updated_at before update on public.notification_preferences
for each row execute function public.set_updated_at();

-- Notification logs
create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  debt_id uuid references public.debts(id) on delete set null,
  type text not null,
  channel text not null default 'email',
  recipient text not null,
  subject text not null,
  payload jsonb,
  status text not null check (status in ('sent','failed','skipped')),
  idempotency_key text not null,
  error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique(idempotency_key)
);
create index if not exists notification_logs_owner_idx on public.notification_logs(owner_id, created_at desc);

-- App settings
create table if not exists public.app_settings (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  currency text not null default 'PHP',
  timezone text not null default 'Asia/Manila',
  date_format text not null default 'MMM d, yyyy',
  default_payment_method text not null default 'Cash',
  default_allocation_mode text not null default 'interest_first' check (default_allocation_mode in ('interest_first','principal_first','manual')),
  theme text not null default 'light' check (theme in ('light','dark')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger app_settings_updated_at before update on public.app_settings
for each row execute function public.set_updated_at();

-- Audit logs
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  entity_type text not null,
  entity_id uuid,
  action text not null,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_owner_idx on public.audit_logs(owner_id, created_at desc);
