begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(17);

select extensions.has_column('public', 'classes', 'grade_level', 'classes support Senior School grade filtering');
select extensions.has_column('public', 'students', 'knec_assessment_number', 'students support optional KNEC assessment numbers');
select extensions.has_column('public', 'learning_materials', 'visibility_scope', 'learning resources store an explicit visibility scope');
select extensions.has_column('public', 'learning_materials', 'target_grade_level', 'grade-wide learning resources retain their intended grade');
select extensions.has_column('public', 'learning_materials', 'target_stream', 'stream-wide learning resources retain their intended stream');

select extensions.ok(
  (select relrowsecurity from pg_class where oid = 'public.academic_pathways'::regclass)
  and (select relrowsecurity from pg_class where oid = 'public.assessment_mark_amendments'::regclass)
  and (select relrowsecurity from pg_class where oid = 'public.national_assessment_frameworks'::regclass),
  'academic configuration and mark amendments have row-level security enabled'
);

select extensions.ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.examination_marks'::regclass
      and conname = 'examination_marks_workflow_status_check'
  ),
  'marks enforce the configured review lifecycle'
);
select extensions.ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.assessments'::regclass
      and conname = 'assessments_workflow_status_check'
  ),
  'assessments enforce valid publication states'
);

select extensions.ok(
  exists (
    select 1 from storage.buckets
    where id = 'academic-learning-centre' and public = false and file_size_limit = 26214400
  )
  and exists (
    select 1 from storage.buckets
    where id = 'academic-assignment-files' and public = false and file_size_limit = 26214400
  ),
  'academic resource and assignment buckets are private and size-limited'
);

select extensions.ok(
  not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename in (
        'academic_years','terms','classes','subjects','class_subjects','teaching_assignments',
        'assessments','examination_marks','timetable','learning_materials','assignment_records',
        'assignment_submissions','academic_pathways','academic_tracks','curriculum_subject_assignments',
        'academic_assessment_types','national_assessment_frameworks','assessment_mark_amendments',
        'curriculum_learning_areas','curriculum_strands','curriculum_sub_strands',
        'curriculum_learning_outcomes','assessment_evidence','assessment_rubrics','rubric_criteria',
        'learner_progress','lesson_plans','curriculum_coverage'
      )
      and cmd in ('INSERT','UPDATE','DELETE','ALL')
      and (
        coalesce(qual, '') ilike '%system_super_admin%'
        or coalesce(with_check, '') ilike '%system_super_admin%'
      )
  ),
  'Super Admin has no direct academic write policy'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'classes'
      and policyname = 'system_super_admin_academic_read'
      and cmd = 'SELECT'
      and coalesce(qual, '') ilike '%system_super_admin%'
  )
  and exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'subjects'
      and policyname = 'system_super_admin_academic_read'
      and cmd = 'SELECT'
      and coalesce(qual, '') ilike '%system_super_admin%'
  ),
  'Super Admin can read academic configuration without write access'
);

select extensions.ok(
  position(
    'system_super_admin'
    in pg_get_functiondef('public.review_lesson_plan(uuid,text)'::regprocedure)
  ) = 0,
  'Super Admin cannot review lesson plans through the privileged RPC'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'assignment_records'
      and policyname = 'assignment_records_authorized_read'
      and coalesce(qual, '') ilike '%system_super_admin%'
  )
  and exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'assignment_submissions'
      and policyname = 'assignment_submissions_academic_read'
      and coalesce(qual, '') ilike '%system_super_admin%'
  ),
  'Super Admin has read-only assignment and submission oversight'
);

select extensions.ok(
  to_regprocedure('public.grade_assignment_submission(uuid,text,text,numeric)') is not null
  and to_regprocedure('public.grade_assignment_submission(uuid,text,text)') is null,
  'assignment grading uses the score-validating workflow function'
);
select extensions.ok(
  to_regprocedure('public.resubmit_assignment_submission(uuid,text,text)') is not null
  and to_regprocedure('public.resubmit_assignment_submission(uuid,text)') is null,
  'assignment resubmission uses the file-aware workflow function'
);

select extensions.ok(
  exists (
    select 1 from public.national_assessment_frameworks
    where version = 'Draft pending official effective dates'
      and status = 'draft'
      and contributions = '{"grade_10_sba":15,"grade_11_sba":15,"grade_12_summative":70}'::jsonb
  ),
  'national contribution settings remain a draft pending official effective dates'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'academic_learning_authorized_download'
      and cmd = 'SELECT'
  )
  and exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'academic_assignment_file_read'
      and cmd = 'SELECT'
  ),
  'private academic files have authenticated download policies'
);

select * from extensions.finish();
rollback;
