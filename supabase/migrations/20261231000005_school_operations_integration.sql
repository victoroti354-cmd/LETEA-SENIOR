begin;

do $migration$
declare
  registration_sql text;
  required_address_check text :=
    'or target_guardian_address is null or length(btrim(target_guardian_address)) not between 1 and 300';
begin
  registration_sql := pg_get_functiondef(
    'public.prepare_manual_student_registration(uuid,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text)'::regprocedure
  );
  if position(required_address_check in registration_sql) = 0 then
    raise exception 'Could not locate the deployed required guardian-address validation; refusing to alter the registration function.';
  end if;
  registration_sql := replace(
    registration_sql,
    required_address_check,
    'or (target_guardian_address is not null and length(btrim(target_guardian_address)) > 300)'
  );
  execute registration_sql;
end;
$migration$;

alter table public.academic_exams
  alter column class_id drop not null;

alter table public.grade_teacher_allocations
  add column if not exists class_id uuid references public.classes(id) on delete restrict;

drop index if exists public.grade_teacher_allocations_one_active_subject_idx;
create unique index if not exists grade_teacher_allocations_one_active_grade_subject_idx
  on public.grade_teacher_allocations (academic_year_id, grade_level, subject_id)
  where status = 'active' and class_id is null;
create unique index if not exists grade_teacher_allocations_one_active_class_subject_idx
  on public.grade_teacher_allocations (academic_year_id, grade_level, subject_id, class_id)
  where status = 'active' and class_id is not null;
create index if not exists grade_teacher_allocations_class_active_idx
  on public.grade_teacher_allocations (class_id, subject_id, status)
  where class_id is not null;

create or replace function public.prevent_duplicate_grade_academic_exam()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
begin
  perform pg_advisory_xact_lock(hashtextextended(
    new.academic_year_id::text || ':' || new.grade_level || ':' || new.term_id::text || ':' || new.examination_kind,
    81925
  ));
  if exists (
    select 1
    from public.academic_exams as existing_exam
    where existing_exam.academic_year_id = new.academic_year_id
      and existing_exam.grade_level = new.grade_level
      and existing_exam.term_id = new.term_id
      and existing_exam.examination_kind = new.examination_kind
      and (
        new.class_id is null
        or existing_exam.class_id is null
        or existing_exam.class_id = new.class_id
      )
      and existing_exam.id is distinct from new.id
  ) then
    raise exception using errcode = '23505', message = 'An examination of this type already exists for the selected grade, academic year and term.';
  end if;
  return new;
end;
$function$;
revoke all on function public.prevent_duplicate_grade_academic_exam() from public, anon, authenticated;
drop trigger if exists academic_exams_prevent_grade_duplicates on public.academic_exams;
create trigger academic_exams_prevent_grade_duplicates
before insert or update of academic_year_id, grade_level, term_id, examination_kind
on public.academic_exams
for each row execute function public.prevent_duplicate_grade_academic_exam();

revoke all on function public.replace_grade_teacher_allocation(uuid, text, uuid, uuid) from public, anon, authenticated;

create or replace function public.can_teach_subject(target_class_id uuid, target_subject_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
  select public.current_app_role() in ('academics_admin', 'admin', 'system_super_admin')
    or (
      public.current_app_role() in ('teacher', 'principal_admin', 'deputy_principal')
      and exists (
        select 1
        from public.teaching_assignments as assignment
        where assignment.class_id = target_class_id
          and assignment.subject_id = target_subject_id
          and assignment.staff_profile_id = (select auth.uid())
      )
    )
$function$;

create or replace function public.replace_class_teacher_allocation(
  target_academic_year_id uuid,
  target_grade_level text,
  target_class_id uuid,
  target_subject_id uuid,
  target_teacher_profile_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
declare
  actor_id uuid := (select auth.uid());
  actor_role text := public.current_app_role();
  class_row public.classes%rowtype;
  active_allocation public.grade_teacher_allocations%rowtype;
  new_allocation_id uuid;
begin
  if actor_id is null or actor_role is null
    or actor_role not in ('academics_admin', 'system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may allocate teachers.';
  end if;
  if target_grade_level not in ('Grade 10', 'Grade 11', 'Grade 12') then
    raise exception using errcode = '22023', message = 'Choose Grade 10, Grade 11 or Grade 12.';
  end if;

  select * into class_row
  from public.classes as school_class
  where school_class.id = target_class_id
    and school_class.is_active
    and school_class.academic_year_id = target_academic_year_id
    and school_class.grade_level = target_grade_level
  for share;
  if not found then
    raise exception using errcode = '23514', message = 'Choose an active stream in the selected grade and academic year.';
  end if;
  if not exists (
    select 1
    from public.grade_subject_offerings as offering
    join public.subjects as offered_subject on offered_subject.id = offering.subject_id
    where offering.academic_year_id = target_academic_year_id
      and offering.grade_level = target_grade_level
      and offering.subject_id = target_subject_id
      and offering.is_active
      and offered_subject.is_active
  ) then
    raise exception using errcode = '23514', message = 'Make this active subject available in the selected grade and year before allocating a teacher.';
  end if;
  if exists (
    select 1
    from public.grade_teacher_allocations as grade_allocation
    where grade_allocation.academic_year_id = target_academic_year_id
      and grade_allocation.grade_level = target_grade_level
      and grade_allocation.subject_id = target_subject_id
      and grade_allocation.status = 'active'
      and grade_allocation.class_id is null
  ) then
    raise exception using errcode = '23514', message = 'End the existing grade-wide allocation before assigning this subject to individual streams.';
  end if;
  if not exists (
    select 1
    from public.profiles as staff_profile
    join public.staff as staff_record on staff_record.profile_id = staff_profile.id
    where staff_profile.id = target_teacher_profile_id
      and staff_profile.role in ('teacher', 'principal_admin', 'deputy_principal')
      and staff_profile.is_active
      and staff_profile.account_status = 'active'
      and staff_record.employment_status = 'active'
  ) then
    raise exception using errcode = '23514', message = 'Select an active teacher, Principal or Deputy Principal from the staff register.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    target_academic_year_id::text || ':' || target_class_id::text || ':' || target_subject_id::text,
    81924
  ));
  select allocation.* into active_allocation
  from public.grade_teacher_allocations as allocation
  where allocation.academic_year_id = target_academic_year_id
    and allocation.grade_level = target_grade_level
    and allocation.class_id = target_class_id
    and allocation.subject_id = target_subject_id
    and allocation.status = 'active'
  for update;
  if found and active_allocation.teacher_profile_id = target_teacher_profile_id then
    return active_allocation.id;
  end if;
  if found then
    update public.grade_teacher_allocations as allocation
    set status = 'ended',
        ends_on = current_date,
        updated_at = now()
    where allocation.id = active_allocation.id;
    delete from public.teaching_assignments as assignment
    where assignment.staff_profile_id = active_allocation.teacher_profile_id
      and assignment.class_id = target_class_id
      and assignment.subject_id = target_subject_id;
    update public.class_subjects as class_subject
    set teacher_profile_id = null,
        updated_at = now()
    where class_subject.class_id = target_class_id
      and class_subject.subject_id = target_subject_id
      and class_subject.teacher_profile_id = active_allocation.teacher_profile_id;
  end if;

  insert into public.grade_teacher_allocations (
    academic_year_id, grade_level, class_id, subject_id, teacher_profile_id, configured_by
  ) values (
    target_academic_year_id, target_grade_level, target_class_id, target_subject_id, target_teacher_profile_id, actor_id
  ) returning id into new_allocation_id;

  insert into public.class_subjects (class_id, subject_id, teacher_profile_id)
  values (target_class_id, target_subject_id, target_teacher_profile_id)
  on conflict (class_id, subject_id) do update
  set teacher_profile_id = excluded.teacher_profile_id,
      updated_at = now();
  insert into public.teaching_assignments (staff_profile_id, class_id, subject_id)
  values (target_teacher_profile_id, target_class_id, target_subject_id)
  on conflict (staff_profile_id, class_id, subject_id) do nothing;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    actor_id, 'class_teacher_allocation_created', 'grade_teacher_allocations', new_allocation_id,
    jsonb_build_object(
      'academic_year_id', target_academic_year_id,
      'grade_level', target_grade_level,
      'class_id', target_class_id,
      'subject_id', target_subject_id,
      'teacher_profile_id', target_teacher_profile_id
    )
  );
  return new_allocation_id;
end;
$function$;
revoke all on function public.replace_class_teacher_allocation(uuid, text, uuid, uuid, uuid) from public, anon;
grant execute on function public.replace_class_teacher_allocation(uuid, text, uuid, uuid, uuid) to authenticated;

create or replace function public.end_grade_teacher_allocation(target_allocation_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
declare
  actor_id uuid := (select auth.uid());
  allocation_row public.grade_teacher_allocations%rowtype;
  actor_role text := public.current_app_role();
begin
  if actor_id is null or actor_role is null
    or actor_role not in ('academics_admin', 'system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may end teacher allocations.';
  end if;
  select * into allocation_row
  from public.grade_teacher_allocations as allocation
  where allocation.id = target_allocation_id and allocation.status = 'active'
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'An active teacher allocation was not found.';
  end if;
  update public.grade_teacher_allocations as allocation
  set status = 'ended', ends_on = current_date, updated_at = now()
  where allocation.id = allocation_row.id;
  if allocation_row.class_id is not null then
    delete from public.teaching_assignments as assignment
    where assignment.staff_profile_id = allocation_row.teacher_profile_id
      and assignment.class_id = allocation_row.class_id
      and assignment.subject_id = allocation_row.subject_id;
    update public.class_subjects as class_subject
    set teacher_profile_id = null, updated_at = now()
    where class_subject.class_id = allocation_row.class_id
      and class_subject.subject_id = allocation_row.subject_id
      and class_subject.teacher_profile_id = allocation_row.teacher_profile_id;
  end if;
  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    actor_id, 'class_teacher_allocation_ended', 'grade_teacher_allocations', allocation_row.id,
    jsonb_build_object('class_id', allocation_row.class_id, 'subject_id', allocation_row.subject_id, 'teacher_profile_id', allocation_row.teacher_profile_id)
  );
end;
$function$;
revoke all on function public.end_grade_teacher_allocation(uuid) from public, anon;
grant execute on function public.end_grade_teacher_allocation(uuid) to authenticated;

create or replace function public.create_grade_academic_exam(
  target_academic_year_id uuid,
  target_grade_level text,
  target_term_id uuid,
  target_examination_kind text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
declare
  actor_id uuid := (select auth.uid());
  actor_role text := public.current_app_role();
  year_row public.academic_years%rowtype;
  term_row public.terms%rowtype;
  grading_scale_row public.assessment_grading_scales%rowtype;
  class_count integer;
  active_subject_count integer;
  examination_name text;
  exam_id_created uuid;
begin
  if actor_id is null or actor_role is null
    or actor_role not in ('academics_admin', 'system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may create grade examinations.';
  end if;
  if target_grade_level not in ('Grade 10', 'Grade 11', 'Grade 12') then
    raise exception using errcode = '22023', message = 'Choose Grade 10, Grade 11 or Grade 12.';
  end if;
  if target_examination_kind not in ('opener', 'mid_term', 'end_term', 'continuous', 'mock', 'other') then
    raise exception using errcode = '22023', message = 'Choose a supported examination type.';
  end if;

  select * into year_row
  from public.academic_years as academic_year
  where academic_year.id = target_academic_year_id
  for share;
  if not found then
    raise exception using errcode = '23514', message = 'Choose a configured academic year.';
  end if;
  select * into term_row
  from public.terms as school_term
  where school_term.id = target_term_id
    and school_term.academic_year_id = target_academic_year_id
  for share;
  if not found then
    raise exception using errcode = '23514', message = 'Choose a term configured for the selected academic year.';
  end if;

  select count(*) into class_count
  from public.classes as school_class
  where school_class.academic_year_id = target_academic_year_id
    and school_class.grade_level = target_grade_level
    and school_class.is_active;
  if class_count = 0 then
    raise exception using errcode = '23514', message = 'No active classes are configured for this grade and academic year.';
  end if;

  select * into grading_scale_row
  from public.assessment_grading_scales as grading_scale
  where grading_scale.academic_year_id = target_academic_year_id
    and grading_scale.grade_level = target_grade_level
    and grading_scale.status = 'active'
  order by grading_scale.version desc, grading_scale.created_at desc
  limit 1
  for share;
  if not found then
    raise exception using errcode = '23514', message = 'An active grading scale must be configured for this grade and academic year.';
  end if;

  select count(*) into active_subject_count
  from public.grade_subject_offerings as offering
  join public.subjects as subject_record
    on subject_record.id = offering.subject_id
   and subject_record.is_active
  where offering.academic_year_id = target_academic_year_id
    and offering.grade_level = target_grade_level
    and offering.is_active;
  if active_subject_count = 0 then
    raise exception using errcode = '23514', message = 'No active subjects are available for this grade and academic year.';
  end if;

  examination_name := target_grade_level || ' · ' || term_row.name || ' ' || year_row.name || ' · ' ||
    case target_examination_kind
      when 'opener' then 'Opener assessment'
      when 'mid_term' then 'Mid-term examination'
      when 'end_term' then 'End-term examination'
      when 'continuous' then 'Continuous assessment'
      when 'mock' then 'Mock examination'
      else 'School examination'
    end;
  if length(examination_name) > 150 then
    raise exception using errcode = '22023', message = 'The configured year or term name is too long to create an examination title.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    target_academic_year_id::text || ':' || target_grade_level || ':' || target_term_id::text || ':' || target_examination_kind,
    81925
  ));
  if exists (
    select 1
    from public.academic_exams as existing_exam
    where existing_exam.academic_year_id = target_academic_year_id
      and existing_exam.grade_level = target_grade_level
      and existing_exam.term_id = target_term_id
      and existing_exam.examination_kind = target_examination_kind
  ) then
    raise exception using errcode = '23505', message = 'An examination of this type already exists for the selected grade, academic year and term.';
  end if;

  insert into public.academic_exams (
    name, academic_year_id, grade_level, class_id, term_id,
    assessment_type_id, examination_kind, grading_scale_id, max_score, created_by
  ) values (
    examination_name, target_academic_year_id, target_grade_level, null, target_term_id,
    null, target_examination_kind, grading_scale_row.id, null, actor_id
  ) returning id into exam_id_created;

  insert into public.assessments (
    class_id, subject_id, term_id, name, max_score, max_score_configured,
    assessed_on, assessment_type_id, examination_kind, grading_scale_id,
    workflow_status, exam_id
  )
  select
    school_class.id, offering.subject_id, target_term_id, examination_name, 100, false,
    current_date, null, target_examination_kind, grading_scale_row.id,
    'open', exam_id_created
  from public.classes as school_class
  cross join public.grade_subject_offerings as offering
  join public.subjects as subject_record
    on subject_record.id = offering.subject_id
   and subject_record.is_active
  where school_class.academic_year_id = target_academic_year_id
    and school_class.grade_level = target_grade_level
    and school_class.is_active
    and offering.academic_year_id = target_academic_year_id
    and offering.grade_level = target_grade_level
    and offering.is_active;

  insert into public.assessment_student_roster (assessment_id, student_id)
  select assessment.id, learner.id
  from public.assessments as assessment
  join public.classes as learner_class
    on learner_class.id = assessment.class_id
   and learner_class.academic_year_id = target_academic_year_id
   and learner_class.grade_level = target_grade_level
   and learner_class.is_active
  join public.students as learner
    on learner.class_id = learner_class.id
   and learner.status = 'active'
  join public.student_subject_selections as selection
    on selection.student_id = learner.id
   and selection.subject_id = assessment.subject_id
   and selection.academic_year_id = target_academic_year_id
   and selection.status = 'current'
  where assessment.exam_id = exam_id_created
  on conflict (assessment_id, student_id) do nothing;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    actor_id, 'grade_academic_exam_created', 'academic_exams', exam_id_created,
    jsonb_build_object(
      'academic_year_id', target_academic_year_id,
      'grade_level', target_grade_level,
      'term_id', target_term_id,
      'class_count', class_count,
      'subject_count', active_subject_count,
      'examination_kind', target_examination_kind
    )
  );
  return exam_id_created;
end;
$function$;
revoke all on function public.create_grade_academic_exam(uuid, text, uuid, text) from public, anon;
grant execute on function public.create_grade_academic_exam(uuid, text, uuid, text) to authenticated;

create or replace function public.submit_assigned_assessment_marks(target_assessment_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
declare
  actor_id uuid := (select auth.uid());
  actor_role text := public.current_app_role();
  assessment_row public.assessments%rowtype;
  updated_count integer;
begin
  if actor_id is null or actor_role is null
    or actor_role not in ('teacher', 'principal_admin', 'deputy_principal') then
    raise exception using errcode = '42501', message = 'Only an assigned teaching account may submit marks.';
  end if;
  select * into assessment_row
  from public.assessments as assessment
  where assessment.id = target_assessment_id
  for update;
  if not found or assessment_row.workflow_status <> 'open'
    or not public.can_teach_subject(assessment_row.class_id, assessment_row.subject_id) then
    raise exception using errcode = '42501', message = 'You are not assigned to submit marks for this assessment.';
  end if;
  update public.examination_marks as saved_mark
  set workflow_status = 'submitted', submitted_at = now()
  where saved_mark.assessment_id = target_assessment_id
    and saved_mark.recorded_by = actor_id
    and saved_mark.workflow_status in ('draft', 'returned');
  get diagnostics updated_count = row_count;
  if updated_count = 0 then
    raise exception using errcode = 'P0002', message = 'No draft marks are eligible for submission.';
  end if;
end;
$function$;
revoke all on function public.submit_assigned_assessment_marks(uuid) from public, anon;
grant execute on function public.submit_assigned_assessment_marks(uuid) to authenticated;

drop policy if exists grade_teacher_allocations_leadership_read on public.grade_teacher_allocations;
create policy grade_teacher_allocations_leadership_read
on public.grade_teacher_allocations for select to authenticated
using (
  public.current_app_role() in ('principal_admin', 'deputy_principal')
  and teacher_profile_id = (select auth.uid())
);

drop policy if exists assessment_student_roster_leadership_read on public.assessment_student_roster;
create policy assessment_student_roster_leadership_read
on public.assessment_student_roster for select to authenticated
using (
  public.current_app_role() in ('principal_admin', 'deputy_principal')
  and exists (
    select 1
    from public.assessments as assessment
    where assessment.id = assessment_student_roster.assessment_id
      and public.can_teach_subject(assessment.class_id, assessment.subject_id)
  )
);

drop policy if exists academic_exams_leadership_read on public.academic_exams;
create policy academic_exams_leadership_read
on public.academic_exams for select to authenticated
using (
  public.current_app_role() in ('principal_admin', 'deputy_principal')
  and exists (
    select 1
    from public.assessments as assessment
    where assessment.exam_id = academic_exams.id
      and public.can_teach_subject(assessment.class_id, assessment.subject_id)
  )
);

drop policy if exists marks_leadership_read_assigned on public.examination_marks;
create policy marks_leadership_read_assigned
on public.examination_marks for select to authenticated
using (
  public.current_app_role() in ('principal_admin', 'deputy_principal')
  and exists (
    select 1 from public.assessments as assessment
    where assessment.id = examination_marks.assessment_id
      and public.can_teach_subject(assessment.class_id, assessment.subject_id)
  )
);

drop policy if exists marks_leadership_insert_draft on public.examination_marks;
create policy marks_leadership_insert_draft
on public.examination_marks for insert to authenticated
with check (
  public.current_app_role() in ('principal_admin', 'deputy_principal')
  and workflow_status = 'draft'
  and recorded_by = (select auth.uid())
  and exists (
    select 1
    from public.assessments as assessment
    join public.assessment_student_roster as roster
      on roster.assessment_id = assessment.id
     and roster.student_id = examination_marks.student_id
    where assessment.id = examination_marks.assessment_id
      and assessment.workflow_status = 'open'
      and assessment.max_score_configured
      and examination_marks.score between 0 and assessment.max_score
      and public.can_teach_subject(assessment.class_id, assessment.subject_id)
  )
);

drop policy if exists marks_leadership_update_draft on public.examination_marks;
create policy marks_leadership_update_draft
on public.examination_marks for update to authenticated
using (
  public.current_app_role() in ('principal_admin', 'deputy_principal')
  and recorded_by = (select auth.uid())
  and workflow_status in ('draft', 'returned')
  and exists (
    select 1 from public.assessments as assessment
    where assessment.id = examination_marks.assessment_id
      and assessment.workflow_status = 'open'
      and public.can_teach_subject(assessment.class_id, assessment.subject_id)
  )
)
with check (
  public.current_app_role() in ('principal_admin', 'deputy_principal')
  and recorded_by = (select auth.uid())
  and workflow_status in ('draft', 'submitted')
  and exists (
    select 1
    from public.assessments as assessment
    join public.assessment_student_roster as roster
      on roster.assessment_id = assessment.id
     and roster.student_id = examination_marks.student_id
    where assessment.id = examination_marks.assessment_id
      and assessment.workflow_status = 'open'
      and assessment.max_score_configured
      and examination_marks.score between 0 and assessment.max_score
      and public.can_teach_subject(assessment.class_id, assessment.subject_id)
  )
);

commit;
