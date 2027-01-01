-- Use the actual punch action names for meal correction review labels.
do $migration$
declare v_sql text; v_anchor text;
begin
  select pg_get_functiondef('public.get_employee_attendance_context(uuid,uuid,date,date)'::regprocedure) into v_sql;
  v_anchor := 'when ''meal_start'' then ''補卡 · 開始吃飯'' when ''meal_end'' then ''補卡 · 吃飯結束''';
  if position(v_anchor in v_sql)=0 then raise exception 'attendance meal correction label anchor missing'; end if;
  execute replace(v_sql,v_anchor,
    'when ''meal_morning'' then ''補卡 · 開始上午吃飯'' when ''meal_afternoon'' then ''補卡 · 開始下午吃飯'' when ''meal_end'' then ''補卡 · 提前結束吃飯''');
end $migration$;
