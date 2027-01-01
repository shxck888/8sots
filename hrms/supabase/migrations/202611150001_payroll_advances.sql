begin;

create table public.payroll_advances (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  employee_id uuid not null,
  employee_name text not null,
  employee_no text not null,
  tenant_name text not null,
  period_month date not null check (isfinite(period_month) and extract(day from period_month) = 1),
  amount_cents bigint not null check (amount_cents between 100 and 1000000000 and amount_cents % 100 = 0),
  payment_method text not null check (payment_method in ('cash', 'transfer')),
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users(id) on delete restrict,
  paid_at timestamptz,
  paid_by uuid references auth.users(id) on delete restrict,
  payment_reference text check (char_length(payment_reference) between 1 and 200),
  acknowledgement_text text,
  reconcile_at timestamptz,
  reconcile_by uuid references auth.users(id) on delete restrict,
  reconcile_reference text check (char_length(reconcile_reference) between 1 and 200),
  signed_at timestamptz,
  signed_by uuid references auth.users(id) on delete restrict,
  signature_method text check (signature_method in ('electronic', 'paper')),
  signature jsonb check (signature is null or public.valid_payroll_signature(signature)),
  electronic_consent_at timestamptz,
  paper_reference text check (char_length(paper_reference) between 1 and 200),
  settlement_amount_cents bigint check (settlement_amount_cents between 0 and amount_cents and settlement_amount_cents % 100 = 0),
  settlement_note text check (char_length(settlement_note) between 5 and 500),
  settlement_resolved_at timestamptz,
  settlement_resolved_by uuid references auth.users(id) on delete restrict,
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id) on delete restrict,
  cancel_reason text check (char_length(cancel_reason) between 5 and 500),
  unique (tenant_id, id),
  foreign key (tenant_id, employee_id) references public.employees(tenant_id, id) on delete restrict,
  check ((paid_at is null) = (paid_by is null) and (paid_at is null) = (acknowledgement_text is null)),
  check (case when paid_at is null then payment_reference is null
    when payment_method = 'transfer' then payment_reference is not null else true end),
  check ((reconcile_at is null) = (reconcile_by is null) and (reconcile_at is null) = (reconcile_reference is null)
    and (reconcile_at is null or (paid_at is not null and reconcile_at >= paid_at))),
  check ((signed_at is null) = (signed_by is null) and (signed_at is null) = (signature_method is null)
    and (signed_at is null or (paid_at is not null and signed_at >= paid_at))),
  check (case signature_method when 'electronic' then
      signature is not null and electronic_consent_at is not null and electronic_consent_at = signed_at and paper_reference is null
    when 'paper' then signature is null and electronic_consent_at is null and paper_reference is not null
    else signature is null and electronic_consent_at is null and paper_reference is null end),
  check ((settlement_resolved_at is null) = (settlement_amount_cents is null)
    and (settlement_resolved_at is null) = (settlement_note is null)
    and (settlement_resolved_at is null) = (settlement_resolved_by is null)
    and (settlement_resolved_at is null or (signed_at is not null or reconcile_at is not null))),
  check ((cancelled_at is null) = (cancelled_by is null) and (cancelled_at is null) = (cancel_reason is null))
);

create index payroll_advances_period_idx on public.payroll_advances (tenant_id, period_month, employee_id);
create index payroll_advances_employee_idx on public.payroll_advances (tenant_id, employee_id, paid_at desc, id desc)
  where paid_at is not null;

alter table public.payroll_advances enable row level security;
create policy payroll_advances_manager_read on public.payroll_advances for select to authenticated
  using (public.current_user_has_permission(tenant_id, 'payroll.manage'));
revoke all on public.payroll_advances from public, anon, authenticated;
grant select on public.payroll_advances to authenticated;

create function public.guard_payroll_advance_history()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'payroll advance history cannot be deleted' using errcode = '55000';
  end if;
  if (new.id, new.tenant_id, new.employee_id, new.employee_name, new.employee_no, new.tenant_name,
      new.period_month, new.amount_cents, new.payment_method, new.created_at, new.created_by)
      is distinct from
      (old.id, old.tenant_id, old.employee_id, old.employee_name, old.employee_no, old.tenant_name,
      old.period_month, old.amount_cents, old.payment_method, old.created_at, old.created_by)
    or (old.paid_at is not null and (new.paid_at, new.paid_by, new.payment_reference, new.acknowledgement_text)
      is distinct from (old.paid_at, old.paid_by, old.payment_reference, old.acknowledgement_text))
    or (old.reconcile_at is not null and (new.reconcile_at, new.reconcile_by, new.reconcile_reference)
      is distinct from (old.reconcile_at, old.reconcile_by, old.reconcile_reference))
    or (old.signed_at is not null and (new.signed_at, new.signed_by, new.signature_method,
      new.signature, new.electronic_consent_at, new.paper_reference) is distinct from
      (old.signed_at, old.signed_by, old.signature_method, old.signature, old.electronic_consent_at, old.paper_reference))
    or old.cancelled_at is not null then
    raise exception 'payroll advance history cannot be changed' using errcode = '55000';
  end if;
  return new;
end $$;

create trigger payroll_advances_immutable before update or delete on public.payroll_advances
  for each row execute function public.guard_payroll_advance_history();

-- The caller takes the same tenant lock as payroll calculation before locking a period.
create function public.assert_payroll_advance_draft_period(p_tenant_id uuid, p_period_month date)
returns void language plpgsql set search_path = '' as $$
declare v_status public.payroll_period_status;
begin
  select status into v_status from public.payroll_periods
    where tenant_id = p_tenant_id and period_month = p_period_month for update;
  if v_status in ('reviewed', 'locked') then
    raise exception 'payroll advance payroll period is reviewed or locked' using errcode = '55000';
  end if;
end $$;

create function public.create_payroll_advance(
  p_tenant_id uuid, p_advance_id uuid, p_employee_id uuid, p_period_month date,
  p_amount_cents bigint, p_payment_method text, p_settlement_agreed boolean
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_advance public.payroll_advances%rowtype;
  v_employee public.employees%rowtype;
begin
  if not public.current_user_has_permission(p_tenant_id, 'payroll.manage') then
    raise exception 'payroll.manage permission required' using errcode = '42501';
  end if;
  if p_settlement_agreed is distinct from true then
    raise exception 'payroll advance settlement agreement required' using errcode = '22023';
  end if;
  if p_advance_id is null or p_employee_id is null or p_period_month is null or not isfinite(p_period_month)
    or extract(day from p_period_month) <> 1 or p_amount_cents is null or p_amount_cents not between 100 and 1000000000
    or p_amount_cents % 100 <> 0 or p_payment_method is null or p_payment_method not in ('cash', 'transfer') then
    raise exception 'invalid payroll advance details' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text || ':attendance-calculation', 0));
  select * into v_advance from public.payroll_advances where tenant_id = p_tenant_id and id = p_advance_id;
  if found then
    if (v_advance.employee_id, v_advance.period_month, v_advance.amount_cents, v_advance.payment_method)
      is distinct from (p_employee_id, p_period_month, p_amount_cents, p_payment_method) then
      raise exception 'payroll advance retry key conflict' using errcode = '23505';
    end if;
    return to_jsonb(v_advance);
  end if;

  select * into v_employee from public.employees where tenant_id = p_tenant_id and id = p_employee_id for key share;
  if not found or not v_employee.payroll_included or v_employee.status not in ('active', 'on_leave') then
    raise exception 'employee is not eligible for payroll advances' using errcode = '23514';
  end if;
  perform public.assert_payroll_advance_draft_period(p_tenant_id, p_period_month);

  insert into public.payroll_advances (id, tenant_id, employee_id, employee_name, employee_no, tenant_name,
    period_month, amount_cents, payment_method, created_by)
  select p_advance_id, p_tenant_id, p_employee_id, v_employee.full_name, v_employee.employee_no, t.name,
    p_period_month, p_amount_cents, p_payment_method, auth.uid() from public.tenants t where t.id = p_tenant_id
  on conflict (id) do nothing returning * into v_advance;
  if not found then raise exception 'payroll advance retry key conflict' using errcode = '23505'; end if;

  insert into public.audit_logs(tenant_id, actor_user_id, action, entity_type, entity_id, after_data)
  values (p_tenant_id, auth.uid(), 'payroll.advance_created', 'payroll_advance', p_advance_id::text,
    jsonb_build_object('employee_id', p_employee_id, 'period_month', p_period_month,
      'amount_cents', p_amount_cents, 'payment_method', p_payment_method, 'settlement_agreed', p_settlement_agreed));
  return to_jsonb(v_advance);
end $$;

create function public.transition_payroll_advance(
  p_tenant_id uuid, p_advance_id uuid, p_action text, p_reference text default null,
  p_signature jsonb default null, p_acknowledged boolean default false, p_paid_on date default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_advance public.payroll_advances%rowtype;
  v_ref text := nullif(btrim(p_reference), '');
  v_actor uuid := auth.uid();
  v_now timestamptz;
  v_today date;
  v_paid_at timestamptz;
  v_statement text;
  v_signature_method text;
begin
  if not public.current_user_has_permission(p_tenant_id, 'payroll.manage') then
    raise exception 'payroll.manage permission required' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('pay', 'sign', 'paper', 'reconcile', 'cancel', 'reverse') then
    raise exception 'invalid payroll advance action' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text || ':attendance-calculation', 0));
  select * into v_advance from public.payroll_advances
    where tenant_id = p_tenant_id and id = p_advance_id for update;
  if not found then raise exception 'payroll advance not found' using errcode = 'P0002'; end if;
  v_now := clock_timestamp();

  if v_advance.cancelled_at is not null then
    if (p_action = 'cancel' and v_advance.paid_at is null or p_action = 'reverse' and v_advance.paid_at is not null
        and p_acknowledged is true) and v_ref = v_advance.cancel_reason then
      return to_jsonb(v_advance);
    end if;
    raise exception 'payroll advance already cancelled' using errcode = '55000';
  end if;

  if p_action = 'pay' then
    if p_acknowledged is distinct from true then
      raise exception 'payroll advance payment confirmation required' using errcode = '22023';
    end if;
    v_today := (v_now at time zone 'Asia/Taipei')::date;
    if p_paid_on is not null and (not isfinite(p_paid_on) or p_paid_on > v_today) then
      raise exception 'invalid payroll advance payment date' using errcode = '22023';
    end if;
    if char_length(v_ref) > 200 or (v_advance.payment_method = 'transfer' and v_ref is null) then
      raise exception 'payroll advance payment reference required for transfer' using errcode = '22023';
    end if;
    if v_advance.paid_at is not null then
      if v_advance.payment_reference is not distinct from v_ref and
        (p_paid_on is null or (v_advance.paid_at at time zone 'Asia/Taipei')::date = p_paid_on) then
        return to_jsonb(v_advance);
      end if;
      raise exception 'payroll advance already paid' using errcode = '55000';
    end if;
    perform public.assert_payroll_advance_draft_period(p_tenant_id, v_advance.period_month);
    v_paid_at := case when p_paid_on < v_today then p_paid_on::timestamp at time zone 'Asia/Taipei' else v_now end;
    v_statement := '本人確認已於 ' || to_char(v_paid_at at time zone 'Asia/Taipei', 'YYYY/MM/DD') || ' 以'
      || case v_advance.payment_method when 'cash' then '現金' else '轉帳' end || '收到新臺幣 '
      || to_char(v_advance.amount_cents::numeric / 100, 'FM99,999,990') || ' 元。此款為 '
      || to_char(v_advance.period_month, 'YYYY 年 MM 月') || '的薪資預支，依雙方約定辦理該期結算。';
    update public.payroll_advances set paid_at = v_paid_at, paid_by = v_actor, payment_reference = v_ref,
      acknowledgement_text = v_statement where id = p_advance_id returning * into v_advance;

  elsif p_action in ('sign', 'paper') then
    if v_advance.paid_at is null then
      raise exception 'payroll advance has no confirmed payment' using errcode = '55000';
    end if;
    if p_acknowledged is distinct from true or (p_action = 'sign' and not public.valid_payroll_signature(p_signature))
      or (p_action = 'paper' and (v_ref is null or char_length(v_ref) > 200)) then
      raise exception 'payroll advance signature and acknowledgement required' using errcode = '22023';
    end if;
    v_signature_method := case p_action when 'sign' then 'electronic' else 'paper' end;
    if v_advance.signed_at is not null then
      if (v_advance.signature_method = 'electronic' and v_signature_method = 'electronic' and v_advance.signature = p_signature)
        or (v_advance.signature_method = 'paper' and v_signature_method = 'paper' and v_advance.paper_reference = v_ref) then
        return to_jsonb(v_advance);
      end if;
      raise exception 'payroll advance already signed' using errcode = '55000';
    end if;
    if v_advance.reconcile_at is null then
      perform public.assert_payroll_advance_draft_period(p_tenant_id, v_advance.period_month);
    end if;
    update public.payroll_advances set signed_at = v_now, signed_by = v_actor, signature_method = v_signature_method,
      signature = case when p_action = 'sign' then p_signature end,
      electronic_consent_at = case when p_action = 'sign' then v_now end,
      paper_reference = case when p_action = 'paper' then v_ref end
      where id = p_advance_id returning * into v_advance;

  elsif p_action = 'reconcile' then
    if v_advance.paid_at is null then
      raise exception 'payroll advance has no confirmed payment' using errcode = '55000';
    end if;
    if v_ref is null or char_length(v_ref) > 200 then
      raise exception 'payroll advance reconciliation evidence required' using errcode = '22023';
    end if;
    if p_acknowledged is distinct from true then
      raise exception 'payroll advance reconciliation confirmation required' using errcode = '22023';
    end if;
    if v_advance.reconcile_at is not null then
      if v_advance.reconcile_reference = v_ref then return to_jsonb(v_advance); end if;
      raise exception 'payroll advance already reconciled' using errcode = '55000';
    end if;
    if v_advance.signed_at is null then
      perform public.assert_payroll_advance_draft_period(p_tenant_id, v_advance.period_month);
    end if;
    update public.payroll_advances set reconcile_at = v_now, reconcile_by = v_actor, reconcile_reference = v_ref
      where id = p_advance_id returning * into v_advance;

  else
    if v_ref is null or char_length(v_ref) not between 5 and 500 then
      raise exception 'payroll advance cancellation or reversal reason required' using errcode = '22023';
    end if;
    if p_action = 'cancel' and v_advance.paid_at is not null then
      raise exception 'payroll advance already paid' using errcode = '55000';
    end if;
    if p_action = 'reverse' then
      if v_advance.paid_at is null then
        raise exception 'payroll advance has no confirmed payment' using errcode = '55000';
      end if;
      if p_acknowledged is distinct from true then
        raise exception 'payroll advance reversal acknowledgement required' using errcode = '22023';
      end if;
      perform public.assert_payroll_advance_draft_period(p_tenant_id, v_advance.period_month);
    end if;
    update public.payroll_advances set cancelled_at = v_now, cancelled_by = v_actor, cancel_reason = v_ref
      where id = p_advance_id returning * into v_advance;
  end if;

  insert into public.audit_logs(tenant_id, actor_user_id, action, entity_type, entity_id, after_data)
  values (p_tenant_id, v_actor, 'payroll.advance_' || p_action, 'payroll_advance', p_advance_id::text,
    jsonb_build_object('employee_id', v_advance.employee_id, 'period_month', v_advance.period_month,
      'amount_cents', v_advance.amount_cents, 'paid_at', v_advance.paid_at, 'signed_at', v_advance.signed_at,
      'signature_method', v_advance.signature_method, 'reconcile_at', v_advance.reconcile_at,
      'cancelled_at', v_advance.cancelled_at));
  return to_jsonb(v_advance);
end $$;

create function public.resolve_payroll_advance(
  p_tenant_id uuid, p_advance_id uuid, p_applied_cents bigint, p_note text, p_acknowledged boolean
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_advance public.payroll_advances%rowtype;
  v_note text := nullif(btrim(p_note), '');
  v_actor uuid := auth.uid();
  v_before jsonb;
begin
  if not public.current_user_has_permission(p_tenant_id, 'payroll.manage') then
    raise exception 'payroll.manage permission required' using errcode = '42501';
  end if;
  if p_acknowledged is distinct from true then
    raise exception 'payroll advance settlement agreement required' using errcode = '22023';
  end if;
  if v_note is null or char_length(v_note) not between 5 and 500 then
    raise exception 'payroll advance settlement note required' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text || ':attendance-calculation', 0));
  select * into v_advance from public.payroll_advances
    where tenant_id = p_tenant_id and id = p_advance_id for update;
  if not found then raise exception 'payroll advance not found' using errcode = 'P0002'; end if;
  if v_advance.cancelled_at is not null then
    raise exception 'payroll advance already cancelled' using errcode = '55000';
  end if;
  if v_advance.paid_at is null then
    raise exception 'payroll advance has no confirmed payment' using errcode = '55000';
  end if;
  if v_advance.signed_at is null and v_advance.reconcile_at is null then
    raise exception 'payroll advance payment must be signed or reconciled' using errcode = '55000';
  end if;
  if p_applied_cents is null or p_applied_cents not between 0 and v_advance.amount_cents or p_applied_cents % 100 <> 0 then
    raise exception 'payroll advance settlement amount invalid' using errcode = '22023';
  end if;
  if v_advance.settlement_amount_cents = p_applied_cents and v_advance.settlement_note = v_note then
    return to_jsonb(v_advance);
  end if;
  perform public.assert_payroll_advance_draft_period(p_tenant_id, v_advance.period_month);

  v_before := jsonb_build_object('applied_cents', coalesce(v_advance.settlement_amount_cents, v_advance.amount_cents),
    'settlement_agreed', v_advance.settlement_resolved_at is not null, 'resolved_at', v_advance.settlement_resolved_at);
  update public.payroll_advances set settlement_amount_cents = p_applied_cents, settlement_note = v_note,
    settlement_resolved_at = clock_timestamp(), settlement_resolved_by = v_actor
    where id = p_advance_id returning * into v_advance;
  insert into public.audit_logs(tenant_id, actor_user_id, action, entity_type, entity_id, before_data, after_data)
  values (p_tenant_id, v_actor, 'payroll.advance_settlement_resolved', 'payroll_advance', p_advance_id::text, v_before,
    jsonb_build_object('period_month', v_advance.period_month, 'applied_cents', p_applied_cents,
      'remaining_cents', v_advance.amount_cents - p_applied_cents, 'settlement_agreed', true,
      'resolved_at', v_advance.settlement_resolved_at));
  return to_jsonb(v_advance);
end $$;

-- Employees receive only their own paid records and may still access an original
-- receipt after a correction. The paper original and all internal references stay with payroll.
create function public.get_my_payroll_advances(p_tenant_id uuid, p_advance_id uuid default null, p_offset integer default 0)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'employee_name', a.employee_name, 'employee_no', a.employee_no, 'tenant_name', a.tenant_name,
    'period_month', a.period_month, 'amount_cents', a.amount_cents, 'payment_method', a.payment_method,
    'paid_at', a.paid_at, 'signed_at', a.signed_at, 'signature_method', a.signature_method,
    'signature', case when p_advance_id is not null then a.signature end,
    'acknowledgement_text', a.acknowledgement_text, 'cancelled_at', a.cancelled_at,
    'settlement_amount_cents', a.settlement_amount_cents
  ) order by a.paid_at desc, a.id desc), '[]'::jsonb)
  from (
    select a.* from public.payroll_advances a
    join public.employees e on e.tenant_id = a.tenant_id and e.id = a.employee_id
    join public.tenant_memberships tm on tm.tenant_id = e.tenant_id and tm.user_id = e.auth_user_id
    where a.tenant_id = p_tenant_id and e.auth_user_id = (select auth.uid()) and tm.status = 'active'
      and a.paid_at is not null and (p_advance_id is null or a.id = p_advance_id)
    order by a.paid_at desc, a.id desc
    limit case when p_advance_id is null then 31 else 1 end
    offset case when p_advance_id is null then greatest(p_offset, 0) else 0 end
  ) a;
$$;

revoke all on function public.guard_payroll_advance_history(), public.assert_payroll_advance_draft_period(uuid, date),
  public.create_payroll_advance(uuid, uuid, uuid, date, bigint, text, boolean),
  public.transition_payroll_advance(uuid, uuid, text, text, jsonb, boolean, date),
  public.resolve_payroll_advance(uuid, uuid, bigint, text, boolean),
  public.get_my_payroll_advances(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.create_payroll_advance(uuid, uuid, uuid, date, bigint, text, boolean),
  public.transition_payroll_advance(uuid, uuid, text, text, jsonb, boolean, date),
  public.resolve_payroll_advance(uuid, uuid, bigint, text, boolean),
  public.get_my_payroll_advances(uuid, uuid, integer) to authenticated;

commit;
