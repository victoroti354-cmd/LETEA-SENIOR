begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(15);

select extensions.has_table('public', 'grade_subject_offerings', 'grade offerings are centrally stored');
select extensions.has_table('public', 'grade_teacher_allocations', 'teacher allocations are grade-based and retain history');
select extensions.has_column('public', 'subjects', 'category', 'subjects include an academic category');
select extensions.has_column('public', 'subjects', 'pathway_group', 'subjects include their configured pathway or grouping');
select extensions.has_column('public', 'learning_materials', 'academic_year_id', 'learning resources reference academic years');
select extensions.has_column('public', 'assignment_records', 'term_id', 'assignments reference academic terms');
select extensions.has_column('public', 'assignment_records', 'grade_level', 'assignments target a grade without a class');

select extensions.ok(
  (select is_nullable = 'YES' from information_schema.columns where table_schema = 'public' and table_name = 'learning_materials' and column_name = 'class_id')
  and (select is_nullable = 'YES' from information_schema.columns where table_schema = 'public' and table_name = 'assignment_records' and column_name = 'class_id'),
  'grade-based resources and assignments do not require a legacy class'
);

select extensions.ok(
  exists (
    select 1 from public.academic_years
    where name = '2027' and is_current and starts_on is null and ends_on is null
  )
  and (
    select count(*) = 3 and bool_and(starts_on is null and ends_on is null)
    from public.terms
    where academic_year_id = (select id from public.academic_years where name = '2027')
  ),
  '2027 is active with Term 1–3 and no fabricated dates'
);

select extensions.ok(
  (select count(*) = 13 from public.subjects where name in (
    'Biology','Chemistry','Agriculture','Home Science','Geography','History',
    'Business Studies','CRE','Kiswahili','English','Literature',
    'Core Mathematics','Essential Mathematics'
  ))
  and (select count(*) = 4 from public.subjects where pathway_group = 'STEM Pathway')
  and (select count(*) = 4 from public.subjects where pathway_group = 'Social Sciences Pathway')
  and (select count(*) = 3 from public.subjects where pathway_group = 'Languages')
  and (select count(*) = 2 from public.subjects where pathway_group = 'Mathematics'),
  'the requested distinct subjects and groups are seeded exactly'
);

select extensions.ok(
  (select relrowsecurity from pg_class where oid = 'public.grade_subject_offerings'::regclass)
  and (select relrowsecurity from pg_class where oid = 'public.grade_teacher_allocations'::regclass),
  'grade offerings and teaching allocations enforce row-level security'
);

select extensions.ok(
  to_regprocedure('public.can_teach_grade_subject(uuid,text,uuid)') is not null
  and to_regprocedure('public.student_has_grade_subject(uuid,uuid,text,uuid)') is not null
  and to_regprocedure('public.replace_grade_teacher_allocation(uuid,text,uuid,uuid)') is not null
  and to_regprocedure('public.set_assignment_submission_lateness()') is not null,
  'grade authorization, allocation, and submission validation use database functions'
);

select extensions.ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public'
      and indexname = 'grade_teacher_allocations_one_active_grade_subject_idx'
      and indexdef ilike '%unique%'
      and indexdef ilike '%where ((status = ''active''::text) and (class_id is null))%'
  )
  and exists (
    select 1 from pg_indexes
    where schemaname = 'public'
      and indexname = 'grade_teacher_allocations_one_active_class_subject_idx'
      and indexdef ilike '%unique%'
      and indexdef ilike '%where ((status = ''active''::text) and (class_id is not null))%'
  ),
  'grade-wide and stream-specific subject allocations each prevent active duplicates'
);

select extensions.ok(
  not has_function_privilege('authenticated', 'public.replace_grade_teacher_allocation(uuid,text,uuid,uuid)', 'EXECUTE'),
  'new grade-wide teacher allocations are disabled in favor of stream-specific allocations'
);

select extensions.ok(
  exists (
    select 1 from storage.buckets
    where id in ('academic-learning-centre','academic-assignment-files')
      and public = false
    group by public
    having count(*) = 2
  ),
  'learning and assignment files remain in private storage buckets'
);

select * from extensions.finish();
rollback;
