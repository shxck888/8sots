begin;

alter table public.payroll_items
  add column salary_advance_id uuid,
  add constraint payroll_items_salary_advance_fk foreign key (tenant_id,salary_advance_id)
    references public.payroll_advances(tenant_id,id) on delete restrict,
  add constraint payroll_items_salary_advance_source_check check (
    (source='salary_advance' and salary_advance_id is not null and kind='deduction')
    or (source<>'salary_advance' and salary_advance_id is null)
  ),
  add constraint payroll_items_salary_advance_unique unique(tenant_id,salary_advance_id);

create function public.has_legacy_payroll_advance(p_tenant_id uuid,p_entry_id uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(
    select 1 from public.payroll_items pi
    cross join lateral (values(regexp_replace(pi.name,'[[:space:]　]','','g'))) normalized(name)
    where pi.tenant_id=p_tenant_id and pi.payroll_entry_id=p_entry_id and pi.source='manual' and pi.kind='deduction' and pi.amount_cents>0
      and (normalized.name in ('預支','預領','預支款','預領款')
        or normalized.name ~ '(預支薪|薪[資水]預支|預支工資|工資預支|預領薪|薪[資水]預領|已領預支|先領薪)')
  );
$$;

create function public.payroll_advance_period_entries(p_tenant_id uuid,p_period_id uuid)
returns table(entry_id uuid,employee_id uuid,period_month date)
language sql stable set search_path='' as $$
  select pe.id,pe.employee_id,pp.period_month from public.payroll_entries pe
  join public.payroll_periods pp on pp.tenant_id=pe.tenant_id and pp.id=pe.payroll_period_id
  join public.employees e on e.tenant_id=pe.tenant_id and e.id=pe.employee_id
  left join lateral (
    select er.termination_date from public.employment_records er
    where er.tenant_id=e.tenant_id and er.employee_id=e.id and er.effective_from<=pp.period_end
    order by er.effective_from desc,er.created_at desc,er.id desc limit 1
  ) employment on true
  where pe.tenant_id=p_tenant_id and pe.payroll_period_id=p_period_id and not pe.payroll_excluded
    and e.payroll_included and e.hire_date<=pp.period_end
    and (employment.termination_date is null or employment.termination_date>=pp.period_start);
$$;

create function public.payroll_advance_settlement_items(p_tenant_id uuid,p_period_id uuid)
returns table(advance_id uuid,entry_id uuid,amount_cents bigint,original_amount_cents bigint,paid_at timestamptz)
language sql stable set search_path='' as $$
  select pa.id,pe.entry_id,coalesce(pa.settlement_amount_cents,pa.amount_cents),pa.amount_cents,pa.paid_at
  from public.payroll_advances pa
  join public.payroll_advance_period_entries(p_tenant_id,p_period_id) pe
    on pe.employee_id=pa.employee_id and pe.period_month=pa.period_month
  where pa.tenant_id=p_tenant_id and pa.paid_at is not null and pa.cancelled_at is null
    and (pa.signed_at is not null or pa.reconcile_at is not null)
    and pa.settlement_amount_cents is distinct from 0
    and not public.has_legacy_payroll_advance(p_tenant_id,pe.entry_id);
$$;

-- Runs in the existing draft calculation under its period and attendance locks.
-- Keep the journal item's ID on later calculations using the same advance.
create function public.sync_payroll_advance_items(p_tenant_id uuid,p_period_id uuid)
returns void language plpgsql set search_path='' as $$
declare v_removed_entries uuid[];
begin
  with removed as (
    delete from public.payroll_items pi using public.payroll_entries pe
    where pi.tenant_id=p_tenant_id and pi.payroll_entry_id=pe.id and pe.tenant_id=p_tenant_id
      and pe.payroll_period_id=p_period_id and pi.source='salary_advance' and not exists(
        select 1 from public.payroll_advance_settlement_items(p_tenant_id,p_period_id) expected
        where expected.advance_id=pi.salary_advance_id and expected.entry_id=pi.payroll_entry_id
      )
    returning pi.payroll_entry_id
  ) select array_agg(distinct payroll_entry_id) into v_removed_entries from removed;

  insert into public.payroll_items as pi(tenant_id,payroll_entry_id,code,name,kind,amount_cents,source,salary_advance_id,note)
  select p_tenant_id,entry_id,'SALARY_ADVANCE','已領預支（'||to_char(paid_at at time zone 'Asia/Taipei','YYYY-MM-DD')||'）',
    'deduction',amount_cents,'salary_advance',advance_id,
    case when amount_cents<original_amount_cents then
      '本期僅結算部分預支，原領取新臺幣 '||to_char(original_amount_cents::numeric/100,'FM99,999,990')||' 元。'
    end
  from public.payroll_advance_settlement_items(p_tenant_id,p_period_id)
  order by paid_at,advance_id
  on conflict (tenant_id,salary_advance_id) do update
  set amount_cents=excluded.amount_cents,note=excluded.note
  where pi.payroll_entry_id=excluded.payroll_entry_id
    and (pi.amount_cents,pi.note) is distinct from (excluded.amount_cents,excluded.note);

  update public.payroll_entries pe set deduction_cents=totals.deductions,net_cents=pe.gross_cents-totals.deductions
  from (
    select affected.entry_id,coalesce(sum(pi.amount_cents) filter(where pi.kind='deduction'),0) deductions
    from (
      select unnest(v_removed_entries) entry_id
      union
      select entry_id from public.payroll_advance_settlement_items(p_tenant_id,p_period_id)
    ) affected
    left join public.payroll_items pi on pi.tenant_id=p_tenant_id and pi.payroll_entry_id=affected.entry_id
    group by affected.entry_id
  ) totals
  where pe.tenant_id=p_tenant_id and pe.payroll_period_id=p_period_id and pe.id=totals.entry_id
    and pe.deduction_cents<>totals.deductions;
end $$;

create function public.assert_payroll_advance_settlement(p_tenant_id uuid,p_period_id uuid,p_period_month date)
returns void language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from public.payroll_advances where tenant_id=p_tenant_id and period_month=p_period_month and paid_at is not null) then
    return;
  end if;

  if exists(select 1 from public.payroll_advances pa
    where pa.tenant_id=p_tenant_id and pa.period_month=p_period_month and pa.paid_at is not null
      and pa.cancelled_at is null and pa.signed_at is null and pa.reconcile_at is null
  ) then raise exception 'salary advance payment unverified' using errcode='23514'; end if;

  if exists(select 1 from public.payroll_advances pa
    where pa.tenant_id=p_tenant_id and pa.period_month=p_period_month and pa.paid_at is not null and pa.cancelled_at is null
      and pa.settlement_amount_cents is distinct from 0
      and not exists(select 1 from public.payroll_advance_period_entries(p_tenant_id,p_period_id) pe where pe.employee_id=pa.employee_id)
  ) then raise exception 'salary advance payroll entry missing' using errcode='23514'; end if;

  if exists(select 1 from public.payroll_advances pa
    join public.payroll_entries pe on pe.tenant_id=pa.tenant_id and pe.payroll_period_id=p_period_id and pe.employee_id=pa.employee_id
    where pa.tenant_id=p_tenant_id and pa.period_month=p_period_month and pa.paid_at is not null and pa.cancelled_at is null
      and public.has_legacy_payroll_advance(p_tenant_id,pe.id)
  ) then raise exception 'salary advance legacy duplicate' using errcode='23514'; end if;

  if exists(
    select 1 from public.payroll_advance_settlement_items(p_tenant_id,p_period_id) expected
    full join (
      select pi.salary_advance_id,pi.payroll_entry_id,pi.amount_cents from public.payroll_items pi
      join public.payroll_entries pe on pe.tenant_id=pi.tenant_id and pe.id=pi.payroll_entry_id
      where pe.tenant_id=p_tenant_id and pe.payroll_period_id=p_period_id and pi.source='salary_advance'
    ) calculated on calculated.salary_advance_id=expected.advance_id
      and calculated.payroll_entry_id=expected.entry_id and calculated.amount_cents=expected.amount_cents
    where expected.advance_id is null or calculated.salary_advance_id is null
  ) then raise exception 'salary advance settlement changed; recalculate payroll' using errcode='23514'; end if;

  if exists(select 1 from public.payroll_entries pe
    where pe.tenant_id=p_tenant_id and pe.payroll_period_id=p_period_id and pe.net_cents<0
      and exists(select 1 from public.payroll_items pi where pi.tenant_id=pe.tenant_id and pi.payroll_entry_id=pe.id and pi.source='salary_advance')
  ) then raise exception 'salary advances exceed payable wages' using errcode='23514'; end if;
end $$;

-- Extend the current payroll functions at the calculation and publication points.
-- Earlier payroll versions retain their exact receipt payload when no advance applies.
do $migration$
declare v_sql text; v_anchor text;
begin
  select pg_get_functiondef('public.calculate_payroll_draft(uuid,uuid)'::regprocedure) into v_sql;
  v_anchor:='  update public.payroll_periods set attendance_refresh_required=false, calculated_at';
  if position(v_anchor in v_sql)=0 then raise exception 'salary advance calculation anchor missing'; end if;
  execute replace(v_sql,v_anchor,'  perform public.sync_payroll_advance_items(p_tenant_id,p_period_id);'||chr(10)||v_anchor);

  select pg_get_functiondef('public.set_payroll_period_status(uuid,uuid,public.payroll_period_status)'::regprocedure) into v_sql;
  v_anchor:='  if p_status in (''reviewed'',''locked'') then';
  if position(v_anchor in v_sql)=0 then raise exception 'salary advance status guard anchor missing'; end if;
  execute replace(v_sql,v_anchor,v_anchor||chr(10)||
    '    perform public.assert_payroll_advance_settlement(p_tenant_id,p_period_id,v_period.period_month);');

  select pg_get_functiondef('public.payroll_receipt_snapshot(uuid,uuid)'::regprocedure) into v_sql;
  v_anchor:=') from public.payroll_entries pe';
  if position(v_anchor in v_sql)=0 then raise exception 'salary advance snapshot anchor missing'; end if;
  execute replace(v_sql,v_anchor,$body$
) || case when advance.amount_cents>0 then jsonb_build_object(
  'advance_cents',advance.amount_cents,
  'acknowledgement_text','本人已核對 '||to_char(pp.period_month,'YYYY 年 MM 月')||' 薪資明細，'
    ||case when pe.net_cents=0 then '本次發放金額為新臺幣 0 元。'
      else '並已領取本次發放薪資新臺幣 '
        ||to_char(pe.net_cents::numeric/100,case when pe.net_cents%100=0 then 'FM999,999,999,990' else 'FM999,999,999,990.00' end)||' 元。' end
) else '{}'::jsonb end
from public.payroll_entries pe
cross join lateral (
  select coalesce(sum(pi.amount_cents),0) amount_cents from public.payroll_items pi
  where pi.tenant_id=pe.tenant_id and pi.payroll_entry_id=pe.id and pi.source='salary_advance'
) advance$body$);

  select pg_get_functiondef('public.employee_deletion_blockers(uuid,uuid)'::regprocedure) into v_sql;
  v_anchor:='  return v_blockers;';
  if position(v_anchor in v_sql)=0 then raise exception 'salary advance employee history guard anchor missing'; end if;
  execute replace(v_sql,v_anchor,$body$
  if exists(select 1 from public.payroll_advances where tenant_id=p_tenant_id and employee_id=p_employee_id) then
    v_blockers:=array_append(v_blockers,'薪資預支');
  end if;
  return v_blockers;$body$);
end $migration$;

revoke all on function public.has_legacy_payroll_advance(uuid,uuid),
  public.payroll_advance_period_entries(uuid,uuid),public.payroll_advance_settlement_items(uuid,uuid),
  public.sync_payroll_advance_items(uuid,uuid),public.assert_payroll_advance_settlement(uuid,uuid,date)
  from public,anon,authenticated;

commit;
