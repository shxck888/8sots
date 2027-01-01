-- Keep monthly base pay intact and record each unpaid disaster day as its own
-- calculated deduction. Existing reviewed/locked entries and receipts are kept.
begin;

do $migration$
declare v_sql text; v_anchor text;
begin
  select pg_get_functiondef('public.calculate_payroll_draft(uuid,uuid)'::regprocedure) into v_sql;
  v_anchor := '  v_disaster_amount bigint;';
  if position(v_anchor in v_sql)=0 then raise exception 'disaster item variables anchor missing'; end if;
  v_sql := replace(v_sql,v_anchor,'  v_disaster_remaining bigint; v_disaster_day jsonb; v_disaster_item_amount bigint; v_disaster_amount bigint;');

  -- Retain the existing blocker and cap for amounts exceeding this period's
  -- base, so splitting the items cannot change the previous net pay.
  v_anchor := '      v_base:=greatest(0,v_base-v_disaster_amount);';
  if position(v_anchor in v_sql)=0 then raise exception 'disaster base deduction anchor missing'; end if;
  v_sql := replace(v_sql,v_anchor,'      v_disaster_remaining:=least(v_base,v_disaster_amount);');
  v_anchor := '    if v_cv.pay_basis=''monthly'' then';
  if position(v_anchor in v_sql)=0 then raise exception 'disaster remaining reset anchor missing'; end if;
  v_sql := replace(v_sql,v_anchor,'    v_disaster_remaining:=0;' || chr(10) || v_anchor);

  v_anchor := 'else case when v_disaster_amount>0 then ''本薪（已排除天災停班未出勤工資）'' else ''本薪'' end end, ''earning'', v_base';
  if position(v_anchor in v_sql)=0 then raise exception 'disaster base label anchor missing'; end if;
  v_sql := replace(v_sql,v_anchor,'else ''本薪'' end, ''earning'', v_base');

  v_anchor := 'source in (''compensation_version'', ''work_request'', ''statutory'')';
  if position(v_anchor in v_sql)=0 then raise exception 'disaster item cleanup anchor missing'; end if;
  v_sql := replace(v_sql,v_anchor,'source in (''compensation_version'', ''work_request'', ''statutory'', ''natural_disaster'')');

  v_anchor := '    if v_overtime_amount > 0 then insert into public.payroll_items';
  if position(v_anchor in v_sql)=0 then raise exception 'disaster item insertion anchor missing'; end if;
  v_sql := replace(v_sql,v_anchor,$body$
    for v_disaster_day in select value from jsonb_array_elements(v_disaster_days)
    loop
      v_disaster_item_amount:=least(v_disaster_remaining,(v_disaster_day->>'unissued_cents')::bigint);
      if v_disaster_item_amount>0 then
        insert into public.payroll_items(tenant_id,payroll_entry_id,code,name,kind,amount_cents,source)
        values(p_tenant_id,v_entry,'DISASTER_UNPAID_'||(v_disaster_day->>'work_date'),
          (v_disaster_day->>'work_date')||' 天災停班未出勤工資','deduction',v_disaster_item_amount,'natural_disaster');
        v_disaster_remaining:=v_disaster_remaining-v_disaster_item_amount;
      end if;
    end loop;
    if v_overtime_amount > 0 then insert into public.payroll_items$body$);
  execute v_sql;
end $migration$;

-- Administrators explicitly recalculate drafts to adopt the new item layout.
-- Merely installing this migration never changes financial records.
commit;
