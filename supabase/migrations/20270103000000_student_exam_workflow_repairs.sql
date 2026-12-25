begin;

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
  select assessment.class_id, assessment.max_score
  into assessment_class, assessment_max
  from public.assessments as assessment
  where assessment.id = new.assessment_id;

  select student.class_id
  into student_class
  from public.students as student
  where student.id = new.student_id;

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
  elsif actor_role in ('academics_admin','admin','system_super_admin') then
    if old.workflow_status in ('draft','returned') and new.workflow_status in ('draft','submitted') then
      null;
    elsif not (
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

do $$
declare
  function_definition text;
  old_condition text := '  if actor_role is null or actor_role not in (''academics_admin'',''admin'',''system_super_admin'') then';
  new_condition text;
begin
  function_definition := pg_get_functiondef(
    'public.transition_academic_assessment_marks(uuid,text,boolean,text)'::regprocedure
  );
  new_condition := $replacement$
  if actor_role in ('academics_admin','admin','system_super_admin') and target_status = 'submitted' then
    if assessment_row.workflow_status <> 'open' then
      raise exception using errcode = '42501', message = 'This assessment is not open for marks submission.';
    end if;
    update public.examination_marks as saved_mark
    set workflow_status = 'submitted'
    where saved_mark.assessment_id = target_assessment_id
      and saved_mark.recorded_by = actor_id
      and saved_mark.workflow_status in ('draft','returned');
    get diagnostics affected_count = row_count;
    if affected_count = 0 then
      raise exception using errcode = 'P0002', message = 'No draft marks are eligible for submission.';
    end if;
    return;
  end if;
  if actor_role is null or actor_role not in ('academics_admin','admin','system_super_admin') then
$replacement$;
  function_definition := replace(function_definition, old_condition, new_condition);
  if function_definition = pg_get_functiondef(
    'public.transition_academic_assessment_marks(uuid,text,boolean,text)'::regprocedure
  ) then
    raise exception 'Could not add administrator draft-mark submission to transition_academic_assessment_marks.';
  end if;
  execute function_definition;
end;
$$;

create or replace function public.transition_academic_exam(
  target_exam_id uuid,
  target_status text,
  allow_incomplete boolean default false,
  transition_reason text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role text := public.current_app_role();
  exam_row public.academic_exams%rowtype;
  assessment_row record;
  assessment_count integer := 0;
  assessment_has_records boolean;
  cleaned_reason text := nullif(btrim(transition_reason), '');
begin
  if actor_id is null or actor_role is null or actor_role not in ('academics_admin','admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may publish or unpublish exam results.';
  end if;
  if target_status not in ('published','unpublished') then
    raise exception using errcode = '22023', message = 'Choose publish or unpublish for this exam.';
  end if;
  if target_status = 'unpublished' and (cleaned_reason is null or length(cleaned_reason) < 10 or length(cleaned_reason) > 2000) then
    raise exception using errcode = '22023', message = 'Unpublishing an exam requires a reason of 10 to 2,000 characters.';
  end if;

  select exam.*
  into exam_row
  from public.academic_exams as exam
  where exam.id = target_exam_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The exam was not found.';
  end if;
  if (target_status = 'published' and exam_row.workflow_status = 'published')
    or (target_status = 'unpublished' and exam_row.workflow_status <> 'published') then
    raise exception using errcode = '23514', message = 'The exam is not in a state that supports this transition.';
  end if;

  select count(*)
  into assessment_count
  from public.assessments as assessment
  where assessment.exam_id = exam_row.id;
  if assessment_count = 0 then
    raise exception using errcode = '23514', message = 'This exam has no subject mark sheets.';
  end if;

  for assessment_row in
    select assessment.id, assessment.workflow_status
    from public.assessments as assessment
    where assessment.exam_id = exam_row.id
    order by assessment.subject_id
    for update
  loop
    if target_status = 'published' and assessment_row.workflow_status <> 'published' then
      select
        exists (
          select 1
          from public.assessment_student_roster as roster
          where roster.assessment_id = assessment_row.id
        )
        or exists (
          select 1
          from public.examination_marks as saved_mark
          where saved_mark.assessment_id = assessment_row.id
        )
      into assessment_has_records;

      if assessment_has_records then
        perform public.transition_academic_assessment_marks(
          assessment_row.id,
          'published',
          coalesce(allow_incomplete, false),
          cleaned_reason
        );
      else
        update public.assessments as assessment
        set workflow_status = 'published'
        where assessment.id = assessment_row.id;

        insert into public.assessment_result_publication_history (
          assessment_id,
          action,
          actor_profile_id,
          reason,
          total_students,
          published_marks,
          incomplete_students
        ) values (
          assessment_row.id,
          'published',
          actor_id,
          cleaned_reason,
          0,
          0,
          0
        );
      end if;
    elsif target_status = 'unpublished' and assessment_row.workflow_status = 'published' then
      perform public.transition_academic_assessment_marks(
        assessment_row.id,
        'unpublished',
        false,
        cleaned_reason
      );
    end if;
  end loop;

  update public.academic_exams as exam
  set workflow_status = case when target_status = 'published' then 'published' else 'open' end,
      published_at = case when target_status = 'published' then now() else null end
  where exam.id = exam_row.id;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    actor_id,
    case when target_status = 'published' then 'academic_exam_published' else 'academic_exam_unpublished' end,
    'academic_exams',
    exam_row.id,
    jsonb_build_object(
      'assessment_count', assessment_count,
      'allow_incomplete', coalesce(allow_incomplete, false),
      'reason', cleaned_reason
    )
  );
end;
$$;

create or replace function public.update_student_admission_number(
  target_student_id uuid,
  target_admission_number text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role text := public.current_app_role();
  student_row public.students%rowtype;
  linked_profile_role text;
  requested_number text := upper(nullif(btrim(target_admission_number), ''));
begin
  if actor_id is null or actor_role is null or actor_role not in ('academics_admin','admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may change an admission number.';
  end if;
  if target_student_id is null or requested_number is null
    or requested_number !~ '^[A-Z0-9][A-Z0-9/_-]{1,39}$' then
    raise exception using errcode = '22023', message = 'Admission numbers must contain 2 to 40 letters, numbers, slashes, underscores or hyphens.';
  end if;

  select student.*
  into student_row
  from public.students as student
  where student.id = target_student_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The student was not found.';
  end if;
  if student_row.admission_number = requested_number then
    raise exception using errcode = '22023', message = 'The student already has this admission number.';
  end if;

  if exists (
    select 1
    from public.students as other_student
    where other_student.id <> student_row.id
      and upper(other_student.admission_number) = requested_number
  ) or exists (
    select 1
    from public.admission_applications as other_application
    where other_application.student_id is distinct from student_row.id
      and upper(other_application.admission_number) = requested_number
  ) then
    raise exception using errcode = '23505', message = 'This admission number is already assigned to another learner.';
  end if;

  if student_row.profile_id is not null then
    select student_profile.role
    into linked_profile_role
    from public.profiles as student_profile
    where student_profile.id = student_row.profile_id
    for update;
    if not found or linked_profile_role <> 'student' then
      raise exception using errcode = '23514', message = 'The student login profile is not linked correctly; resolve the account link before changing the admission number.';
    end if;
    if exists (
      select 1
      from public.profiles as other_profile
      where other_profile.role = 'student'
        and other_profile.id <> student_row.profile_id
        and lower(other_profile.username) = lower(requested_number)
    ) then
      raise exception using errcode = '23505', message = 'This admission number is already used as another student login.';
    end if;
  end if;

  perform pg_catalog.set_config('app.allow_admission_number_change', 'on', true);
  update public.students as registered_student
  set admission_number = requested_number,
      updated_at = now()
  where registered_student.id = student_row.id;
  perform pg_catalog.set_config('app.allow_admission_number_change', 'off', true);

  update public.admission_applications as application
  set admission_number = requested_number,
      updated_at = now()
  where application.student_id = student_row.id;

  if student_row.profile_id is not null then
    update public.profiles as student_profile
    set username = lower(requested_number),
        updated_at = now()
    where student_profile.id = student_row.profile_id
      and student_profile.role = 'student';
  end if;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    actor_id,
    'student_admission_number_changed',
    'students',
    student_row.id,
    jsonb_build_object(
      'previous_admission_number', student_row.admission_number,
      'admission_number', requested_number,
      'login_username_updated', student_row.profile_id is not null
    )
  );
end;
$$;
revoke all on function public.update_student_admission_number(uuid,text) from public, anon;
grant execute on function public.update_student_admission_number(uuid,text) to authenticated;

create or replace function public.delete_unused_academic_exam(target_exam_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role text := public.current_app_role();
  exam_row public.academic_exams%rowtype;
  deleted_assessment_count integer := 0;
begin
  if actor_id is null or actor_role is null or actor_role not in ('academics_admin','admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may delete an unused exam.';
  end if;
  if target_exam_id is null then
    raise exception using errcode = '22023', message = 'Select a valid exam to delete.';
  end if;

  select exam.*
  into exam_row
  from public.academic_exams as exam
  where exam.id = target_exam_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The exam was not found.';
  end if;
  if exam_row.workflow_status = 'published' or exam_row.published_at is not null then
    raise exception using errcode = '23514', message = 'Published exam history must be retained; this exam cannot be deleted.';
  end if;

  perform assessment.id
  from public.assessments as assessment
  where assessment.exam_id = exam_row.id
  for update;

  if exists (
    select 1
    from public.assessments as assessment
    join public.examination_marks as saved_mark
      on saved_mark.assessment_id = assessment.id
    where assessment.exam_id = exam_row.id
  ) or exists (
    select 1
    from public.assessments as assessment
    join public.assessment_result_publication_history as publication
      on publication.assessment_id = assessment.id
    where assessment.exam_id = exam_row.id
  ) or exists (
    select 1
    from public.assessments as assessment
    join public.assessment_evidence as evidence
      on evidence.assessment_id = assessment.id
    where assessment.exam_id = exam_row.id
  ) then
    raise exception using errcode = '23514', message = 'This exam has marks, evidence, or publication history and must be retained.';
  end if;

  delete from public.assessments as assessment
  where assessment.exam_id = exam_row.id;
  get diagnostics deleted_assessment_count = row_count;

  delete from public.academic_exams as exam
  where exam.id = exam_row.id;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    actor_id,
    'unused_academic_exam_deleted',
    'academic_exams',
    exam_row.id,
    jsonb_build_object(
      'name', exam_row.name,
      'grade_level', exam_row.grade_level,
      'academic_year_id', exam_row.academic_year_id,
      'term_id', exam_row.term_id,
      'assessment_count', deleted_assessment_count
    )
  );
end;
$$;
revoke all on function public.delete_unused_academic_exam(uuid) from public, anon;
grant execute on function public.delete_unused_academic_exam(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
