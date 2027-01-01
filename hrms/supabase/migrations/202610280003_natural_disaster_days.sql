begin;

create table public.natural_disaster_day_versions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  work_date date not null,
  name text not null check(char_length(trim(name)) between 1 and 80),
  note text not null check(char_length(trim(note)) between 5 and 500),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default clock_timestamp(),
  unique(tenant_id,id)
);
create index disaster_day_latest on public.natural_disaster_day_versions(tenant_id,work_date,created_at desc,id desc);
create table public.natural_disaster_employee_versions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  day_version_id uuid not null,
  employee_id uuid not null,
  status text not null check(status in ('unchanged','stopped_unpaid','worked','scheduled_off')),
  unique(day_version_id,employee_id),unique(tenant_id,id),
  foreign key(tenant_id,day_version_id) references public.natural_disaster_day_versions(tenant_id,id),
  foreign key(tenant_id,employee_id) references public.employees(tenant_id,id)
);
alter table public.natural_disaster_day_versions enable row level security;
alter table public.natural_disaster_employee_versions enable row level security;
revoke all on public.natural_disaster_day_versions,public.natural_disaster_employee_versions from public,anon,authenticated;
grant select on public.natural_disaster_day_versions,public.natural_disaster_employee_versions to authenticated;
create policy disaster_day_manager_read on public.natural_disaster_day_versions for select to authenticated
using(public.current_user_has_permission(tenant_id,'attendance.manage') and public.current_user_has_permission(tenant_id,'payroll.manage'));
create policy disaster_employee_manager_read on public.natural_disaster_employee_versions for select to authenticated
using(public.current_user_has_permission(tenant_id,'attendance.manage') and public.current_user_has_permission(tenant_id,'payroll.manage'));
create function public.guard_natural_disaster_history() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'natural disaster versions are immutable; save a new version' using errcode='55000';end;
$$;
revoke all on function public.guard_natural_disaster_history() from public,anon,authenticated;
create trigger disaster_day_immutable before update or delete on public.natural_disaster_day_versions for each row execute function public.guard_natural_disaster_history();
create trigger disaster_employee_immutable before update or delete on public.natural_disaster_employee_versions for each row execute function public.guard_natural_disaster_history();

create function public.natural_disaster_day_basis(p_tenant_id uuid,p_employee_id uuid,p_work_date date)
returns table(monthly_salary_cents bigint,pay_basis text,scheduled_minutes integer,expected_to_work boolean,has_attendance boolean,has_leave boolean,national_holiday boolean)
language sql stable security definer set search_path='' as $$
  select c.monthly_base_cents,c.pay_basis,
    coalesce((select sum(ss.end_minute-ss.start_minute)::integer from public.shift_segments ss where ss.tenant_id=p_tenant_id and ss.shift_id=s.shift_id),0),
    coalesce(s.shift_id is not null and not s.is_day_off and not s.is_store_closed,false),
    exists(select 1 from public.active_punch_records p where p.tenant_id=p_tenant_id and p.employee_id=p_employee_id and p.work_date=p_work_date)
      or exists(select 1 from public.punch_correction_requests r join public.punch_correction_decisions d on d.correction_request_id=r.id and d.decision='approved'
        where r.tenant_id=p_tenant_id and r.employee_id=p_employee_id and r.work_date=p_work_date),
    exists(select 1 from public.work_requests r join public.work_request_decisions d on d.work_request_id=r.id and d.decision='approved'
      where r.tenant_id=p_tenant_id and r.employee_id=p_employee_id and r.request_type='leave'
        and r.starts_at<((p_work_date+1)::timestamp at time zone r.timezone) and r.ends_at>(p_work_date::timestamp at time zone r.timezone)
        and not exists(select 1 from public.work_request_withdrawals w where w.work_request_id=r.id)),
    exists(select 1 from public.holiday_calendar_entries h where h.tenant_id=p_tenant_id and h.holiday_date=p_work_date and h.kind='national')
  from public.employees e
  left join lateral(select cv.monthly_base_cents,cv.pay_basis from public.employee_compensation_versions cv where cv.tenant_id=p_tenant_id and cv.employee_id=p_employee_id
    and cv.effective_from<=p_work_date order by cv.effective_from desc,cv.created_at desc,cv.id desc limit 1) c on true
  left join lateral(select sa.shift_id,sa.is_day_off,sa.is_store_closed from public.schedule_assignments sa join public.schedule_versions sv on sv.id=sa.schedule_version_id and sv.status='published'
    where sa.tenant_id=p_tenant_id and sa.employee_id=p_employee_id and sa.work_date=p_work_date order by sv.published_at desc,sv.version desc,sv.id desc limit 1) s on true
  where e.tenant_id=p_tenant_id and e.id=p_employee_id and e.hire_date<=p_work_date;
$$;
revoke all on function public.natural_disaster_day_basis(uuid,uuid,date) from public,anon,authenticated;

create function public.natural_disaster_payroll_effects(p_tenant_id uuid,p_employee_id uuid,p_date_from date,p_date_to date)
returns table(work_date date,day_version_id uuid,employee_version_id uuid,name text,status text,unissued_cents bigint,conflict boolean)
language sql stable security definer set search_path='' as $$
  with days as (
    select distinct on(d.work_date) d.* from public.natural_disaster_day_versions d where d.tenant_id=p_tenant_id and d.work_date between p_date_from and p_date_to
    order by d.work_date,d.created_at desc,d.id desc
  ) select d.work_date,d.id,r.id,d.name,r.status,
    case when r.status='stopped_unpaid' and b.expected_to_work and not b.national_holiday and not b.has_attendance and not b.has_leave and b.pay_basis='monthly'
      then round(b.monthly_salary_cents::numeric/30)::bigint else 0 end,
    r.status='stopped_unpaid' and (not b.expected_to_work or b.national_holiday or b.has_attendance or b.has_leave or b.pay_basis is null)
  from days d join public.natural_disaster_employee_versions r on r.day_version_id=d.id and r.employee_id=p_employee_id
  cross join lateral public.natural_disaster_day_basis(p_tenant_id,p_employee_id,d.work_date) b
  where r.status<>'unchanged' order by d.work_date;
$$;
revoke all on function public.natural_disaster_payroll_effects(uuid,uuid,date,date) from public,anon,authenticated;

create function public.get_natural_disaster_day(p_tenant_id uuid,p_work_date date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_day public.natural_disaster_day_versions%rowtype;v_rows jsonb;
begin
  if not(public.current_user_has_permission(p_tenant_id,'attendance.manage') and public.current_user_has_permission(p_tenant_id,'payroll.manage')) then
    raise exception 'attendance and payroll permissions required' using errcode='42501';end if;
  select * into v_day from public.natural_disaster_day_versions where tenant_id=p_tenant_id and work_date=p_work_date order by created_at desc,id desc limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('employeeId',e.id,'employeeNo',e.employee_no,'name',e.full_name,
    'status',coalesce(r.status,'unchanged'),'monthlySalaryCents',b.monthly_salary_cents,'payBasis',b.pay_basis,'scheduledMinutes',b.scheduled_minutes,
    'expectedToWork',b.expected_to_work,'hasAttendance',b.has_attendance,'hasLeave',b.has_leave,'nationalHoliday',b.national_holiday,
    'dailyAmountCents',case when b.pay_basis='monthly' then round(b.monthly_salary_cents::numeric/30)::bigint else 0 end) order by e.employee_no),'[]') into v_rows
  from public.employees e cross join lateral public.natural_disaster_day_basis(p_tenant_id,e.id,p_work_date) b
  left join public.natural_disaster_employee_versions r on r.day_version_id=v_day.id and r.employee_id=e.id
  where e.tenant_id=p_tenant_id and e.hire_date<=p_work_date
    and (r.id is not null or not exists(select 1 from public.employment_records er where er.tenant_id=p_tenant_id and er.employee_id=e.id
      and er.effective_from<=p_work_date and er.termination_date<p_work_date));
  return jsonb_build_object('day',case when v_day.id is null then null else to_jsonb(v_day) end,'employees',v_rows);
end;
$$;
revoke all on function public.get_natural_disaster_day(uuid,date) from public,anon,authenticated;
grant execute on function public.get_natural_disaster_day(uuid,date) to authenticated;

alter table public.attendance_days add column disaster_status text;
alter table public.attendance_days add column disaster_day_version_id uuid references public.natural_disaster_day_versions(id);

do $migration$
declare v_sql text;v_anchor text;
begin
  select pg_get_functiondef('public.calculate_attendance(uuid,date,date)'::regprocedure) into v_sql;
  v_anchor:='  update public.payroll_periods pp set attendance_refresh_required=true';
  if position(v_anchor in v_sql)=0 then raise exception 'disaster attendance anchor missing';end if;
  v_sql:=replace(v_sql,v_anchor,$body$
  update public.attendance_days ad set disaster_status=case when r.status='stopped_unpaid' and exists(
    select 1 from public.natural_disaster_day_basis(p_tenant_id,ad.employee_id,ad.work_date) b
    where not b.expected_to_work or b.national_holiday or b.has_attendance or b.has_leave or b.pay_basis is null
  ) then 'conflict' else r.status end,disaster_day_version_id=d.id
  from public.natural_disaster_employee_versions r join public.natural_disaster_day_versions d on d.id=r.day_version_id
  where ad.calculation_run_id=v_run_id and ad.employee_id=r.employee_id and ad.work_date=d.work_date and d.tenant_id=p_tenant_id
    and d.id=(select latest.id from public.natural_disaster_day_versions latest where latest.tenant_id=p_tenant_id and latest.work_date=ad.work_date order by latest.created_at desc,latest.id desc limit 1);
  delete from public.attendance_exceptions ae using public.attendance_days ad
  where ad.calculation_run_id=v_run_id and ae.attendance_day_id=ad.id and ad.disaster_status='stopped_unpaid'
    and ae.exception_type in ('missing_clock_in','missing_clock_out','late','early_leave')
    and not exists(select 1 from public.active_punch_records p where p.tenant_id=p_tenant_id and p.employee_id=ad.employee_id and p.work_date=ad.work_date)
    and not exists(select 1 from public.punch_correction_requests r join public.punch_correction_decisions d on d.correction_request_id=r.id and d.decision='approved'
      where r.tenant_id=p_tenant_id and r.employee_id=ad.employee_id and r.work_date=ad.work_date);
  update public.attendance_days ad set exception_count=(select count(*) from public.attendance_exceptions ae where ae.attendance_day_id=ad.id),
    status=case when exists(select 1 from public.attendance_exceptions ae where ae.attendance_day_id=ad.id) then 'exception'::public.attendance_day_status else 'complete'::public.attendance_day_status end
  where ad.calculation_run_id=v_run_id and ad.disaster_status='stopped_unpaid';
  update public.payroll_periods pp set attendance_refresh_required=true$body$);
  execute v_sql;

  select pg_get_functiondef('public.calculate_payroll_draft(uuid,uuid)'::regprocedure) into v_sql;
  v_anchor:='  v_health bigint;';
  if position(v_anchor in v_sql)=0 then raise exception 'disaster payroll variable anchor missing';end if;
  v_sql:=replace(v_sql,v_anchor,'  v_disaster_amount bigint; v_disaster_days jsonb; v_disaster_conflict boolean; v_health bigint;');
  v_anchor:='    for v_request in';
  if position(v_anchor in v_sql)=0 then raise exception 'disaster wage basis anchor missing';end if;
  v_sql:=replace(v_sql,v_anchor,$body$
    select coalesce(sum(x.unissued_cents),0),coalesce(jsonb_agg(to_jsonb(x) order by x.work_date),'[]'),coalesce(bool_or(x.conflict),false)
      into v_disaster_amount,v_disaster_days,v_disaster_conflict
    from public.natural_disaster_payroll_effects(p_tenant_id,v_employee.id,v_period.period_start,v_period.period_end) x;
    if v_disaster_conflict then v_blockers:=v_blockers||jsonb_build_array('天災停班設定與出勤、排班或請假資料衝突，請先確認');end if;
    if v_cv.pay_basis='monthly' then
      if v_disaster_amount>v_base then v_blockers:=v_blockers||jsonb_build_array('天災停班不計發工資超過本期本薪，請人工核對');end if;
      v_base:=greatest(0,v_base-v_disaster_amount);
    end if;
    for v_request in$body$);
  v_anchor:='''approved_leave_pay'', v_leave_snapshot,';
  if position(v_anchor in v_sql)=0 then raise exception 'disaster payroll snapshot anchor missing';end if;
  v_sql:=replace(v_sql,v_anchor,'''natural_disaster'',jsonb_build_object(''unissued_amount_cents'',v_disaster_amount,''daily_divisor'',30,''days'',v_disaster_days), '||v_anchor);
  v_anchor:='else ''本薪'' end, ''earning'', v_base';
  if position(v_anchor in v_sql)=0 then raise exception 'disaster base item anchor missing';end if;
  v_sql:=replace(v_sql,v_anchor,'else case when v_disaster_amount>0 then ''本薪（已排除天災停班未出勤工資）'' else ''本薪'' end end, ''earning'', v_base');
  execute v_sql;

  select pg_get_functiondef('public.set_payroll_period_status(uuid,uuid,public.payroll_period_status)'::regprocedure) into v_sql;
  v_anchor:='  if p_status in (''reviewed'',''locked'') then';
  if position(v_anchor in v_sql)=0 then raise exception 'disaster payroll review anchor missing';end if;
  v_sql:=replace(v_sql,v_anchor,$body$
  if p_status in ('reviewed','locked') and exists(
    select 1 from public.payroll_entries pe
    cross join lateral public.natural_disaster_payroll_effects(p_tenant_id,pe.employee_id,v_period.period_start,v_period.period_end) x
    where pe.payroll_period_id=p_period_id and (x.conflict or not exists(
      select 1 from jsonb_array_elements(coalesce(pe.source_snapshot->'natural_disaster'->'days','[]')) saved
      where saved->>'day_version_id'=x.day_version_id::text and saved->>'employee_version_id'=x.employee_version_id::text
    ))
  ) then raise exception 'natural disaster data changed or conflicts; recalculate payroll' using errcode='23514';end if;
  if p_status in ('reviewed','locked') then$body$);
  execute v_sql;
end;
$migration$;

create function public.save_natural_disaster_day(p_tenant_id uuid,p_work_date date,p_name text,p_note text,p_employees jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_day uuid;v_row record;v_basis record;v_period record;
begin
  if not(public.current_user_has_permission(p_tenant_id,'attendance.manage') and public.current_user_has_permission(p_tenant_id,'payroll.manage')) then
    raise exception 'attendance and payroll permissions required' using errcode='42501';end if;
  if p_work_date is null or char_length(trim(coalesce(p_name,''))) not between 1 and 80 or char_length(trim(coalesce(p_note,''))) not between 5 and 500
    or jsonb_typeof(p_employees) is distinct from 'array' or jsonb_array_length(p_employees)=0 then
    raise exception 'invalid natural disaster settings' using errcode='22023';end if;
  if (select count(*)<>count(distinct x->>'employeeId') from jsonb_array_elements(p_employees) x) then
    raise exception 'duplicate disaster employee' using errcode='22023';end if;
  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':attendance-calculation',0));
  insert into public.natural_disaster_day_versions(tenant_id,work_date,name,note,created_by)
    values(p_tenant_id,p_work_date,trim(p_name),trim(p_note),auth.uid()) returning id into v_day;
  for v_row in select * from jsonb_to_recordset(p_employees) as x("employeeId" uuid,status text)
  loop
    if v_row.status is null or v_row.status not in ('unchanged','stopped_unpaid','worked','scheduled_off') then raise exception 'invalid disaster employee status' using errcode='22023';end if;
    select * into v_basis from public.natural_disaster_day_basis(p_tenant_id,v_row."employeeId",p_work_date);
    if not found then raise exception 'disaster employee not found' using errcode='P0002';end if;
    if v_row.status='stopped_unpaid' and (not v_basis.expected_to_work or v_basis.national_holiday or v_basis.has_attendance or v_basis.has_leave or v_basis.pay_basis is null) then
      raise exception 'disaster unpaid conflicts with schedule, attendance, leave or missing compensation' using errcode='23514';end if;
    if v_row.status='scheduled_off' and v_basis.expected_to_work then raise exception 'disaster off status requires an original day off' using errcode='23514';end if;
    insert into public.natural_disaster_employee_versions(tenant_id,day_version_id,employee_id,status)
      values(p_tenant_id,v_day,v_row."employeeId",v_row.status);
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

commit;
