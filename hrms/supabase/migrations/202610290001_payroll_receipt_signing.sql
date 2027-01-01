begin;

-- Existing locked payslips remain available as historical publications.
alter table public.payroll_periods add column receipt_required boolean not null default false;
alter table public.payroll_periods alter column receipt_required set default true;
update public.payroll_periods set receipt_required=true where status<>'locked';

create function public.valid_payroll_signature(p_signature jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare v_stroke jsonb; v_point jsonb; v_previous jsonb; v_count integer:=0; v_distance double precision:=0;
begin
  if p_signature is null or jsonb_typeof(p_signature)<>'array' or octet_length(p_signature::text)>150000
    or jsonb_array_length(p_signature) not between 1 and 100 then return false; end if;
  for v_stroke in select value from jsonb_array_elements(p_signature) loop
    if jsonb_typeof(v_stroke)<>'array' or jsonb_array_length(v_stroke)<2 then return false; end if;
    v_previous:=null;
    for v_point in select value from jsonb_array_elements(v_stroke) loop
      v_count:=v_count+1;
      if v_count>5000 or jsonb_typeof(v_point)<>'array' or jsonb_array_length(v_point)<>2
        or jsonb_typeof(v_point->0)<>'number' or jsonb_typeof(v_point->1)<>'number' then return false; end if;
      if (v_point->>0)::numeric not between 0 and 1 or (v_point->>1)::numeric not between 0 and 1 then return false; end if;
      if v_previous is not null then
        v_distance:=v_distance+sqrt(power((v_point->>0)::double precision-(v_previous->>0)::double precision,2)
          +power((v_point->>1)::double precision-(v_previous->>1)::double precision,2));
      end if;
      v_previous:=v_point;
    end loop;
  end loop;
  return v_distance>=0.05;
exception when others then return false;
end $$;

create table public.payroll_receipts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  payroll_period_id uuid not null,
  payroll_entry_id uuid not null,
  employee_id uuid not null,
  reviewed_at timestamptz not null,
  snapshot jsonb not null,
  snapshot_hash text not null check(snapshot_hash ~ '^[a-f0-9]{32}$'),
  signature jsonb not null check(public.valid_payroll_signature(signature)),
  acknowledgement_text text not null,
  signed_at timestamptz not null default clock_timestamp(),
  captured_by uuid not null references auth.users(id) on delete restrict,
  idempotency_key uuid not null,
  unique(tenant_id,id), unique(tenant_id,idempotency_key), unique(payroll_entry_id,reviewed_at),
  foreign key(tenant_id,payroll_period_id) references public.payroll_periods(tenant_id,id) on delete restrict,
  foreign key(tenant_id,payroll_entry_id) references public.payroll_entries(tenant_id,id) on delete restrict,
  foreign key(tenant_id,employee_id) references public.employees(tenant_id,id) on delete restrict
);
create table public.payroll_receipt_voids (
  receipt_id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  voided_at timestamptz not null default clock_timestamp(),
  voided_by uuid not null references auth.users(id) on delete restrict,
  reason text not null check(char_length(reason) between 5 and 500),
  foreign key(tenant_id,receipt_id) references public.payroll_receipts(tenant_id,id) on delete restrict
);
create index payroll_receipts_employee_idx on public.payroll_receipts(tenant_id,employee_id,signed_at desc);
alter table public.payroll_receipts enable row level security;
alter table public.payroll_receipt_voids enable row level security;
create policy payroll_receipts_manager_or_self on public.payroll_receipts for select to authenticated using(
  public.current_user_has_permission(tenant_id,'payroll.manage') or exists(
    select 1 from public.employees e join public.tenant_memberships tm on tm.tenant_id=e.tenant_id
      and tm.user_id=e.auth_user_id and tm.status='active'
    where e.tenant_id=payroll_receipts.tenant_id and e.id=payroll_receipts.employee_id and e.auth_user_id=auth.uid()
  )
);
create policy payroll_receipt_voids_manager_or_self on public.payroll_receipt_voids for select to authenticated using(
  receipt_id in(select id from public.payroll_receipts)
);
revoke all on public.payroll_receipts,public.payroll_receipt_voids from public,anon,authenticated;
grant select on public.payroll_receipts,public.payroll_receipt_voids to authenticated;

create function public.guard_payroll_receipt_history()
returns trigger language plpgsql set search_path='' as $$
begin raise exception 'payroll receipts are append-only' using errcode='55000'; end $$;
create trigger payroll_receipts_immutable before update or delete on public.payroll_receipts for each row execute function public.guard_payroll_receipt_history();
create trigger payroll_receipt_voids_immutable before update or delete on public.payroll_receipt_voids for each row execute function public.guard_payroll_receipt_history();

create function public.payroll_receipt_snapshot(p_tenant_id uuid,p_entry_id uuid)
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
    'amount_cents',pi.amount_cents,'note',pi.note) order by pi.created_at,pi.id)
    from public.payroll_items pi where pi.tenant_id=pe.tenant_id and pi.payroll_entry_id=pe.id),'[]'::jsonb)
) from public.payroll_entries pe
join public.payroll_periods pp on pp.tenant_id=pe.tenant_id and pp.id=pe.payroll_period_id
join public.employees e on e.tenant_id=pe.tenant_id and e.id=pe.employee_id
join public.tenants t on t.id=pe.tenant_id
where pe.tenant_id=p_tenant_id and pe.id=p_entry_id;
$$;

create function public.get_payroll_signing_entry(p_tenant_id uuid,p_entry_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_snapshot jsonb; v_period public.payroll_periods%rowtype; v_receipt jsonb;
begin
  if not public.current_user_has_permission(p_tenant_id,'payroll.manage') then raise exception 'payroll.manage permission required' using errcode='42501'; end if;
  select pp.* into v_period from public.payroll_periods pp join public.payroll_entries pe
    on pe.tenant_id=pp.tenant_id and pe.payroll_period_id=pp.id where pe.tenant_id=p_tenant_id and pe.id=p_entry_id;
  if v_period.id is null or v_period.status not in('reviewed','locked') or not v_period.receipt_required then
    raise exception 'reviewed payroll required for signing' using errcode='55000'; end if;
  v_snapshot:=public.payroll_receipt_snapshot(p_tenant_id,p_entry_id);
  select to_jsonb(r) into v_receipt from public.payroll_receipts r
    where r.tenant_id=p_tenant_id and r.payroll_entry_id=p_entry_id and r.reviewed_at=v_period.reviewed_at
      and not exists(select 1 from public.payroll_receipt_voids v where v.receipt_id=r.id);
  return jsonb_build_object('snapshot',v_snapshot,'snapshot_hash',md5(v_snapshot::text),'receipt',v_receipt,
    'stale',v_period.attendance_refresh_required,'period_status',v_period.status);
end $$;

-- Returning a partially signed month to draft invalidates the old acknowledgements
-- without overwriting signatures or their published copies.
create function public.void_receipts_on_payroll_reopen()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_count integer;
begin
  if old.status='reviewed' and new.status='draft' then
    insert into public.payroll_receipt_voids(tenant_id,receipt_id,voided_by,reason)
      select r.tenant_id,r.id,auth.uid(),'主管退回薪資草稿，原簽收版本作廢，重新核對後需再次簽收。'
      from public.payroll_receipts r where r.tenant_id=old.tenant_id and r.payroll_period_id=old.id
        and not exists(select 1 from public.payroll_receipt_voids v where v.receipt_id=r.id);
    get diagnostics v_count=row_count;
    if v_count>0 then
      insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,after_data)
      values(old.tenant_id,auth.uid(),'payroll.receipts_voided','payroll_period',old.id::text,jsonb_build_object('count',v_count));
    end if;
  end if;
  return new;
end $$;
create trigger payroll_reopen_void_receipts before update of status on public.payroll_periods
  for each row execute function public.void_receipts_on_payroll_reopen();

-- Preserve every existing payroll review, attendance and statutory guard.
do $migration$
declare v_sql text; v_anchor text;
begin
  select pg_get_functiondef('public.set_payroll_period_status(uuid,uuid,public.payroll_period_status)'::regprocedure) into v_sql;
  v_anchor:='  update public.payroll_periods set status=p_status,';
  if position(v_anchor in v_sql)=0 then raise exception 'payroll signing status anchor missing'; end if;
  execute replace(v_sql,v_anchor,$body$
  if p_status='locked' and v_period.receipt_required and exists(
    select 1 from public.payroll_entries pe where pe.tenant_id=p_tenant_id and pe.payroll_period_id=p_period_id
      and not exists(select 1 from public.payroll_receipts r where r.tenant_id=pe.tenant_id and r.payroll_entry_id=pe.id
        and r.reviewed_at=v_period.reviewed_at and not exists(select 1 from public.payroll_receipt_voids v where v.receipt_id=r.id))
  ) then raise exception 'employee salary receipts required before publication' using errcode='23514'; end if;
  update public.payroll_periods set status=p_status,$body$);
end $migration$;

create function public.sign_payroll_receipt(p_tenant_id uuid,p_entry_id uuid,p_snapshot_hash text,
  p_signature jsonb,p_acknowledged boolean,p_idempotency_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_period public.payroll_periods%rowtype; v_snapshot jsonb; v_receipt public.payroll_receipts%rowtype;
  v_statement text; v_user uuid; v_employee uuid;
begin
  if not public.current_user_has_permission(p_tenant_id,'payroll.manage') then raise exception 'payroll.manage permission required' using errcode='42501'; end if;
  if p_acknowledged is distinct from true or not public.valid_payroll_signature(p_signature) or p_idempotency_key is null then
    raise exception 'signature and salary receipt acknowledgement required' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text||':attendance-calculation',0));
  select pp.* into v_period from public.payroll_periods pp join public.payroll_entries pe
    on pe.tenant_id=pp.tenant_id and pe.payroll_period_id=pp.id where pe.tenant_id=p_tenant_id and pe.id=p_entry_id for update of pp;
  if v_period.id is null then raise exception 'payroll entry not found' using errcode='P0002'; end if;
  select * into v_receipt from public.payroll_receipts where tenant_id=p_tenant_id and idempotency_key=p_idempotency_key;
  if v_receipt.id is not null then
    if v_receipt.payroll_entry_id<>p_entry_id or v_receipt.snapshot_hash is distinct from p_snapshot_hash
      or exists(select 1 from public.payroll_receipt_voids where receipt_id=v_receipt.id) then
      raise exception 'receipt retry key conflict' using errcode='23505'; end if;
    return jsonb_build_object('receipt',to_jsonb(v_receipt),'period_status',v_period.status);
  end if;
  select * into v_receipt from public.payroll_receipts r where r.tenant_id=p_tenant_id and r.payroll_entry_id=p_entry_id
    and r.reviewed_at=v_period.reviewed_at and not exists(select 1 from public.payroll_receipt_voids v where v.receipt_id=r.id);
  if v_receipt.id is not null and v_receipt.snapshot_hash=p_snapshot_hash then
    return jsonb_build_object('receipt',to_jsonb(v_receipt),'period_status',v_period.status);
  end if;
  if v_period.status<>'reviewed' or not v_period.receipt_required then raise exception 'reviewed payroll required for signing' using errcode='55000'; end if;
  if v_period.attendance_refresh_required then raise exception 'attendance changed; recalculate payroll before signing' using errcode='23514'; end if;
  v_snapshot:=public.payroll_receipt_snapshot(p_tenant_id,p_entry_id);
  if p_snapshot_hash is null or md5(v_snapshot::text)<>p_snapshot_hash then
    raise exception 'payroll signature snapshot changed; reload before signing' using errcode='40001'; end if;
  if (v_snapshot->>'net_cents')::bigint<0 then raise exception 'negative net pay' using errcode='23514'; end if;
  v_employee:=(v_snapshot->>'employee_id')::uuid;
  v_statement:=v_snapshot->>'acknowledgement_text';
  insert into public.payroll_receipts(tenant_id,payroll_period_id,payroll_entry_id,employee_id,reviewed_at,snapshot,snapshot_hash,
    signature,acknowledgement_text,captured_by,idempotency_key)
  values(p_tenant_id,v_period.id,p_entry_id,v_employee,v_period.reviewed_at,v_snapshot,p_snapshot_hash,
    p_signature,v_statement,auth.uid(),p_idempotency_key) returning * into v_receipt;
  insert into public.audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,after_data)
  values(p_tenant_id,auth.uid(),'payroll.receipt_signed','payroll_receipt',v_receipt.id::text,
    jsonb_build_object('employee_id',v_employee,'payroll_entry_id',p_entry_id,'snapshot_hash',p_snapshot_hash));
  select e.auth_user_id into v_user from public.employees e join public.tenant_memberships tm
    on tm.tenant_id=e.tenant_id and tm.user_id=e.auth_user_id and tm.status='active'
    where e.tenant_id=p_tenant_id and e.id=v_employee;
  if v_user is not null then
    perform public.enqueue_notification(p_tenant_id,v_user,'payroll','薪資已簽收，薪資單已發布',
      to_char(v_period.period_month,'YYYY-MM')||' 薪資已完成領薪簽收，可查看簽收副本。','/payslips?receipt='||v_receipt.id::text,
      'payroll_receipt',v_receipt.id::text,'payroll:receipt:'||v_receipt.id::text);
  end if;
  if not exists(select 1 from public.payroll_entries pe where pe.tenant_id=p_tenant_id and pe.payroll_period_id=v_period.id
    and not exists(select 1 from public.payroll_receipts r where r.tenant_id=pe.tenant_id and r.payroll_entry_id=pe.id
      and r.reviewed_at=v_period.reviewed_at and not exists(select 1 from public.payroll_receipt_voids v where v.receipt_id=r.id))) then
    perform public.set_payroll_period_status(p_tenant_id,v_period.id,'locked');
    v_period.status:='locked';
  end if;
  return jsonb_build_object('receipt',to_jsonb(v_receipt),'period_status',v_period.status);
end $$;

create or replace function public.can_read_locked_payroll(p_tenant_id uuid,p_period_id uuid,p_employee_id uuid default null)
returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.payroll_periods pp
join public.payroll_entries pe on pe.tenant_id=pp.tenant_id and pe.payroll_period_id=pp.id
join public.employees e on e.tenant_id=pe.tenant_id and e.id=pe.employee_id
join public.tenant_memberships tm on tm.tenant_id=e.tenant_id and tm.user_id=e.auth_user_id and tm.status='active'
where pp.tenant_id=p_tenant_id and pp.id=p_period_id and e.auth_user_id=auth.uid()
  and (p_employee_id is null or e.id=p_employee_id)
  and ((pp.status='locked' and not pp.receipt_required) or exists(
    select 1 from public.payroll_receipts r where r.tenant_id=pe.tenant_id and r.payroll_entry_id=pe.id
      and r.reviewed_at=pp.reviewed_at and not exists(select 1 from public.payroll_receipt_voids v where v.receipt_id=r.id)
  )));
$$;

-- New payroll publishes one employee at signature time, so the final period
-- transition must not send every employee a second publication notification.
do $migration$
declare v_sql text; v_anchor text;
begin
  select pg_get_functiondef('public.notify_payroll_locked()'::regprocedure) into v_sql;
  v_anchor:='  if new.status = ''locked'' and old.status is distinct from new.status then';
  if position(v_anchor in v_sql)=0 then raise exception 'payroll notification anchor missing'; end if;
  execute replace(v_sql,v_anchor,'  if new.receipt_required then return new; end if;'||chr(10)||v_anchor);
end $migration$;

revoke all on function public.valid_payroll_signature(jsonb),public.guard_payroll_receipt_history(),
  public.payroll_receipt_snapshot(uuid,uuid),public.void_receipts_on_payroll_reopen(),
  public.get_payroll_signing_entry(uuid,uuid),public.sign_payroll_receipt(uuid,uuid,text,jsonb,boolean,uuid) from public,anon,authenticated;
grant execute on function public.get_payroll_signing_entry(uuid,uuid),public.sign_payroll_receipt(uuid,uuid,text,jsonb,boolean,uuid) to authenticated;

commit;
