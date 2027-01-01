-- Read-only context for attendance managers. Only published schedules and the
-- selected employee's request status are exposed; reasons/attachments stay private.
begin;

create function public.get_employee_attendance_context(
  p_tenant_id uuid, p_employee_id uuid, p_date_from date, p_date_to date
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_result jsonb;
begin
  if not public.current_user_has_permission(p_tenant_id,'attendance.manage') then
    raise exception 'attendance.manage permission required' using errcode='42501';
  end if;
  if p_date_from is null or p_date_to is null or p_date_to<p_date_from or p_date_to-p_date_from>30 then
    raise exception 'attendance context range must be at most 31 days' using errcode='22023';
  end if;
  if not exists(select 1 from public.employees where tenant_id=p_tenant_id and id=p_employee_id) then
    raise exception 'employee not found' using errcode='P0002';
  end if;

  with dates as (
    select p_date_from+n as work_date from generate_series(0,p_date_to-p_date_from) n
  ) select coalesce(jsonb_agg(jsonb_build_object(
    'date',d.work_date,
    'schedule',case when sa.id is null then null else jsonb_build_object(
      'kind',case when sa.is_store_closed then 'store_closed' when sa.is_day_off then 'day_off' else 'work' end,
      'shiftName',s.name,
      'segments',coalesce((select jsonb_agg(jsonb_build_object('startMinute',ss.start_minute,'endMinute',ss.end_minute)
        order by ss.segment_order) from public.shift_segments ss where ss.tenant_id=p_tenant_id and ss.shift_id=sa.shift_id),'[]'::jsonb)
    ) end,
    'holiday',case when h.id is null then null else jsonb_build_object('name',h.name,'kind',h.kind) end,
    'disaster',case when nd.status is null or nd.status='unchanged' then null else jsonb_build_object('name',nd.name,'status',nd.status) end,
    'requests',coalesce(requests.items,'[]'::jsonb)
  ) order by d.work_date),'[]'::jsonb) into v_result
  from dates d
  left join lateral (
    select sa.* from public.schedule_assignments sa
    join public.schedule_versions sv on sv.tenant_id=sa.tenant_id and sv.id=sa.schedule_version_id and sv.status='published'
    where sa.tenant_id=p_tenant_id and sa.employee_id=p_employee_id and sa.work_date=d.work_date
    order by sv.published_at desc nulls last,sv.version desc,sv.id desc limit 1
  ) sa on true
  left join public.shifts s on s.tenant_id=p_tenant_id and s.id=sa.shift_id
  left join public.holiday_calendar_entries h on h.tenant_id=p_tenant_id and h.holiday_date=d.work_date
  left join lateral (
    select nd.name,ne.status from public.natural_disaster_day_versions nd
    left join public.natural_disaster_employee_versions ne on ne.tenant_id=nd.tenant_id and ne.day_version_id=nd.id and ne.employee_id=p_employee_id
    where nd.tenant_id=p_tenant_id and nd.work_date=d.work_date order by nd.created_at desc,nd.id desc limit 1
  ) nd on true
  left join lateral (
    select jsonb_agg(jsonb_build_object(
      'id',r.id,'kind',r.kind,'label',r.label,'status',r.status,
      'startsAt',r.starts_at,'endsAt',r.ends_at,'timezone',r.timezone,
      'decidedAt',r.decided_at,'reviewer',(select e.full_name from public.employees e
        where e.tenant_id=p_tenant_id and e.auth_user_id=r.decided_by order by e.created_at,e.id limit 1)
    ) order by r.starts_at,r.id) items from (
      select wr.id,wr.request_type::text kind,
        case when wr.request_type='leave' then coalesce(lt.name,'請假') else '加班' end label,
        case when ww.id is not null then 'withdrawn' else coalesce(wd.decision::text,'pending') end status,
        wr.starts_at,wr.ends_at,wr.timezone,wd.decided_at,wd.decided_by
      from public.work_requests wr
      left join public.leave_types lt on lt.tenant_id=wr.tenant_id and lt.id=wr.leave_type_id
      left join public.work_request_decisions wd on wd.tenant_id=wr.tenant_id and wd.work_request_id=wr.id
      left join public.work_request_withdrawals ww on ww.tenant_id=wr.tenant_id and ww.work_request_id=wr.id
      where wr.tenant_id=p_tenant_id and wr.employee_id=p_employee_id
        and wr.starts_at<((d.work_date+1)::timestamp at time zone wr.timezone)
        and wr.ends_at>(d.work_date::timestamp at time zone wr.timezone)
      union all
      select cr.id,'correction',case cr.punch_action
        when 'clock_in' then '補卡 · 上班' when 'clock_out' then '補卡 · 下班'
        when 'lunch_start' then '補卡 · 開始午休' when 'lunch_end' then '補卡 · 午休結束'
        when 'meal_start' then '補卡 · 開始吃飯' when 'meal_end' then '補卡 · 吃飯結束'
        else '補卡' end,
        coalesce(cd.decision::text,'pending'),cr.proposed_occurred_at,cr.proposed_occurred_at,cr.timezone,cd.decided_at,cd.decided_by
      from public.punch_correction_requests cr
      left join public.punch_correction_decisions cd on cd.tenant_id=cr.tenant_id and cd.correction_request_id=cr.id
      where cr.tenant_id=p_tenant_id and cr.employee_id=p_employee_id and cr.work_date=d.work_date
    ) r
  ) requests on true;
  return v_result;
end $$;

revoke all on function public.get_employee_attendance_context(uuid,uuid,date,date) from public,anon,authenticated;
grant execute on function public.get_employee_attendance_context(uuid,uuid,date,date) to authenticated;
commit;
