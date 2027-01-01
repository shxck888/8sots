begin;

alter table public.punch_correction_requests
  drop constraint punch_correction_requests_reason_check;
alter table public.punch_correction_requests
  add constraint punch_correction_requests_reason_check
  check (char_length(trim(reason)) between 5 and 500);

do $migration$
declare v_signature text; v_sql text;
begin
  foreach v_signature in array array[
    'public.request_punch_correction(uuid,date,public.punch_event_type,timestamptz,text,text,uuid)',
    'public.request_punch_correction_action(uuid,date,public.punch_event_type,timestamptz,text,text,uuid,text)'
  ] loop
    select pg_get_functiondef(v_signature::regprocedure) into v_sql;
    if position('not between 10 and 500' in v_sql) = 0
      or position('correction reason must be 10 to 500 characters' in v_sql) = 0 then
      raise exception 'correction reason validation anchor missing in %', v_signature;
    end if;
    v_sql := replace(v_sql, 'not between 10 and 500', 'not between 5 and 500');
    v_sql := replace(v_sql, 'correction reason must be 10 to 500 characters',
      'correction reason must be 5 to 500 characters');
    execute v_sql;
  end loop;
end;
$migration$;

commit;
