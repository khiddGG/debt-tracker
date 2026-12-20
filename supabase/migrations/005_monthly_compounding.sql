alter table public.interest_rules
  drop constraint if exists interest_rules_calculation_base_check;

alter table public.interest_rules
  add constraint interest_rules_calculation_base_check
  check (calculation_base in ('original_principal', 'remaining_principal', 'current_balance'));

alter table public.interest_rules
  add column if not exists monthly_posting_day integer;

update public.interest_rules
set monthly_posting_day = 1
where monthly_posting_day is null;

alter table public.interest_rules
  alter column monthly_posting_day set default 1,
  alter column monthly_posting_day set not null;

alter table public.interest_rules
  drop constraint if exists interest_rules_monthly_posting_day_check;

alter table public.interest_rules
  add constraint interest_rules_monthly_posting_day_check
  check (monthly_posting_day between 1 and 31);

alter table public.interest_rules
  drop constraint if exists interest_rules_value_check;

alter table public.interest_rules
  add constraint interest_rules_value_check check (
    (interest_type = 'none')
    or (interest_type = 'fixed_amount' and fixed_amount is not null and fixed_amount >= 0)
    or (interest_type = 'percentage' and rate_percent is not null and rate_percent >= 0)
  );

alter table public.interest_entries
  add column if not exists billing_period date,
  add column if not exists posted_date date,
  add column if not exists previous_balance numeric(12,2) not null default 0,
  add column if not exists rate_percent numeric(8,4),
  add column if not exists new_balance numeric(12,2) not null default 0,
  add column if not exists calculation_method text,
  add column if not exists posting_type text not null default 'legacy_import';

update public.interest_entries
set
  billing_period = date_trunc('month', period_end)::date,
  posted_date = period_end,
  previous_balance = amount,
  new_balance = amount
where billing_period is null;

update public.interest_entries e
set
  rate_percent = r.rate_percent,
  calculation_method = r.calculation_method
from public.interest_rules r
where e.rule_id = r.id
  and (e.rate_percent is null or e.calculation_method is null);

with ranked as (
  select id,
    row_number() over (
      partition by debt_id, billing_period
      order by period_end desc, created_at desc
    ) as rn
  from public.interest_entries
  where billing_period is not null
)
update public.interest_entries e
set billing_period = null
from ranked r
where e.id = r.id
  and r.rn > 1;

create unique index if not exists interest_entries_unique_billing_period
  on public.interest_entries(debt_id, billing_period)
  where billing_period is not null;

create index if not exists interest_entries_posted_date_idx
  on public.interest_entries(debt_id, posted_date);

create index if not exists payments_debt_payment_date_idx
  on public.payments(debt_id, payment_date);

create index if not exists debt_charges_debt_charge_date_idx
  on public.debt_charges(debt_id, charge_date);

alter table public.interest_entries
  drop constraint if exists interest_entries_calculation_method_check;

alter table public.interest_entries
  add constraint interest_entries_calculation_method_check
  check (calculation_method in ('simple', 'compounded'));

alter table public.interest_entries
  drop constraint if exists interest_entries_posting_type_check;

alter table public.interest_entries
  add constraint interest_entries_posting_type_check
  check (posting_type in ('legacy_import', 'monthly', 'yearly', 'one_time', 'fully_paid_skip', 'manual_adjustment'));

update public.interest_rules
set rate_percent = 5.0000
where interest_type = 'percentage'
  and frequency = 'monthly'
  and calculation_method = 'compounded'
  and rate_percent is null;

update public.interest_rules
set calculation_base = 'current_balance'
where calculation_method = 'compounded'
  and calculation_base <> 'current_balance';

create or replace function public.post_interest_entries_atomic(
  p_owner_id uuid,
  p_entries jsonb
)
returns integer language plpgsql security definer as $$
declare
  v_entry jsonb;
  v_debt_id uuid;
  v_inserted integer := 0;
  v_was_inserted boolean;
  v_debt_ids uuid[] := '{}';
begin
  if p_entries is null or jsonb_array_length(p_entries) = 0 then
    return 0;
  end if;

  for v_entry in select * from jsonb_array_elements(p_entries)
  loop
    if nullif(v_entry->>'billing_period', '') is null then
      raise exception 'Interest posting requires a billing period';
    end if;

    select d.id into v_debt_id
    from public.debts d
    where d.id = (v_entry->>'debt_id')::uuid
      and d.owner_id = p_owner_id
    for update;

    if not found then
      raise exception 'Debt not found for interest posting';
    end if;

    insert into public.interest_entries (
      debt_id,
      owner_id,
      rule_id,
      period_start,
      period_end,
      amount,
      billing_period,
      previous_balance,
      rate_percent,
      new_balance,
      posted_date,
      calculation_method,
      posting_type
    )
    values (
      v_debt_id,
      p_owner_id,
      nullif(v_entry->>'rule_id', '')::uuid,
      (v_entry->>'period_start')::date,
      (v_entry->>'period_end')::date,
      (v_entry->>'amount')::numeric,
      (v_entry->>'billing_period')::date,
      coalesce((v_entry->>'previous_balance')::numeric, 0),
      nullif(v_entry->>'rate_percent', '')::numeric,
      coalesce((v_entry->>'new_balance')::numeric, 0),
      (v_entry->>'posted_date')::date,
      nullif(v_entry->>'calculation_method', ''),
      coalesce(v_entry->>'posting_type', 'manual_adjustment')
    )
    on conflict (debt_id, billing_period) where billing_period is not null do nothing;

    v_was_inserted := found;

    if v_was_inserted then
      v_inserted := v_inserted + 1;
      if not coalesce(v_debt_id = any(v_debt_ids), false) then
        v_debt_ids := array_append(v_debt_ids, v_debt_id);
      end if;
      insert into public.audit_logs (owner_id, entity_type, entity_id, action, after)
      values (p_owner_id, 'interest_entry', v_debt_id, 'post', v_entry);
    end if;
  end loop;

  foreach v_debt_id in array v_debt_ids
  loop
    perform public.recompute_debt_balance(v_debt_id, p_owner_id);
  end loop;

  return v_inserted;
end;
$$;
