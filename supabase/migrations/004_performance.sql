create index if not exists payments_owner_date_idx on public.payments(owner_id, payment_date desc, created_at desc);
create index if not exists interest_entries_owner_period_idx on public.interest_entries(owner_id, period_end desc);
create index if not exists debt_charges_owner_date_idx on public.debt_charges(owner_id, charge_date desc);
create index if not exists payment_allocations_owner_debt_idx on public.payment_allocations(owner_id, debt_id);
create index if not exists savings_goals_owner_idx on public.savings_goals(owner_id);
create index if not exists budgets_owner_month_idx on public.budgets(owner_id, month);
create index if not exists debts_owner_created_idx on public.debts(owner_id, created_at desc);

create or replace function public.get_dashboard_summary(p_owner_id uuid, p_today date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
  v_month_start date := date_trunc('month', p_today)::date;
  v_month_end date := (date_trunc('month', p_today) + interval '1 month - 1 day')::date;
  v_window_start date := (date_trunc('month', p_today) - interval '5 months')::date;
begin
  if auth.uid() is null or auth.uid() <> p_owner_id then
    raise exception 'Unauthorized';
  end if;

  select jsonb_build_object(
    'totals', jsonb_build_object(
      'totalOutstanding', (select coalesce(sum(current_balance), 0) from debts where owner_id = p_owner_id and status <> 'archived'),
      'totalOriginal', (select coalesce(sum(principal_original), 0) from debts where owner_id = p_owner_id and status <> 'archived'),
      'totalPayments', (select coalesce(sum(amount), 0) from payments where owner_id = p_owner_id and voided_at is null),
      'totalInterest', (select coalesce(sum(amount), 0) from interest_entries where owner_id = p_owner_id and not is_void),
      'totalCharges', (select coalesce(sum(amount), 0) from debt_charges where owner_id = p_owner_id and not is_void),
      'monthIncome', (select coalesce(sum(amount), 0) from incomes where owner_id = p_owner_id and received_date between v_month_start and p_today),
      'monthExpenses', (select coalesce(sum(amount), 0) from expenses where owner_id = p_owner_id and expense_date between v_month_start and p_today),
      'monthDebtPayments', (select coalesce(sum(amount), 0) from payments where owner_id = p_owner_id and voided_at is null and payment_date between v_month_start and p_today),
      'totalSavings', (select coalesce(sum(current_amount), 0) from savings_goals where owner_id = p_owner_id),
      'dueThisMonthCount', (
        select count(*)
        from payment_schedules s
        join debts d on d.id = s.debt_id
        where s.owner_id = p_owner_id
          and s.is_active
          and d.owner_id = p_owner_id
          and d.status not in ('archived', 'fully_paid')
          and d.current_balance > 0
          and s.next_due_date between v_month_start and v_month_end
      ),
      'upcomingCount', (
        select count(*)
        from payment_schedules s
        join debts d on d.id = s.debt_id
        where s.owner_id = p_owner_id
          and s.is_active
          and d.owner_id = p_owner_id
          and d.status not in ('archived', 'fully_paid')
          and d.current_balance > 0
          and s.next_due_date >= p_today
      ),
      'overdueCount', (
        select count(*)
        from payment_schedules s
        join debts d on d.id = s.debt_id
        where s.owner_id = p_owner_id
          and s.is_active
          and d.owner_id = p_owner_id
          and d.status not in ('archived', 'fully_paid')
          and d.current_balance > 0
          and s.next_due_date < p_today
      )
    ),
    'upcoming', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id,
        'creditor', x.creditor_name,
        'debt', x.debt_name,
        'amountDue', x.amount_due,
        'balance', x.current_balance,
        'dueDate', x.next_due_date,
        'daysRemaining', x.days_remaining,
        'status', x.status
      ) order by x.next_due_date)
      from (
        select s.id, d.creditor_name, d.name as debt_name, s.amount_due, d.current_balance, s.next_due_date,
          (s.next_due_date - p_today) as days_remaining,
          case when s.next_due_date < p_today then 'Overdue' when s.next_due_date = p_today then 'Due today' else 'Upcoming' end as status
        from payment_schedules s
        join debts d on d.id = s.debt_id
        where s.owner_id = p_owner_id
          and s.is_active
          and d.owner_id = p_owner_id
          and d.status not in ('archived', 'fully_paid')
          and d.current_balance > 0
          and s.next_due_date >= p_today
        order by s.next_due_date
        limit 10
      ) x
    ), '[]'::jsonb),
    'recentPayments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id,
        'date', x.payment_date,
        'description', x.debt_name,
        'category', x.creditor_name,
        'amount', x.amount,
        'method', x.method,
        'type', case when x.voided_at is null then 'Payment' else 'Voided payment' end
      ) order by x.payment_date desc, x.created_at desc)
      from (
        select p.id, p.payment_date, p.amount, p.method, p.voided_at, p.created_at,
          coalesce(d.name, 'Debt payment') as debt_name,
          coalesce(d.creditor_name, 'Debt') as creditor_name
        from payments p
        left join debts d on d.id = p.debt_id
        where p.owner_id = p_owner_id
        order by p.payment_date desc, p.created_at desc
        limit 8
      ) x
    ), '[]'::jsonb),
    'debts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id,
        'name', x.name,
        'creditor', x.creditor_name,
        'balance', x.current_balance,
        'status', x.status,
        'dueDate', x.due_date
      ) order by x.created_at desc)
      from (
        select id, name, creditor_name, current_balance, status, due_date, created_at
        from debts
        where owner_id = p_owner_id and status <> 'archived'
        order by created_at desc
        limit 10
      ) x
    ), '[]'::jsonb),
    'cashflow', coalesce((
      with months as (
        select generate_series(v_window_start, v_month_start, interval '1 month')::date as month_start
      ),
      income as (
        select date_trunc('month', received_date)::date as month_start, sum(amount) as total
        from incomes
        where owner_id = p_owner_id and received_date >= v_window_start and received_date <= p_today
        group by 1
      ),
      expense as (
        select date_trunc('month', expense_date)::date as month_start, sum(amount) as total
        from expenses
        where owner_id = p_owner_id and expense_date >= v_window_start and expense_date <= p_today
        group by 1
      ),
      debt_payment as (
        select date_trunc('month', payment_date)::date as month_start, sum(amount) as total
        from payments
        where owner_id = p_owner_id and voided_at is null and payment_date >= v_window_start and payment_date <= p_today
        group by 1
      )
      select jsonb_agg(jsonb_build_object(
        'month', to_char(m.month_start, 'Mon YYYY'),
        'income', coalesce(i.total, 0),
        'expenses', coalesce(e.total, 0),
        'debtPayments', coalesce(dp.total, 0)
      ) order by m.month_start)
      from months m
      left join income i on i.month_start = m.month_start
      left join expense e on e.month_start = m.month_start
      left join debt_payment dp on dp.month_start = m.month_start
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_dashboard_summary(uuid, date) from public;
grant execute on function public.get_dashboard_summary(uuid, date) to authenticated;
