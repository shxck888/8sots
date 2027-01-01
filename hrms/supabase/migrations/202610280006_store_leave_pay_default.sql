begin;
-- The leave type also appears in the existing request centre. Give it an
-- explicit paid rule so ordinary approved requests use the same full-pay policy.
do $migration$
declare v_sql text;v_anchor text;
begin
  select pg_get_functiondef('public.save_natural_disaster_day(uuid,date,text,text,jsonb)'::regprocedure) into v_sql;
  v_anchor:='        if v_leave_type is null then raise exception ''active annual leave type required'' using errcode=''23514'';end if;';
  if position(v_anchor in v_sql)=0 then raise exception 'store paid rule anchor missing';end if;
  execute replace(v_sql,v_anchor,v_anchor||$body$
        if v_row.status='store_annual_leave' then
          insert into public.leave_pay_rule_versions(tenant_id,leave_type_id,effective_from,paid_ratio_ppm,note,created_by)
            values(p_tenant_id,v_leave_type,p_work_date,1000000,'店內年假工資照給，不設額度、不扣法定特休',auth.uid())
            on conflict(tenant_id,leave_type_id,effective_from) do nothing;
        end if;$body$);
end $migration$;
commit;
