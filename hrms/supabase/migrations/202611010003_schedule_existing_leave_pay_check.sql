begin;
-- An independently approved request may be reused only with full-pay coverage.
do $migration$
declare v_sql text;v_anchor text:='  insert into public.schedule_leave_links(';
begin
 select pg_get_functiondef('public.publish_schedule(uuid,uuid)'::regprocedure) into v_sql;
 if position(v_anchor in v_sql)=0 then raise exception 'schedule leave link insertion missing';end if;
 execute replace(v_sql,v_anchor,$body$
  select lp.paid_ratio_ppm into v_rule from public.work_requests wr
   join lateral(select paid_ratio_ppm from public.leave_pay_rule_versions
    where tenant_id=p_tenant_id and leave_type_id=wr.leave_type_id and effective_from<=v_cell.work_date
    order by effective_from desc,created_at desc,id desc limit 1) lp on true where wr.id=v_request;
  if v_rule is distinct from 1000000 then raise exception 'schedule leave must be fully paid' using errcode='23514';end if;
$body$||v_anchor);
end $migration$;
commit;
