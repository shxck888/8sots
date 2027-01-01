begin;

-- An approved explicit correction replaces that action for calculation only.
-- Raw punches and every decision remain immutable evidence. Legacy unlabelled
-- corrections retain their original pairing rules because their segment is unknown.
create or replace view public.attendance_punch_records as
select pr.* from public.active_punch_records pr
where (pr.punch_action is null or pr.punch_action not in ('meal_morning','meal_afternoon','meal_end'))
and not exists (
  select 1 from public.punch_correction_requests r
  join public.punch_correction_decisions d on d.tenant_id=r.tenant_id and d.correction_request_id=r.id and d.decision='approved'
  where r.tenant_id=pr.tenant_id and r.employee_id=pr.employee_id and r.work_date=pr.work_date
    and r.punch_action=pr.punch_action
);

create or replace view public.attendance_correction_requests as
select r.* from public.punch_correction_requests r
where (r.punch_action is null or r.punch_action not in ('meal_morning','meal_afternoon','meal_end'))
and (r.punch_action is null or r.id=(
  select other.id from public.punch_correction_requests other
  join public.punch_correction_decisions d on d.tenant_id=other.tenant_id and d.correction_request_id=other.id and d.decision='approved'
  where other.tenant_id=r.tenant_id and other.employee_id=r.employee_id
    and other.work_date=r.work_date and other.punch_action=r.punch_action
  order by d.decided_at desc,d.id desc limit 1
));
revoke all on public.attendance_punch_records,public.attendance_correction_requests from public,anon,authenticated;

-- Meals use the same approved-action precedence, including interrupted meals
-- and the existing automatic afternoon meal marker.
create or replace function public.meal_break_intervals(p_tenant_id uuid,p_employee_id uuid,p_work_date date)
returns table(starts_at timestamptz,ends_at timestamptz) language sql stable security definer set search_path='' as $$
  with corrections as (
    select distinct on(r.punch_action) r.punch_action,r.proposed_occurred_at occurred_at,r.starts_afternoon_meal
    from public.punch_correction_requests r
    join public.punch_correction_decisions d on d.tenant_id=r.tenant_id and d.correction_request_id=r.id and d.decision='approved'
    where r.tenant_id=p_tenant_id and r.employee_id=p_employee_id and r.work_date=p_work_date and r.punch_action is not null
    order by r.punch_action,d.decided_at desc,d.id desc
  ), events as (
    select pr.punch_action,pr.occurred_at,pr.starts_afternoon_meal from public.active_punch_records pr
    where pr.tenant_id=p_tenant_id and pr.employee_id=p_employee_id and pr.work_date=p_work_date
      and not exists(select 1 from corrections c where c.punch_action=pr.punch_action)
    union all select * from corrections
  ), effective_events as (
    select * from events where punch_action is distinct from 'meal_afternoon'
      or not exists(select 1 from events automatic where automatic.starts_afternoon_meal)
  ), ordered as (
    select *,lead(occurred_at) over(order by occurred_at,punch_action) next_at from effective_events
  ) select occurred_at,least(occurred_at+interval '30 minutes',coalesce(next_at,occurred_at+interval '30 minutes'),statement_timestamp())
  from ordered where punch_action in ('meal_morning','meal_afternoon') or starts_afternoon_meal;
$$;

alter table public.payroll_periods add column attendance_refresh_required boolean not null default false;

do $migration$
declare v_sql text; v_anchor text;
begin
  select pg_get_functiondef('public.calculate_attendance_v1(uuid,date,date)'::regprocedure) into v_sql;
  v_anchor:='  select timezone into v_timezone';
  if position(v_anchor in v_sql)=0 then raise exception 'attendance serialization anchor missing'; end if;
  v_sql:=replace(v_sql,v_anchor,'  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||'':attendance-calculation'',0));'||chr(10)||v_anchor);
  v_anchor:='v_late:=case when v_in_at>';
  if position(v_anchor in v_sql)=0 then raise exception 'correction late anchor missing'; end if;
  v_sql:=replace(v_sql,v_anchor,'v_late:=case when v_in_correction is null and v_in_at>');
  v_anchor:='v_early:=case when v_out_at<';
  if position(v_anchor in v_sql)=0 then raise exception 'correction early anchor missing'; end if;
  v_sql:=replace(v_sql,v_anchor,'v_early:=case when v_out_correction is null and v_out_at<');
  v_anchor:='then v_out_at-v_in_at else';
  if position(v_anchor in v_sql)=0 then raise exception 'correction actual minutes anchor missing'; end if;
  v_sql:=replace(v_sql,v_anchor,'or v_in_correction is not null or v_out_correction is not null then v_out_at-v_in_at else');
  -- Several approvals can be processed in one transaction; newest run wins.
  v_anchor:='returning id into v_run_id;';
  if position(v_anchor in v_sql)=0 then raise exception 'attendance run anchor missing'; end if;
  v_sql:=replace(v_sql,v_anchor,v_anchor||' update public.attendance_calculation_runs set calculated_at=clock_timestamp() where id=v_run_id;');
  execute v_sql;

  select pg_get_functiondef('public.calculate_attendance(uuid,date,date)'::regprocedure) into v_sql;
  v_anchor:='  return v_run_id;';
  if position(v_anchor in v_sql)=0 then raise exception 'attendance refresh anchor missing'; end if;
  v_sql:=replace(v_sql,v_anchor,$body$
  update public.payroll_periods pp set attendance_refresh_required=true
  where pp.tenant_id=p_tenant_id and pp.status<>'locked' and pp.calculated_at is not null
    and pp.period_start<=p_date_to and pp.period_end>=p_date_from;
  return v_run_id;$body$);
  execute v_sql;

  select pg_get_functiondef('public.calculate_payroll_draft(uuid,uuid)'::regprocedure) into v_sql;
  v_anchor:='set calculated_at = clock_timestamp(),';
  if position(v_anchor in v_sql)=0 then raise exception 'payroll refresh reset anchor missing'; end if;
  execute replace(v_sql,v_anchor,'set attendance_refresh_required=false, calculated_at = clock_timestamp(),');

  select pg_get_functiondef('public.set_payroll_period_status(uuid,uuid,public.payroll_period_status)'::regprocedure) into v_sql;
  v_anchor:='  if p_status in (''reviewed'',''locked'') then';
  if position(v_anchor in v_sql)=0 then raise exception 'payroll stale guard anchor missing'; end if;
  execute replace(v_sql,v_anchor,$body$
  if p_status in ('reviewed','locked') and v_period.attendance_refresh_required then
    raise exception 'attendance changed; recalculate payroll before review or lock' using errcode='23514';
  end if;
  if p_status in ('reviewed','locked') then$body$);
end;
$migration$;

create or replace function public.decide_punch_correction(
  p_tenant_id uuid,p_request_id uuid,p_decision public.punch_correction_decision_type,p_review_note text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_decision_id uuid; v_request public.punch_correction_requests%rowtype; v_period record;
begin
  if not public.current_user_has_permission(p_tenant_id,'attendance.manage') then
    raise exception 'attendance.manage permission required' using errcode='42501';
  end if;
  select * into v_request from public.punch_correction_requests where tenant_id=p_tenant_id and id=p_request_id for update;
  if v_request.id is null then raise exception 'correction request not found' using errcode='P0002'; end if;
  if p_review_note is not null and char_length(trim(p_review_note))>500 then
    raise exception 'review note too long' using errcode='22023';
  end if;
  if p_decision='approved' then
    perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':attendance-calculation',0));
  end if;
  insert into public.punch_correction_decisions(tenant_id,correction_request_id,decision,review_note,decided_by)
  values(p_tenant_id,p_request_id,p_decision,nullif(trim(p_review_note),''),auth.uid()) returning id into v_decision_id;
  insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,after_data)
  values(p_tenant_id,auth.uid(),'punch_correction.'||p_decision::text,'punch_correction_request',p_request_id::text,
    jsonb_build_object('decision_id',v_decision_id,'decision',p_decision));
  if p_decision='approved' then
    perform public.calculate_attendance(p_tenant_id,v_request.work_date,v_request.work_date);
    -- An attendance reviewer cannot gain payroll privileges through approval.
    -- Authorized payroll managers also refresh already-calculated drafts.
    if public.current_user_has_permission(p_tenant_id,'payroll.manage') then
      for v_period in select id from public.payroll_periods
        where tenant_id=p_tenant_id and status='draft' and calculated_at is not null
          and v_request.work_date between period_start and period_end
        order by period_start for update
      loop
        begin
          perform public.calculate_payroll_draft(p_tenant_id,v_period.id);
        exception when others then
          -- Keep the approved attendance and require an explicit retry of the
          -- draft, rather than rejecting a valid correction for payroll setup.
          insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,after_data)
          values(p_tenant_id,auth.uid(),'payroll.attendance_refresh_required','payroll_period',v_period.id::text,
            jsonb_build_object('correction_request_id',p_request_id,'reason','payroll_recalculation_failed'));
        end;
      end loop;
    end if;
  end if;
  return v_decision_id;
exception when unique_violation then
  raise exception 'correction request already decided' using errcode='55000';
end;
$$;

commit;
