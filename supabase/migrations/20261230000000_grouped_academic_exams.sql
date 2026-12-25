begin;

create table public.academic_exams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 150),
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  grade_level text not null check (grade_level in ('Grade 10','Grade 11','Grade 12')),
  class_id uuid not null references public.classes(id) on delete restrict,
  term_id uuid not null references public.terms(id) on delete restrict,
  assessment_type_id uuid not null references public.academic_assessment_types(id) on delete restrict,
  examination_kind text not null check (examination_kind in ('opener','mid_term','end_term','continuous','mock','other')),
  grading_scale_id uuid not null references public.assessment_grading_scales(id) on delete restrict,
  max_score numeric(7,2) not null check (max_score > 0),
  workflow_status text not null default 'open' check (workflow_status in ('open','published')),
  created_by uuid not null references public.profiles(id) on delete restrict,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.assessments
  add column if not exists exam_id uuid references public.academic_exams(id) on delete set null;
create index if not exists assessments_exam_id_idx on public.assessments(exam_id) where exam_id is not null;

alter table public.academic_exams enable row level security;
revoke all on public.academic_exams from public, anon, authenticated;
grant select on public.academic_exams to authenticated;

create policy academic_exams_read_admin on public.academic_exams
for select to authenticated
using (public.current_app_role() in ('academics_admin','admin','system_super_admin'));

create policy academic_exams_read_teacher on public.academic_exams
for select to authenticated
using (
  public.current_app_role() = 'teacher'
  and exists (
    select 1
    from public.assessments assessment
    where assessment.exam_id = academic_exams.id
      and public.can_teach_subject(assessment.class_id, assessment.subject_id)
  )
);

drop trigger if exists academic_exams_updated_at on public.academic_exams;
create trigger academic_exams_updated_at before update on public.academic_exams
for each row execute function public.set_updated_at();

create or replace function public.create_academic_exam(
  target_name text,
  target_class_id uuid,
  target_subject_ids uuid[],
  target_term_id uuid,
  target_assessment_type_id uuid,
  target_examination_kind text,
  target_grading_scale_id uuid,
  target_max_score numeric
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role text := public.current_app_role();
  class_row public.classes%rowtype;
  term_row public.terms%rowtype;
  assessment_type_row public.academic_assessment_types%rowtype;
  grading_scale_row public.assessment_grading_scales%rowtype;
  subject_id uuid;
  exam_id uuid;
  subject_count integer;
begin
  if actor_id is null or actor_role is null or actor_role not in ('academics_admin','admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may create exams.';
  end if;
  if target_name is null or length(btrim(target_name)) not between 1 and 150 then
    raise exception using errcode = '22023', message = 'Enter an exam name of 1 to 150 characters.';
  end if;
  if target_max_score is null or target_max_score <= 0 or target_max_score > 10000 then
    raise exception using errcode = '22023', message = 'Maximum score must be greater than zero and at most 10,000.';
  end if;
  if target_examination_kind not in ('opener','mid_term','end_term','continuous','mock','other') then
    raise exception using errcode = '22023', message = 'Choose a supported examination type.';
  end if;
  if coalesce(cardinality(target_subject_ids), 0) not between 1 and 200
    or array_position(target_subject_ids, null) is not null then
    raise exception using errcode = '22023', message = 'Select between 1 and 200 subjects.';
  end if;
  select count(distinct chosen_subject_id) into subject_count
  from unnest(target_subject_ids) as chosen(chosen_subject_id);
  if subject_count <> cardinality(target_subject_ids) then
    raise exception using errcode = '22023', message = 'Choose each subject only once.';
  end if;

  select * into class_row
  from public.classes
  where id = target_class_id and is_active
  for share;
  if not found then
    raise exception using errcode = 'P0002', message = 'Choose an active class.';
  end if;
  if class_row.grade_level not in ('Grade 10','Grade 11','Grade 12') then
    raise exception using errcode = '23514', message = 'Exams are limited to Grade 10, Grade 11 and Grade 12 classes.';
  end if;

  select * into term_row
  from public.terms
  where id = target_term_id
  for share;
  if not found or term_row.academic_year_id <> class_row.academic_year_id then
    raise exception using errcode = '23514', message = 'The class and term must belong to the same academic year.';
  end if;

  select * into assessment_type_row
  from public.academic_assessment_types
  where id = target_assessment_type_id and is_active
  for share;
  if not found then
    raise exception using errcode = '23514', message = 'Select an active exam component/type.';
  end if;

  select * into grading_scale_row
  from public.assessment_grading_scales
  where id = target_grading_scale_id
    and academic_year_id = class_row.academic_year_id
    and grade_level = class_row.grade_level
    and status = 'active'
  for share;
  if not found then
    raise exception using errcode = '23514', message = 'Choose an active grading scale for the selected grade and academic year.';
  end if;

  foreach subject_id in array target_subject_ids loop
    if not exists (
      select 1 from public.subjects subject
      where subject.id = subject_id and subject.is_active
    ) then
      raise exception using errcode = '23514', message = 'Every selected subject must be active.';
    end if;
    if not exists (
      select 1
      from public.grade_subject_offerings offering
      where offering.academic_year_id = class_row.academic_year_id
        and offering.grade_level = class_row.grade_level
        and offering.subject_id = subject_id
        and offering.is_active
        and offering.approval_status = 'approved'
      union all
      select 1
      from public.curriculum_subject_assignments assignment
      where assignment.grade_level = class_row.grade_level
        and assignment.subject_id = subject_id
    ) then
      raise exception using errcode = '23514', message = 'A selected subject is not configured in the central curriculum or approved offerings for this grade and academic year.';
    end if;
  end loop;

  insert into public.academic_exams (
    name, academic_year_id, grade_level, class_id, term_id,
    assessment_type_id, examination_kind, grading_scale_id, max_score, created_by
  ) values (
    btrim(target_name), class_row.academic_year_id, class_row.grade_level, class_row.id,
    term_row.id, assessment_type_row.id, target_examination_kind,
    grading_scale_row.id, target_max_score, actor_id
  ) returning id into exam_id;

  insert into public.assessments (
    class_id, subject_id, term_id, name, max_score, assessed_on, assessment_type_id,
    examination_kind, starts_on, ends_on, grading_scale_id, deadline_at, instructions,
    assigned_teacher_profile_id, workflow_status, exam_id
  )
  select
    class_row.id, chosen.subject_id, term_row.id, btrim(target_name), target_max_score,
    current_date, assessment_type_row.id, target_examination_kind, null, null,
    grading_scale_row.id, null, null, null, 'open', exam_id
  from unnest(target_subject_ids) as chosen(subject_id);

  return exam_id;
end;
$$;
revoke all on function public.create_academic_exam(text,uuid,uuid[],uuid,uuid,text,uuid,numeric) from public, anon;
grant execute on function public.create_academic_exam(text,uuid,uuid[],uuid,uuid,text,uuid,numeric) to authenticated;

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

  select * into exam_row from public.academic_exams where id = target_exam_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The exam was not found.';
  end if;
  if (target_status = 'published' and exam_row.workflow_status = 'published')
    or (target_status = 'unpublished' and exam_row.workflow_status <> 'published') then
    raise exception using errcode = '23514', message = 'The exam is not in a state that supports this transition.';
  end if;

  select count(*) into assessment_count
  from public.assessments
  where exam_id = exam_row.id;
  if assessment_count = 0 then
    raise exception using errcode = '23514', message = 'This exam has no subject mark sheets.';
  end if;

  for assessment_row in
    select id, workflow_status
    from public.assessments
    where exam_id = exam_row.id
    order by subject_id
    for update
  loop
    if target_status = 'published' and assessment_row.workflow_status <> 'published' then
      perform public.transition_academic_assessment_marks(
        assessment_row.id,
        'published',
        coalesce(allow_incomplete, false),
        cleaned_reason
      );
    elsif target_status = 'unpublished' and assessment_row.workflow_status = 'published' then
      perform public.transition_academic_assessment_marks(
        assessment_row.id,
        'unpublished',
        false,
        cleaned_reason
      );
    end if;
  end loop;

  update public.academic_exams
  set workflow_status = case when target_status = 'published' then 'published' else 'open' end,
      published_at = case when target_status = 'published' then now() else null end
  where id = exam_row.id;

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
revoke all on function public.transition_academic_exam(uuid,text,boolean,text) from public, anon;
grant execute on function public.transition_academic_exam(uuid,text,boolean,text) to authenticated;

commit;
