begin;

create table public.four_week_schedule_settings (
  tenant_id uuid primary key references public.tenants(id),
  cycle_start date not null,
  overtime_enabled_at timestamptz,
  overtime_enabled_by uuid references auth.users(id),
  check ((overtime_enabled_at is null) = (overtime_enabled_by is null))
);
insert into public.four_week_schedule_settings(tenant_id,cycle_start)
select id,date '2026-11-01' from public.tenants where slug='8sots';

create table public.rest_day_overtime (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  employee_id uuid not null,
  work_date date not null,
  start_minute integer not null check(start_minute between 0 and 1439),
  end_minute integer not null check(end_minute between 1 and 1440),
  break_minutes integer not null default 0 check(break_minutes>=0),
  prior_consent_note text check(char_length(btrim(prior_consent_note)) between 5 and 200),
  status text not null default 'pending' check(status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users(id),
  decided_at timestamptz,
  decided_by uuid references auth.users(id),
  check (end_minute-start_minute-break_minutes between 1 and 720),
  check ((status='pending')=(decided_at is null) and (decided_at is null)=(decided_by is null)),
  foreign key(tenant_id,employee_id) references public.employees(tenant_id,id)
);
create unique index rest_day_overtime_active_date on public.rest_day_overtime(tenant_id,employee_id,work_date)
  where status in ('pending','accepted');
create index rest_day_overtime_tenant_date on public.rest_day_overtime(tenant_id,work_date);

alter table public.four_week_schedule_settings enable row level security;
alter table public.rest_day_overtime enable row level security;
revoke all on public.four_week_schedule_settings,public.rest_day_overtime from public,anon,authenticated;
grant select on public.four_week_schedule_settings,public.rest_day_overtime to authenticated;
create policy four_week_schedule_settings_read on public.four_week_schedule_settings for select to authenticated
  using(public.current_user_has_permission(tenant_id,'schedule.manage'));
create policy rest_day_overtime_read on public.rest_day_overtime for select to authenticated using(
  public.current_user_has_permission(tenant_id,'schedule.manage') or exists(
    select 1 from public.employees e join public.tenant_memberships tm
      on tm.tenant_id=e.tenant_id and tm.user_id=e.auth_user_id and tm.status='active'
    where e.tenant_id=rest_day_overtime.tenant_id and e.id=rest_day_overtime.employee_id and e.auth_user_id=(select auth.uid())
  )
);

-- Select the newest version for the date before looking up the employee cell.
create function public.rest_day_schedule_version(p_tenant_id uuid,p_date date,p_candidate uuid)
returns uuid language sql stable set search_path='' as $$
  select sv.id from public.schedule_versions sv
  where sv.tenant_id=p_tenant_id and p_date between sv.period_start and sv.period_end
    and (sv.status='published' or (sv.id=p_candidate and sv.status='draft'))
  order by (sv.id is not distinct from p_candidate) desc,sv.published_at desc nulls last,sv.version desc,sv.id desc limit 1;
$$;

create function public.four_week_schedule_cells(p_tenant_id uuid,p_from date,p_to date,p_candidate uuid)
returns table(employee_id uuid,work_date date,day_kind text,normal_minutes integer,employment_type text)
language sql stable set search_path='' as $$
  with dates as (
    select dt::date work_date, public.rest_day_schedule_version(p_tenant_id,dt::date,p_candidate) version_id
    from generate_series(p_from::timestamp,p_to::timestamp,'1 day') dt
  )
  select e.id,d.work_date,
    case when sa.is_store_closed then 'regular_off' when sa.is_day_off and sa.leave_code is null then 'rest'
      when sa.leave_code is not null then 'leave' when sa.shift_id is not null then 'work' else 'unassigned' end,
    case when sa.shift_id is not null then greatest(0,ss.minutes -
      case when s.code in ('WEEKDAY_SPLIT','WEEKDAY_SPLIT_OCT2026','HOLIDAY_CONTINUOUS') then 60 else 0 end)
      else 0 end,
    er.employment_type::text
  from dates d
  join public.employees e on e.tenant_id=p_tenant_id and e.hire_date<=d.work_date
  left join lateral (
    select r.employment_type,r.termination_date from public.employment_records r
    where r.tenant_id=e.tenant_id and r.employee_id=e.id and r.effective_from<=d.work_date
    order by r.effective_from desc,r.created_at desc,r.id desc limit 1
  ) er on true
  left join public.schedule_assignments sa on sa.tenant_id=e.tenant_id and sa.employee_id=e.id
    and sa.work_date=d.work_date and sa.schedule_version_id=d.version_id
  left join public.shifts s on s.tenant_id=e.tenant_id and s.id=sa.shift_id
  left join lateral (
    select sum(seg.end_minute-seg.start_minute)::integer minutes from public.shift_segments seg
    where seg.tenant_id=e.tenant_id and seg.shift_id=s.id
  ) ss on true
  where (er.termination_date is null or er.termination_date>=d.work_date)
    and (e.status in ('active','on_leave') or er.termination_date is not null);
$$;

create function public.get_four_week_schedule(p_tenant_id uuid,p_date date,p_candidate uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_start date; v_end date;
begin
  if not public.current_user_has_permission(p_tenant_id,'schedule.manage') then
    raise exception 'schedule.manage permission required' using errcode='42501';
  end if;
  select cycle_start into v_start from public.four_week_schedule_settings where tenant_id=p_tenant_id;
  if v_start is null or p_date is null or p_date<v_start or not isfinite(p_date) then return null; end if;
  v_start:=v_start+((p_date-v_start)/28)*28;
  v_end:=v_start+27;
  return jsonb_build_object('start',v_start,'end',v_end,'employees',coalesce((
    select jsonb_agg(jsonb_build_object('id',e.id,'name',e.full_name,'number',e.employee_no,
      'eligible',c.eligible,'applies_full_cycle',c.full_cycle,'days',c.days) order by e.employee_no)
    from (
      select employee_id,bool_and(employment_type is not distinct from 'full_time') eligible,count(*)=28 full_cycle,
        jsonb_agg(jsonb_build_object('date',c.work_date,'kind',c.day_kind,'normal_minutes',c.normal_minutes,
          'published_rest',exists(select 1 from public.schedule_assignments a
            where a.tenant_id=p_tenant_id and a.employee_id=c.employee_id and a.work_date=c.work_date
              and a.schedule_version_id=public.rest_day_schedule_version(p_tenant_id,c.work_date,null)
              and a.is_day_off and not a.is_store_closed and a.leave_code is null)
            and not exists(select 1 from public.holiday_calendar_entries h
              where h.tenant_id=p_tenant_id and h.holiday_date=c.work_date and h.kind in ('national','company')))
          order by c.work_date) days
      from public.four_week_schedule_cells(p_tenant_id,v_start,v_end,p_candidate) c group by employee_id
    ) c join public.employees e on e.tenant_id=p_tenant_id and e.id=c.employee_id
  ),'[]'::jsonb),'overtime',coalesce((
    select jsonb_agg(jsonb_build_object('id',r.id,'employee_id',r.employee_id,'date',r.work_date,
      'status',r.status,'start_minute',r.start_minute,'end_minute',r.end_minute,'break_minutes',r.break_minutes,
      'actual_minutes',case when r.status='accepted' then public.rest_day_overtime_minutes(r.tenant_id,r.employee_id,r.work_date) end,
      'month_minutes',case when r.status='accepted' then public.rest_day_overtime_month_minutes(r.tenant_id,r.employee_id,r.work_date) end)
      order by r.work_date,r.created_at)
    from public.rest_day_overtime r where r.tenant_id=p_tenant_id and r.work_date between v_start and v_end
  ),'[]'::jsonb));
end $$;

create function public.enable_rest_day_overtime(p_tenant_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.current_user_has_permission(p_tenant_id,'settings.manage') or not public.current_user_has_permission(p_tenant_id,'schedule.manage') then
    raise exception 'settings.manage permission required' using errcode='42501';
  end if;
  update public.four_week_schedule_settings set overtime_enabled_at=clock_timestamp(),overtime_enabled_by=auth.uid()
    where tenant_id=p_tenant_id and overtime_enabled_at is null;
  if found then
    insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type)
    values(p_tenant_id,auth.uid(),'schedule.rest_day_overtime_enabled','schedule');
  end if;
end $$;

-- Use explicit boundaries and approved corrections with the same precedence
-- as attendance. Incomplete or ambiguous historical punches require review.
create function public.rest_day_overtime_minutes(p_tenant_id uuid,p_employee_id uuid,p_date date)
returns integer language sql stable set search_path='' as $$
  with punches as (
    select p.punch_action action,p.occurred_at event_at from public.active_punch_records p
    where p.tenant_id=p_tenant_id and p.employee_id=p_employee_id and p.work_date=p_date
  ), corrections as (
    select distinct on (r.punch_action) r.punch_action,r.proposed_occurred_at
    from public.punch_correction_requests r join public.punch_correction_decisions d
      on d.tenant_id=r.tenant_id and d.correction_request_id=r.id and d.decision='approved'
    where r.tenant_id=p_tenant_id and r.employee_id=p_employee_id and r.work_date=p_date
      and r.punch_action in ('clock_in','clock_out','lunch_start','lunch_end')
    order by r.punch_action,d.decided_at desc,d.id desc
  ), events as (
    select * from punches where action in ('clock_in','clock_out','lunch_start','lunch_end')
      and not exists(select 1 from corrections c where c.punch_action=punches.action)
    union all select * from corrections
  ), boundaries as (
    select min(event_at) filter(where action='clock_in') clock_in,
      max(event_at) filter(where action='clock_out') clock_out,
      min(event_at) filter(where action='lunch_start') lunch_start,
      max(event_at) filter(where action='lunch_end') lunch_end from events
  ), breaks as (
    select b.starts_at,b.ends_at from public.meal_break_intervals(p_tenant_id,p_employee_id,p_date) b
    union all select lunch_start,lunch_end from boundaries where lunch_end>lunch_start
  )
  select case when clock_out>clock_in and (
    (lunch_start is null and lunch_end is null) or
    (lunch_start>=clock_in and lunch_end>lunch_start and lunch_end<=clock_out)
  ) then greatest(0,ceil((extract(epoch from clock_out-clock_in)-coalesce((
    select sum(extract(epoch from upper(span)-lower(span))) from unnest((
      select range_agg(tstzrange(greatest(starts_at,clock_in),least(ends_at,clock_out),'[)'))
      from breaks where least(ends_at,clock_out)>greatest(starts_at,clock_in)
    )) span
  ),0))/60)::integer) end from boundaries;
$$;

-- Approved regular overtime and rest-day work share the same monthly ceiling.
create function public.rest_day_overtime_month_minutes(p_tenant_id uuid,p_employee_id uuid,p_date date)
returns integer language sql stable set search_path='' as $$
  with month_span as (
    select (date_trunc('month',p_date)::timestamp at time zone t.timezone) lo,
      ((date_trunc('month',p_date)+interval '1 month')::timestamp at time zone t.timezone) hi,
      date_trunc('month',p_date)::date first_day,
      (date_trunc('month',p_date)+interval '1 month')::date next_month
    from public.tenants t where t.id=p_tenant_id
  )
  select (
    coalesce((select sum(greatest(0,extract(epoch from least(w.ends_at,m.hi)-greatest(w.starts_at,m.lo))/60))
      from public.work_requests w, month_span m where w.tenant_id=p_tenant_id and w.employee_id=p_employee_id
      and w.request_type='overtime' and w.starts_at<m.hi and w.ends_at>m.lo
      and exists(select 1 from public.work_request_decisions d where d.work_request_id=w.id and d.decision='approved')
      and not exists(select 1 from public.work_request_withdrawals x where x.work_request_id=w.id)),0)
    + coalesce((select sum(coalesce(public.rest_day_overtime_minutes(o.tenant_id,o.employee_id,o.work_date),
      o.end_minute-o.start_minute-o.break_minutes))
      from public.rest_day_overtime o,month_span m where o.tenant_id=p_tenant_id and o.employee_id=p_employee_id
      and o.work_date>=m.first_day and o.work_date<m.next_month and o.status='accepted'),0)
  )::integer;
$$;

create function public.assert_rest_day_overtime_schedule(p_tenant_id uuid,p_employee_id uuid,p_date date)
returns void language plpgsql stable set search_path='' as $$
begin
  if not exists(select 1 from public.schedule_assignments a where a.tenant_id=p_tenant_id
    and a.schedule_version_id=public.rest_day_schedule_version(p_tenant_id,p_date,null)
    and a.work_date=p_date and a.employee_id=p_employee_id and a.is_day_off and not a.is_store_closed and a.leave_code is null)
    or exists(select 1 from public.holiday_calendar_entries h
      where h.tenant_id=p_tenant_id and h.holiday_date=p_date and h.kind in ('national','company')) then
    raise exception 'published rest day required' using errcode='23514';
  end if;
  if exists(select 1 from public.work_requests w join public.tenants t on t.id=w.tenant_id
    where w.tenant_id=p_tenant_id and w.employee_id=p_employee_id
      and w.starts_at<((p_date+1)::timestamp at time zone t.timezone) and w.ends_at>(p_date::timestamp at time zone t.timezone)
      and not exists(select 1 from public.work_request_withdrawals x where x.work_request_id=w.id)
      and not exists(select 1 from public.work_request_decisions d where d.work_request_id=w.id and d.decision='rejected')) then
    raise exception 'rest day overtime conflicts with a request' using errcode='23514';
  end if;
end $$;

create function public.invite_rest_day_overtime(p_tenant_id uuid,p_employee_id uuid,p_dates jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare v_count integer:=0; v_invite record; v_id uuid; v_user uuid; v_start date; v_now timestamp;
begin
  if not public.current_user_has_permission(p_tenant_id,'schedule.manage') then
    raise exception 'schedule.manage permission required' using errcode='42501';
  end if;
  select s.cycle_start,statement_timestamp() at time zone t.timezone into v_start,v_now
    from public.four_week_schedule_settings s join public.tenants t on t.id=s.tenant_id
    where s.tenant_id=p_tenant_id and s.overtime_enabled_at is not null;
  if not found then raise exception 'rest day overtime setup required' using errcode='55000'; end if;
  if jsonb_typeof(p_dates) is distinct from 'array' then raise exception 'invalid rest day options' using errcode='22023'; end if;
  if jsonb_array_length(p_dates) not between 1 and 28 then raise exception 'invalid rest day options' using errcode='22023'; end if;
  select e.auth_user_id into v_user from public.employees e join public.tenant_memberships tm
    on tm.tenant_id=e.tenant_id and tm.user_id=e.auth_user_id and tm.status='active'
    where e.tenant_id=p_tenant_id and e.id=p_employee_id and e.status='active';
  if not found then raise exception 'active employee account required' using errcode='23514'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':attendance-calculation',0));
  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':'||p_employee_id::text||':work-request',0));
  for v_invite in select * from jsonb_to_recordset(p_dates) as x(work_date date,start_minute integer,end_minute integer,break_minutes integer,prior_consent_note text)
  loop
    if v_invite.work_date is null or not isfinite(v_invite.work_date)
      or v_invite.work_date<v_start
      or v_invite.start_minute is null or v_invite.start_minute not between 0 and 1439
      or v_invite.end_minute is null or v_invite.end_minute not between 1 and 1440
      or v_invite.break_minutes is null or v_invite.break_minutes not between 0 and 1439
      or v_invite.end_minute-v_invite.start_minute-v_invite.break_minutes not between 1 and 720 then
      raise exception 'invalid rest day options' using errcode='22023';
    end if;
    perform public.assert_rest_day_overtime_schedule(p_tenant_id,p_employee_id,v_invite.work_date);
    if exists(select 1 from public.rest_day_overtime r where r.tenant_id=p_tenant_id and r.employee_id=p_employee_id
      and r.work_date=v_invite.work_date and r.status in ('pending','accepted')) then continue; end if;
    if (v_invite.work_date+make_interval(mins=>v_invite.start_minute)<=v_now or exists(select 1 from public.active_punch_records p
      where p.tenant_id=p_tenant_id and p.employee_id=p_employee_id and p.work_date=v_invite.work_date)) then
      if coalesce(char_length(btrim(v_invite.prior_consent_note)),0) not between 5 and 200
         or public.rest_day_overtime_minutes(p_tenant_id,p_employee_id,v_invite.work_date) is null then
        raise exception 'historical rest day requires prior consent evidence and complete punches' using errcode='23514';
      end if;
    elsif v_invite.prior_consent_note is not null then
      raise exception 'historical rest day requires prior consent evidence and complete punches' using errcode='23514';
    end if;
    if public.rest_day_overtime_month_minutes(p_tenant_id,p_employee_id,v_invite.work_date)
       + coalesce(public.rest_day_overtime_minutes(p_tenant_id,p_employee_id,v_invite.work_date),
         v_invite.end_minute-v_invite.start_minute-v_invite.break_minutes)>2760
       and v_invite.prior_consent_note is null then
      raise exception 'monthly overtime limit exceeded' using errcode='23514';
    end if;
    if exists(select 1 from public.payroll_periods p where p.tenant_id=p_tenant_id and p.status<>'draft'
      and v_invite.work_date between p.period_start and p.period_end) then
      raise exception 'rest day payroll already reviewed' using errcode='55000';
    end if;
    insert into public.rest_day_overtime(tenant_id,employee_id,work_date,start_minute,end_minute,break_minutes,prior_consent_note,created_by)
      values(p_tenant_id,p_employee_id,v_invite.work_date,v_invite.start_minute,v_invite.end_minute,v_invite.break_minutes,nullif(btrim(v_invite.prior_consent_note),''),auth.uid())
      on conflict (tenant_id,employee_id,work_date) where status in ('pending','accepted') do nothing returning id into v_id;
    if v_id is not null then
      v_count:=v_count+1;
      perform public.enqueue_notification(p_tenant_id,v_user,'schedule','休息日出勤邀請',
        v_invite.work_date::text||' 可在「我的班表」確認是否同意出勤。','/my-schedule?month='||to_char(v_invite.work_date,'YYYY-MM')||'#rest-day-overtime',
        'rest_day_overtime',v_id::text,'schedule:rest-day:'||v_id::text);
      insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id)
      values(p_tenant_id,auth.uid(),'schedule.rest_day_invited','rest_day_overtime',v_id::text);
    end if;
  end loop;
  return v_count;
end $$;

create function public.decide_rest_day_overtime(p_tenant_id uuid,p_id uuid,p_decision text)
returns void language plpgsql security definer set search_path='' as $$
declare v_o public.rest_day_overtime%rowtype; v_now timestamp; v_actual integer;
begin
  if p_decision is null or p_decision not in ('accepted','declined','cancelled') then
    raise exception 'invalid rest day decision' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':attendance-calculation',0));
  select * into v_o from public.rest_day_overtime where tenant_id=p_tenant_id and id=p_id for update;
  if not found then raise exception 'rest day invitation not found' using errcode='P0002'; end if;
  if p_decision='cancelled' then
    if not public.current_user_has_permission(p_tenant_id,'schedule.manage') then
      raise exception 'schedule.manage permission required' using errcode='42501';
    end if;
  elsif not exists(select 1 from public.employees e join public.tenant_memberships tm
      on tm.tenant_id=e.tenant_id and tm.user_id=e.auth_user_id and tm.status='active'
      where e.tenant_id=p_tenant_id and e.id=v_o.employee_id and e.auth_user_id=auth.uid() and e.status='active') then
    raise exception 'employee consent required' using errcode='42501';
  end if;
  if v_o.status=p_decision then return; end if;
  if not(v_o.status='pending' or (v_o.status='accepted' and p_decision='cancelled')) then
    raise exception 'rest day invitation already decided' using errcode='55000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':'||v_o.employee_id::text||':work-request',0));
  select statement_timestamp() at time zone timezone into v_now from public.tenants where id=p_tenant_id;
  if p_decision='accepted' then
    if not exists(select 1 from public.four_week_schedule_settings
      where tenant_id=p_tenant_id and overtime_enabled_at is not null) then
      raise exception 'rest day overtime setup required' using errcode='55000';
    end if;
    if v_o.prior_consent_note is null and (v_o.work_date+make_interval(mins=>v_o.start_minute)<=v_now
      or exists(select 1 from public.active_punch_records where tenant_id=p_tenant_id and employee_id=v_o.employee_id and work_date=v_o.work_date)) then
      raise exception 'rest day invitation expired' using errcode='55000';
    end if;
    perform public.assert_rest_day_overtime_schedule(p_tenant_id,v_o.employee_id,v_o.work_date);
    v_actual:=public.rest_day_overtime_minutes(p_tenant_id,v_o.employee_id,v_o.work_date);
    if v_o.prior_consent_note is not null and v_actual is null then
      raise exception 'historical rest day requires prior consent evidence and complete punches' using errcode='23514';
    end if;
    if public.rest_day_overtime_month_minutes(p_tenant_id,v_o.employee_id,v_o.work_date)
      +coalesce(v_actual,v_o.end_minute-v_o.start_minute-v_o.break_minutes)>2760
       and v_o.prior_consent_note is null then
      raise exception 'monthly overtime limit exceeded' using errcode='23514';
    end if;
  elsif v_o.status='accepted' and (
    exists(select 1 from public.active_punch_records where tenant_id=p_tenant_id and employee_id=v_o.employee_id and work_date=v_o.work_date)
    or exists(select 1 from public.punch_correction_requests r join public.punch_correction_decisions d
      on d.correction_request_id=r.id and d.tenant_id=r.tenant_id and d.decision='approved'
      where r.tenant_id=p_tenant_id and r.employee_id=v_o.employee_id and r.work_date=v_o.work_date)
  ) then
    raise exception 'rest day has attendance evidence' using errcode='23514';
  end if;
  perform 1 from public.payroll_periods where tenant_id=p_tenant_id and v_o.work_date between period_start and period_end order by id for update;
  if (p_decision='accepted' or v_o.status='accepted') and exists(select 1 from public.payroll_periods p
    where p.tenant_id=p_tenant_id and p.status<>'draft' and v_o.work_date between p.period_start and p.period_end) then
    raise exception 'rest day payroll already reviewed' using errcode='55000';
  end if;
  update public.rest_day_overtime set status=p_decision,decided_at=clock_timestamp(),decided_by=auth.uid() where id=p_id;
  if p_decision='accepted' or v_o.status='accepted' then
    update public.payroll_periods set attendance_refresh_required=true
      where tenant_id=p_tenant_id and v_o.work_date between period_start and period_end and calculated_at is not null;
  end if;
  insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,before_data,after_data)
    values(p_tenant_id,auth.uid(),'schedule.rest_day_'||p_decision,'rest_day_overtime',p_id::text,
      jsonb_build_object('status',v_o.status,'decided_by',v_o.decided_by,'decided_at',v_o.decided_at),
      jsonb_build_object('status',p_decision));
end $$;

revoke all on function public.rest_day_schedule_version(uuid,date,uuid),
  public.four_week_schedule_cells(uuid,date,date,uuid),public.get_four_week_schedule(uuid,date,uuid),
  public.enable_rest_day_overtime(uuid),public.rest_day_overtime_minutes(uuid,uuid,date),
  public.rest_day_overtime_month_minutes(uuid,uuid,date),public.assert_rest_day_overtime_schedule(uuid,uuid,date),
  public.invite_rest_day_overtime(uuid,uuid,jsonb),public.decide_rest_day_overtime(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.get_four_week_schedule(uuid,date,uuid),public.enable_rest_day_overtime(uuid),
  public.invite_rest_day_overtime(uuid,uuid,jsonb),public.decide_rest_day_overtime(uuid,uuid,text) to authenticated;
commit;
