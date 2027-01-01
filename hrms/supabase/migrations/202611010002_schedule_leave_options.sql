begin;
alter table public.schedule_assignments add column leave_code text
  check(leave_code in ('ANNUAL','STORE_ANNUAL'));
alter table public.schedule_assignments add constraint schedule_leave_requires_shift
  check(leave_code is null or (shift_id is not null and not is_day_off and not is_store_closed));

-- The shift retains the hours covered by leave. Only publishing creates an
-- approved request; draft edits never spend an employee's statutory balance.
create table public.schedule_leave_links(
 tenant_id uuid not null references public.tenants(id),
 schedule_assignment_id uuid primary key,
 work_request_id uuid not null,
 managed boolean not null,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default clock_timestamp(),
 foreign key(tenant_id,schedule_assignment_id) references public.schedule_assignments(tenant_id,id),
 foreign key(tenant_id,work_request_id) references public.work_requests(tenant_id,id)
);
alter table public.schedule_leave_links enable row level security;
revoke all on public.schedule_leave_links from public,anon,authenticated;

-- Extend the existing batch validation and audit instead of bypassing them.
do $migration$
declare v_sql text;v_anchor text;
begin
 select pg_get_functiondef('public.save_schedule_assignments(uuid,uuid,jsonb)'::regprocedure) into v_sql;
 v_anchor:='  v_count integer;';
 if position(v_anchor in v_sql)=0 then raise exception 'schedule leave save declaration missing';end if;
 v_sql:=replace(v_sql,v_anchor,v_anchor||' v_normalized jsonb:=''[]''::jsonb; v_leave_item record; v_leave_shift uuid;');
 v_anchor:='  if exists (';
 if position(v_anchor in v_sql)=0 then raise exception 'schedule leave save validation missing';end if;
 -- Insert once, immediately before the duplicate/date/tenant checks.
 v_sql:=overlay(v_sql placing $body$
  for v_leave_item in select * from jsonb_to_recordset(p_assignments)
    as x(employee_id uuid,work_date date,shift_id uuid,is_day_off boolean,is_store_closed boolean,leave_code text)
  loop
    v_leave_shift:=v_leave_item.shift_id;
    if v_leave_item.leave_code is not null then
      if v_leave_item.leave_code not in ('ANNUAL','STORE_ANNUAL') or coalesce(v_leave_item.is_day_off,false) or coalesce(v_leave_item.is_store_closed,false) then
        raise exception 'invalid schedule leave selection' using errcode='22023';end if;
      if v_leave_shift is null then
        select shift_id into v_leave_shift from public.schedule_assignments
        where tenant_id=p_tenant_id and schedule_version_id=p_schedule_version_id
          and employee_id=v_leave_item.employee_id and work_date=v_leave_item.work_date;
      end if;
      if v_leave_shift is null then
        select s.id into v_leave_shift from public.shifts s
        left join public.holiday_calendar_entries h on h.tenant_id=p_tenant_id and h.holiday_date=v_leave_item.work_date
        where s.tenant_id=p_tenant_id and s.status='active' and s.code=case
          when h.kind='company' or extract(isodow from v_leave_item.work_date)=1 then null
          when h.kind='makeup_workday' then public.weekday_shift_code_for_date(v_leave_item.work_date)
          when h.kind='national' or extract(isodow from v_leave_item.work_date) in(6,7) then 'HOLIDAY_CONTINUOUS'
          else public.weekday_shift_code_for_date(v_leave_item.work_date) end;
      end if;
      if v_leave_shift is null then raise exception 'schedule leave requires a working day' using errcode='23514';end if;
    end if;
    v_normalized:=v_normalized||jsonb_build_array(jsonb_build_object('employee_id',v_leave_item.employee_id,
      'work_date',v_leave_item.work_date,'shift_id',v_leave_shift,'is_day_off',v_leave_item.is_day_off,
      'is_store_closed',v_leave_item.is_store_closed,'leave_code',v_leave_item.leave_code));
  end loop;
  p_assignments:=v_normalized;
$body$ from position(v_anchor in v_sql) for 0);
 v_anchor:='coalesce(is_store_closed, false) as is_store_closed';
 if position(v_anchor in v_sql)=0 then raise exception 'schedule leave save record missing';end if;
 v_sql:=replace(v_sql,v_anchor,v_anchor||', leave_code');
 v_sql:=replace(v_sql,'is_day_off boolean, is_store_closed boolean)','is_day_off boolean, is_store_closed boolean, leave_code text)');
 v_sql:=replace(v_sql,'shift_id, is_day_off, is_store_closed, created_by','shift_id, is_day_off, is_store_closed, leave_code, created_by');
 v_sql:=replace(v_sql,'v_item.is_day_off, v_item.is_store_closed, (select auth.uid())','v_item.is_day_off, v_item.is_store_closed, v_item.leave_code, (select auth.uid())');
 v_sql:=replace(v_sql,'is_store_closed = excluded.is_store_closed, updated_at = now()','is_store_closed = excluded.is_store_closed, leave_code = excluded.leave_code, updated_at = now()');
 execute v_sql;
 select pg_get_functiondef('public.create_schedule_draft(uuid,date,date)'::regprocedure) into v_sql;
 v_anchor:='shift_id, is_day_off, is_store_closed, notes,';
 if position(v_anchor in v_sql)=0 then raise exception 'schedule leave draft copy missing';end if;
 execute replace(v_sql,v_anchor,'shift_id, is_day_off, is_store_closed, leave_code, notes,');
end $migration$;

alter function public.publish_schedule(uuid,uuid) rename to publish_schedule_without_leave;
revoke all on function public.publish_schedule_without_leave(uuid,uuid) from public,anon,authenticated;
create function public.publish_schedule(p_tenant_id uuid,p_schedule_version_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
 v_schedule public.schedule_versions%rowtype;v_cells jsonb;v_cell record;v_old public.work_requests%rowtype;
 v_old_active boolean;v_request uuid;v_type uuid;v_minutes integer;v_timezone text;v_rule integer;
 v_managed boolean;v_usage record;v_date date;v_period record;v_sync_needed boolean:=false;
begin
 if not public.current_user_has_permission(p_tenant_id,'schedule.manage') then raise exception 'schedule.manage permission required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':attendance-calculation',0));
 select * into v_schedule from public.schedule_versions where tenant_id=p_tenant_id and id=p_schedule_version_id for update;
 if not found then raise exception 'schedule version not found' using errcode='P0002';end if;
 if v_schedule.status<>'draft' then raise exception 'only draft schedules can be published' using errcode='55000';end if;
 with latest as(
  select distinct on(sa.employee_id,sa.work_date) sa.* from public.schedule_assignments sa
  join public.schedule_versions sv on sv.tenant_id=sa.tenant_id and sv.id=sa.schedule_version_id and sv.status='published'
  where sa.tenant_id=p_tenant_id and sa.work_date between v_schedule.period_start and v_schedule.period_end
  order by sa.employee_id,sa.work_date,sv.published_at desc,sv.version desc,sv.id desc
 ), prior as(select sa.*,l.work_request_id,l.managed from latest sa left join public.schedule_leave_links l on l.schedule_assignment_id=sa.id),
 desired as(select * from public.schedule_assignments where tenant_id=p_tenant_id and schedule_version_id=p_schedule_version_id)
 select coalesce(jsonb_agg(jsonb_build_object('employee_id',coalesce(n.employee_id,o.employee_id),'work_date',coalesce(n.work_date,o.work_date),
   'assignment_id',n.id,'leave_code',n.leave_code,'old_request_id',o.work_request_id,'old_managed',o.managed) order by coalesce(n.employee_id,o.employee_id),coalesce(n.work_date,o.work_date)),'[]'::jsonb)
 into v_cells from desired n full join prior o on o.employee_id=n.employee_id and o.work_date=n.work_date
 where n.leave_code is not null or o.work_request_id is not null;
 if jsonb_array_length(v_cells)>0 then
  if not(public.current_user_has_permission(p_tenant_id,'request.manage') and public.current_user_has_permission(p_tenant_id,'attendance.manage')) then
    raise exception 'schedule leave requires request and attendance permissions' using errcode='42501';end if;
  perform 1 from public.payroll_periods where tenant_id=p_tenant_id and period_start<=v_schedule.period_end and period_end>=v_schedule.period_start order by id for update;
  if exists(select 1 from public.payroll_periods where tenant_id=p_tenant_id and status<>'draft' and period_start<=v_schedule.period_end and period_end>=v_schedule.period_start) then
    raise exception 'schedule leave cannot change in reviewed or locked payroll' using errcode='23514';end if;
 end if;
 -- All following validation and request/balance changes roll back with publish.
 perform public.publish_schedule_without_leave(p_tenant_id,p_schedule_version_id);
 select timezone into v_timezone from public.tenants where id=p_tenant_id;
 for v_cell in select * from jsonb_to_recordset(v_cells) as x(employee_id uuid,work_date date,assignment_id uuid,leave_code text,old_request_id uuid,old_managed boolean) loop
  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':'||v_cell.employee_id::text||':work-request',0));
  v_old:=null;v_old_active:=false;v_request:=null;v_managed:=true;
  if v_cell.old_request_id is not null then
   select wr.* into v_old from public.work_requests wr where wr.tenant_id=p_tenant_id and wr.id=v_cell.old_request_id and wr.employee_id=v_cell.employee_id for update;
   v_old_active:=v_old.id is not null and not exists(select 1 from public.work_request_withdrawals where work_request_id=v_old.id);
   if v_old_active and v_cell.leave_code is distinct from (select code from public.leave_types where id=v_old.leave_type_id) then
    if not v_cell.old_managed then raise exception 'schedule conflicts with existing leave request' using errcode='23514';end if;
    perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':annual-leave:'||v_cell.employee_id::text,0));
    insert into public.work_request_withdrawals(tenant_id,work_request_id,withdrawn_by) values(p_tenant_id,v_old.id,auth.uid());
    for v_usage in select grant_id,used_minutes from public.annual_leave_usages where tenant_id=p_tenant_id and work_request_id=v_old.id loop
     insert into public.annual_leave_adjustments(tenant_id,employee_id,grant_id,adjustment_minutes,reason,created_by)
     values(p_tenant_id,v_cell.employee_id,v_usage.grant_id,v_usage.used_minutes,'班表新版取消特休返還，原申請 '||v_old.id::text,auth.uid());
    end loop;
    insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,after_data)
    values(p_tenant_id,auth.uid(),'schedule.leave_withdrawn','work_request',v_old.id::text,jsonb_build_object('schedule_version_id',p_schedule_version_id,'work_date',v_cell.work_date));
    v_old_active:=false;v_sync_needed:=true;
   end if;
  end if;
  if v_cell.leave_code is null then continue;end if;
  if exists(select 1 from public.active_punch_records where tenant_id=p_tenant_id and employee_id=v_cell.employee_id and work_date=v_cell.work_date)
    or exists(select 1 from public.punch_correction_requests cr where cr.tenant_id=p_tenant_id and cr.employee_id=v_cell.employee_id and cr.work_date=v_cell.work_date
      and not exists(select 1 from public.punch_correction_decisions cd where cd.correction_request_id=cr.id and cd.decision='rejected')) then
    raise exception 'schedule leave conflicts with attendance evidence' using errcode='23514';end if;
  if v_old_active then v_request:=v_old.id;v_managed:=v_cell.old_managed;
  else
   -- Reuse only an exact full-day approval of the selected kind. Other active
   -- requests remain owned by the request centre and require explicit handling.
   select wr.id into v_request from public.work_requests wr join public.leave_types lt on lt.id=wr.leave_type_id and lt.code=v_cell.leave_code
   join public.work_request_decisions wd on wd.work_request_id=wr.id and wd.decision='approved'
   where wr.tenant_id=p_tenant_id and wr.employee_id=v_cell.employee_id and wr.request_type='leave'
    and wr.starts_at=v_cell.work_date::timestamp at time zone v_timezone and wr.ends_at=(v_cell.work_date+1)::timestamp at time zone v_timezone
    and not exists(select 1 from public.work_request_withdrawals w where w.work_request_id=wr.id);
   if v_request is not null then v_managed:=false;
   else
    if exists(select 1 from public.work_requests wr where wr.tenant_id=p_tenant_id and wr.employee_id=v_cell.employee_id
      and wr.starts_at<(v_cell.work_date+1)::timestamp at time zone v_timezone and wr.ends_at>v_cell.work_date::timestamp at time zone v_timezone
      and not exists(select 1 from public.work_request_withdrawals w where w.work_request_id=wr.id)
      and not exists(select 1 from public.work_request_decisions wd where wd.work_request_id=wr.id and wd.decision='rejected')) then
      raise exception 'schedule conflicts with existing leave request' using errcode='23514';end if;
    if v_cell.leave_code='STORE_ANNUAL' then
     insert into public.leave_types(tenant_id,code,name,description) values(p_tenant_id,'STORE_ANNUAL','店內年假','公司給予的有薪假，不扣法定特休。') on conflict(tenant_id,code) do nothing;
    end if;
    select id into v_type from public.leave_types where tenant_id=p_tenant_id and code=v_cell.leave_code and is_active;
    if v_type is null then raise exception 'active annual leave type required' using errcode='P0002';end if;
    select standard_day_minutes into v_minutes from public.annual_leave_policy_versions where tenant_id=p_tenant_id and effective_from<=v_cell.work_date order by effective_from desc,created_at desc,id desc limit 1;
    if v_minutes is null and v_cell.leave_code='ANNUAL' then raise exception 'annual leave policy required' using errcode='23514';end if;
    v_minutes:=coalesce(v_minutes,480);
    select paid_ratio_ppm into v_rule from public.leave_pay_rule_versions where tenant_id=p_tenant_id and leave_type_id=v_type and effective_from<=v_cell.work_date order by effective_from desc,created_at desc,id desc limit 1;
    if v_rule is null then
     insert into public.leave_pay_rule_versions(tenant_id,leave_type_id,effective_from,paid_ratio_ppm,note,created_by)
     values(p_tenant_id,v_type,v_cell.work_date,1000000,'班表安排整日有薪假，工資照給',auth.uid());
    elsif v_rule<>1000000 then raise exception 'schedule leave must be fully paid' using errcode='23514';end if;
    insert into public.work_requests(tenant_id,employee_id,request_type,leave_type_id,starts_at,ends_at,timezone,requested_minutes,reason,idempotency_key,requested_by)
    values(p_tenant_id,v_cell.employee_id,'leave',v_type,v_cell.work_date::timestamp at time zone v_timezone,(v_cell.work_date+1)::timestamp at time zone v_timezone,
     v_timezone,v_minutes,'主管發布週班表安排整日'||case when v_cell.leave_code='ANNUAL' then '特休' else '店內年假' end,v_cell.assignment_id,auth.uid()) returning id into v_request;
    perform public.decide_work_request(p_tenant_id,v_request,'approved','主管確認班表假別並發布，依選定假別給薪及扣抵額度');
   end if;
  end if;
  insert into public.schedule_leave_links(tenant_id,schedule_assignment_id,work_request_id,managed,created_by)
   values(p_tenant_id,v_cell.assignment_id,v_request,v_managed,auth.uid());
  v_sync_needed:=true;
 end loop;
 if v_sync_needed then
  for v_date in select distinct work_date from jsonb_to_recordset(v_cells) as x(work_date date) order by work_date loop
   perform public.calculate_attendance(p_tenant_id,v_date,v_date);
  end loop;
  if public.current_user_has_permission(p_tenant_id,'payroll.manage') then
   for v_period in select id from public.payroll_periods where tenant_id=p_tenant_id and status='draft' and calculated_at is not null
     and period_start<=v_schedule.period_end and period_end>=v_schedule.period_start order by id for update loop
    perform public.calculate_payroll_draft(p_tenant_id,v_period.id);
   end loop;
  end if;
 end if;
end $$;
revoke all on function public.publish_schedule(uuid,uuid) from public;
grant execute on function public.publish_schedule(uuid,uuid) to authenticated;
commit;
