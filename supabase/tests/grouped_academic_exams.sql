begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(14);

select extensions.has_table('public', 'academic_exams', 'grouped exams have a parent record');
select extensions.has_column('public', 'assessments', 'exam_id', 'subject marksheets link to their grouped exam');

select extensions.ok(
  (select relrowsecurity from pg_class where oid = 'public.academic_exams'::regclass),
  'grouped exam records have row-level security enabled'
);

select extensions.ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.assessments'::regclass
      and contype = 'f'
      and confrelid = 'public.academic_exams'::regclass
      and conkey = array[
        (select attnum from pg_attribute where attrelid = 'public.assessments'::regclass and attname = 'exam_id')
      ]::smallint[]
  ),
  'subject marksheets reference their parent exam'
);

select extensions.ok(
  (select prosecdef from pg_proc where oid = 'public.create_academic_exam(text,uuid,uuid[],uuid,uuid,text,uuid,numeric)'::regprocedure)
  and has_function_privilege('authenticated', 'public.create_academic_exam(text,uuid,uuid[],uuid,uuid,text,uuid,numeric)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.create_academic_exam(text,uuid,uuid[],uuid,uuid,text,uuid,numeric)', 'EXECUTE'),
  'exam creation is a privileged RPC available only to authenticated users'
);

select extensions.ok(
  (select prosecdef from pg_proc where oid = 'public.transition_academic_exam(uuid,text,boolean,text)'::regprocedure)
  and has_function_privilege('authenticated', 'public.transition_academic_exam(uuid,text,boolean,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.transition_academic_exam(uuid,text,boolean,text)', 'EXECUTE'),
  'whole-exam publication is a privileged RPC available only to authenticated users'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'academic_exams'
      and policyname = 'academic_exams_read_admin'
      and cmd = 'SELECT'
      and coalesce(qual, '') ilike '%academics_admin%'
      and coalesce(qual, '') ilike '%system_super_admin%'
  )
  and exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'academic_exams'
      and policyname = 'academic_exams_read_teacher'
      and cmd = 'SELECT'
      and coalesce(qual, '') ilike '%can_teach_subject%'
  ),
  'only academic administrators and assigned teachers can read exam records'
);

select extensions.ok(
  not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'academic_exams'
      and cmd in ('INSERT','UPDATE','DELETE','ALL')
  ),
  'users cannot directly write or transition grouped exams'
);

select extensions.ok(
  (select is_nullable = 'YES'
   from information_schema.columns
   where table_schema = 'public' and table_name = 'academic_exams' and column_name = 'class_id'),
  'grade-wide exam records do not require a single class'
);

select extensions.ok(
  exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.academic_exams'::regclass
      and tgname = 'academic_exams_prevent_grade_duplicates'
      and not tgisinternal
  )
  and (select prosecdef
       from pg_proc
       where oid = 'public.prevent_duplicate_grade_academic_exam()'::regprocedure),
  'grade-wide and class-specific exam entry points share a concurrency-safe duplicate guard'
);

select extensions.ok(
  (select prosecdef
   from pg_proc
   where oid = 'public.create_grade_academic_exam(uuid,text,uuid,text)'::regprocedure)
  and has_function_privilege('authenticated', 'public.create_grade_academic_exam(uuid,text,uuid,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.create_grade_academic_exam(uuid,text,uuid,text)', 'EXECUTE'),
  'grade exam creation is a privileged authenticated RPC'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'examination_marks'
      and policyname = 'marks_leadership_insert_draft'
      and cmd = 'INSERT'
      and coalesce(with_check, '') ilike '%principal_admin%'
      and coalesce(with_check, '') ilike '%can_teach_subject%'
  )
  and exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'examination_marks'
      and policyname = 'marks_leadership_update_draft'
      and cmd = 'UPDATE'
      and coalesce(qual, '') ilike '%deputy_principal%'
      and coalesce(with_check, '') ilike '%can_teach_subject%'
  ),
  'leadership accounts can only enter or update marks for assigned teaching work'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'assessment_student_roster'
      and policyname = 'assessment_student_roster_leadership_read'
      and cmd = 'SELECT'
      and coalesce(qual, '') ilike '%can_teach_subject%'
  ),
  'leadership student rosters are scoped to assigned teaching'
);

select extensions.ok(
  (select pg_get_functiondef('public.can_teach_subject(uuid,uuid)'::regprocedure)
   ilike '%principal_admin%' and pg_get_functiondef('public.can_teach_subject(uuid,uuid)'::regprocedure)
   ilike '%deputy_principal%'),
  'Principal and Deputy Principal teaching assignments are recognized'
);

select * from extensions.finish();
rollback;
