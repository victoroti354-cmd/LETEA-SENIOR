begin;

create extension if not exists pgtap with schema extensions;

select extensions.plan(82);

with expected_tables(table_name) as (
  values
    ('profiles'), ('academic_years'), ('terms'), ('classes'), ('subjects'), ('students'),
    ('guardians'), ('student_guardians'), ('staff'), ('class_subjects'),
    ('teaching_assignments'), ('assessments'), ('examination_marks'), ('attendance'),
    ('timetable'), ('fee_structures'), ('fee_accounts'), ('fee_payments'),
    ('admission_applications'), ('announcements'), ('events'), ('learning_materials'),
    ('notifications'), ('audit_logs'),
    ('departments'), ('staff_employment_records'), ('staff_leave_requests'),
    ('staff_attendance'), ('staff_appraisals'), ('curriculum_learning_areas'),
    ('curriculum_strands'), ('curriculum_sub_strands'), ('curriculum_learning_outcomes'),
    ('assessment_evidence'), ('assessment_rubrics'), ('rubric_criteria'),
    ('learner_progress'), ('lesson_plans'), ('curriculum_coverage'),
    ('assignment_records'), ('assignment_submissions'), ('approval_requests'),
    ('school_documents'), ('incident_reports'), ('ict_assets'),
    ('ict_support_tickets'), ('ict_maintenance_records'), ('public_enquiries'),
    ('admission_document_requirements'), ('admission_documents'), ('admission_decisions'),
    ('admission_status_history'), ('student_enrollment_history'),
    ('student_subject_selections'), ('admission_letter_records'), ('admission_settings'),
    ('assessment_grading_scales'), ('assessment_grading_scale_levels'),
    ('assessment_result_publication_history'), ('academic_pathways'), ('academic_tracks'),
    ('curriculum_subject_assignments'), ('grade_subject_offerings'),
    ('academic_configuration_requests')
)
select extensions.ok(
  not exists (
    select 1
    from expected_tables as expected
    left join pg_class as relation
      on relation.oid = to_regclass('public.' || expected.table_name)
    where relation.oid is null
      or not relation.relrowsecurity
      or not exists (
        select 1 from pg_policy as policy where policy.polrelid = relation.oid
      )
  ),
  'all school tables exist with RLS enabled and at least one policy'
);

with expected_foreign_keys(source_table, target_table) as (
  values
    ('public.profiles', 'auth.users'),
    ('public.terms', 'public.academic_years'),
    ('public.classes', 'public.academic_years'),
    ('public.classes', 'public.profiles'),
    ('public.students', 'public.profiles'),
    ('public.students', 'public.classes'),
    ('public.guardians', 'public.profiles'),
    ('public.student_guardians', 'public.students'),
    ('public.student_guardians', 'public.profiles'),
    ('public.staff', 'public.profiles'),
    ('public.class_subjects', 'public.classes'),
    ('public.class_subjects', 'public.subjects'),
    ('public.class_subjects', 'public.profiles'),
    ('public.teaching_assignments', 'public.profiles'),
    ('public.teaching_assignments', 'public.classes'),
    ('public.teaching_assignments', 'public.subjects'),
    ('public.assessments', 'public.classes'),
    ('public.assessments', 'public.subjects'),
    ('public.assessments', 'public.terms'),
    ('public.assessments', 'public.assessment_grading_scales'),
    ('public.examination_marks', 'public.assessments'),
    ('public.examination_marks', 'public.students'),
    ('public.examination_marks', 'public.profiles'),
    ('public.attendance', 'public.students'),
    ('public.attendance', 'public.profiles'),
    ('public.fee_structures', 'public.academic_years'),
    ('public.fee_structures', 'public.terms'),
    ('public.fee_structures', 'public.classes'),
    ('public.fee_accounts', 'public.students'),
    ('public.fee_accounts', 'public.fee_structures'),
    ('public.fee_payments', 'public.fee_accounts'),
    ('public.fee_payments', 'public.profiles'),
    ('public.timetable', 'public.classes'),
    ('public.timetable', 'public.subjects'),
    ('public.timetable', 'public.profiles'),
    ('public.announcements', 'public.profiles'),
    ('public.events', 'public.profiles'),
    ('public.learning_materials', 'public.classes'),
    ('public.learning_materials', 'public.subjects'),
    ('public.learning_materials', 'public.profiles'),
    ('public.notifications', 'public.profiles'),
    ('public.audit_logs', 'public.profiles'),
    ('public.admission_documents', 'public.admission_applications'),
    ('public.admission_decisions', 'public.admission_applications'),
    ('public.admission_status_history', 'public.admission_applications'),
    ('public.student_enrollment_history', 'public.admission_applications'),
    ('public.student_enrollment_history', 'public.students'),
    ('public.student_enrollment_history', 'public.academic_years'),
    ('public.student_enrollment_history', 'public.classes'),
    ('public.student_subject_selections', 'public.students'),
    ('public.student_subject_selections', 'public.subjects'),
    ('public.student_subject_selections', 'public.academic_years'),
    ('public.student_subject_selections', 'public.academic_pathways'),
    ('public.academic_tracks', 'public.academic_pathways'),
    ('public.curriculum_subject_assignments', 'public.subjects'),
    ('public.curriculum_subject_assignments', 'public.academic_pathways'),
    ('public.curriculum_subject_assignments', 'public.academic_tracks'),
    ('public.grade_subject_offerings', 'public.academic_years'),
    ('public.grade_subject_offerings', 'public.subjects'),
    ('public.grade_subject_offerings', 'public.profiles'),
    ('public.academic_configuration_requests', 'public.academic_years'),
    ('public.academic_configuration_requests', 'public.subjects'),
    ('public.academic_configuration_requests', 'public.academic_pathways'),
    ('public.academic_configuration_requests', 'public.profiles'),
    ('public.admission_letter_records', 'public.admission_applications'),
    ('public.admission_letter_records', 'public.students'),
    ('public.assessment_grading_scales', 'public.academic_years'),
    ('public.assessment_grading_scale_levels', 'public.assessment_grading_scales'),
    ('public.assessment_result_publication_history', 'public.assessments'),
    ('public.assessment_result_publication_history', 'public.profiles')
)
select extensions.ok(
  not exists (
    select 1
    from expected_foreign_keys as expected
    where not exists (
      select 1
      from pg_constraint as constraint_row
      where constraint_row.contype = 'f'
        and constraint_row.conrelid = to_regclass(expected.source_table)
        and constraint_row.confrelid = to_regclass(expected.target_table)
    )
  ),
  'school data tables retain their expected foreign-key relationships'
);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data
)
values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@lettea.test', '', now(), now(), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Test Admin"}'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teacher@lettea.test', '', now(), now(), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Test Teacher"}'),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'parent-one@lettea.test', '', now(), now(), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Test Parent One"}'),
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'parent-two@lettea.test', '', now(), now(), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Test Parent Two"}'),
  ('10000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'student-one@lettea.test', '', now(), now(), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Test Student One","role":"admin"}'),
  ('10000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'student-two@lettea.test', '', now(), now(), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Test Student Two"}'),
  ('10000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'hod@lettea.test', '', now(), now(), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Test HOD"}'),
  ('10000000-0000-0000-0000-000000000008', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'finance@lettea.test', '', now(), now(), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Test Finance"}'),
  ('10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'academics@lettea.test', '', now(), now(), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Test Academics Admin"}')
on conflict (id) do nothing;

select extensions.is(
  (select role from public.profiles where id = '10000000-0000-0000-0000-000000000005'),
  'student',
  'signup metadata cannot provision an administrator'
);
select extensions.ok(
  not has_function_privilege('authenticated', 'public.provision_first_school_admin(text)', 'EXECUTE'),
  'authenticated users cannot call first-administrator provisioning'
);

update public.profiles
set role = case id
  when '10000000-0000-0000-0000-000000000001' then 'principal_admin'
  when '10000000-0000-0000-0000-000000000002' then 'teacher'
  when '10000000-0000-0000-0000-000000000003' then 'parent'
  when '10000000-0000-0000-0000-000000000004' then 'parent'
  when '10000000-0000-0000-0000-000000000005' then 'student'
  when '10000000-0000-0000-0000-000000000006' then 'student'
  when '10000000-0000-0000-0000-000000000007' then 'hod'
  when '10000000-0000-0000-0000-000000000008' then 'finance_admin'
  when '10000000-0000-0000-0000-000000000009' then 'academics_admin'
end,
is_active = true,
account_status = 'active'
where id in (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003',
  '10000000-0000-0000-0000-000000000004',
  '10000000-0000-0000-0000-000000000005',
  '10000000-0000-0000-0000-000000000006',
  '10000000-0000-0000-0000-000000000007',
  '10000000-0000-0000-0000-000000000008',
  '10000000-0000-0000-0000-000000000009'
);

insert into public.academic_years (id, name, starts_on, ends_on, is_current)
values ('20000000-0000-0000-0000-000000000001', 'RLS test year', '2026-01-01', '2026-12-31', false);
insert into public.terms (id, academic_year_id, name, starts_on, ends_on)
values ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'RLS test term', '2026-01-01', '2026-04-30');
insert into public.classes (id, name, stream, academic_year_id)
values
  ('20000000-0000-0000-0000-000000000003', 'RLS Form 1', 'East', '20000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000004', 'RLS Form 2', 'West', '20000000-0000-0000-0000-000000000001');
insert into public.subjects (id, code, name)
values
  ('20000000-0000-0000-0000-000000000005', 'RLS-ENG', 'RLS English'),
  ('20000000-0000-0000-0000-000000000006', 'RLS-MAT', 'RLS Mathematics');
insert into public.class_subjects (class_id, subject_id)
values
  ('20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000005'),
  ('20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000006');
insert into public.teaching_assignments (staff_profile_id, class_id, subject_id)
values ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000005');
insert into public.students (id, profile_id, admission_number, first_name, last_name, class_id)
values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000005', 'RLS-STU-001', 'Test', 'Learner One', '20000000-0000-0000-0000-000000000003'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000006', 'RLS-STU-002', 'Test', 'Learner Two', '20000000-0000-0000-0000-000000000004');
insert into public.guardians (profile_id)
values ('10000000-0000-0000-0000-000000000003'), ('10000000-0000-0000-0000-000000000004');
insert into public.student_guardians (student_id, guardian_profile_id, relationship)
values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Parent'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000004', 'Parent');
insert into public.assessments (id, class_id, subject_id, term_id, name, max_score, assessed_on)
values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002', 'RLS English test', 100, '2026-03-01'),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000002', 'RLS Mathematics test', 100, '2026-03-02'),
  ('40000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000002', 'RLS removable marks test', 100, '2026-03-03');
insert into public.assessment_grading_scales
  (id, academic_year_id, grade_level, name, version, status, created_by)
values
  ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'Grade 10', 'RLS test scale', 1, 'active', '10000000-0000-0000-0000-000000000009');
insert into public.assessment_grading_scale_levels
  (id, grading_scale_id, label, min_percent, max_percent, points, remark, sort_order)
values
  ('40000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000003', 'RLS test level', 0, 100, 1, 'Test-only descriptor', 1);
update public.assessments
set grading_scale_id = '40000000-0000-0000-0000-000000000003'
where id in (
  '40000000-0000-0000-0000-000000000001',
  '40000000-0000-0000-0000-000000000002',
  '40000000-0000-0000-0000-000000000005'
);
insert into public.examination_marks (assessment_id, student_id, score, recorded_by)
values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 80, '10000000-0000-0000-0000-000000000002'),
  ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 75, '10000000-0000-0000-0000-000000000001'),
  ('40000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000001', 65, '10000000-0000-0000-0000-000000000002');
select set_config('app.apply_mark_amendment', 'on', true);
update public.examination_marks
set workflow_status = 'published', published_at = now()
where assessment_id in (
  '40000000-0000-0000-0000-000000000001',
  '40000000-0000-0000-0000-000000000002'
);
update public.assessments
set workflow_status = 'published'
where id in (
  '40000000-0000-0000-0000-000000000001',
  '40000000-0000-0000-0000-000000000002'
);
select set_config('app.apply_mark_amendment', 'off', true);
insert into public.fee_structures (id, academic_year_id, term_id, class_id, item, amount_kes)
values
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', 'RLS Tuition One', 100),
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000004', 'RLS Tuition Two', 200);
insert into public.fee_accounts (id, student_id, fee_structure_id, amount_due_kes)
values
  ('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 100),
  ('60000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000002', 200);
insert into public.departments (id, name, code, hod_profile_id)
values
  ('70000000-0000-0000-0000-000000000001', 'RLS HOD Department', 'RLS-HOD', '10000000-0000-0000-0000-000000000007'),
  ('70000000-0000-0000-0000-000000000002', 'RLS Other Department', 'RLS-OTHER', null);
insert into public.curriculum_learning_areas (id, code, name, grade_level, department_id)
values
  ('71000000-0000-0000-0000-000000000001', 'RLS-HOD-AREA', 'RLS HOD Area', 'Grade 7', '70000000-0000-0000-0000-000000000001'),
  ('71000000-0000-0000-0000-000000000002', 'RLS-OTHER-AREA', 'RLS Other Area', 'Grade 7', '70000000-0000-0000-0000-000000000002');
insert into public.curriculum_strands (id, learning_area_id, name)
values
  ('72000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000001', 'RLS HOD Strand'),
  ('72000000-0000-0000-0000-000000000002', '71000000-0000-0000-0000-000000000002', 'RLS Other Strand');
insert into public.assignment_records (id, class_id, subject_id, created_by, title, published_at)
values ('80000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000002', 'RLS published assignment', now());
insert into public.lesson_plans (id, teacher_profile_id, class_id, subject_id, title)
values ('81000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000005', 'RLS lesson plan');

set local role authenticated;

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.is((select count(*) from public.students), 1::bigint, 'teacher sees only the assigned class roster');
select extensions.is((select count(*) from public.examination_marks), 1::bigint, 'teacher sees marks only for assigned subjects');
select extensions.is((select count(*) from public.fee_accounts), 0::bigint, 'teacher cannot read student fee accounts');
select extensions.throws_ok(
  $$insert into public.lesson_plans (teacher_profile_id, class_id, subject_id, title)
    values ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000006', 'Unassigned lesson plan')$$,
  '42501',
  null,
  'teacher cannot create a lesson plan outside their assigned subjects'
);
select extensions.lives_ok(
  $$select public.submit_lesson_plan('81000000-0000-0000-0000-000000000001')$$,
  'teacher can submit their own lesson plan'
);
select extensions.is(
  (select status from public.lesson_plans where id = '81000000-0000-0000-0000-000000000001'),
  'submitted',
  'lesson plan submission uses the controlled status transition'
);
select extensions.throws_ok(
  $$update public.lesson_plans set status = 'approved' where id = '81000000-0000-0000-0000-000000000001'$$,
  '42501',
  null,
  'teacher cannot approve a lesson plan directly'
);
select extensions.throws_ok(
  $$select public.review_lesson_plan('81000000-0000-0000-0000-000000000001', 'approved')$$,
  '42501',
  'Only an authorized academic reviewer may review lesson plans.',
  'teacher cannot approve their own lesson plan through the review function'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select extensions.is((select count(*) from public.students), 1::bigint, 'parent sees only linked learners');
select extensions.is((select count(*) from public.examination_marks), 2::bigint, 'parent sees linked learner results');
select extensions.is((select count(*) from public.fee_accounts), 1::bigint, 'parent sees linked learner fee accounts');
select extensions.throws_ok(
  $$update public.profiles set role = 'admin' where id = '10000000-0000-0000-0000-000000000003'$$,
  '42501',
  null,
  'parent cannot change their own role'
);
select extensions.throws_ok(
  $$update public.profiles set is_active = false where id = '10000000-0000-0000-0000-000000000003'$$,
  '42501',
  null,
  'users cannot suspend their own account directly'
);
select extensions.throws_ok(
  $$select public.set_school_profile_active('10000000-0000-0000-0000-000000000002', false)$$,
  '42501',
  'Only a system super administrator may manage school account status.',
  'non-administrators cannot suspend school accounts'
);
select extensions.ok(
  to_regprocedure('public.assign_school_profile_role(uuid,text)') is null,
  'direct role assignment is retired; use server-side account provisioning'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select extensions.is((select count(*) from public.students), 1::bigint, 'another parent sees only their own linked learner');
select extensions.is((select count(*) from public.fee_accounts), 1::bigint, 'another parent cannot see the first family fee account');

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000006', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000006","role":"authenticated"}', true);
select extensions.is((select count(*) from public.students), 1::bigint, 'student sees only their own learner record');
select extensions.is((select count(*) from public.fee_accounts), 1::bigint, 'student sees only their own fee account');

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000005","role":"authenticated"}', true);
select extensions.lives_ok(
  $$insert into public.assignment_submissions (assignment_id, student_profile_id, submission_text, status)
    values ('80000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000005', 'RLS submission answer', 'submitted')$$,
  'student can submit work to a published assignment in their class'
);
select extensions.throws_ok(
  $$update public.assignment_submissions set status = 'accepted' where assignment_id = '80000000-0000-0000-0000-000000000001'$$,
  '42501',
  null,
  'student cannot self-grade or modify a submission'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.grade_assignment_submission(
    (select id from public.assignment_submissions where assignment_id = '80000000-0000-0000-0000-000000000001'),
    'accepted',
    'RLS grading result'
  )$$,
  'assigned teacher can grade a student submission through the guarded RPC'
);
select extensions.is(
  (select status from public.assignment_submissions where assignment_id = '80000000-0000-0000-0000-000000000001'),
  'accepted',
  'grading RPC records the assigned teacher decision'
);
select extensions.ok(
  not has_function_privilege('authenticated', 'public.submit_full_admission_application(jsonb,jsonb)', 'EXECUTE'),
  'authenticated users cannot bypass the protected public admissions submission endpoint'
);
select extensions.is(
  (select count(*) from public.lookup_admission_application('invalid-token')),
  0::bigint,
  'invalid application tracking tokens reveal no application'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.throws_ok(
  $$select public.record_fee_payment('60000000-0000-0000-0000-000000000001', 101, 'cash', 'RLS-OVERPAY')$$,
  'P0001',
  'Payment exceeds the outstanding fee balance.',
  'administrator payment RPC rejects overpayments'
);
select extensions.ok(
  public.record_fee_payment('60000000-0000-0000-0000-000000000001', 50, 'cash', 'RLS-TEST')
    ~ '^RCPT-[0-9]{8}-[0-9A-F]{8}$',
  'administrator can record an in-balance fee payment and receive a receipt'
);
select extensions.is(
  (select count(*) from public.fee_payments where fee_account_id = '60000000-0000-0000-0000-000000000001'),
  1::bigint,
  'successful fee payment is persisted once'
);
select extensions.is(
  (select count(*) from public.audit_logs where entity = 'fee_payments' and details ->> 'fee_account_id' = '60000000-0000-0000-0000-000000000001'),
  1::bigint,
  'successful fee payment creates an audit record'
);
select extensions.lives_ok(
  $$select public.review_lesson_plan('81000000-0000-0000-0000-000000000001', 'approved')$$,
  'principal academic reviewer can approve a submitted lesson plan'
);
select extensions.is(
  (select status from public.lesson_plans where id = '81000000-0000-0000-0000-000000000001'),
  'approved',
  'review function records the authorized approval'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000007', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000007","role":"authenticated"}', true);
select extensions.is(
  (select count(*) from public.curriculum_learning_areas),
  1::bigint,
  'HOD sees only curriculum assigned to their department'
);
select extensions.throws_ok(
  $$insert into public.curriculum_learning_areas (code, name, grade_level, department_id)
    values ('RLS-HOD-FORBIDDEN', 'Forbidden area', 'Grade 7', '70000000-0000-0000-0000-000000000002')$$,
  '42501',
  null,
  'HOD cannot insert curriculum for another department'
);
select extensions.lives_ok(
  $$insert into public.curriculum_strands (learning_area_id, name)
    values ('71000000-0000-0000-0000-000000000001', 'RLS HOD Created Strand')$$,
  'HOD can manage strands within their own department'
);
select extensions.throws_ok(
  $$insert into public.curriculum_strands (learning_area_id, name)
    values ('71000000-0000-0000-0000-000000000002', 'RLS Forbidden Strand')$$,
  '42501',
  null,
  'HOD cannot manage strands in another department'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000008', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000008","role":"authenticated"}', true);
select extensions.ok(
  public.record_fee_payment('60000000-0000-0000-0000-000000000001', 25, 'cash', 'RLS-FINANCE')
    ~ '^RCPT-[0-9]{8}-[0-9A-F]{8}$',
  'finance administrator can record a fee payment through the guarded RPC'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.set_school_profile_active('10000000-0000-0000-0000-000000000002', false)$$,
  'principal administrator can suspend a non-administrator account'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.is(
  public.current_app_role(),
  null::text,
  'suspended profiles no longer receive a database role'
);
select extensions.throws_ok(
  $$select public.set_student_academic_pathway(
    '30000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000005',
    null,
    '{}'::uuid[],
    'Role guard test'
  )$$,
  '42501',
  'Only authorized academic administrators may change student pathways.',
  'a profile without an active role cannot change student pathways'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.set_school_profile_active('10000000-0000-0000-0000-000000000002', true)$$,
  'principal administrator can restore the teacher for workflow verification'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.throws_ok(
  $$select public.transition_academic_assessment_marks('40000000-0000-0000-0000-000000000001', 'published', false, null)$$,
  '42501',
  null,
  'teacher cannot publish assessment results'
);
select extensions.throws_ok(
  $$insert into public.assessment_result_publication_history
    (assessment_id, action, actor_profile_id, total_students, published_marks, incomplete_students)
    values ('40000000-0000-0000-0000-000000000001', 'published', '10000000-0000-0000-0000-000000000002', 2, 1, 1)$$,
  '42501',
  null,
  'teacher cannot forge publication history'
);
select extensions.throws_ok(
  $$insert into public.examination_marks
    (assessment_id, student_id, score, recorded_by, workflow_status)
    values ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 80, '10000000-0000-0000-0000-000000000002', 'published')$$,
  '42501',
  'Publish assessment results through the audited publication workflow.',
  'direct mark inserts cannot bypass audited publication'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000009', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","role":"authenticated"}', true);
select extensions.throws_ok(
  $$select public.remove_unpublished_academic_mark(
    (select id from public.examination_marks where assessment_id = '40000000-0000-0000-0000-000000000001'),
    'Published result removal attempt'
  )$$,
  '42501',
  'Published results cannot be removed; use the approved amendment workflow.',
  'published marks cannot be deleted'
);
select extensions.lives_ok(
  $$select public.transition_academic_assessment_marks('40000000-0000-0000-0000-000000000001', 'unpublished', false, 'RLS test correction reason')$$,
  'academics administrator can unpublish results with a reason'
);
select extensions.is(
  (select count(*) from public.assessment_result_publication_history where assessment_id = '40000000-0000-0000-0000-000000000001' and action = 'unpublished'),
  1::bigint,
  'unpublishing creates a durable history record'
);
select extensions.is(
  (select count(*) from public.examination_marks where assessment_id = '40000000-0000-0000-0000-000000000001'),
  1::bigint,
  'unpublishing preserves the entered mark'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000005","role":"authenticated"}', true);
select extensions.is(
  (select count(*) from public.examination_marks where assessment_id = '40000000-0000-0000-0000-000000000001'),
  0::bigint,
  'student cannot read results while the assessment is unpublished'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.transition_academic_assessment_marks('40000000-0000-0000-0000-000000000001', 'submitted', false, null)$$,
  'teacher can resubmit returned marks for review'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000009', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.transition_academic_assessment_marks('40000000-0000-0000-0000-000000000001', 'under_review', false, null)$$,
  'academics administrator can move resubmitted marks under review'
);
select extensions.lives_ok(
  $$select public.transition_academic_assessment_marks('40000000-0000-0000-0000-000000000001', 'approved', false, null)$$,
  'academics administrator can approve reviewed marks'
);
select extensions.throws_ok(
  $$update public.examination_marks
    set workflow_status = 'published'
    where assessment_id = '40000000-0000-0000-0000-000000000001'$$,
  '42501',
  'Publish assessment results through the audited publication workflow.',
  'direct mark updates cannot bypass publication history'
);
select extensions.throws_ok(
  $$select public.transition_academic_assessment_marks('40000000-0000-0000-0000-000000000001', 'published', false, null)$$,
  '23514',
  null,
  'publishing incomplete results requires an explicit override'
);
select extensions.lives_ok(
  $$select public.transition_academic_assessment_marks('40000000-0000-0000-0000-000000000001', 'published', true, 'RLS test incomplete override')$$,
  'academics administrator can republish incomplete results with a recorded reason'
);
select extensions.is(
  (select count(*) from public.assessment_result_publication_history where assessment_id = '40000000-0000-0000-0000-000000000001' and action = 'published'),
  2::bigint,
  'republishing appends history instead of replacing prior publication records'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000005","role":"authenticated"}', true);
select extensions.is(
  (select count(*) from public.examination_marks where assessment_id = '40000000-0000-0000-0000-000000000001'),
  1::bigint,
  'student can read their own result after authorized republication'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000009', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","role":"authenticated"}', true);
select extensions.is(
  (select count(*) from public.students),
  2::bigint,
  'academics administrator can read student records through the academic policy'
);
select extensions.throws_ok(
  $$select public.review_academic_configuration_request(
    '30000000-0000-0000-0000-000000000001',
    'approved',
    'Unauthorized request review'
  )$$,
  '42501',
  'Only Super Admin may approve or reject academic configuration requests.',
  'academics administrator cannot approve central subject offerings'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000005","role":"authenticated"}', true);
select extensions.throws_ok(
  $$select public.change_student_subject_selection(
    '30000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000005',
    'remove',
    'Unauthorized subject change'
  )$$,
  '42501',
  'Only authorized academic administrators may change student subjects.',
  'students cannot change their own subject selections'
);
select extensions.throws_ok(
  $$select public.prepare_manual_student_registration_with_number(
    '90000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000003',
    'Unauthorized',
    null,
    'Registration',
    'female',
    '2010-01-01',
    'Kenyan',
    null,
    null,
    'day_scholar',
    'Test Guardian',
    'Parent',
    '0712345678',
    null,
    null,
    'Test Address',
    null,
    'RLS/UNAUTHORIZED'
  )$$,
  '42501',
  'Only authorized academic or admissions staff may register students.',
  'students cannot call the supplied admission-number registration workflow'
);
select extensions.throws_ok(
  $$select public.remove_unpublished_academic_mark(
    '00000000-0000-0000-0000-000000000005',
    'Unauthorized removal test'
  )$$,
  '42501',
  'Only authorized academic administrators may remove unpublished marks.',
  'students cannot remove marks'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000009', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.remove_unpublished_academic_mark(
    (select id from public.examination_marks where assessment_id = '40000000-0000-0000-0000-000000000005'),
    'Duplicate marks entry'
  )$$,
  'academics administrator can remove a draft mark with a reason'
);
select extensions.is(
  (select count(*) from public.examination_marks where assessment_id = '40000000-0000-0000-0000-000000000005'),
  0::bigint,
  'removed draft mark no longer appears in the marksheet'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000005","role":"authenticated"}', true);
select extensions.throws_ok(
  $$select public.set_student_academic_status(
    '30000000-0000-0000-0000-000000000001',
    'inactive',
    'Unauthorized status change'
  )$$,
  '42501',
  'Only authorized academic administrators may change student status.',
  'students cannot deactivate their own records'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000009', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.set_student_academic_status(
    '30000000-0000-0000-0000-000000000001',
    'inactive',
    'Student withdrawal'
  )$$,
  'academics administrator can deactivate a student through the guarded workflow'
);
select extensions.is(
  (select status from public.students where id = '30000000-0000-0000-0000-000000000001'),
  'inactive',
  'deactivation preserves the student record and changes its status'
);
reset role;
select extensions.is(
  (select count(*) from public.audit_logs
   where action = 'academic_mark_removed'
     and entity_id = '40000000-0000-0000-0000-000000000005'
     and details ->> 'reason' = 'Duplicate marks entry'),
  1::bigint,
  'draft mark removal retains an audit reason and mark identity'
);
select extensions.is(
  (select count(*) from public.audit_logs
   where action = 'student_academic_status_changed'
     and entity_id = '30000000-0000-0000-0000-000000000001'
     and details ->> 'reason' = 'Student withdrawal'),
  1::bigint,
  'student deactivation is retained in the audit history'
);
insert into public.assessment_mark_amendments (
  id, examination_mark_id, original_score, proposed_score, proposed_action,
  reason, status, requested_by
)
select
  '88000000-0000-0000-0000-000000000001',
  mark.id,
  mark.score,
  mark.score,
  'void',
  'Incorrect learner result',
  'pending',
  '10000000-0000-0000-0000-000000000002'
from public.examination_marks mark
where mark.assessment_id = '40000000-0000-0000-0000-000000000001';
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000005","role":"authenticated"}', true);
set local role authenticated;
select extensions.throws_ok(
  $$select public.void_published_academic_mark('88000000-0000-0000-0000-000000000001')$$,
  '42501',
  'Only authorized academic administrators may approve mark voiding.',
  'students cannot void published marks'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000009', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.void_published_academic_mark('88000000-0000-0000-0000-000000000001')$$,
  'academics administrator can approve a pending mark-void request'
);
select extensions.is(
  (select workflow_status from public.examination_marks where assessment_id = '40000000-0000-0000-0000-000000000001'),
  'voided',
  'approved void removes the result from published status without deleting the mark record'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000005","role":"authenticated"}', true);
select extensions.is(
  (select count(*) from public.examination_marks where assessment_id = '40000000-0000-0000-0000-000000000001'),
  0::bigint,
  'students cannot view a voided published result'
);
reset role;
select extensions.is(
  (select count(*) from public.audit_logs
   where action = 'academic_mark_voided'
     and entity_id = (select id from public.examination_marks where assessment_id = '40000000-0000-0000-0000-000000000001')
     and details ->> 'reason' = 'Incorrect learner result'),
  1::bigint,
  'approved mark void is preserved in the audit history'
);
set local role authenticated;
select extensions.ok(
  to_regprocedure('public.set_principal_super_admin_role(uuid,boolean)') is not null,
  'principal Super Admin delegation function exists'
);
select extensions.ok(
  has_function_privilege('authenticated', 'public.set_principal_super_admin_role(uuid,boolean)', 'EXECUTE'),
  'authenticated accounts can reach the guarded role delegation function'
);
select extensions.ok(
  not has_function_privilege('anon', 'public.set_principal_super_admin_role(uuid,boolean)', 'EXECUTE'),
  'anonymous visitors cannot call the role delegation function'
);
select extensions.ok(
  exists (
    select 1
    from pg_policy as policy
    where policy.polrelid = 'public.announcements'::regclass
      and policy.polname = 'announcements_system_super_admin_manage'
  ),
  'System Super Admin announcement management is protected by RLS'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.throws_ok(
  $$select public.set_principal_super_admin_role('10000000-0000-0000-0000-000000000001', true)$$,
  '42501',
  'Only an active System Super Admin may change this role.',
  'a Principal cannot grant themselves System Super Admin access'
);

select * from extensions.finish();
rollback;
