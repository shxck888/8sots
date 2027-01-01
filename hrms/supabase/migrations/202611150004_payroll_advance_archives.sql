begin;

create table public.payroll_advance_archives (
  advance_id uuid primary key,
  tenant_id uuid not null,
  archived_at timestamptz not null default clock_timestamp(),
  archived_by uuid not null references auth.users(id) on delete restrict,
  foreign key (tenant_id, advance_id) references public.payroll_advances(tenant_id, id) on delete restrict
);

alter table public.payroll_advance_archives enable row level security;
revoke all on public.payroll_advance_archives from public, anon, authenticated;
grant select on public.payroll_advance_archives to authenticated;
create policy payroll_advance_archives_manager_read on public.payroll_advance_archives for select to authenticated
  using (public.current_user_has_permission(tenant_id, 'payroll.manage'));

create function public.set_payroll_advance_archived(p_tenant_id uuid, p_advance_id uuid, p_archived boolean)
returns date language plpgsql security definer set search_path = '' as $$
declare v_advance public.payroll_advances%rowtype;
begin
  if not public.current_user_has_permission(p_tenant_id, 'payroll.manage') then
    raise exception 'payroll.manage permission required' using errcode = '42501';
  end if;
  select * into v_advance from public.payroll_advances
  where tenant_id = p_tenant_id and id = p_advance_id for update;
  if not found or v_advance.cancelled_at is null or p_archived is null then
    raise exception 'cancelled payroll advance required' using errcode = '55000';
  end if;

  if p_archived then
    insert into public.payroll_advance_archives(tenant_id, advance_id, archived_by)
    values (p_tenant_id, p_advance_id, auth.uid()) on conflict (advance_id) do nothing;
  else
    delete from public.payroll_advance_archives where tenant_id = p_tenant_id and advance_id = p_advance_id;
  end if;
  if found then
    insert into public.audit_logs(tenant_id, actor_user_id, action, entity_type, entity_id)
    values (p_tenant_id, auth.uid(), case when p_archived then 'payroll.advance_archived' else 'payroll.advance_restored' end,
      'payroll_advance', p_advance_id::text);
  end if;
  return v_advance.period_month;
end $$;

revoke all on function public.set_payroll_advance_archived(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_payroll_advance_archived(uuid, uuid, boolean) to authenticated;

commit;
