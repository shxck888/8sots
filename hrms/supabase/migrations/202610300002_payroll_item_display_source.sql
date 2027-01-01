-- Preserve item origins in new receipt snapshots so every payslip can group manual adjustments.
-- Existing signed snapshots and their hashes remain immutable.
create or replace function public.payroll_receipt_snapshot(p_tenant_id uuid,p_entry_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object(
  'entry_id',pe.id,'employee_id',pe.employee_id,'employee_name',coalesce(pe.source_snapshot->>'employee_name',e.full_name),
  'employee_no',coalesce(pe.source_snapshot->>'employee_no',e.employee_no),'tenant_name',t.name,
  'period_id',pp.id,'period_month',pp.period_month,'period_start',pp.period_start,'period_end',pp.period_end,
  'pay_date',pp.pay_date,'reviewed_at',pp.reviewed_at,
  'gross_cents',pe.gross_cents,'deduction_cents',pe.deduction_cents,'net_cents',pe.net_cents,
  'acknowledgement_text','本人已核對 '||to_char(pp.period_month,'YYYY 年 MM 月')||' 薪資明細，並已領取本期實發薪資新臺幣 '
    ||to_char(pe.net_cents::numeric/100,'FM999,999,999,990.00')||' 元。',
  'actual_minutes',coalesce((pe.source_snapshot->'attendance'->>'actual_minutes')::integer,0),
  'disaster_unissued_cents',coalesce((pe.source_snapshot->'natural_disaster'->>'unissued_amount_cents')::bigint,0),
  'items',coalesce((select jsonb_agg(jsonb_build_object('id',pi.id,'name',pi.name,'kind',pi.kind,
    'amount_cents',pi.amount_cents,'note',pi.note,'source',pi.source) order by pi.created_at,pi.id)
    from public.payroll_items pi where pi.tenant_id=pe.tenant_id and pi.payroll_entry_id=pe.id),'[]'::jsonb)
) from public.payroll_entries pe
join public.payroll_periods pp on pp.tenant_id=pe.tenant_id and pp.id=pe.payroll_period_id
join public.employees e on e.tenant_id=pe.tenant_id and e.id=pe.employee_id
join public.tenants t on t.id=pe.tenant_id
where pe.tenant_id=p_tenant_id and pe.id=p_entry_id;
$$;

