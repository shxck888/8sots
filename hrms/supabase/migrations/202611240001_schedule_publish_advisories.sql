begin;

-- Keep the publish transaction and accepted rest-day arrangements intact.
-- Hours and rest-day totals are advisory and must not roll back publication.
do $migration$
declare v_sql text; v_message text; v_anchor text;
begin
  select pg_get_functiondef('public.assert_four_week_schedule(uuid,uuid)'::regprocedure) into v_sql;
  foreach v_message in array array[
    'four week normal hours exceeded',
    'four week first half regular days off missing',
    'four week second half regular days off missing',
    'four week rest days missing'
  ] loop
    v_anchor:=format('raise exception %L using errcode=''23514''',v_message);
    if position(v_anchor in v_sql)=0 then
      raise exception 'schedule advisory migration anchor missing: %',v_message;
    end if;
    v_sql:=replace(v_sql,v_anchor,format('raise warning %L',v_message));
  end loop;
  execute v_sql;
end $migration$;

commit;
