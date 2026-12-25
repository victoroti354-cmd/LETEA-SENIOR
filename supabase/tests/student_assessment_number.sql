begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(2);

select extensions.ok(
  (select prosecdef
   from pg_proc
   where oid = 'public.update_student_assessment_number(uuid,text)'::regprocedure)
  and has_function_privilege('authenticated', 'public.update_student_assessment_number(uuid,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.update_student_assessment_number(uuid,text)', 'EXECUTE'),
  'assessment number updates use an authenticated security-definer RPC'
);

select extensions.ok(
  pg_get_functiondef('public.update_student_assessment_number(uuid,text)'::regprocedure)
    ilike '%student_assessment_number_changed%'
  and pg_get_functiondef('public.update_student_assessment_number(uuid,text)'::regprocedure)
    ilike '%student-assessment-number:%',
  'assessment number changes are audited and duplicate values are serialized'
);

select * from extensions.finish();
rollback;
