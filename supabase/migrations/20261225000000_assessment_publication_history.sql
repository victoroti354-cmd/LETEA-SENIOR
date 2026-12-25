begin;

alter table public.assessments
  add column if not exists examination_kind text not null default 'other',
  add column if not exists starts_on date,
  add column if not exists ends_on date;

alter table public.assessments
  add constraint assessments_examination_kind_check
  check (examination_kind in ('opener','mid_term','end_term','continuous','mock','other'));

alter table public.assessments
  add constraint assessments_examination_dates_check
  check (starts_on is null or ends_on is null or ends_on >= starts_on);

insert into public.academic_assessment_types (code, name)
values
  ('opener', 'Opener assessment'),
  ('mid_term', 'Mid-term examination'),
  ('end_term', 'End-term examination'),
  ('mock', 'Mock examination')
on conflict (code) do nothing;

create table if not exists public.assessment_grading_scales (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  grade_level text not null check (grade_level in ('Grade 10','Grade 11','Grade 12')),
  name text not null,
  version integer not null check (version > 0),
  status text not null default 'draft' check (status in ('draft','active','retired')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academic_year_id, grade_level, version)
);

create unique index if not exists assessment_grading_scales_one_active_idx
  on public.assessment_grading_scales (academic_year_id, grade_level)
  where status = 'active';
drop trigger if exists assessment_grading_scales_updated_at on public.assessment_grading_scales;
create trigger assessment_grading_scales_updated_at before update on public.assessment_grading_scales
for each row execute function public.set_updated_at();

create table if not exists public.assessment_grading_scale_levels (
  id uuid primary key default gen_random_uuid(),
  grading_scale_id uuid not null references public.assessment_grading_scales(id) on delete restrict,
  label text not null,
  description text,
  min_percent numeric(6,3) not null check (min_percent between 0 and 100),
  max_percent numeric(6,3) not null check (max_percent between 0 and 100),
  points numeric(7,2),
  remark text,
  sort_order integer not null check (sort_order > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (max_percent >= min_percent),
  unique (grading_scale_id, sort_order)
);
drop trigger if exists assessment_grading_scale_levels_updated_at on public.assessment_grading_scale_levels;
create trigger assessment_grading_scale_levels_updated_at before update on public.assessment_grading_scale_levels
for each row execute function public.set_updated_at();

alter table public.assessments
  add column if not exists grading_scale_id uuid references public.assessment_grading_scales(id) on delete restrict;
alter table public.examination_marks
  add column if not exists grade_label text,
  add column if not exists grade_points numeric(7,2),
  add column if not exists grade_remark text;

alter table public.assessment_grading_scales enable row level security;
alter table public.assessment_grading_scale_levels enable row level security;
grant select, insert, update, delete on public.assessment_grading_scales,
  public.assessment_grading_scale_levels to authenticated;

drop policy if exists assessment_grading_scales_read on public.assessment_grading_scales;
create policy assessment_grading_scales_read on public.assessment_grading_scales
for select to authenticated using (true);
drop policy if exists assessment_grading_scales_manage on public.assessment_grading_scales;
create policy assessment_grading_scales_manage on public.assessment_grading_scales
for all to authenticated
using (public.current_app_role() in ('academics_admin','admin'))
with check (public.current_app_role() in ('academics_admin','admin'));
drop policy if exists assessment_grading_scale_levels_read on public.assessment_grading_scale_levels;
create policy assessment_grading_scale_levels_read on public.assessment_grading_scale_levels
for select to authenticated using (true);
drop policy if exists assessment_grading_scale_levels_manage on public.assessment_grading_scale_levels;
create policy assessment_grading_scale_levels_manage on public.assessment_grading_scale_levels
for all to authenticated
using (public.current_app_role() in ('academics_admin','admin'))
with check (public.current_app_role() in ('academics_admin','admin'));

create or replace function public.validate_assessment_grading_scale_level()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  target_scale_id uuid;
  target_min numeric(6,3);
  target_max numeric(6,3);
begin
  if tg_op = 'DELETE' then
    target_scale_id := old.grading_scale_id;
  else
    target_scale_id := new.grading_scale_id;
  end if;
  if tg_op = 'DELETE' then
    target_min := old.min_percent;
    target_max := old.max_percent;
  else
    target_min := new.min_percent;
    target_max := new.max_percent;
  end if;

  if exists (
    select 1
    from public.assessments as assessment
    where assessment.grading_scale_id = target_scale_id
  ) then
    raise exception using errcode = '23514', message = 'A grading scale linked to an assessment is version-locked. Create a new version to change its levels.';
  end if;
  if tg_op <> 'DELETE' and exists (
    select 1
    from public.assessment_grading_scale_levels as existing
    where existing.grading_scale_id = target_scale_id
      and existing.id is distinct from new.id
      and numrange(existing.min_percent, existing.max_percent, '[]')
        && numrange(target_min, target_max, '[]')
  ) then
    raise exception using errcode = '23514', message = 'Grading level score ranges cannot overlap.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.validate_assessment_grading_scale_level() from public, anon, authenticated;
drop trigger if exists assessment_grading_scale_levels_validate on public.assessment_grading_scale_levels;
create trigger assessment_grading_scale_levels_validate
before insert or update or delete on public.assessment_grading_scale_levels
for each row execute function public.validate_assessment_grading_scale_level();

create or replace function public.activate_assessment_grading_scale(target_scale_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  target_scale public.assessment_grading_scales%rowtype;
  previous_scale_id uuid;
  level_count integer;
begin
  if public.current_app_role() not in ('academics_admin','admin') then
    raise exception using errcode = '42501', message = 'Only an academic administrator may activate a grading scale.';
  end if;
  select * into target_scale
  from public.assessment_grading_scales
  where id = target_scale_id and status = 'draft'
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'A draft grading scale was not found.';
  end if;
  select count(*) into level_count
  from public.assessment_grading_scale_levels
  where grading_scale_id = target_scale_id;
  if level_count = 0 then
    raise exception using errcode = '23514', message = 'Add at least one configured grading level before activation.';
  end if;
  select id into previous_scale_id
  from public.assessment_grading_scales
  where academic_year_id = target_scale.academic_year_id
    and grade_level = target_scale.grade_level
    and status = 'active';
  update public.assessment_grading_scales
  set status = 'retired', updated_at = now()
  where academic_year_id = target_scale.academic_year_id
    and grade_level = target_scale.grade_level
    and status = 'active';
  update public.assessment_grading_scales
  set status = 'active', updated_at = now()
  where id = target_scale_id;
  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'academic_grading_scale_activated',
    'assessment_grading_scales',
    target_scale_id,
    jsonb_build_object(
      'previous_scale_id', previous_scale_id,
      'academic_year_id', target_scale.academic_year_id,
      'grade_level', target_scale.grade_level,
      'version', target_scale.version
    )
  );
end;
$$;
revoke all on function public.activate_assessment_grading_scale(uuid) from public, anon;
grant execute on function public.activate_assessment_grading_scale(uuid) to authenticated;

create or replace function public.validate_academic_assessment_scope()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  class_year_id uuid;
  class_grade text;
  term_year_id uuid;
  grading_scale public.assessment_grading_scales%rowtype;
begin
  select school_class.academic_year_id, school_class.grade_level
  into class_year_id, class_grade
  from public.classes as school_class
  where school_class.id = new.class_id;
  select term.academic_year_id into term_year_id
  from public.terms as term
  where term.id = new.term_id;

  if class_year_id is null or term_year_id is null then
    raise exception using errcode = '23503', message = 'Choose an existing class and academic term.';
  end if;
  if class_year_id <> term_year_id then
    raise exception using errcode = '23514', message = 'The class and assessment term must belong to the same academic year.';
  end if;
  if class_grade is not null
    and not exists (
      select 1
      from public.grade_subject_offerings as offering
      where offering.academic_year_id = class_year_id
        and offering.grade_level = class_grade
        and offering.subject_id = new.subject_id
        and offering.is_active
    ) then
    raise exception using errcode = '23514', message = 'The subject is not offered for this grade and academic year.';
  end if;
  if new.grading_scale_id is not null then
    select * into grading_scale
    from public.assessment_grading_scales
    where id = new.grading_scale_id and status = 'active';
    if not found
      or grading_scale.academic_year_id <> term_year_id
      or (class_grade is not null and grading_scale.grade_level <> class_grade) then
      raise exception using errcode = '23514', message = 'Choose an active grading scale for this assessment grade and academic year.';
    end if;
  end if;

  return new;
end;
$$;
revoke all on function public.validate_academic_assessment_scope() from public, anon, authenticated;
drop trigger if exists assessments_validate_academic_scope on public.assessments;
create trigger assessments_validate_academic_scope
before insert or update of class_id, subject_id, term_id, grading_scale_id on public.assessments
for each row execute function public.validate_academic_assessment_scope();

create table if not exists public.assessment_result_publication_history (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete restrict,
  action text not null check (action in ('published', 'unpublished')),
  actor_profile_id uuid not null references public.profiles(id) on delete restrict,
  reason text,
  total_students integer not null check (total_students >= 0),
  published_marks integer not null check (published_marks >= 0),
  incomplete_students integer not null check (incomplete_students >= 0),
  created_at timestamptz not null default now(),
  check (published_marks <= total_students)
);

create index if not exists assessment_result_publication_history_assessment_idx
  on public.assessment_result_publication_history (assessment_id, created_at desc);

alter table public.assessment_result_publication_history enable row level security;
revoke all on public.assessment_result_publication_history from anon, authenticated;
grant select on public.assessment_result_publication_history to authenticated;

drop policy if exists assessment_result_publication_history_academic_read
  on public.assessment_result_publication_history;
create policy assessment_result_publication_history_academic_read
on public.assessment_result_publication_history
for select to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin'));

create or replace function public.require_assessment_publication_workflow()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if old.workflow_status = 'approved'
    and new.workflow_status = 'published'
    and current_setting('app.apply_mark_amendment', true) is distinct from 'on' then
    raise exception using errcode = '42501', message = 'Publish assessment results through the audited publication workflow.';
  end if;
  return new;
end;
$$;
revoke all on function public.require_assessment_publication_workflow() from public, anon, authenticated;
drop trigger if exists examination_marks_require_audited_publication on public.examination_marks;
create trigger examination_marks_require_audited_publication
before update of workflow_status on public.examination_marks
for each row execute function public.require_assessment_publication_workflow();

create or replace function public.maintain_published_mark_grade()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  assessment_max numeric(7,2);
  scale_id uuid;
  selected_level public.assessment_grading_scale_levels%rowtype;
begin
  if current_setting('app.apply_mark_amendment', true) is distinct from 'on'
    and (
      new.grade_label is distinct from old.grade_label
      or new.grade_points is distinct from old.grade_points
      or new.grade_remark is distinct from old.grade_remark
    ) then
    raise exception using errcode = '42501', message = 'Grade details are calculated from the configured grading scale.';
  end if;

  if new.workflow_status = 'published' and new.score is distinct from old.score then
    select max_score, grading_scale_id into assessment_max, scale_id
    from public.assessments where id = new.assessment_id;
    if scale_id is not null then
      select * into selected_level
      from public.assessment_grading_scale_levels as level
      where level.grading_scale_id = scale_id
        and (new.score / assessment_max * 100) between level.min_percent and level.max_percent;
      if not found then
        raise exception using errcode = '23514', message = 'The amended score has no matching configured grading level.';
      end if;
      new.grade_label := selected_level.label;
      new.grade_points := selected_level.points;
      new.grade_remark := coalesce(selected_level.remark, selected_level.description);
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.maintain_published_mark_grade() from public, anon, authenticated;
drop trigger if exists examination_marks_maintain_published_grade on public.examination_marks;
create trigger examination_marks_maintain_published_grade
before update of score, grade_label, grade_points, grade_remark on public.examination_marks
for each row execute function public.maintain_published_mark_grade();

create or replace function public.transition_academic_assessment_marks(
  target_assessment_id uuid,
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
  assessment_row public.assessments%rowtype;
  actor_id uuid := (select auth.uid());
  actor_role text := public.current_app_role();
  affected_count integer := 0;
  total_students integer := 0;
  published_marks integer := 0;
  already_published_marks integer := 0;
  incomplete_students integer := 0;
  unmatched_marks integer := 0;
  cleaned_reason text := nullif(pg_catalog.btrim(transition_reason), '');
begin
  if actor_id is null then
    raise exception using errcode = '42501', message = 'Authentication is required.';
  end if;

  select * into assessment_row
  from public.assessments
  where id = target_assessment_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The assessment was not found.';
  end if;

  if actor_role = 'teacher' and target_status = 'submitted' then
    if assessment_row.workflow_status <> 'open'
      or (assessment_row.assigned_teacher_profile_id is not null
        and assessment_row.assigned_teacher_profile_id <> actor_id)
      or not public.can_teach_subject(assessment_row.class_id, assessment_row.subject_id) then
      raise exception using errcode = '42501', message = 'You are not assigned to submit marks for this assessment.';
    end if;

    update public.examination_marks
    set workflow_status = 'submitted',
        submitted_at = now()
    where assessment_id = target_assessment_id
      and recorded_by = actor_id
      and workflow_status in ('draft','returned');
    get diagnostics affected_count = row_count;
    if affected_count = 0 then
      raise exception using errcode = 'P0002', message = 'No draft marks are eligible for submission.';
    end if;
    return;
  end if;

  if actor_role not in ('academics_admin','admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may review or publish marks.';
  end if;

  if target_status = 'under_review' then
    update public.examination_marks
    set workflow_status = 'under_review'
    where assessment_id = target_assessment_id and workflow_status = 'submitted';
  elsif target_status = 'returned' then
    update public.examination_marks
    set workflow_status = 'returned'
    where assessment_id = target_assessment_id and workflow_status in ('submitted','under_review');
  elsif target_status = 'approved' then
    update public.examination_marks
    set workflow_status = 'approved',
        approved_by = actor_id,
        approved_at = now()
    where assessment_id = target_assessment_id and workflow_status = 'under_review';
  elsif target_status = 'published' then
    perform 1
    from public.examination_marks
    where assessment_id = target_assessment_id
    for update;

    select count(*) into total_students
    from (
      select id as student_id from public.students where class_id = assessment_row.class_id
      union
      select student_id from public.examination_marks where assessment_id = target_assessment_id
    ) as assessment_cohort;

    select
      count(*) filter (where workflow_status = 'approved'),
      count(*) filter (where workflow_status = 'published')
    into published_marks, already_published_marks
    from public.examination_marks
    where assessment_id = target_assessment_id;

    if published_marks = 0 then
      raise exception using errcode = '23514', message = 'Approve at least one mark before publishing results.';
    end if;
    if assessment_row.grading_scale_id is null then
      raise exception using errcode = '23514', message = 'Configure and assign a versioned grading scale before publishing results.';
    end if;

    incomplete_students := greatest(total_students - published_marks - already_published_marks, 0);
    if incomplete_students > 0 and not allow_incomplete then
      raise exception using errcode = '23514',
        message = pg_catalog.format('%s learners have missing or unapproved marks. Resolve them or provide an authorized incomplete-publication override and reason.', incomplete_students);
    end if;
    if incomplete_students > 0 and (cleaned_reason is null or pg_catalog.length(cleaned_reason) < 10) then
      raise exception using errcode = '22023', message = 'An incomplete-publication override requires a reason of at least 10 characters.';
    end if;

    select count(*) into unmatched_marks
    from public.examination_marks as mark
    where mark.assessment_id = target_assessment_id
      and mark.workflow_status = 'approved'
      and not exists (
        select 1
        from public.assessment_grading_scale_levels as level
        where level.grading_scale_id = assessment_row.grading_scale_id
          and (mark.score / assessment_row.max_score * 100)
            between level.min_percent and level.max_percent
      );
    if unmatched_marks > 0 then
      raise exception using errcode = '23514', message = 'The configured grading scale does not cover every approved score. Update the scale version before publishing.';
    end if;

    perform pg_catalog.set_config('app.apply_mark_amendment', 'on', true);
    update public.examination_marks as mark
    set workflow_status = 'published',
        published_at = now(),
        grade_label = level.label,
        grade_points = level.points,
        grade_remark = coalesce(level.remark, level.description)
    from public.assessment_grading_scale_levels as level
    where mark.assessment_id = target_assessment_id
      and mark.workflow_status = 'approved'
      and level.grading_scale_id = assessment_row.grading_scale_id
      and (mark.score / assessment_row.max_score * 100)
        between level.min_percent and level.max_percent;
    get diagnostics affected_count = row_count;
    perform pg_catalog.set_config('app.apply_mark_amendment', 'off', true);
    update public.assessments set workflow_status = 'published' where id = target_assessment_id;

    insert into public.assessment_result_publication_history (
      assessment_id, action, actor_profile_id, reason,
      total_students, published_marks, incomplete_students
    ) values (
      target_assessment_id, 'published', actor_id, cleaned_reason,
      total_students, affected_count + already_published_marks, incomplete_students
    );
    insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
    values (
      actor_id, 'assessment_results_published', 'assessments', target_assessment_id,
      jsonb_build_object(
        'published_marks', affected_count + already_published_marks,
        'total_students', total_students,
        'incomplete_students', incomplete_students,
        'override_reason', case when incomplete_students > 0 then cleaned_reason else null end
      )
    );
    return;
  elsif target_status = 'unpublished' then
    if assessment_row.workflow_status <> 'published' then
      raise exception using errcode = '23514', message = 'Only a published assessment can be unpublished.';
    end if;
    if cleaned_reason is null or pg_catalog.length(cleaned_reason) < 10 then
      raise exception using errcode = '22023', message = 'Unpublishing results requires a reason of at least 10 characters.';
    end if;

    perform 1
    from public.examination_marks
    where assessment_id = target_assessment_id and workflow_status = 'published'
    for update;
    select count(*) into published_marks
    from public.examination_marks
    where assessment_id = target_assessment_id and workflow_status = 'published';
    select count(*) into total_students
    from (
      select id as student_id from public.students where class_id = assessment_row.class_id
      union
      select student_id from public.examination_marks where assessment_id = target_assessment_id
    ) as assessment_cohort;

    perform pg_catalog.set_config('app.apply_mark_amendment', 'on', true);
    update public.examination_marks
    set workflow_status = 'returned',
        published_at = null
    where assessment_id = target_assessment_id and workflow_status = 'published';
    get diagnostics affected_count = row_count;
    perform pg_catalog.set_config('app.apply_mark_amendment', 'off', true);
    update public.assessments set workflow_status = 'open' where id = target_assessment_id;

    insert into public.assessment_result_publication_history (
      assessment_id, action, actor_profile_id, reason,
      total_students, published_marks, incomplete_students
    ) values (
      target_assessment_id, 'unpublished', actor_id, cleaned_reason,
      total_students, published_marks, greatest(total_students - published_marks, 0)
    );
    insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
    values (
      actor_id, 'assessment_results_unpublished', 'assessments', target_assessment_id,
      jsonb_build_object('unpublished_marks', affected_count, 'reason', cleaned_reason)
    );
    return;
  else
    raise exception using errcode = '22023', message = 'The requested result workflow transition is invalid.';
  end if;

  get diagnostics affected_count = row_count;
  if affected_count = 0 then
    raise exception using errcode = 'P0002', message = 'No marks were eligible for this review transition.';
  end if;
end;
$$;

revoke all on function public.transition_academic_assessment_marks(uuid, text, boolean, text)
  from public, anon;
grant execute on function public.transition_academic_assessment_marks(uuid, text, boolean, text)
  to authenticated;

commit;
