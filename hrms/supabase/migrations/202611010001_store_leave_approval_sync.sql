begin;

-- Keep the existing decision, proof checks, annual-leave allocation and audit
-- history. Ordinary store leave needs the same refresh as disaster-day leave.
do $migration$
declare v_sql text; v_anchor text;
begin
  select pg_get_functiondef('public.decide_work_request(uuid,uuid,public.work_request_decision_type,text)'::regprocedure) into v_sql;
  v_anchor := 'declare v_decision_id uuid;';
  if position(v_anchor in v_sql)=0 then raise exception 'store leave decision declaration missing'; end if;
  v_sql:=replace(v_sql,v_anchor,v_anchor||$body$
  v_store_request public.work_requests%rowtype;
  v_leave_date date; v_period record; v_synced boolean:=false;
$body$);
  v_anchor := '  insert into public.work_request_decisions';
  if position(v_anchor in v_sql)=0 then raise exception 'store leave decision insertion missing'; end if;
  v_sql:=replace(v_sql,v_anchor,$body$
  if p_decision='approved' then
    select wr.* into v_store_request from public.work_requests wr
    join public.leave_types lt on lt.tenant_id=wr.tenant_id and lt.id=wr.leave_type_id
    where wr.tenant_id=p_tenant_id and wr.id=p_request_id
      and wr.request_type='leave' and lt.code='STORE_ANNUAL';
    if v_store_request.id is not null then
      v_leave_date:=(v_store_request.starts_at at time zone v_store_request.timezone)::date;
      perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':attendance-calculation',0));
    end if;
  end if;
$body$||v_anchor);
  v_anchor := '  return v_decision_id;';
  if position(v_anchor in v_sql)=0 then raise exception 'store leave decision return missing'; end if;
  v_sql:=replace(v_sql,v_anchor,$body$
  if v_store_request.id is not null then
    -- A request reviewer must not acquire attendance or payroll permissions.
    -- Reviewed payroll stays frozen and must be returned to draft explicitly.
    update public.payroll_periods set attendance_refresh_required=true
    where tenant_id=p_tenant_id and status<>'locked' and calculated_at is not null
      and v_leave_date between period_start and period_end;
    if public.current_user_has_permission(p_tenant_id,'attendance.manage') then
      begin
        perform public.calculate_attendance(p_tenant_id,v_leave_date,v_leave_date);
        v_synced:=true;
      exception when others then
        insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,after_data)
        values(p_tenant_id,auth.uid(),'attendance.store_leave_refresh_required','work_request',p_request_id::text,
          jsonb_build_object('reason','attendance_recalculation_failed','work_date',v_leave_date));
      end;
    else
      insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,after_data)
      values(p_tenant_id,auth.uid(),'attendance.store_leave_refresh_required','work_request',p_request_id::text,
        jsonb_build_object('reason','attendance_permission_required','work_date',v_leave_date));
    end if;
    if v_synced and public.current_user_has_permission(p_tenant_id,'payroll.manage') then
      for v_period in select id from public.payroll_periods
        where tenant_id=p_tenant_id and status='draft' and calculated_at is not null
          and v_leave_date between period_start and period_end
        order by period_start,id for update
      loop
        begin
          perform public.calculate_payroll_draft(p_tenant_id,v_period.id);
        exception when others then
          -- Valid leave remains approved; the stale guard blocks signing until
          -- payroll setup is fixed and the draft is recalculated successfully.
          insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,after_data)
          values(p_tenant_id,auth.uid(),'payroll.attendance_refresh_required','payroll_period',v_period.id::text,
            jsonb_build_object('work_request_id',p_request_id,'reason','payroll_recalculation_failed'));
        end;
      end loop;
    end if;
  end if;
$body$||v_anchor);
  execute v_sql;
end $migration$;

commit;
