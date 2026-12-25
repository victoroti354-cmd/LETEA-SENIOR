begin;

do $migration$
declare
  registration_sql text;
  ambiguous_expression text := 'set next_number = next_number + 1';
  qualified_expression text := 'set next_number = counter.next_number + 1';
begin
  registration_sql := pg_get_functiondef(
    'public.prepare_manual_student_registration(uuid,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text)'::regprocedure
  );
  if position(ambiguous_expression in registration_sql) = 0 then
    raise exception 'Could not locate the ambiguous admission-counter update; refusing to alter the registration function.';
  end if;
  registration_sql := replace(registration_sql, ambiguous_expression, qualified_expression);
  if position(qualified_expression in registration_sql) = 0 then
    raise exception 'Could not qualify the admission-counter update.';
  end if;
  execute registration_sql;
end;
$migration$;

commit;
