begin;

alter table public.payroll_advances
  add column prepayment_signature_required boolean not null default false,
  drop constraint payroll_advances_check1,
  drop constraint payroll_advances_check4;

create function public.payroll_advance_prepayment_agreement(
  p_period_month date, p_amount_cents bigint, p_payment_method text
)
returns text language sql stable set search_path = '' as $$
  select '本人確認本筆薪資預支金額為新臺幣 '
    || to_char(p_amount_cents::numeric / 100, 'FM99,999,990')
    || ' 元，並同意以' || case p_payment_method when 'cash' then '現金' else '轉帳' end
    || '領取，歸入 ' || to_char(p_period_month, 'YYYY 年 MM 月') || '薪資結算。';
$$;

revoke all on function public.payroll_advance_prepayment_agreement(date, bigint, text)
  from public, anon, authenticated;

-- Apply the new workflow to open records with no payment. Existing payments
-- retain their original terms and any outstanding receipt can still be signed.
update public.payroll_advances
set prepayment_signature_required = true,
    acknowledgement_text = public.payroll_advance_prepayment_agreement(period_month, amount_cents, payment_method)
where paid_at is null and cancelled_at is null;

alter table public.payroll_advances
  alter column prepayment_signature_required set default true,
  add constraint payroll_advances_payment_fields_check
    check ((paid_at is null) = (paid_by is null)),
  add constraint payroll_advances_acknowledgement_check
    check (case when prepayment_signature_required then acknowledgement_text is not null
      else (paid_at is null) = (acknowledgement_text is null) end),
  add constraint payroll_advances_signature_fields_check
    check ((signed_at is null) = (signed_by is null) and (signed_at is null) = (signature_method is null)),
  add constraint payroll_advances_signature_order_check
    check (case when prepayment_signature_required then
      paid_at is null or (signed_at is not null and paid_at >= signed_at)
      else signed_at is null or (paid_at is not null and signed_at >= paid_at) end);

create or replace function public.guard_payroll_advance_history()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'payroll advance history cannot be deleted' using errcode = '55000';
  end if;
  if (new.id, new.tenant_id, new.employee_id, new.employee_name, new.employee_no, new.tenant_name,
      new.period_month, new.amount_cents, new.payment_method, new.created_at, new.created_by,
      new.prepayment_signature_required)
      is distinct from
      (old.id, old.tenant_id, old.employee_id, old.employee_name, old.employee_no, old.tenant_name,
      old.period_month, old.amount_cents, old.payment_method, old.created_at, old.created_by,
      old.prepayment_signature_required)
    or (old.paid_at is not null and (new.paid_at, new.paid_by, new.payment_reference)
      is distinct from (old.paid_at, old.paid_by, old.payment_reference))
    or ((old.prepayment_signature_required or old.paid_at is not null)
      and new.acknowledgement_text is distinct from old.acknowledgement_text)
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

create or replace function public.create_payroll_advance(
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
    period_month, amount_cents, payment_method, created_by, acknowledgement_text)
  select p_advance_id, p_tenant_id, p_employee_id, v_employee.full_name, v_employee.employee_no, t.name,
    p_period_month, p_amount_cents, p_payment_method, auth.uid(),
    public.payroll_advance_prepayment_agreement(p_period_month, p_amount_cents, p_payment_method)
  from public.tenants t where t.id = p_tenant_id
  on conflict (id) do nothing returning * into v_advance;
  if not found then raise exception 'payroll advance retry key conflict' using errcode = '23505'; end if;

  insert into public.audit_logs(tenant_id, actor_user_id, action, entity_type, entity_id, after_data)
  values (p_tenant_id, auth.uid(), 'payroll.advance_created', 'payroll_advance', p_advance_id::text,
    jsonb_build_object('employee_id', p_employee_id, 'period_month', p_period_month,
      'amount_cents', p_amount_cents, 'payment_method', p_payment_method, 'settlement_agreed', p_settlement_agreed));
  return to_jsonb(v_advance);
end $$;

create or replace function public.transition_payroll_advance(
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
    if v_advance.signed_at is null then
      raise exception 'payroll advance requires signature before payment' using errcode = '55000';
    end if;
    if p_paid_on < (v_advance.signed_at at time zone 'Asia/Taipei')::date then
      raise exception 'payroll advance payment date cannot precede signature date' using errcode = '22023';
    end if;
    perform public.assert_payroll_advance_draft_period(p_tenant_id, v_advance.period_month);
    -- A historical payment entered by date has no time of day. Preserve the date
    -- while keeping signed_at no later than paid_at.
    v_paid_at := case when p_paid_on < v_today
      then greatest(p_paid_on::timestamp at time zone 'Asia/Taipei', v_advance.signed_at)
      else v_now end;
    update public.payroll_advances set paid_at = v_paid_at, paid_by = v_actor, payment_reference = v_ref
      where id = p_advance_id returning * into v_advance;

  elsif p_action in ('sign', 'paper') then
    if not v_advance.prepayment_signature_required and v_advance.paid_at is null then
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

-- Employees can see their signed agreement before payment and their payment record afterwards.
create or replace function public.get_my_payroll_advances(p_tenant_id uuid, p_advance_id uuid default null, p_offset integer default 0)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'employee_name', a.employee_name, 'employee_no', a.employee_no, 'tenant_name', a.tenant_name,
    'period_month', a.period_month, 'amount_cents', a.amount_cents, 'payment_method', a.payment_method,
    'paid_at', a.paid_at, 'signed_at', a.signed_at, 'signature_method', a.signature_method,
    'prepayment_signature_required', a.prepayment_signature_required,
    'signature', case when p_advance_id is not null then a.signature end,
    'acknowledgement_text', a.acknowledgement_text, 'cancelled_at', a.cancelled_at,
    'settlement_amount_cents', a.settlement_amount_cents
  ) order by greatest(a.paid_at, a.signed_at) desc, a.id desc), '[]'::jsonb)
  from (
    select a.* from public.payroll_advances a
    join public.employees e on e.tenant_id = a.tenant_id and e.id = a.employee_id
    join public.tenant_memberships tm on tm.tenant_id = e.tenant_id and tm.user_id = e.auth_user_id
    where a.tenant_id = p_tenant_id and e.auth_user_id = (select auth.uid()) and tm.status = 'active'
      and (a.paid_at is not null or a.signed_at is not null) and (p_advance_id is null or a.id = p_advance_id)
    order by greatest(a.paid_at, a.signed_at) desc, a.id desc
    limit case when p_advance_id is null then 31 else 1 end
    offset case when p_advance_id is null then greatest(p_offset, 0) else 0 end
  ) a;
$$;

commit;
