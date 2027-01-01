begin;

alter table public.attendance_days alter column created_at set default clock_timestamp();

-- Separate system evidence from employee GPS/QR punches. A parent is never
-- edited or impersonated, and unique origins make the backfill idempotent.
create table public.automatic_meal_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  employee_id uuid not null,
  work_date date not null,
  origin_punch_id uuid unique,
  origin_correction_id uuid unique,
  started_at timestamptz not null,
  planned_end_at timestamptz not null,
  creation_reason text not null check(creation_reason in ('automatic','approved_correction','historical_backfill')),
  created_at timestamptz not null default clock_timestamp(),
  foreign key(tenant_id,employee_id) references public.employees(tenant_id,id),
  foreign key(tenant_id,origin_punch_id) references public.punch_records(tenant_id,id),
  foreign key(tenant_id,origin_correction_id) references public.punch_correction_requests(tenant_id,id),
  check(num_nonnulls(origin_punch_id,origin_correction_id)=1),
  check(planned_end_at=started_at+interval '30 minutes')
);
create index automatic_meal_employee_date on public.automatic_meal_events(tenant_id,employee_id,work_date);
alter table public.automatic_meal_events enable row level security;
revoke all on public.automatic_meal_events from public,anon,authenticated;

create function public.capture_automatic_meal_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare r public.punch_correction_requests%rowtype;
begin
  if tg_table_name='punch_records' then
    if new.starts_afternoon_meal then
      insert into public.automatic_meal_events(tenant_id,employee_id,work_date,origin_punch_id,started_at,planned_end_at,creation_reason)
      values(new.tenant_id,new.employee_id,new.work_date,new.id,new.occurred_at,new.occurred_at+interval '30 minutes','automatic')
      on conflict(origin_punch_id) do nothing;
    end if;
  elsif new.decision='approved' then
    select * into r from public.punch_correction_requests where tenant_id=new.tenant_id and id=new.correction_request_id;
    if r.punch_action='lunch_end' and (r.starts_afternoon_meal or exists(
      select 1 from public.automatic_meal_events m where m.tenant_id=r.tenant_id and m.employee_id=r.employee_id and m.work_date=r.work_date
    )) then
      insert into public.automatic_meal_events(tenant_id,employee_id,work_date,origin_correction_id,started_at,planned_end_at,creation_reason)
      values(r.tenant_id,r.employee_id,r.work_date,r.id,r.proposed_occurred_at,r.proposed_occurred_at+interval '30 minutes','approved_correction')
      on conflict(origin_correction_id) do nothing;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.capture_automatic_meal_event() from public,anon,authenticated;
create trigger capture_punch_automatic_meal after insert on public.punch_records for each row execute function public.capture_automatic_meal_event();
create trigger capture_approved_automatic_meal after insert on public.punch_correction_decisions for each row execute function public.capture_automatic_meal_event();

insert into public.automatic_meal_events(tenant_id,employee_id,work_date,origin_punch_id,started_at,planned_end_at,creation_reason)
select tenant_id,employee_id,work_date,id,occurred_at,occurred_at+interval '30 minutes','historical_backfill'
from public.punch_records where starts_afternoon_meal on conflict(origin_punch_id) do nothing;
insert into public.automatic_meal_events(tenant_id,employee_id,work_date,origin_correction_id,started_at,planned_end_at,creation_reason)
select r.tenant_id,r.employee_id,r.work_date,r.id,r.proposed_occurred_at,r.proposed_occurred_at+interval '30 minutes','historical_backfill'
from public.punch_correction_requests r join public.punch_correction_decisions d on d.tenant_id=r.tenant_id and d.correction_request_id=r.id and d.decision='approved'
where r.punch_action='lunch_end' and (r.starts_afternoon_meal or exists(
  select 1 from public.automatic_meal_events m where m.tenant_id=r.tenant_id and m.employee_id=r.employee_id and m.work_date=r.work_date
)) on conflict(origin_correction_id) do nothing;

create or replace function public.meal_break_intervals(p_tenant_id uuid,p_employee_id uuid,p_work_date date)
returns table(starts_at timestamptz,ends_at timestamptz) language sql stable security definer set search_path='' as $$
  with corrections as (
    select distinct on(r.punch_action) r.id,r.punch_action,r.proposed_occurred_at occurred_at,
      r.starts_afternoon_meal or exists(select 1 from public.automatic_meal_events m where m.origin_correction_id=r.id) starts_afternoon_meal
    from public.punch_correction_requests r
    join public.punch_correction_decisions d on d.tenant_id=r.tenant_id and d.correction_request_id=r.id and d.decision='approved'
    where r.tenant_id=p_tenant_id and r.employee_id=p_employee_id and r.work_date=p_work_date and r.punch_action is not null
    order by r.punch_action,d.decided_at desc,d.id desc
  ), events as (
    select pr.punch_action,pr.occurred_at,pr.starts_afternoon_meal from public.active_punch_records pr
    where pr.tenant_id=p_tenant_id and pr.employee_id=p_employee_id and pr.work_date=p_work_date
      and not exists(select 1 from corrections c where c.punch_action=pr.punch_action)
    union all select punch_action,occurred_at,starts_afternoon_meal from corrections
  ), effective_events as (
    select * from events where punch_action is distinct from 'meal_afternoon'
      or not exists(select 1 from events automatic where automatic.starts_afternoon_meal)
  ), ordered as (
    select *,lead(occurred_at) over(order by occurred_at,punch_action) next_at from effective_events
  ) select occurred_at,least(occurred_at+interval '30 minutes',coalesce(next_at,occurred_at+interval '30 minutes'))
  from ordered where punch_action in ('meal_morning','meal_afternoon') or starts_afternoon_meal;
$$;

-- A self reader may request only their own employee; managers stay tenant-scoped.
create function public.get_automatic_meal_records(p_tenant_id uuid,p_date_from date,p_date_to date,p_employee_id uuid default null)
returns table(id uuid,employee_id uuid,work_date date,started_at timestamptz,resumes_at timestamptz,origin_punch_id uuid,origin_correction_id uuid)
language plpgsql stable security definer set search_path='' as $$
declare v_manager boolean;
begin
  v_manager:=public.current_user_has_permission(p_tenant_id,'attendance.manage');
  if not v_manager and not exists(select 1 from public.employees e join public.tenant_memberships tm on tm.tenant_id=e.tenant_id and tm.user_id=auth.uid() and tm.status='active'
    where e.tenant_id=p_tenant_id and e.id=p_employee_id and e.auth_user_id=auth.uid()) then
    raise exception 'attendance permission required' using errcode='42501';
  end if;
  if p_date_from is null or p_date_to is null or p_date_to<p_date_from or p_date_to-p_date_from>366 then
    raise exception 'invalid automatic meal range' using errcode='22023';
  end if;
  return query select m.id,m.employee_id,m.work_date,m.started_at,b.ends_at,m.origin_punch_id,m.origin_correction_id
    from public.automatic_meal_events m
    cross join lateral public.meal_break_intervals(m.tenant_id,m.employee_id,m.work_date) b
    where m.tenant_id=p_tenant_id and (p_employee_id is null or m.employee_id=p_employee_id)
      and m.work_date between p_date_from and p_date_to and b.starts_at=m.started_at
      and (
        (m.origin_punch_id is not null and exists(select 1 from public.active_punch_records p where p.id=m.origin_punch_id)
          and not exists(select 1 from public.punch_correction_requests r join public.punch_correction_decisions d on d.correction_request_id=r.id and d.decision='approved'
            where r.tenant_id=m.tenant_id and r.employee_id=m.employee_id and r.work_date=m.work_date and r.punch_action='lunch_end'))
        or m.origin_correction_id=(select r.id from public.punch_correction_requests r join public.punch_correction_decisions d on d.correction_request_id=r.id and d.decision='approved'
          where r.tenant_id=m.tenant_id and r.employee_id=m.employee_id and r.work_date=m.work_date and r.punch_action='lunch_end'
          order by d.decided_at desc,d.id desc limit 1)
      ) order by m.started_at,m.id;
end;
$$;
revoke all on function public.get_automatic_meal_records(uuid,date,date,uuid) from public,anon,authenticated;
grant execute on function public.get_automatic_meal_records(uuid,date,date,uuid) to authenticated;

do $migration$
declare v_sql text;v_anchor text;
begin
  select pg_get_functiondef('public.calculate_attendance_v1(uuid,date,date)'::regprocedure) into v_sql;
  v_sql:=replace(v_sql,'v_in_at timestamptz;', 'v_recorded_in_at timestamptz; v_in_at timestamptz;');
  v_anchor:='      v_actual:=case when v_in_at is not null';
  if position(v_anchor in v_sql)=0 then raise exception 'automatic meal work start anchor missing';end if;
  v_sql:=replace(v_sql,v_anchor,$body$
      v_recorded_in_at:=v_in_at;
      if v_in_at is not null and exists(select 1 from public.automatic_meal_events m
        where m.tenant_id=p_tenant_id and m.employee_id=v_item.employee_id and m.work_date=v_item.work_date
          and (m.origin_punch_id=v_in_punch or m.origin_correction_id=v_in_correction)) then
        select greatest(v_in_at,coalesce(max(b.ends_at),v_in_at)) into v_in_at
        from public.meal_break_intervals(p_tenant_id,v_item.employee_id,v_item.work_date) b where b.starts_at=v_in_at;
      end if;
      v_actual:=case when v_in_at is not null$body$);
  -- Starting the agreed automatic meal does not itself mean late arrival.
  v_sql:=replace(v_sql,'v_in_correction is null and v_in_at>','v_in_correction is null and v_recorded_in_at>');
  v_sql:=replace(v_sql,'extract(epoch from(v_in_at-v_scheduled_start))','extract(epoch from(v_recorded_in_at-v_scheduled_start))');
  execute v_sql;
end;
$migration$;

commit;
