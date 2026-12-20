-- 006_default_repayment_schedule.sql
-- Add configurable default repayment schedule settings and estimated schedule marker.

alter table public.app_settings
  add column if not exists default_schedule_type text,
  add column if not exists default_schedule_day_of_month int;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'app_settings_default_schedule_type_check'
  ) then
    alter table public.app_settings
      add constraint app_settings_default_schedule_type_check
      check (default_schedule_type is null or default_schedule_type in ('none','one_time','weekly','biweekly','monthly'));
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'app_settings_default_schedule_day_of_month_check'
  ) then
    alter table public.app_settings
      add constraint app_settings_default_schedule_day_of_month_check
      check (default_schedule_day_of_month is null or default_schedule_day_of_month between 1 and 31);
  end if;
end $$;

update public.app_settings
set default_schedule_type = coalesce(default_schedule_type, 'none')
where default_schedule_type is null;

alter table public.payment_schedules
  add column if not exists is_estimated boolean not null default false;
