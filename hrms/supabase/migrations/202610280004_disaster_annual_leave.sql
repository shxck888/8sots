begin;
alter table public.natural_disaster_employee_versions drop constraint natural_disaster_employee_versions_status_check;
alter table public.natural_disaster_employee_versions add constraint natural_disaster_employee_versions_status_check
  check(status in ('unchanged','stopped_unpaid','worked','scheduled_off','annual_leave'));
alter table public.natural_disaster_employee_versions add column work_request_id uuid;
alter table public.natural_disaster_employee_versions add foreign key(tenant_id,work_request_id) references public.work_requests(tenant_id,id);
alter table public.natural_disaster_employee_versions add check((status='annual_leave')=(work_request_id is not null));

-- Full-day leave uses the existing standard-day policy and allocation trigger.
create function public.natural_disaster_annual_context(p_tenant_id uuid,p_employee_id uuid,p_work_date date) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare v_request uuid;v_balance jsonb;v_used integer:=0;v_allowed boolean;
begin
  v_allowed:=public.current_user_has_permission(p_tenant_id,'request.manage');
  select r.work_request_id into v_request from public.natural_disaster_day_versions d
  join public.natural_disaster_employee_versions r on r.day_version_id=d.id and r.employee_id=p_employee_id
  where d.tenant_id=p_tenant_id and d.work_date=p_work_date order by d.created_at desc,d.id desc limit 1;
  if v_request is not null and not exists(select 1 from public.work_request_withdrawals where work_request_id=v_request) then
    select requested_minutes into v_used from public.work_requests where id=v_request;
  else v_request:=null;end if;
  if v_allowed then v_balance:=public.get_annual_leave_balance(p_tenant_id,p_employee_id,p_work_date);end if;
  return jsonb_build_object('canManageAnnualLeave',v_allowed,'annualLeaveConfigured',coalesce((v_balance->>'configured')::boolean,false),
    'annualLeaveAvailableMinutes',coalesce((v_balance->>'available_minutes')::integer,0),
    'annualLeaveDayMinutes',coalesce((v_balance->>'standard_day_minutes')::integer,480),
    'annualLeaveUsedMinutes',v_used,'annualLeaveManaged',v_request is not null,'requestId',v_request);
end $$;
revoke all on function public.natural_disaster_annual_context(uuid,uuid,date) from public,anon,authenticated;
create or replace function public.get_natural_disaster_day(p_tenant_id uuid,p_work_date date) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare v_day public.natural_disaster_day_versions%rowtype;v_rows jsonb;
begin
  if not(public.current_user_has_permission(p_tenant_id,'attendance.manage') and public.current_user_has_permission(p_tenant_id,'payroll.manage')) then
    raise exception 'attendance and payroll permissions required' using errcode='42501';end if;
  select * into v_day from public.natural_disaster_day_versions where tenant_id=p_tenant_id and work_date=p_work_date order by created_at desc,id desc limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('employeeId',e.id,'employeeNo',e.employee_no,'name',e.full_name,
    'status',coalesce(r.status,'unchanged'),'monthlySalaryCents',b.monthly_salary_cents,'payBasis',b.pay_basis,'scheduledMinutes',b.scheduled_minutes,
    'expectedToWork',b.expected_to_work,'hasAttendance',b.has_attendance,'hasLeave',exists(select 1 from public.work_requests wr join public.work_request_decisions wd on wd.work_request_id=wr.id and wd.decision='approved' where wr.tenant_id=p_tenant_id and wr.employee_id=e.id and wr.request_type='leave' and wr.starts_at<((p_work_date+1)::timestamp at time zone wr.timezone) and wr.ends_at>(p_work_date::timestamp at time zone wr.timezone) and wr.id is distinct from (a.context->>'requestId')::uuid and not exists(select 1 from public.work_request_withdrawals ww where ww.work_request_id=wr.id)),'nationalHoliday',b.national_holiday,
    'canManageAnnualLeave',(a.context->>'canManageAnnualLeave')::boolean,'annualLeaveConfigured',(a.context->>'annualLeaveConfigured')::boolean,'annualLeaveAvailableMinutes',(a.context->>'annualLeaveAvailableMinutes')::integer,'annualLeaveDayMinutes',(a.context->>'annualLeaveDayMinutes')::integer,'annualLeaveUsedMinutes',(a.context->>'annualLeaveUsedMinutes')::integer,'annualLeaveManaged',(a.context->>'annualLeaveManaged')::boolean,'dailyAmountCents',case when b.pay_basis='monthly' then round(b.monthly_salary_cents::numeric/30)::bigint else 0 end) order by e.employee_no),'[]') into v_rows
  from public.employees e cross join lateral public.natural_disaster_day_basis(p_tenant_id,e.id,p_work_date) b
  cross join lateral(select public.natural_disaster_annual_context(p_tenant_id,e.id,p_work_date) context) a
  left join public.natural_disaster_employee_versions r on r.day_version_id=v_day.id and r.employee_id=e.id
  where e.tenant_id=p_tenant_id and e.hire_date<=p_work_date
    and (r.id is not null or not exists(select 1 from public.employment_records er where er.tenant_id=p_tenant_id and er.employee_id=e.id
      and er.effective_from<=p_work_date and er.termination_date<p_work_date));
  return jsonb_build_object('day',case when v_day.id is null then null else to_jsonb(v_day) end,'employees',v_rows);
end;
$$;
revoke all on function public.get_natural_disaster_day(uuid,date) from public,anon,authenticated;
grant execute on function public.get_natural_disaster_day(uuid,date) to authenticated;

create or replace function public.natural_disaster_payroll_effects(p_tenant_id uuid,p_employee_id uuid,p_date_from date,p_date_to date)
returns table(work_date date,day_version_id uuid,employee_version_id uuid,name text,status text,unissued_cents bigint,conflict boolean)
language sql stable security definer set search_path='' as $$
  with days as (
    select distinct on(d.work_date) d.* from public.natural_disaster_day_versions d where d.tenant_id=p_tenant_id and d.work_date between p_date_from and p_date_to
    order by d.work_date,d.created_at desc,d.id desc
  ) select d.work_date,d.id,r.id,d.name,r.status,
    case when r.status='stopped_unpaid' and b.expected_to_work and not b.national_holiday and not b.has_attendance and not b.has_leave and b.pay_basis='monthly'
      then round(b.monthly_salary_cents::numeric/30)::bigint else 0 end,
    (r.status='stopped_unpaid' and (not b.expected_to_work or b.national_holiday or b.has_attendance or b.has_leave or b.pay_basis is null))
    or (r.status='annual_leave' and (not b.expected_to_work or b.national_holiday or b.has_attendance or not exists(
      select 1 from public.work_requests wr join public.work_request_decisions wd on wd.work_request_id=wr.id and wd.decision='approved'
      where wr.id=r.work_request_id and wr.employee_id=p_employee_id and not exists(select 1 from public.work_request_withdrawals ww where ww.work_request_id=wr.id))))
  from days d join public.natural_disaster_employee_versions r on r.day_version_id=d.id and r.employee_id=p_employee_id
  cross join lateral public.natural_disaster_day_basis(p_tenant_id,p_employee_id,d.work_date) b
  where r.status<>'unchanged' order by d.work_date;
$$;
revoke all on function public.natural_disaster_payroll_effects(uuid,uuid,date,date) from public,anon,authenticated;

create or replace function public.save_natural_disaster_day(p_tenant_id uuid,p_work_date date,p_name text,p_note text,p_employees jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_day uuid;v_row record;v_basis record;v_period record;v_previous uuid;v_old_request uuid;v_request uuid;v_timezone text;v_minutes integer;v_leave_type uuid;v_adjustment record;
begin
  if not(public.current_user_has_permission(p_tenant_id,'attendance.manage') and public.current_user_has_permission(p_tenant_id,'payroll.manage')) then
    raise exception 'attendance and payroll permissions required' using errcode='42501';end if;
  if p_work_date is null or char_length(trim(coalesce(p_name,''))) not between 1 and 80 or char_length(trim(coalesce(p_note,''))) not between 5 and 500
    or jsonb_typeof(p_employees) is distinct from 'array' or jsonb_array_length(p_employees)=0 then
    raise exception 'invalid natural disaster settings' using errcode='22023';end if;
  if (select count(*)<>count(distinct x->>'employeeId') from jsonb_array_elements(p_employees) x) then
    raise exception 'duplicate disaster employee' using errcode='22023';end if;
  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':attendance-calculation',0));
  select id into v_previous from public.natural_disaster_day_versions where tenant_id=p_tenant_id and work_date=p_work_date order by created_at desc,id desc limit 1;
  insert into public.natural_disaster_day_versions(tenant_id,work_date,name,note,created_by)
    values(p_tenant_id,p_work_date,trim(p_name),trim(p_note),auth.uid()) returning id into v_day;
  for v_row in select * from jsonb_to_recordset(p_employees) as x("employeeId" uuid,status text,"annualLeaveConfirmed" boolean) order by "employeeId"
  loop
    if v_row.status is null or v_row.status not in ('unchanged','stopped_unpaid','worked','scheduled_off','annual_leave') then raise exception 'invalid disaster employee status' using errcode='22023';end if;
    v_request:=null;v_old_request:=null;
    select r.work_request_id into v_old_request from public.natural_disaster_employee_versions r where r.day_version_id=v_previous and r.employee_id=v_row."employeeId";
    if v_row.status='annual_leave' or v_old_request is not null then
      if not public.current_user_has_permission(p_tenant_id,'request.manage') then raise exception 'request.manage required for annual leave' using errcode='42501';end if;
      perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':'||v_row."employeeId"::text||':work-request',0));
      perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':annual-leave:'||v_row."employeeId"::text,0));
      if exists(select 1 from public.payroll_periods pp join public.payroll_entries pe on pe.payroll_period_id=pp.id and pe.employee_id=v_row."employeeId"
        where pp.tenant_id=p_tenant_id and pp.status='locked' and p_work_date between pp.period_start and pp.period_end)
        and (v_old_request is null or v_row.status<>'annual_leave') then
        raise exception 'annual leave cannot change in locked payroll' using errcode='23514';end if;
    end if;
    if v_old_request is not null and v_row.status<>'annual_leave' then
      -- Preserve the original request and usage. A recorded withdrawal plus
      -- matching grant credits returns its balance exactly once.
      insert into public.work_request_withdrawals(tenant_id,work_request_id,withdrawn_by)
        values(p_tenant_id,v_old_request,auth.uid());
      for v_adjustment in select grant_id,used_minutes from public.annual_leave_usages where tenant_id=p_tenant_id and work_request_id=v_old_request loop
        insert into public.annual_leave_adjustments(tenant_id,employee_id,grant_id,adjustment_minutes,reason,created_by)
          values(p_tenant_id,v_row."employeeId",v_adjustment.grant_id,v_adjustment.used_minutes,'天災特休取消返還：'||p_work_date::text||'，原申請 '||v_old_request::text,auth.uid());
      end loop;
      insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,after_data)
        values(p_tenant_id,auth.uid(),'annual_leave.disaster_cancelled','work_request',v_old_request::text,jsonb_build_object('day_version_id',v_day,'work_date',p_work_date));
    end if;
    select * into v_basis from public.natural_disaster_day_basis(p_tenant_id,v_row."employeeId",p_work_date);
    if not found then raise exception 'disaster employee not found' using errcode='P0002';end if;
    if v_row.status='stopped_unpaid' and (not v_basis.expected_to_work or v_basis.national_holiday or v_basis.has_attendance or v_basis.has_leave or v_basis.pay_basis is null) then
      raise exception 'disaster unpaid conflicts with schedule, attendance, leave or missing compensation' using errcode='23514';end if;
    if v_row.status='scheduled_off' and v_basis.expected_to_work then raise exception 'disaster off status requires an original day off' using errcode='23514';end if;
    if v_row.status='annual_leave' then
      if v_row."annualLeaveConfirmed" is distinct from true then raise exception 'employee voluntary annual leave confirmation required' using errcode='23514';end if;
      if not v_basis.expected_to_work or v_basis.national_holiday or v_basis.has_attendance or v_basis.pay_basis is null then
        raise exception 'annual leave conflicts with schedule or attendance' using errcode='23514';end if;
      if v_old_request is not null then
        if exists(select 1 from public.work_request_withdrawals where work_request_id=v_old_request) then raise exception 'annual leave already withdrawn' using errcode='23514';end if;
        v_request:=v_old_request;
      else
        select timezone into v_timezone from public.tenants where id=p_tenant_id;
        if exists(select 1 from public.work_requests wr where wr.tenant_id=p_tenant_id and wr.employee_id=v_row."employeeId" and wr.request_type='leave'
          and wr.starts_at<((p_work_date+1)::timestamp at time zone v_timezone) and wr.ends_at>(p_work_date::timestamp at time zone v_timezone)
          and not exists(select 1 from public.work_request_withdrawals ww where ww.work_request_id=wr.id)
          and not exists(select 1 from public.work_request_decisions wd where wd.work_request_id=wr.id and wd.decision='rejected')) then
          raise exception 'annual leave overlaps another request' using errcode='23514';end if;
        select standard_day_minutes into v_minutes from public.annual_leave_policy_versions where tenant_id=p_tenant_id and effective_from<=p_work_date order by effective_from desc,created_at desc,id desc limit 1;
        if v_minutes is null then raise exception 'annual leave policy required' using errcode='23514';end if;
        select id into v_leave_type from public.leave_types where tenant_id=p_tenant_id and code='ANNUAL' and is_active;
        if v_leave_type is null then raise exception 'active annual leave type required' using errcode='23514';end if;
        insert into public.work_requests(tenant_id,employee_id,request_type,leave_type_id,starts_at,ends_at,timezone,requested_minutes,reason,idempotency_key,requested_by)
          values(p_tenant_id,v_row."employeeId",'leave',v_leave_type,p_work_date::timestamp at time zone v_timezone,(p_work_date+1)::timestamp at time zone v_timezone,
            v_timezone,v_minutes,left('天災停班，員工自願申請特休；管理員代登：'||trim(p_note),500),gen_random_uuid(),auth.uid()) returning id into v_request;
        insert into public.work_request_decisions(tenant_id,work_request_id,decision,review_note,decided_by)
          values(p_tenant_id,v_request,'approved','天災當日處理：已確認員工自願使用特休，當日工資照給',auth.uid());
        insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,after_data)
          values(p_tenant_id,auth.uid(),'annual_leave.disaster_approved','work_request',v_request::text,jsonb_build_object('day_version_id',v_day,'work_date',p_work_date,'employee_confirmed',true,'minutes',v_minutes));
      end if;
    end if;
    insert into public.natural_disaster_employee_versions(tenant_id,day_version_id,employee_id,status,work_request_id)
      values(p_tenant_id,v_day,v_row."employeeId",v_row.status,v_request);
  end loop;
  -- Saving a new version is a complete replacement, including explicit resets.
  if exists(select 1 from public.natural_disaster_employee_versions old join public.natural_disaster_day_versions d on d.id=old.day_version_id
    where d.tenant_id=p_tenant_id and d.work_date=p_work_date and d.id<>v_day and not exists(select 1 from public.natural_disaster_employee_versions n where n.day_version_id=v_day and n.employee_id=old.employee_id)) then
    raise exception 'include every previously configured employee when saving a new version' using errcode='22023';end if;
  perform public.calculate_attendance(p_tenant_id,p_work_date,p_work_date);
  for v_period in select id from public.payroll_periods where tenant_id=p_tenant_id and status='draft' and calculated_at is not null
    and p_work_date between period_start and period_end order by period_start for update
  loop
    begin perform public.calculate_payroll_draft(p_tenant_id,v_period.id);
    exception when others then
      insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,after_data)
      values(p_tenant_id,auth.uid(),'payroll.attendance_refresh_required','payroll_period',v_period.id::text,jsonb_build_object('natural_disaster_day_version_id',v_day));
    end;
  end loop;
  insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,after_data)
    values(p_tenant_id,auth.uid(),'attendance.natural_disaster_saved','natural_disaster_day',v_day::text,jsonb_build_object('work_date',p_work_date,'daily_divisor',30,'employees',p_employees));
  return v_day;
end;
$$;
revoke all on function public.save_natural_disaster_day(uuid,date,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.save_natural_disaster_day(uuid,date,text,text,jsonb) to authenticated;

do $migration$
declare v_sql text;v_anchor text;
begin
  select pg_get_functiondef('public.calculate_payroll_draft(uuid,uuid)'::regprocedure) into v_sql;
  v_anchor:='        if v_leave_rule.id is null then';
  if position(v_anchor in v_sql)=0 then raise exception 'annual disaster paid leave anchor missing';end if;
  v_sql:=replace(v_sql,v_anchor,$body$
        -- A disaster-linked annual leave is paid in full, including hourly
        -- employees, even if no general leave-pay version has been configured.
        if exists(select 1 from public.natural_disaster_employee_versions r where r.tenant_id=p_tenant_id and r.work_request_id=v_request.id) then
          v_leave_rule.paid_ratio_ppm:=1000000;
        end if;
        if v_leave_rule.id is null and not exists(select 1 from public.natural_disaster_employee_versions r where r.tenant_id=p_tenant_id and r.work_request_id=v_request.id) then$body$);
  execute v_sql;
end $migration$;
commit;
