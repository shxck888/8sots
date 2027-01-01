begin;

alter table public.employees add column payroll_included boolean not null default true,
  add column payroll_exclusion_reason text check(payroll_exclusion_reason is null or char_length(payroll_exclusion_reason) between 5 and 200);
alter table public.payroll_entries add column payroll_excluded boolean not null default false;

create function public.set_employee_payroll_participation(p_tenant_id uuid,p_employee_id uuid,p_included boolean,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare v_employee public.employees%rowtype; v_changed integer;
begin
  if not public.current_user_has_permission(p_tenant_id,'payroll.manage') then raise exception 'payroll.manage permission required' using errcode='42501'; end if;
  if p_included is null or p_reason is null or char_length(trim(p_reason)) not between 5 and 200 then
    raise exception 'payroll participation reason required' using errcode='22023'; end if;
  select * into v_employee from public.employees where tenant_id=p_tenant_id and id=p_employee_id for update;
  if v_employee.id is null then raise exception 'employee not found' using errcode='P0002'; end if;
  perform pp.id from public.payroll_periods pp join public.payroll_entries pe on pe.tenant_id=pp.tenant_id and pe.payroll_period_id=pp.id
    where pp.tenant_id=p_tenant_id and pe.employee_id=p_employee_id and pp.status<>'locked' order by pp.id for update of pp;
  if exists(select 1 from public.payroll_entries pe join public.payroll_periods pp on pp.id=pe.payroll_period_id
    where pe.tenant_id=p_tenant_id and pe.employee_id=p_employee_id and pp.status='reviewed') then
    raise exception 'reviewed payroll exists; return to draft before participation changes' using errcode='55000'; end if;
  if not p_included and exists(select 1 from public.payroll_entries pe join public.payroll_periods pp on pp.id=pe.payroll_period_id
    where pe.tenant_id=p_tenant_id and pe.employee_id=p_employee_id and pp.status='draft' and
      (pe.gross_cents<>0 or pe.deduction_cents<>0 or exists(select 1 from public.payroll_items pi where pi.payroll_entry_id=pe.id and pi.source='manual'))) then
    raise exception 'nonzero or manual draft payroll requires explicit reconciliation before exclusion' using errcode='23514'; end if;
  update public.employees set payroll_included=p_included,payroll_exclusion_reason=case when p_included then null else trim(p_reason) end
    where tenant_id=p_tenant_id and id=p_employee_id;
  update public.payroll_entries pe set payroll_excluded=not p_included from public.payroll_periods pp
    where pe.tenant_id=p_tenant_id and pe.employee_id=p_employee_id and pp.id=pe.payroll_period_id and pp.status='draft';
  get diagnostics v_changed=row_count;
  insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,before_data,after_data)
  values(p_tenant_id,auth.uid(),'payroll.participation_changed','employee',p_employee_id::text,
    jsonb_build_object('payroll_included',v_employee.payroll_included),jsonb_build_object('payroll_included',p_included,'reason',trim(p_reason),'draft_entries_updated',v_changed));
end $$;

-- The original snapshots remain stored. Only zero-value drafts can be excluded;
-- locked payroll and immutable receipt copies are never rewritten.
do $migration$
declare v_sql text; v_anchor text;
begin
  select pg_get_functiondef('public.calculate_payroll_draft(uuid,uuid)'::regprocedure) into v_sql;
  v_anchor:='  for v_employee in';
  if position(v_anchor in v_sql)=0 then raise exception 'payroll employee loop anchor missing'; end if;
  v_sql:=replace(v_sql,v_anchor,$body$
  if exists(select 1 from public.payroll_entries pe join public.employees e on e.id=pe.employee_id and e.tenant_id=pe.tenant_id
    where pe.tenant_id=p_tenant_id and pe.payroll_period_id=p_period_id and not e.payroll_included
      and (pe.gross_cents<>0 or pe.deduction_cents<>0 or exists(select 1 from public.payroll_items pi where pi.payroll_entry_id=pe.id and pi.source='manual'))) then
    raise exception 'nonzero or manual draft payroll requires explicit reconciliation before exclusion' using errcode='23514'; end if;
  update public.payroll_entries pe set payroll_excluded=not e.payroll_included from public.employees e
    where pe.tenant_id=p_tenant_id and pe.payroll_period_id=p_period_id and e.tenant_id=pe.tenant_id and e.id=pe.employee_id;
  for v_employee in$body$);
  v_anchor:='where e.tenant_id = p_tenant_id and e.hire_date <= v_period.period_end';
  if position(v_anchor in v_sql)=0 then raise exception 'payroll participation employee filter missing'; end if;
  v_sql:=replace(v_sql,v_anchor,v_anchor||' and e.payroll_included');
  v_anchor:='select count(*) into v_count from public.payroll_entries where payroll_period_id = p_period_id';
  if position(v_anchor in v_sql)=0 then raise exception 'payroll employee count anchor missing'; end if;
  execute replace(v_sql,v_anchor,v_anchor||' and not payroll_excluded');

  select pg_get_functiondef('public.set_payroll_period_status(uuid,uuid,public.payroll_period_status)'::regprocedure) into v_sql;
  if position('where payroll_period_id=p_period_id' in v_sql)=0 then raise exception 'payroll review participation filter missing'; end if;
  v_sql:=replace(v_sql,'where payroll_period_id=p_period_id','where payroll_period_id=p_period_id and not payroll_excluded');
  v_sql:=replace(v_sql,'where pe.tenant_id=p_tenant_id and pe.payroll_period_id=p_period_id','where pe.tenant_id=p_tenant_id and pe.payroll_period_id=p_period_id and not pe.payroll_excluded');
  v_sql:=replace(v_sql,'where pe.payroll_period_id=p_period_id','where pe.payroll_period_id=p_period_id and not pe.payroll_excluded');
  execute v_sql;

  select pg_get_functiondef('public.payroll_receipt_snapshot(uuid,uuid)'::regprocedure) into v_sql;
  execute replace(v_sql,'where pe.tenant_id=p_tenant_id and pe.id=p_entry_id','where pe.tenant_id=p_tenant_id and pe.id=p_entry_id and not pe.payroll_excluded');
  select pg_get_functiondef('public.get_payroll_signing_entry(uuid,uuid)'::regprocedure) into v_sql;
  execute replace(v_sql,'where pe.tenant_id=p_tenant_id and pe.id=p_entry_id','where pe.tenant_id=p_tenant_id and pe.id=p_entry_id and not pe.payroll_excluded');
  select pg_get_functiondef('public.sign_payroll_receipt(uuid,uuid,text,jsonb,boolean,uuid)'::regprocedure) into v_sql;
  v_sql:=replace(v_sql,'where pe.tenant_id=p_tenant_id and pe.id=p_entry_id','where pe.tenant_id=p_tenant_id and pe.id=p_entry_id and not pe.payroll_excluded');
  execute replace(v_sql,'pe.payroll_period_id=v_period.id','pe.payroll_period_id=v_period.id and not pe.payroll_excluded');
  select pg_get_functiondef('public.can_read_locked_payroll(uuid,uuid,uuid)'::regprocedure) into v_sql;
  execute replace(v_sql,'and pe.payroll_period_id=pp.id','and pe.payroll_period_id=pp.id and not pe.payroll_excluded');

  -- Every adjustment RPC passes through the existing shared mutation guard.
  select pg_get_functiondef('public.guard_payroll_history()'::regprocedure) into v_sql;
  v_anchor:='    perform 1 from public.payroll_periods where id=v_period';
  if position(v_anchor in v_sql)=0 then raise exception 'payroll excluded adjustment guard anchor missing'; end if;
  execute replace(v_sql,v_anchor,$body$
    if tg_table_name='payroll_items' then
      if exists(select 1 from public.payroll_entries pe where pe.id=case when tg_op='INSERT' then new.payroll_entry_id else old.payroll_entry_id end
        and pe.payroll_excluded) then raise exception 'excluded payroll cannot be adjusted' using errcode='55000'; end if;
    end if;
    perform 1 from public.payroll_periods where id=v_period$body$);
end $migration$;

revoke all on function public.set_employee_payroll_participation(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.set_employee_payroll_participation(uuid,uuid,boolean,text) to authenticated;
commit;
