begin;

create function public.assert_four_week_schedule(p_tenant_id uuid,p_candidate uuid)
returns void language plpgsql stable set search_path='' as $$
declare
  v_start date;
  v_cycle date;
  v_schedule public.schedule_versions%rowtype;
begin
  select * into v_schedule from public.schedule_versions where tenant_id=p_tenant_id and id=p_candidate;
  select cycle_start into v_start from public.four_week_schedule_settings
    where tenant_id=p_tenant_id and overtime_enabled_at is not null;
  if v_start is null or v_schedule.period_end<v_start then return; end if;

  -- An accepted offer stays tied to a published rest day after version changes.
  if exists(
    select 1 from public.rest_day_overtime r where r.tenant_id=p_tenant_id and r.status='accepted'
      and r.work_date between v_schedule.period_start and v_schedule.period_end
      and not exists(select 1 from public.schedule_assignments a
        where a.tenant_id=p_tenant_id and a.schedule_version_id=p_candidate and a.employee_id=r.employee_id
          and a.work_date=r.work_date and a.is_day_off and not a.is_store_closed and a.leave_code is null)
  ) then raise exception 'accepted rest day overtime requires a rest day' using errcode='23514'; end if;

  -- Count a completed half or cycle at its boundary, including a saved
  -- replacement version, while later unarranged weeks can still be edited.
  for v_cycle in select dt::date from generate_series(
    (v_start+((greatest(v_start,v_schedule.period_start)-v_start)/28)*28)::timestamp,
    v_schedule.period_end::timestamp,'28 days') dt
  loop
    if exists(
      select 1 from public.four_week_schedule_cells(p_tenant_id,v_cycle,v_cycle+27,p_candidate)
      where employment_type='full_time' group by employee_id
      having max(normal_minutes)>600 or sum(normal_minutes)>9600
    ) then raise exception 'four week normal hours exceeded' using errcode='23514'; end if;

    if v_schedule.period_start<=v_cycle+13
      and public.rest_day_schedule_version(p_tenant_id,v_cycle+13,p_candidate) is not null and exists(
      select 1 from public.four_week_schedule_cells(p_tenant_id,v_cycle,v_cycle+13,p_candidate)
      group by employee_id having count(*)=14 and bool_and(employment_type is not distinct from 'full_time')
        and count(*) filter(where day_kind='regular_off')<2
    ) then raise exception 'four week first half regular days off missing' using errcode='23514'; end if;

    if public.rest_day_schedule_version(p_tenant_id,v_cycle+27,p_candidate) is not null then
      if exists(select 1 from public.four_week_schedule_cells(p_tenant_id,v_cycle+14,v_cycle+27,p_candidate)
        group by employee_id having count(*)=14 and bool_and(employment_type is not distinct from 'full_time')
        and count(*) filter(where day_kind='regular_off')<2)
      then raise exception 'four week second half regular days off missing' using errcode='23514'; end if;
      if exists(select 1 from public.four_week_schedule_cells(p_tenant_id,v_cycle,v_cycle+27,p_candidate)
        group by employee_id having count(*)=28 and bool_and(employment_type is not distinct from 'full_time')
        and (count(*) filter(where day_kind='rest')<4 or count(*) filter(where day_kind='regular_off')<4))
      then raise exception 'four week rest days missing' using errcode='23514'; end if;
    end if;
  end loop;
end $$;

create function public.rest_day_overtime_pay_cents(p_hourly_cents numeric,p_minutes integer)
returns bigint language sql immutable set search_path='' as $$
  -- Pay at least the statutory rate when storing a whole-dollar line item.
  select ceil(p_hourly_cents * (
    least(p_minutes,120)*4 + least(greatest(p_minutes-120,0),360)*5
      + greatest(p_minutes-480,0)*8
  ) / 18000)::bigint*100;
$$;

do $migration$
declare v_sql text; v_anchor text;
begin
  select pg_get_functiondef('public.publish_schedule(uuid,uuid)'::regprocedure) into v_sql;
  v_anchor:=' perform public.publish_schedule_without_leave(p_tenant_id,p_schedule_version_id);';
  if position(v_anchor in v_sql)=0 then raise exception 'rest day schedule publish anchor missing'; end if;
  execute replace(v_sql,v_anchor,' perform public.assert_four_week_schedule(p_tenant_id,p_schedule_version_id);'||chr(10)||v_anchor);

  select pg_get_functiondef('public.create_work_request(uuid,public.work_request_type,uuid,timestamp,timestamp,text,uuid)'::regprocedure) into v_sql;
  v_anchor:='  if v_request_id is not null then return v_request_id; end if;';
  if position(v_anchor in v_sql)=0 then raise exception 'rest day request guard anchor missing'; end if;
  execute replace(v_sql,v_anchor,v_anchor||$body$
  if exists(select 1 from public.rest_day_overtime o
    where o.tenant_id=p_tenant_id and o.employee_id=v_employee_id and o.status='accepted'
      and v_starts_at<((o.work_date+1)::timestamp at time zone v_timezone)
      and v_ends_at>(o.work_date::timestamp at time zone v_timezone)) then
    raise exception 'work request conflicts with accepted rest day overtime' using errcode='23P01';
  end if;
$body$);

  select pg_get_functiondef('public.decide_work_request(uuid,uuid,public.work_request_decision_type,text)'::regprocedure) into v_sql;
  v_anchor:='declare v_decision_id uuid;';
  if position(v_anchor in v_sql)=0 then raise exception 'overtime decision declaration anchor missing'; end if;
  v_sql:=replace(v_sql,v_anchor,v_anchor||' v_overtime_request record; v_overtime_month date;');
  v_anchor:='  insert into public.work_request_decisions';
  if position(v_anchor in v_sql)=0 then raise exception 'overtime decision guard anchor missing'; end if;
  execute replace(v_sql,v_anchor,$body$
  if p_decision='approved' and exists(select 1 from public.four_week_schedule_settings
    where tenant_id=p_tenant_id and overtime_enabled_at is not null) then
    select w.*,t.timezone tenant_timezone into v_overtime_request
      from public.work_requests w join public.tenants t on t.id=w.tenant_id
      where w.tenant_id=p_tenant_id and w.id=p_request_id and w.request_type='overtime'
        and w.starts_at>statement_timestamp()
        and not exists(select 1 from public.work_request_decisions d where d.work_request_id=w.id);
    if found then
      perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':'||v_overtime_request.employee_id::text||':work-request',0));
      for v_overtime_month in
        select d::date from generate_series(
          date_trunc('month',v_overtime_request.starts_at at time zone v_overtime_request.tenant_timezone),
          date_trunc('month',(v_overtime_request.ends_at-interval '1 microsecond') at time zone v_overtime_request.tenant_timezone),
          interval '1 month') d
      loop
        if public.rest_day_overtime_month_minutes(p_tenant_id,v_overtime_request.employee_id,v_overtime_month)
          +ceil(extract(epoch from (
            least(v_overtime_request.ends_at,(v_overtime_month+interval '1 month') at time zone v_overtime_request.tenant_timezone)
            -greatest(v_overtime_request.starts_at,v_overtime_month::timestamp at time zone v_overtime_request.tenant_timezone)
          ))/60)>2760 then
          raise exception 'monthly overtime limit exceeded' using errcode='23514';
        end if;
      end loop;
    end if;
  end if;
$body$||v_anchor);

  select pg_get_functiondef('public.calculate_attendance(uuid,date,date)'::regprocedure) into v_sql;
  v_anchor:='  return v_run_id;';
  if position(v_anchor in v_sql)=0 then raise exception 'rest day attendance anchor missing'; end if;
  execute replace(v_sql,v_anchor,$body$
  with matched as (
    select ad.id,public.rest_day_overtime_minutes(ad.tenant_id,ad.employee_id,ad.work_date) minutes
    from public.attendance_days ad join public.rest_day_overtime r on r.tenant_id=ad.tenant_id
      and r.employee_id=ad.employee_id and r.work_date=ad.work_date and r.status='accepted'
    where ad.calculation_run_id=v_run_id
  ), cleared as (
    delete from public.attendance_exceptions x using matched m
    where x.attendance_day_id=m.id and x.exception_type='unscheduled_punch' and m.minutes is not null
    returning x.attendance_day_id
  )
  update public.attendance_days ad set actual_minutes=m.minutes,approved_overtime_minutes=m.minutes,
    status=case when ad.exception_count>(select count(*) from cleared c where c.attendance_day_id=ad.id)
      then 'exception'::public.attendance_day_status else 'complete'::public.attendance_day_status end,
    exception_count=greatest(0,ad.exception_count-(select count(*) from cleared c where c.attendance_day_id=ad.id))
  from matched m where ad.id=m.id and m.minutes is not null;
  return v_run_id;$body$);

  select pg_get_functiondef('public.calculate_payroll_draft(uuid,uuid)'::regprocedure) into v_sql;
  v_anchor:='v_hourly bigint;';
  if position(v_anchor in v_sql)=0 then raise exception 'rest day payroll declaration anchor missing'; end if;
  v_sql:=replace(v_sql,v_anchor,v_anchor||' v_rest record; v_rest_items jsonb; v_rest_warnings jsonb; v_rest_rate numeric; v_rest_amount bigint; v_rest_minutes integer;');
  v_anchor:='    v_labor := case';
  if position(v_anchor in v_sql)=0 then raise exception 'rest day payroll calculation anchor missing'; end if;
  v_sql:=replace(v_sql,v_anchor,$body$
    v_rest_items:='[]'::jsonb; v_rest_warnings:='[]'::jsonb; v_rest_minutes:=0;
    for v_rest in
      select r.id,r.work_date,public.rest_day_overtime_minutes(r.tenant_id,r.employee_id,r.work_date) minutes,
        coalesce(c.pay_basis,'') basis,c.hourly_rate_cents,c.monthly_base_cents,
        public.rest_day_overtime_month_minutes(r.tenant_id,r.employee_id,r.work_date) month_minutes
      from public.rest_day_overtime r
      left join lateral (
        select ep.pay_basis,ep.hourly_rate_cents,ep.monthly_base_cents from public.employee_compensation_versions ep
        where ep.tenant_id=r.tenant_id and ep.employee_id=r.employee_id and ep.effective_from<=r.work_date
        order by ep.effective_from desc,ep.created_at desc,ep.id desc limit 1
      ) c on true
      where r.tenant_id=p_tenant_id and r.employee_id=v_employee.id and r.status='accepted'
        and r.work_date between v_period.period_start and v_period.period_end order by r.work_date
    loop
      if v_rest.minutes is null then
        v_blockers:=v_blockers||jsonb_build_array(v_rest.work_date::text||' 休息日出勤缺少完整打卡，請核對補卡或確認未出勤');
        continue;
      end if;
      v_rest_minutes:=v_rest_minutes+v_rest.minutes;
      v_rest_rate:=case when v_rest.basis='hourly' then v_rest.hourly_rate_cents
        when v_rest.basis='monthly' and v_rule.id is not null then
          v_rest.monthly_base_cents::numeric/least(v_rule.monthly_hour_divisor,240) end;
      if v_rest_rate is null then
        v_blockers:=v_blockers||jsonb_build_array(v_rest.work_date::text||' 休息日出勤缺少當日生效的薪資設定');
        continue;
      end if;
      v_rest_amount:=public.rest_day_overtime_pay_cents(v_rest_rate,v_rest.minutes);
      v_rest_items:=v_rest_items||jsonb_build_array(jsonb_build_object('id',v_rest.id,'date',v_rest.work_date,
        'minutes',v_rest.minutes,'hourly_cents',v_rest_rate,'amount_cents',v_rest_amount));
      if v_rest.minutes>720 or v_rest.month_minutes>2760 then
        v_rest_warnings:=v_rest_warnings||jsonb_build_array(v_rest.work_date::text||' 休息日出勤達工時異常，請核對每日或每月累計工時');
      end if;
    end loop;
    if v_cv.pay_basis='hourly' and v_rest_minutes>0 then
      v_base:=public.payroll_prorated_cents(v_hourly,greatest(0,(v_attendance->>'actual_minutes')::integer-v_rest_minutes),1000000);
    end if;
    v_labor := case$body$);
  v_anchor:='''approved_leave_pay'', v_leave_snapshot, ''approved_overtime_amount_cents'', v_overtime_amount,';
  if position(v_anchor in v_sql)=0 then raise exception 'rest day payroll snapshot anchor missing'; end if;
  v_sql:=replace(v_sql,v_anchor,v_anchor||chr(10)||'      ''rest_day_overtime'',v_rest_items,''rest_day_warnings'',v_rest_warnings,');
  v_anchor:='    if v_leave_amount > 0 and v_cv.pay_basis = ''monthly'' then';
  if position(v_anchor in v_sql)=0 then raise exception 'rest day payroll line anchor missing'; end if;
  v_sql:=replace(v_sql,v_anchor,$body$
    insert into public.payroll_items(tenant_id,payroll_entry_id,code,name,kind,amount_cents,source,note)
    select p_tenant_id,v_entry,'REST_DAY_OVERTIME','休息日加班費（'||x.date||'）','earning',x.amount_cents,'work_request',
      (x.minutes/60)::text||' 小時 '||(x.minutes%60)::text||' 分'
    from jsonb_to_recordset(v_rest_items) x(date text,minutes integer,amount_cents bigint) where x.amount_cents>0;
$body$||v_anchor);
  execute v_sql;
end $migration$;

revoke all on function public.assert_four_week_schedule(uuid,uuid),public.rest_day_overtime_pay_cents(numeric,integer) from public,anon,authenticated;
commit;
