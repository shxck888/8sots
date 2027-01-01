begin;
-- Recalculating payroll must calculate attendance first. A published day off
-- deliberately produces no work-day row; mixing that run with older rows
-- resurrected obsolete missing-punch exceptions and scheduled hours.
do $migration$
declare v_sql text;v_anchor text;
begin
 select pg_get_functiondef('public.calculate_payroll_draft(uuid,uuid)'::regprocedure) into v_sql;
 v_anchor:='  v_count integer;';
 if position(v_anchor in v_sql)=0 then raise exception 'payroll attendance run declaration missing';end if;
 v_sql:=replace(v_sql,v_anchor,'  v_payroll_attendance_runs uuid[]:=''{}''::uuid[]; v_attendance_from date; v_attendance_to date;'||chr(10)||v_anchor);
 v_anchor:='  select * into v_period from public.payroll_periods where tenant_id = p_tenant_id and id = p_period_id for update;';
 if position(v_anchor in v_sql)=0 then raise exception 'payroll attendance lock anchor missing';end if;
 v_sql:=replace(v_sql,v_anchor,$body$
  if not public.current_user_has_permission(p_tenant_id,'attendance.manage') then
    raise exception 'attendance.manage permission required to refresh payroll' using errcode='42501';
  end if;
  -- Match publication, correction approval and signing lock order.
  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':attendance-calculation',0));
$body$||v_anchor);
 v_anchor:='  if v_period.status <> ''draft'' then raise exception ''only draft payroll can be recalculated'' using errcode = ''55000''; end if;';
 if position(v_anchor in v_sql)=0 then raise exception 'payroll draft guard anchor missing';end if;
 v_sql:=replace(v_sql,v_anchor,$body$
$body$||v_anchor||$body$
  v_attendance_from:=v_period.period_start;
  while v_attendance_from<=v_period.period_end loop
    v_attendance_to:=least(v_attendance_from+31,v_period.period_end);
    v_payroll_attendance_runs:=array_append(v_payroll_attendance_runs,
      public.calculate_attendance(p_tenant_id,v_attendance_from,v_attendance_to));
    v_attendance_from:=v_attendance_to+1;
  end loop;
$body$);
 v_anchor:='and ad.work_date between v_period.period_start and v_period.period_end';
 if position(v_anchor in v_sql)=0 then raise exception 'payroll attendance snapshot filter missing';end if;
 v_sql:=replace(v_sql,v_anchor,v_anchor||' and ad.calculation_run_id=any(v_payroll_attendance_runs)');
 v_anchor:='''days'', coalesce(jsonb_agg(to_jsonb(d) order by d.work_date), ''[]''::jsonb)';
 if position(v_anchor in v_sql)=0 then raise exception 'payroll attendance provenance missing';end if;
 v_sql:=replace(v_sql,v_anchor,'''calculation_run_ids'',to_jsonb(v_payroll_attendance_runs), '||v_anchor);
 execute v_sql;

 -- Ordinary shift/day-off publications also invalidate calculated drafts and
 -- reviewed payroll. Locked payroll and receipt history remain untouched.
 select pg_get_functiondef('public.publish_schedule(uuid,uuid)'::regprocedure) into v_sql;
 v_anchor:=' perform public.publish_schedule_without_leave(p_tenant_id,p_schedule_version_id);';
 if position(v_anchor in v_sql)=0 then raise exception 'schedule publication freshness anchor missing';end if;
 execute replace(v_sql,v_anchor,v_anchor||$body$
 update public.payroll_periods set attendance_refresh_required=true
 where tenant_id=p_tenant_id and status<>'locked' and calculated_at is not null
   and period_start<=v_schedule.period_end and period_end>=v_schedule.period_start;
$body$);
end $migration$;
commit;
