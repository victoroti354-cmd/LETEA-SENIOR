begin;

create or replace function public.set_academic_assessment_maximum(
  target_assessment_id uuid,
  target_max_score numeric
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role text := public.current_app_role();
  assessment_row public.assessments%rowtype;
begin
  if actor_id is null or actor_role is null
    or actor_role not in ('academics_admin', 'system_super_admin', 'teacher') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators or the assigned teacher may set subject maxima.';
  end if;
  if target_max_score is null or target_max_score <= 0 or target_max_score > 10000 then
    raise exception using errcode = '22023', message = 'Subject maximum must be greater than zero and at most 10,000.';
  end if;

  select subject_assessment.* into assessment_row
  from public.assessments as subject_assessment
  where subject_assessment.id = target_assessment_id
  for update;
  if not found or assessment_row.exam_id is null or assessment_row.workflow_status <> 'open' then
    raise exception using errcode = '23514', message = 'Only an open class examination subject can have its maximum score configured.';
  end if;
  if not exists (
    select 1
    from public.academic_exams as exam
    where exam.id = assessment_row.exam_id
      and exam.workflow_status = 'open'
  ) then
    raise exception using errcode = '23514', message = 'The examination is not open for marks entry.';
  end if;

  if actor_role = 'teacher' and not exists (
    select 1
    from public.classes as assessment_class
    join public.grade_teacher_allocations as allocation
      on allocation.academic_year_id = assessment_class.academic_year_id
     and allocation.grade_level = assessment_class.grade_level
     and allocation.subject_id = assessment_row.subject_id
     and allocation.teacher_profile_id = actor_id
     and allocation.status = 'active'
     and allocation.starts_on <= current_date
     and (allocation.ends_on is null or allocation.ends_on >= current_date)
     and (allocation.class_id is null or allocation.class_id = assessment_class.id)
    where assessment_class.id = assessment_row.class_id
  ) then
    raise exception using errcode = '42501', message = 'You may set a maximum only for a subject and class you are actively assigned to teach.';
  end if;

  if actor_role = 'teacher' and assessment_row.max_score_configured then
    raise exception using errcode = '23514', message = 'The subject maximum is already configured. Ask an academic administrator to change it.';
  end if;
  if exists (
    select 1
    from public.examination_marks as saved_mark
    where saved_mark.assessment_id = assessment_row.id
      and saved_mark.workflow_status = 'published'
  ) then
    raise exception using errcode = '23514', message = 'Published subject marks cannot have their maximum changed.';
  end if;
  if exists (
    select 1
    from public.examination_marks as saved_mark
    where saved_mark.assessment_id = assessment_row.id
      and saved_mark.score > target_max_score
  ) then
    raise exception using errcode = '23514', message = 'The new maximum cannot be lower than a mark already saved for this subject.';
  end if;

  update public.assessments as subject_assessment
  set max_score = target_max_score,
      max_score_configured = true,
      updated_at = now()
  where subject_assessment.id = assessment_row.id;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    actor_id,
    'academic_subject_maximum_set',
    'assessments',
    assessment_row.id,
    jsonb_build_object(
      'exam_id', assessment_row.exam_id,
      'subject_id', assessment_row.subject_id,
      'max_score', target_max_score
    )
  );
end;
$$;

revoke all on function public.set_academic_assessment_maximum(uuid, numeric) from public, anon;
grant execute on function public.set_academic_assessment_maximum(uuid, numeric) to authenticated;

commit;
