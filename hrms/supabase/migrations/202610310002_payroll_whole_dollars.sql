-- Round payable items before aggregating, retaining cents as the storage unit.
-- Existing drafts adopt the rule on recalculation or manual adjustment;
-- installing this migration does not rewrite reviewed/locked payroll or receipts.
begin;

do $migration$
declare v_sql text; v_anchor text; v_function text; v_entry text;
begin
  -- Disaster day previews, evidence and deductions use the same daily amount.
  foreach v_function in array array[
    'public.natural_disaster_payroll_effects(uuid,uuid,date,date)',
    'public.get_natural_disaster_day(uuid,date)'
  ] loop
    select pg_get_functiondef(v_function::regprocedure) into v_sql;
    v_anchor := 'round(b.monthly_salary_cents::numeric/30)::bigint';
    if position(v_anchor in v_sql)=0 then raise exception 'daily wage rounding anchor missing: %',v_function; end if;
    execute replace(v_sql,v_anchor,'round(b.monthly_salary_cents::numeric/3000)::bigint*100');
  end loop;

  -- Normalize both adjustment entry points so retries compare the amount that
  -- was actually stored and audit records describe that same whole-dollar sum.
  foreach v_function in array array[
    'public.add_payroll_adjustment(uuid,uuid,public.payroll_item_kind,text,bigint,text)',
    'public.add_payroll_adjustment_once(uuid,uuid,public.payroll_item_kind,text,bigint,text,uuid)'
  ] loop
    select pg_get_functiondef(v_function::regprocedure) into v_sql;
    v_anchor := 'begin' || chr(10);
    if position(v_anchor in v_sql)=0 then raise exception 'adjustment rounding anchor missing: %',v_function; end if;
    execute replace(v_sql,v_anchor,v_anchor || $body$
  if p_amount_cents between 1 and 1000000000 then
    p_amount_cents:=round(p_amount_cents::numeric/100)::bigint*100;
  end if;
$body$);
  end loop;

  -- Sum individually rounded items, including any older manual adjustments.
  foreach v_function in array array[
    'public.calculate_payroll_draft(uuid,uuid)',
    'public.add_payroll_adjustment(uuid,uuid,public.payroll_item_kind,text,bigint,text)',
    'public.remove_payroll_adjustment(uuid,uuid)'
  ] loop
    select pg_get_functiondef(v_function::regprocedure) into v_sql;
    v_entry := case when v_function like '%calculate_payroll_draft%' then 'v_entry'
      when v_function like '%remove_payroll_adjustment%' then 'v_item.payroll_entry_id' else 'p_entry_id' end;
    v_anchor := '    update public.payroll_entries pe set gross_cents';
    if position(v_anchor in v_sql)=0 then v_anchor := '  update public.payroll_entries pe set gross_cents'; end if;
    if position(v_anchor in v_sql)=0 then raise exception 'payroll totals rounding anchor missing: %',v_function; end if;
    execute replace(v_sql,v_anchor,
      '  update public.payroll_items set amount_cents=round(amount_cents::numeric/100)::bigint*100'
      ||' where tenant_id=p_tenant_id and payroll_entry_id='||v_entry||' and amount_cents%100<>0;'
      ||chr(10)||v_anchor);
  end loop;

  -- New whole-dollar acknowledgements omit decimals. Retain exact amounts for
  -- historical fractional payroll that is already awaiting signature.
  select pg_get_functiondef('public.payroll_receipt_snapshot(uuid,uuid)'::regprocedure) into v_sql;
  v_anchor := 'to_char(pe.net_cents::numeric/100,''FM999,999,999,990.00'')';
  if position(v_anchor in v_sql)=0 then raise exception 'receipt money format anchor missing'; end if;
  execute replace(v_sql,v_anchor,
    'to_char(pe.net_cents::numeric/100,case when pe.net_cents%100=0 then ''FM999,999,999,990'' else ''FM999,999,999,990.00'' end)');
end $migration$;

commit;
