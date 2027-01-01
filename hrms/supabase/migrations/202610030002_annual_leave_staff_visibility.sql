begin;

-- Personnel with employee.manage may inspect annual leave without receiving
-- permission to approve or change requests.
create policy annual_leave_grants_personnel_read on public.annual_leave_grants
  for select to authenticated using (public.current_user_has_permission(tenant_id, 'employee.manage'));
create policy annual_leave_usages_personnel_read on public.annual_leave_usages
  for select to authenticated using (public.current_user_has_permission(tenant_id, 'employee.manage'));
create policy annual_leave_adjustments_personnel_read on public.annual_leave_adjustments
  for select to authenticated using (public.current_user_has_permission(tenant_id, 'employee.manage'));
create policy annual_leave_requests_personnel_read on public.work_requests
  for select to authenticated using (
    public.current_user_has_permission(tenant_id, 'employee.manage')
    and exists (
      select 1 from public.leave_types lt
      where lt.tenant_id = work_requests.tenant_id
        and lt.id = work_requests.leave_type_id and lt.code = 'ANNUAL'
    )
  );

do $migration$
declare v_sql text;
begin
  select pg_get_functiondef('public.get_annual_leave_balance(uuid,uuid,date)'::regprocedure) into v_sql;
  if position('not v_self and not public.current_user_has_permission(p_tenant_id,''request.manage'')' in v_sql) = 0 then
    raise exception 'annual leave balance authorization anchor missing';
  end if;
  execute replace(v_sql,
    'not v_self and not public.current_user_has_permission(p_tenant_id,''request.manage'')',
    'not v_self and not public.current_user_has_permission(p_tenant_id,''request.manage'') and not public.current_user_has_permission(p_tenant_id,''employee.manage'')');
end;
$migration$;

commit;
