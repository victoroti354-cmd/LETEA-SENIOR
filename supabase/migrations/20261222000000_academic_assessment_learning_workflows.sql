begin;

alter table public.classes
  add column if not exists grade_level text;

alter table public.students
  add column if not exists knec_assessment_number text;

create unique index if not exists students_knec_assessment_number_uidx
  on public.students (knec_assessment_number)
  where knec_assessment_number is not null;

create index if not exists classes_grade_year_idx
  on public.classes (grade_level, academic_year_id);

create table if not exists public.academic_pathways (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null unique,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.academic_tracks (
  id uuid primary key default gen_random_uuid(),
  pathway_id uuid not null references public.academic_pathways(id) on delete cascade,
  code text not null,
  name text not null,
  grade_level text not null,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (pathway_id, grade_level, code)
);

create table if not exists public.curriculum_subject_assignments (
  id uuid primary key default gen_random_uuid(),
  grade_level text not null,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  pathway_id uuid references public.academic_pathways(id) on delete set null,
  track_id uuid references public.academic_tracks(id) on delete set null,
  learning_area_id uuid references public.curriculum_learning_areas(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (grade_level, subject_id, pathway_id, track_id)
);

create index if not exists curriculum_subject_grade_idx
  on public.curriculum_subject_assignments (grade_level, pathway_id, track_id);
create unique index if not exists curriculum_subject_assignment_scope_uidx
  on public.curriculum_subject_assignments (
    grade_level,
    subject_id,
    coalesce(pathway_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(track_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

insert into public.teaching_assignments (staff_profile_id, class_id, subject_id)
select class_subject.teacher_profile_id, class_subject.class_id, class_subject.subject_id
from public.class_subjects as class_subject
where class_subject.teacher_profile_id is not null
on conflict (staff_profile_id, class_id, subject_id) do nothing;

create table if not exists public.academic_assessment_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null unique,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.academic_pathways (code, name)
values
  ('stem', 'STEM'),
  ('social_sciences', 'Social Sciences'),
  ('arts_sports_science', 'Arts and Sports Science')
on conflict (code) do update set name = excluded.name;

insert into public.academic_assessment_types (code, name)
values
  ('written', 'Written assessment'),
  ('project', 'Project'),
  ('practical', 'Practical assessment'),
  ('continuous', 'Continuous assessment'),
  ('school_based', 'School-Based Assessment'),
  ('competency', 'Competency assessment'),
  ('other', 'Other school-configured assessment')
on conflict (code) do update set name = excluded.name;

alter table public.assessments
  add column if not exists assessment_type_id uuid references public.academic_assessment_types(id) on delete set null,
  add column if not exists deadline_at timestamptz,
  add column if not exists instructions text,
  add column if not exists assigned_teacher_profile_id uuid references public.profiles(id) on delete set null,
  add column if not exists workflow_status text not null default 'open',
  add column if not exists rubric_id uuid references public.assessment_rubrics(id) on delete set null;

alter table public.assessments
  add constraint assessments_workflow_status_check
  check (workflow_status in ('draft','open','closed','published'));

create index if not exists assessments_class_term_idx
  on public.assessments (class_id, term_id, assessed_on desc);
create index if not exists assessments_teacher_status_idx
  on public.assessments (assigned_teacher_profile_id, workflow_status);

alter table public.examination_marks
  add column if not exists workflow_status text not null default 'draft',
  add column if not exists teacher_remarks text,
  add column if not exists competency_level text,
  add column if not exists submitted_at timestamptz,
  add column if not exists approved_by uuid references public.profiles(id) on delete set null,
  add column if not exists approved_at timestamptz,
  add column if not exists published_at timestamptz;

alter table public.examination_marks
  add constraint examination_marks_workflow_status_check
  check (workflow_status in ('draft','submitted','under_review','returned','approved','published'));

create index if not exists examination_marks_workflow_idx
  on public.examination_marks (assessment_id, workflow_status);

create table if not exists public.assessment_mark_amendments (
  id uuid primary key default gen_random_uuid(),
  examination_mark_id uuid not null references public.examination_marks(id) on delete restrict,
  original_score numeric(7,2) not null,
  proposed_score numeric(7,2) not null check (proposed_score >= 0),
  reason text not null check (length(btrim(reason)) between 5 and 2000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_by uuid not null references public.profiles(id) on delete restrict,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.national_assessment_frameworks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  version text not null,
  contributions jsonb not null default '{}'::jsonb,
  effective_from date,
  effective_to date,
  status text not null default 'draft' check (status in ('draft','active','retired')),
  source_note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (effective_to is null or effective_from is null or effective_to >= effective_from)
);

insert into public.national_assessment_frameworks
  (name, version, contributions, status, source_note)
select
  'Senior School national assessment contributions',
  'Draft pending official effective dates',
  '{"grade_10_sba":15,"grade_11_sba":15,"grade_12_summative":70}'::jsonb,
  'draft',
  'Contribution values supplied in the school implementation brief; confirm effective dates and current KNEC circular before activation.'
where not exists (
  select 1 from public.national_assessment_frameworks
  where version = 'Draft pending official effective dates'
);

alter table public.learning_materials
  add column if not exists description text,
  add column if not exists topic text,
  add column if not exists resource_type text not null default 'learning_resource',
  add column if not exists visibility_scope text not null default 'class',
  add column if not exists selected_student_ids uuid[] not null default '{}',
  add column if not exists target_grade_level text,
  add column if not exists target_stream text,
  add column if not exists available_at timestamptz,
  add column if not exists expires_at timestamptz,
  add column if not exists learning_area_id uuid references public.curriculum_learning_areas(id) on delete set null;

alter table public.learning_materials
  add constraint learning_materials_visibility_scope_check
  check (
    visibility_scope in ('class','grade','stream','selected')
    and (visibility_scope not in ('grade','stream') or target_grade_level is not null)
    and (visibility_scope <> 'stream' or target_stream is not null)
  );

alter table public.learning_materials
  drop constraint if exists learning_materials_mime_type_check;

alter table public.learning_materials
  add constraint learning_materials_mime_type_check
  check (mime_type in (
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/jpeg',
    'image/png'
  ));

create index if not exists learning_materials_class_subject_published_idx
  on public.learning_materials (class_id, subject_id, published_at desc);

alter table public.assignment_records
  add column if not exists issued_at timestamptz,
  add column if not exists max_score numeric(7,2) check (max_score is null or max_score > 0),
  add column if not exists attachment_path text;

alter table public.assignment_submissions
  add column if not exists score numeric(7,2),
  add column if not exists teacher_remarks text,
  add column if not exists returned_at timestamptz;

alter table public.assignment_submissions
  add constraint assignment_submissions_score_nonnegative
  check (score is null or score >= 0);

drop policy if exists assignment_records_authorized_read on public.assignment_records;
create policy assignment_records_authorized_read on public.assignment_records
for select to authenticated using (
  public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin')
  or (
    public.current_app_role() = 'teacher'
    and public.can_teach_subject(class_id, subject_id)
  )
  or (
    published_at is not null
    and exists (
      select 1
      from public.students as student
      where student.class_id = assignment_records.class_id
        and public.can_access_student(student.id)
    )
  )
);

drop policy if exists assignment_records_teacher_manage on public.assignment_records;
create policy assignment_records_teacher_manage on public.assignment_records
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.current_app_role() = 'teacher'
  and public.can_teach_subject(class_id, subject_id)
);
drop policy if exists assignment_records_teacher_publish on public.assignment_records;
create policy assignment_records_teacher_publish on public.assignment_records
for update to authenticated
using (
  created_by = (select auth.uid())
  and public.current_app_role() = 'teacher'
  and public.can_teach_subject(class_id, subject_id)
  and published_at is null
)
with check (
  created_by = (select auth.uid())
  and public.current_app_role() = 'teacher'
  and public.can_teach_subject(class_id, subject_id)
  and published_at is not null
);

revoke insert, update, delete on public.assignment_records from authenticated;
grant insert (class_id, subject_id, created_by, title, instructions, due_at, issued_at, max_score, attachment_path, published_at)
  on public.assignment_records to authenticated;
grant update (published_at) on public.assignment_records to authenticated;

drop policy if exists assignment_records_principal_manage on public.assignment_records;
drop policy if exists assignment_submissions_principal_manage on public.assignment_submissions;
drop policy if exists assignment_submissions_academic_read on public.assignment_submissions;
create policy assignment_submissions_academic_read on public.assignment_submissions
for select to authenticated using (
  public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin')
  or (
    public.current_app_role() = 'student'
    and student_profile_id = (select auth.uid())
  )
  or (
    public.current_app_role() = 'parent'
    and exists (
      select 1
      from public.students as student
      join public.assignment_records as assignment on assignment.class_id = student.class_id
      where student.profile_id = assignment_submissions.student_profile_id
        and assignment.id = assignment_submissions.assignment_id
        and assignment.published_at is not null
        and public.can_access_student(student.id)
    )
  )
  or (
    public.current_app_role() = 'teacher'
    and exists (
      select 1
      from public.assignment_records as assignment
      where assignment.id = assignment_submissions.assignment_id
        and public.can_teach_subject(assignment.class_id, assignment.subject_id)
    )
  )
);

drop policy if exists assignment_submissions_student_insert on public.assignment_submissions;
create policy assignment_submissions_student_insert on public.assignment_submissions
for insert to authenticated with check (
  student_profile_id = (select auth.uid())
  and public.current_app_role() = 'student'
  and status = 'submitted'
  and feedback is null
  and graded_by is null
  and (
    storage_path is null
    or storage_path like (select auth.uid())::text || '/submissions/%'
  )
  and exists (
    select 1
    from public.assignment_records as assignment
    join public.students as student on student.class_id = assignment.class_id
    where assignment.id = assignment_submissions.assignment_id
      and student.profile_id = (select auth.uid())
      and assignment.published_at is not null
  )
);
revoke insert, update, delete on public.assignment_submissions from authenticated;
grant insert (assignment_id, student_profile_id, submission_text, storage_path, status)
  on public.assignment_submissions to authenticated;

alter table public.academic_pathways enable row level security;
alter table public.academic_tracks enable row level security;
alter table public.curriculum_subject_assignments enable row level security;
alter table public.academic_assessment_types enable row level security;
alter table public.assessment_mark_amendments enable row level security;
alter table public.national_assessment_frameworks enable row level security;

grant select on public.academic_pathways, public.academic_tracks,
  public.curriculum_subject_assignments, public.academic_assessment_types,
  public.national_assessment_frameworks to authenticated;
grant insert, update, delete on public.academic_pathways, public.academic_tracks,
  public.curriculum_subject_assignments, public.academic_assessment_types,
  public.national_assessment_frameworks to authenticated;
grant select, insert on public.assessment_mark_amendments to authenticated;

drop policy if exists academic_pathways_read on public.academic_pathways;
create policy academic_pathways_read on public.academic_pathways
for select to authenticated using (true);
drop policy if exists academic_pathways_manage on public.academic_pathways;
create policy academic_pathways_manage on public.academic_pathways
for all to authenticated
using (public.current_app_role() in ('academics_admin','admin'))
with check (public.current_app_role() in ('academics_admin','admin'));

drop policy if exists academic_tracks_read on public.academic_tracks;
create policy academic_tracks_read on public.academic_tracks
for select to authenticated using (true);
drop policy if exists academic_tracks_manage on public.academic_tracks;
create policy academic_tracks_manage on public.academic_tracks
for all to authenticated
using (public.current_app_role() in ('academics_admin','admin'))
with check (public.current_app_role() in ('academics_admin','admin'));

drop policy if exists curriculum_subject_assignments_read on public.curriculum_subject_assignments;
create policy curriculum_subject_assignments_read on public.curriculum_subject_assignments
for select to authenticated using (true);
drop policy if exists curriculum_subject_assignments_manage on public.curriculum_subject_assignments;
create policy curriculum_subject_assignments_manage on public.curriculum_subject_assignments
for all to authenticated
using (public.current_app_role() in ('academics_admin','admin'))
with check (
  public.current_app_role() in ('academics_admin','admin')
  and created_by = (select auth.uid())
);

drop policy if exists academic_assessment_types_read on public.academic_assessment_types;
create policy academic_assessment_types_read on public.academic_assessment_types
for select to authenticated using (true);
drop policy if exists academic_assessment_types_manage on public.academic_assessment_types;
create policy academic_assessment_types_manage on public.academic_assessment_types
for all to authenticated
using (public.current_app_role() in ('academics_admin','admin'))
with check (public.current_app_role() in ('academics_admin','admin'));

drop policy if exists national_assessment_frameworks_read on public.national_assessment_frameworks;
create policy national_assessment_frameworks_read on public.national_assessment_frameworks
for select to authenticated
using (
  public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin')
);
drop policy if exists national_assessment_frameworks_manage on public.national_assessment_frameworks;
create policy national_assessment_frameworks_manage on public.national_assessment_frameworks
for all to authenticated
using (public.current_app_role() in ('academics_admin','admin'))
with check (public.current_app_role() in ('academics_admin','admin'));

drop policy if exists assessment_mark_amendments_academic_read on public.assessment_mark_amendments;
create policy assessment_mark_amendments_academic_read on public.assessment_mark_amendments
for select to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin'));
drop policy if exists assessment_mark_amendments_request on public.assessment_mark_amendments;
create policy assessment_mark_amendments_request on public.assessment_mark_amendments
for insert to authenticated
with check (
  requested_by = (select auth.uid())
  and status = 'pending'
  and exists (
    select 1
    from public.examination_marks as mark
    join public.assessments as assessment on assessment.id = mark.assessment_id
    where mark.id = examination_mark_id
      and mark.workflow_status = 'published'
      and (
        public.current_app_role() in ('academics_admin','admin')
        or (
          public.current_app_role() = 'teacher'
          and public.can_teach_subject(assessment.class_id, assessment.subject_id)
        )
      )
  )
);

drop policy if exists assessments_teacher_manage on public.assessments;
drop policy if exists assessments_academics_manage on public.assessments;
create policy assessments_academics_manage on public.assessments
for all to authenticated
using (public.current_app_role() in ('academics_admin','admin'))
with check (public.current_app_role() in ('academics_admin','admin'));
drop policy if exists assessments_super_admin_read on public.assessments;
create policy assessments_super_admin_read on public.assessments
for select to authenticated
using (public.current_app_role() = 'system_super_admin');
drop policy if exists assessments_teacher_student_read on public.assessments;
create policy assessments_teacher_student_read on public.assessments
for select to authenticated
using (
  (
    public.current_app_role() = 'teacher'
    and public.can_teach_subject(class_id, subject_id)
  )
  or (
    public.current_app_role() in ('student','parent')
    and exists (
      select 1
      from public.students as student
      where student.class_id = assessments.class_id
        and public.can_access_student(student.id)
    )
  )
);

drop policy if exists academic_years_academics_manage on public.academic_years;
create policy academic_years_academics_manage on public.academic_years
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','admin'));
drop policy if exists terms_academics_manage on public.terms;
create policy terms_academics_manage on public.terms
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','admin'));
drop policy if exists classes_academics_manage on public.classes;
create policy classes_academics_manage on public.classes
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','admin'));
drop policy if exists subjects_academics_manage on public.subjects;
create policy subjects_academics_manage on public.subjects
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','admin'));
drop policy if exists class_subjects_academics_manage on public.class_subjects;
create policy class_subjects_academics_manage on public.class_subjects
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','admin'));
drop policy if exists teaching_assignments_academics_manage on public.teaching_assignments;
create policy teaching_assignments_academics_manage on public.teaching_assignments
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','admin'));
drop policy if exists timetable_academics_manage on public.timetable;
create policy timetable_academics_manage on public.timetable
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','admin'));

do $$
declare
  academic_table text;
begin
  foreach academic_table in array array[
    'academic_years',
    'terms',
    'classes',
    'subjects',
    'class_subjects',
    'teaching_assignments',
    'timetable',
    'curriculum_learning_areas',
    'curriculum_strands',
    'curriculum_sub_strands',
    'curriculum_learning_outcomes',
    'assessment_evidence',
    'assessment_rubrics',
    'rubric_criteria',
    'learner_progress',
    'lesson_plans',
    'curriculum_coverage'
  ]
  loop
    execute format('drop policy if exists system_super_admin_academic_read on public.%I', academic_table);
    execute format(
      'create policy system_super_admin_academic_read on public.%I for select to authenticated using (public.current_app_role() = %L)',
      academic_table,
      'system_super_admin'
    );
  end loop;
end;
$$;

create or replace function public.review_lesson_plan(
  target_lesson_plan_id uuid,
  review_status text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  reviewer_role text := public.current_app_role();
begin
  if reviewer_role is null or reviewer_role not in ('academics_admin','principal_admin','admin') then
    raise exception using errcode = '42501', message = 'Only an authorized academic reviewer may review lesson plans.';
  end if;
  if review_status is null or review_status not in ('approved','revision_required') then
    raise exception using errcode = '22023', message = 'The review status is invalid.';
  end if;

  update public.lesson_plans as plan
  set status = review_status,
      reviewed_by = (select auth.uid()),
      reviewed_at = pg_catalog.now()
  where plan.id = target_lesson_plan_id
    and plan.status = 'submitted';
  if not found then
    raise exception using errcode = 'P0002', message = 'A submitted lesson plan was not found.';
  end if;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'academic_lesson_plan_reviewed',
    'lesson_plans',
    target_lesson_plan_id,
    jsonb_build_object('review_status', review_status)
  );
end;
$$;
revoke all on function public.review_lesson_plan(uuid, text) from public, anon;
grant execute on function public.review_lesson_plan(uuid, text) to authenticated;

drop policy if exists curriculum_learning_areas_hod_manage on public.curriculum_learning_areas;
create policy curriculum_learning_areas_hod_manage on public.curriculum_learning_areas
for all to authenticated
using (public.current_app_role() in ('hod','academics_admin','principal_admin','admin'))
with check (public.current_app_role() in ('hod','academics_admin','principal_admin','admin'));
drop policy if exists curriculum_strands_hod_manage on public.curriculum_strands;
create policy curriculum_strands_hod_manage on public.curriculum_strands
for all to authenticated
using (public.current_app_role() in ('hod','academics_admin','principal_admin','admin'))
with check (public.current_app_role() in ('hod','academics_admin','principal_admin','admin'));
drop policy if exists curriculum_sub_strands_hod_manage on public.curriculum_sub_strands;
create policy curriculum_sub_strands_hod_manage on public.curriculum_sub_strands
for all to authenticated
using (public.current_app_role() in ('hod','academics_admin','principal_admin','admin'))
with check (public.current_app_role() in ('hod','academics_admin','principal_admin','admin'));
drop policy if exists curriculum_learning_outcomes_hod_manage on public.curriculum_learning_outcomes;
create policy curriculum_learning_outcomes_hod_manage on public.curriculum_learning_outcomes
for all to authenticated
using (public.current_app_role() in ('hod','academics_admin','principal_admin','admin'))
with check (public.current_app_role() in ('hod','academics_admin','principal_admin','admin'));

drop policy if exists marks_read_authorized on public.examination_marks;
create policy marks_read_authorized on public.examination_marks
for select to authenticated
using (
  public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin')
  or exists (
    select 1
    from public.assessments as assessment
    where assessment.id = examination_marks.assessment_id
      and public.current_app_role() = 'teacher'
      and public.can_teach_subject(assessment.class_id, assessment.subject_id)
  )
  or (
    workflow_status = 'published'
    and public.current_app_role() in ('student','parent')
    and public.can_access_student(student_id)
  )
);

drop policy if exists marks_teacher_manage on public.examination_marks;
drop policy if exists marks_teacher_insert_draft on public.examination_marks;
create policy marks_teacher_insert_draft on public.examination_marks
for insert to authenticated
with check (
  workflow_status = 'draft'
  and recorded_by = (select auth.uid())
  and (
    public.current_app_role() in ('academics_admin','admin')
    or (
      public.current_app_role() = 'teacher'
      and exists (
        select 1
        from public.assessments as assessment
        join public.students as student on student.class_id = assessment.class_id
        where assessment.id = assessment_id
          and student.id = examination_marks.student_id
          and public.can_teach_subject(assessment.class_id, assessment.subject_id)
      )
    )
  )
);

drop policy if exists marks_teacher_update_draft on public.examination_marks;
create policy marks_teacher_update_draft on public.examination_marks
for update to authenticated
using (
  public.current_app_role() = 'teacher'
  and recorded_by = (select auth.uid())
  and workflow_status in ('draft','returned')
)
with check (
  public.current_app_role() = 'teacher'
  and recorded_by = (select auth.uid())
  and workflow_status in ('draft','submitted')
);

drop policy if exists marks_academic_review on public.examination_marks;
create policy marks_academic_review on public.examination_marks
for update to authenticated
using (
  public.current_app_role() in ('academics_admin','admin')
  and workflow_status in ('submitted','under_review','approved')
)
with check (
  public.current_app_role() in ('academics_admin','admin')
  and workflow_status in ('under_review','returned','approved','published')
);

create or replace function public.validate_academic_mark_workflow()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  assessment_class uuid;
  assessment_max numeric(7,2);
  student_class uuid;
  actor_role text := public.current_app_role();
begin
  select class_id, max_score into assessment_class, assessment_max
  from public.assessments where id = new.assessment_id;
  select class_id into student_class from public.students where id = new.student_id;
  if assessment_class is null or student_class is distinct from assessment_class then
    raise exception using errcode = '23514', message = 'The learner is not enrolled in the assessment class.';
  end if;
  if new.score < 0 or new.score > assessment_max then
    raise exception using errcode = '23514', message = 'The entered score must be between zero and the assessment maximum.';
  end if;

  if tg_op = 'INSERT' then
    if new.workflow_status <> 'draft' then
      raise exception using errcode = '42501', message = 'New marks must be saved as drafts.';
    end if;
    return new;
  end if;

  if current_setting('app.apply_mark_amendment', true) = 'on' then
    return new;
  end if;
  if old.workflow_status = 'published' then
    raise exception using errcode = '42501', message = 'Published marks can only be changed through an approved amendment.';
  end if;
  if actor_role = 'teacher' then
    if old.workflow_status not in ('draft','returned')
      or new.workflow_status not in ('draft','submitted') then
      raise exception using errcode = '42501', message = 'Teachers may edit draft or returned marks and submit them for moderation.';
    end if;
  elsif actor_role in ('academics_admin','admin') then
    if not (
      (old.workflow_status = 'submitted' and new.workflow_status in ('under_review','returned'))
      or (old.workflow_status = 'under_review' and new.workflow_status in ('approved','returned'))
      or (old.workflow_status = 'approved' and new.workflow_status = 'published')
    ) then
      raise exception using errcode = '42501', message = 'Academic review must follow the configured result lifecycle.';
    end if;
  else
    raise exception using errcode = '42501', message = 'This account cannot change assessment marks.';
  end if;

  if old.workflow_status not in ('draft','returned') and (
    new.score is distinct from old.score
    or new.teacher_remarks is distinct from old.teacher_remarks
    or new.competency_level is distinct from old.competency_level
  ) then
    raise exception using errcode = '42501', message = 'Submitted marks cannot be edited; request an authorized amendment.';
  end if;

  if new.workflow_status = 'submitted' and old.workflow_status in ('draft','returned') then
    new.submitted_at := now();
  elsif new.workflow_status = 'approved' then
    new.approved_by := (select auth.uid());
    new.approved_at := now();
  elsif new.workflow_status = 'published' then
    new.published_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists validate_academic_mark_workflow on public.examination_marks;
create trigger validate_academic_mark_workflow
before insert or update on public.examination_marks
for each row execute function public.validate_academic_mark_workflow();

create or replace function public.apply_academic_mark_amendment(target_amendment_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  amendment public.assessment_mark_amendments%rowtype;
  mark public.examination_marks%rowtype;
begin
  if public.current_app_role() not in ('academics_admin','admin') then
    raise exception using errcode = '42501', message = 'Only an academic administrator may approve a mark amendment.';
  end if;

  select * into amendment
  from public.assessment_mark_amendments
  where id = target_amendment_id and status = 'pending'
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'A pending mark amendment was not found.';
  end if;

  select * into mark
  from public.examination_marks
  where id = amendment.examination_mark_id and workflow_status = 'published'
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The published result for this amendment was not found.';
  end if;
  if amendment.proposed_score > (
    select assessment.max_score
    from public.assessments as assessment
    where assessment.id = mark.assessment_id
  ) then
    raise exception using errcode = '23514', message = 'The amended score exceeds the assessment maximum.';
  end if;

  perform pg_catalog.set_config('app.apply_mark_amendment', 'on', true);
  update public.examination_marks
  set score = amendment.proposed_score
  where id = mark.id;
  update public.assessment_mark_amendments
  set status = 'approved', reviewed_by = (select auth.uid()), reviewed_at = now()
  where id = amendment.id;
  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'academic_mark_amendment_approved',
    'examination_marks',
    mark.id,
    jsonb_build_object(
      'original_score', amendment.original_score,
      'corrected_score', amendment.proposed_score,
      'reason', amendment.reason,
      'amendment_id', amendment.id
    )
  );
end;
$$;

revoke all on function public.apply_academic_mark_amendment(uuid) from public, anon;
grant execute on function public.apply_academic_mark_amendment(uuid) to authenticated;

create or replace function public.reject_academic_mark_amendment(target_amendment_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  amendment public.assessment_mark_amendments%rowtype;
begin
  if public.current_app_role() not in ('academics_admin','admin') then
    raise exception using errcode = '42501', message = 'Only an academic administrator may review a mark amendment.';
  end if;

  select * into amendment
  from public.assessment_mark_amendments
  where id = target_amendment_id and status = 'pending'
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'A pending mark amendment was not found.';
  end if;

  update public.assessment_mark_amendments
  set status = 'rejected', reviewed_by = (select auth.uid()), reviewed_at = now()
  where id = amendment.id;
  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'academic_mark_amendment_rejected',
    'examination_marks',
    amendment.examination_mark_id,
    jsonb_build_object(
      'original_score', amendment.original_score,
      'proposed_score', amendment.proposed_score,
      'reason', amendment.reason,
      'amendment_id', amendment.id
    )
  );
end;
$$;

revoke all on function public.reject_academic_mark_amendment(uuid) from public, anon;
grant execute on function public.reject_academic_mark_amendment(uuid) to authenticated;

create or replace function public.grade_assignment_submission(
  target_submission_id uuid,
  review_status text,
  teacher_feedback text,
  awarded_score numeric
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  assignment_class_id uuid;
  assignment_subject_id uuid;
  assignment_max_score numeric(7,2);
  reviewer_role text := public.current_app_role();
begin
  if reviewer_role is null or reviewer_role not in ('teacher','academics_admin','admin') then
    raise exception using errcode = '42501', message = 'Only an assigned teacher or academic administrator may grade submissions.';
  end if;
  if review_status not in ('returned','accepted') then
    raise exception using errcode = '22023', message = 'The grading status is invalid.';
  end if;
  if pg_catalog.length(teacher_feedback) > 2000 then
    raise exception using errcode = '22023', message = 'Feedback cannot exceed 2000 characters.';
  end if;

  select assignment.class_id, assignment.subject_id, assignment.max_score
  into assignment_class_id, assignment_subject_id, assignment_max_score
  from public.assignment_submissions as submission
  join public.assignment_records as assignment on assignment.id = submission.assignment_id
  where submission.id = target_submission_id
    and submission.status = 'submitted'
  for update of submission;
  if not found then
    raise exception using errcode = 'P0002', message = 'A submitted assignment was not found.';
  end if;
  if reviewer_role = 'teacher'
    and not public.can_teach_subject(assignment_class_id, assignment_subject_id) then
    raise exception using errcode = '42501', message = 'Teachers may grade only their assigned class and subject.';
  end if;
  if awarded_score is not null and (
    awarded_score < 0
    or assignment_max_score is null
    or awarded_score > assignment_max_score
  ) then
    raise exception using errcode = '23514', message = 'The awarded score must not exceed the assignment maximum.';
  end if;

  update public.assignment_submissions
  set status = review_status,
      score = awarded_score,
      teacher_remarks = nullif(pg_catalog.btrim(teacher_feedback), ''),
      feedback = nullif(pg_catalog.btrim(teacher_feedback), ''),
      graded_by = (select auth.uid()),
      returned_at = now()
  where id = target_submission_id;
end;
$$;

revoke all on function public.grade_assignment_submission(uuid, text, text, numeric) from public, anon;
grant execute on function public.grade_assignment_submission(uuid, text, text, numeric) to authenticated;
drop function if exists public.grade_assignment_submission(uuid, text, text);

create or replace function public.resubmit_assignment_submission(
  target_submission_id uuid,
  new_submission_text text,
  new_submission_storage_path text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if public.current_app_role() is distinct from 'student' then
    raise exception using errcode = '42501', message = 'Only the submitting learner may resubmit work.';
  end if;
  if (new_submission_text is null or pg_catalog.length(pg_catalog.btrim(new_submission_text)) < 1)
    and (new_submission_storage_path is null or pg_catalog.length(new_submission_storage_path) < 1) then
    raise exception using errcode = '22023', message = 'Provide submission text or a file.';
  end if;
  if new_submission_text is not null and pg_catalog.length(new_submission_text) > 10000 then
    raise exception using errcode = '22023', message = 'Submission text cannot exceed 10000 characters.';
  end if;
  if new_submission_storage_path is not null
    and new_submission_storage_path not like (select auth.uid())::text || '/submissions/%' then
    raise exception using errcode = '42501', message = 'The submission file path is invalid.';
  end if;

  update public.assignment_submissions as submission
  set submission_text = nullif(pg_catalog.btrim(new_submission_text), ''),
      storage_path = new_submission_storage_path,
      status = 'submitted',
      feedback = null,
      graded_by = null,
      submitted_at = pg_catalog.now()
  where submission.id = target_submission_id
    and submission.student_profile_id = (select auth.uid())
    and submission.status = 'returned';

  if not found then
    raise exception using errcode = 'P0002', message = 'A returned submission was not found.';
  end if;
end;
$$;
revoke all on function public.resubmit_assignment_submission(uuid, text, text) from public, anon;
grant execute on function public.resubmit_assignment_submission(uuid, text, text) to authenticated;
revoke all on function public.resubmit_assignment_submission(uuid, text) from public, anon, authenticated;
drop function if exists public.resubmit_assignment_submission(uuid, text);

drop policy if exists learning_materials_read_class on public.learning_materials;
create policy learning_materials_read_class on public.learning_materials
for select to authenticated using (
  public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin')
  or (
    public.current_app_role() = 'teacher'
    and (
      created_by = (select auth.uid())
      or public.can_teach_subject(class_id, subject_id)
    )
  )
  or (
    published_at is not null
    and (available_at is null or available_at <= now())
    and (expires_at is null or expires_at > now())
    and public.current_app_role() in ('student','parent')
    and exists (
      select 1 from public.students as student
      where public.can_access_student(student.id)
        and (
          (learning_materials.visibility_scope = 'class' and student.class_id = learning_materials.class_id)
          or (
            learning_materials.visibility_scope = 'selected'
            and student.id = any(learning_materials.selected_student_ids)
          )
          or (
            learning_materials.visibility_scope in ('grade','stream')
            and exists (
              select 1
              from public.classes as learner_class
              where learner_class.id = student.class_id
                and learner_class.grade_level = learning_materials.target_grade_level
                and (
                  learning_materials.visibility_scope = 'grade'
                  or learner_class.stream = learning_materials.target_stream
                )
            )
          )
        )
    )
  )
);

drop policy if exists learning_materials_academics_read on public.learning_materials;
create policy learning_materials_super_admin_read on public.learning_materials
for select to authenticated
using (public.current_app_role() = 'system_super_admin');
drop policy if exists learning_materials_teacher_manage on public.learning_materials;
create policy learning_materials_teacher_manage on public.learning_materials
for all to authenticated
using (
  public.current_app_role() in ('academics_admin','admin')
  or (
    created_by = (select auth.uid())
    and public.current_app_role() = 'teacher'
    and public.can_teach_subject(class_id, subject_id)
  )
)
with check (
  public.current_app_role() in ('academics_admin','admin')
  or (
    created_by = (select auth.uid())
    and public.current_app_role() = 'teacher'
    and public.can_teach_subject(class_id, subject_id)
  )
);

drop trigger if exists academic_pathways_updated_at on public.academic_pathways;
create trigger academic_pathways_updated_at before update on public.academic_pathways
for each row execute function public.set_updated_at();
drop trigger if exists academic_tracks_updated_at on public.academic_tracks;
create trigger academic_tracks_updated_at before update on public.academic_tracks
for each row execute function public.set_updated_at();
drop trigger if exists curriculum_subject_assignments_updated_at on public.curriculum_subject_assignments;
create trigger curriculum_subject_assignments_updated_at before update on public.curriculum_subject_assignments
for each row execute function public.set_updated_at();
drop trigger if exists academic_assessment_types_updated_at on public.academic_assessment_types;
create trigger academic_assessment_types_updated_at before update on public.academic_assessment_types
for each row execute function public.set_updated_at();
drop trigger if exists assessment_mark_amendments_updated_at on public.assessment_mark_amendments;
create trigger assessment_mark_amendments_updated_at before update on public.assessment_mark_amendments
for each row execute function public.set_updated_at();
drop trigger if exists national_assessment_frameworks_updated_at on public.national_assessment_frameworks;
create trigger national_assessment_frameworks_updated_at before update on public.national_assessment_frameworks
for each row execute function public.set_updated_at();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'academic-learning-centre',
  'academic-learning-centre',
  false,
  26214400,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/jpeg',
    'image/png'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'academic-assignment-files',
  'academic-assignment-files',
  false,
  26214400,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists academic_assignment_file_upload on storage.objects;
create policy academic_assignment_file_upload on storage.objects
for insert to authenticated with check (
  bucket_id = 'academic-assignment-files'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (
    (
      public.current_app_role() = 'teacher'
      and (storage.foldername(name))[2] = 'assignments'
    )
    or (
      public.current_app_role() = 'student'
      and (storage.foldername(name))[2] = 'submissions'
    )
  )
);

drop policy if exists academic_assignment_file_read on storage.objects;
create policy academic_assignment_file_read on storage.objects
for select to authenticated using (
  bucket_id = 'academic-assignment-files'
  and (
    exists (
      select 1 from public.assignment_records as assignment
      where assignment.attachment_path = name
    )
    or exists (
      select 1
      from public.assignment_submissions as submission
      join public.assignment_records as assignment on assignment.id = submission.assignment_id
      where submission.storage_path = name
        and (
          submission.student_profile_id = (select auth.uid())
          or public.can_teach_subject(assignment.class_id, assignment.subject_id)
        )
    )
  )
);

drop policy if exists academic_assignment_file_delete_own on storage.objects;
create policy academic_assignment_file_delete_own on storage.objects
for delete to authenticated using (
  bucket_id = 'academic-assignment-files'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists academic_learning_teacher_upload on storage.objects;
create policy academic_learning_teacher_upload on storage.objects
for insert to authenticated
with check (
  bucket_id = 'academic-learning-centre'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.current_app_role() in ('teacher','academics_admin','admin')
);

drop policy if exists academic_learning_authorized_download on storage.objects;
create policy academic_learning_authorized_download on storage.objects
for select to authenticated
using (
  bucket_id = 'academic-learning-centre'
  and exists (
    select 1
    from public.learning_materials as material
    where material.storage_path = name
      and (
        material.created_by = (select auth.uid())
        or (
          material.published_at is not null
          and (material.available_at is null or material.available_at <= now())
          and (material.expires_at is null or material.expires_at > now())
        )
      )
  )
);

commit;
