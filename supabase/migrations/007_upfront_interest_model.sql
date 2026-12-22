alter table public.debts
  add column if not exists interest_model text not null default 'legacy',
  add column if not exists interest_rate_percent numeric(7,4),
  add column if not exists upfront_interest_amount numeric(12,2) not null default 0,
  add column if not exists next_due_date date;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'debts_interest_model_check') then
    alter table public.debts add constraint debts_interest_model_check check (interest_model in ('legacy','upfront_once'));
  end if;
end $$;

create index if not exists debts_next_due_date_idx on public.debts(next_due_date);

update public.debts
set next_due_date = due_date
where next_due_date is null and due_date is not null;

alter table public.payments
  add column if not exists submission_key text;

create unique index if not exists payments_owner_submission_key_idx
  on public.payments(owner_id, submission_key)
  where submission_key is not null;

create or replace function public.apply_payment_atomic(
  p_owner_id uuid,
  p_debt_id uuid,
  p_amount numeric,
  p_payment_date date,
  p_method text,
  p_reference_number text,
  p_notes text,
  p_allocation_mode text,
  p_allocations jsonb,
  p_submission_key text default null
)
returns uuid language plpgsql security definer as $$
declare
  v_payment_id uuid;
  v_alloc_item jsonb;
  v_sum numeric(12,2) := 0;
  v_balance numeric(12,2);
begin
  if p_amount <= 0 then raise exception 'Payment amount must be positive'; end if;

  if p_submission_key is not null and exists (
    select 1 from public.payments
    where owner_id = p_owner_id and submission_key = p_submission_key
  ) then
    raise exception 'Duplicate payment submission';
  end if;

  perform 1 from public.debts where id = p_debt_id and owner_id = p_owner_id for update;
  if not found then raise exception 'Debt not found'; end if;

  for v_alloc_item in select * from jsonb_array_elements(p_allocations)
  loop
    if ((v_alloc_item->>'amount')::numeric) < 0 then raise exception 'Allocation amount cannot be negative'; end if;
    v_sum := v_sum + ((v_alloc_item->>'amount')::numeric);
  end loop;
  if round(v_sum::numeric,2) <> round(p_amount::numeric,2) then
    raise exception 'Allocation total (%) does not match payment amount (%)', v_sum, p_amount;
  end if;

  insert into public.payments (debt_id, owner_id, amount, payment_date, method, reference_number, notes, allocation_mode, submission_key)
  values (p_debt_id, p_owner_id, p_amount, p_payment_date, p_method, nullif(p_reference_number,''), nullif(p_notes,''), p_allocation_mode, nullif(p_submission_key,''))
  returning id into v_payment_id;

  insert into public.payment_allocations (payment_id, debt_id, owner_id, allocation_type, target_id, amount)
  select v_payment_id, p_debt_id, p_owner_id,
    (alloc_item->>'allocation_type')::text,
    nullif(alloc_item->>'target_id','')::uuid,
    (alloc_item->>'amount')::numeric
  from jsonb_array_elements(p_allocations) as alloc_item
  where (alloc_item->>'amount')::numeric > 0;

  perform public.recompute_debt_balance(p_debt_id, p_owner_id);

  select current_balance into v_balance from public.debts where id = p_debt_id;
  return v_payment_id;
end;
$$;

revoke all on function public.apply_payment_atomic(uuid, uuid, numeric, date, text, text, text, text, jsonb, text) from public;
grant execute on function public.apply_payment_atomic(uuid, uuid, numeric, date, text, text, text, text, jsonb, text) to authenticated;
