begin
;
-- A correction on the same effective date is a new immutable row. Old IDs and
-- source snapshots remain valid, including references held by locked payroll.
do $$
declare
  v_table text;
  v_constraint record;
begin
  foreach v_table in array array['employee_compensation_versions', 'employee_statutory_profile_versions'] loop
    for v_constraint in
      select c.conname from pg_catalog.pg_constraint c
      where c.conrelid = pg_catalog.to_regclass('public.' || v_table)
        and c.contype = 'u'
        and pg_catalog.pg_get_constraintdef(c.oid) = 'UNIQUE (tenant_id, employee_id, effective_from)'
    loop
      execute format('alter table public.%I drop constraint %I', v_table, v_constraint.conname);
    end loop;
  end loop;
end $$
;
create unique index employee_compensation_revision_order_key
  on public.employee_compensation_versions(tenant_id, employee_id, effective_from, created_at)
;
create unique index employee_statutory_revision_order_key
  on public.employee_statutory_profile_versions(tenant_id, employee_id, effective_from, created_at)
;
create function public.stamp_employee_payroll_revision()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_previous timestamptz;
begin
  -- Serialize competing corrections and ensure strict revision ordering even
  -- when several saves occur in one transaction or one SQL statement.
  perform 1 from public.employees
    where tenant_id = new.tenant_id and id = new.employee_id for update;
  if not found then raise exception 'employee not found' using errcode = 'P0002'; end if;

  if tg_table_name = 'employee_compensation_versions' then
    select max(created_at) into v_previous from public.employee_compensation_versions
      where tenant_id = new.tenant_id and employee_id = new.employee_id and effective_from = new.effective_from;
  elsif tg_table_name = 'employee_statutory_profile_versions' then
    select max(created_at) into v_previous from public.employee_statutory_profile_versions
      where tenant_id = new.tenant_id and employee_id = new.employee_id and effective_from = new.effective_from;
  else
    raise exception 'unsupported payroll revision table' using errcode = '22023';
  end if;
  new.created_at := greatest(clock_timestamp(), coalesce(v_previous + interval '1 microsecond', '-infinity'::timestamptz));
  return new;
end $$
;
create trigger compensation_revision_timestamp before insert on public.employee_compensation_versions
  for each row execute function public.stamp_employee_payroll_revision()
;
create trigger statutory_profile_revision_timestamp before insert on public.employee_statutory_profile_versions
  for each row execute function public.stamp_employee_payroll_revision()
;
revoke all on function public.stamp_employee_payroll_revision() from public, anon, authenticated
;
-- Existing save RPCs still check payroll.manage and append audit records.
-- Existing UPDATE/DELETE guards, RLS, and locked-payroll guards stay in force.
commit;
