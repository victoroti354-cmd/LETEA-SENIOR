begin;

alter table public.academic_exams
  alter column assessment_type_id drop not null,
  alter column max_score drop not null;

alter table public.assessments
  add column if not exists max_score_configured boolean not null default true;

create table if not exists public.assessment_student_roster (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (assessment_id, student_id)
);
create index if not exists assessment_student_roster_student_idx
  on public.assessment_student_roster (student_id, assessment_id);

alter table public.assessment_student_roster enable row level security;
revoke all on public.assessment_student_roster from public, anon, authenticated;
grant select on public.assessment_student_roster to authenticated;
drop policy if exists assessment_student_roster_read on public.assessment_student_roster;
create policy assessment_student_roster_read
on public.assessment_student_roster for select to authenticated
using (
  public.current_app_role() in ('academics_admin','admin','system_super_admin')
  or (
    public.current_app_role() = 'teacher'
    and exists (
      select 1
      from public.assessments as roster_assessment
      where roster_assessment.id = assessment_student_roster.assessment_id
        and public.can_teach_subject(roster_assessment.class_id, roster_assessment.subject_id)
    )
  )
);

insert into public.assessment_student_roster (assessment_id, student_id)
select assessment.id, selection.student_id
from public.assessments as assessment
join public.terms as assessment_term on assessment_term.id = assessment.term_id
join public.students as enrolled_student on enrolled_student.class_id = assessment.class_id
join public.student_subject_selections as selection
  on selection.student_id = enrolled_student.id
 and selection.subject_id = assessment.subject_id
 and selection.academic_year_id = assessment_term.academic_year_id
 and selection.status = 'current'
on conflict (assessment_id, student_id) do nothing;

create or replace function public.sync_student_subject_to_assessment_rosters()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.status <> 'current' then
    delete from public.assessment_student_roster as roster
    using public.assessments as assessment, public.terms as assessment_term
    where roster.assessment_id = assessment.id
      and assessment_term.id = assessment.term_id
      and assessment.subject_id = new.subject_id
      and assessment_term.academic_year_id = new.academic_year_id
      and assessment.workflow_status = 'open'
      and roster.student_id = new.student_id
      and not exists (
        select 1 from public.examination_marks as saved_mark
        where saved_mark.assessment_id = assessment.id
          and saved_mark.student_id = new.student_id
      );
    return new;
  end if;

  insert into public.assessment_student_roster (assessment_id, student_id)
  select assessment.id, learner.id
  from public.students as learner
  join public.classes as learner_class on learner_class.id = learner.class_id
  join public.assessments as assessment
    on assessment.class_id = learner.class_id
   and assessment.subject_id = new.subject_id
  join public.terms as assessment_term
    on assessment_term.id = assessment.term_id
   and assessment_term.academic_year_id = new.academic_year_id
  where learner.id = new.student_id
    and assessment.workflow_status = 'open'
  on conflict (assessment_id, student_id) do nothing;
  return new;
end;
$$;
revoke all on function public.sync_student_subject_to_assessment_rosters() from public, anon, authenticated;
drop trigger if exists student_subject_selections_sync_assessment_rosters on public.student_subject_selections;
create trigger student_subject_selections_sync_assessment_rosters
after insert or update of status, academic_year_id, subject_id, student_id
on public.student_subject_selections
for each row execute function public.sync_student_subject_to_assessment_rosters();

create or replace function public.sync_student_placement_to_assessment_rosters()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.class_id is null then
    delete from public.assessment_student_roster as roster
    using public.assessments as assessment
    where roster.assessment_id = assessment.id
      and assessment.class_id = old.class_id
      and assessment.workflow_status = 'open'
      and roster.student_id = new.id
      and not exists (
        select 1 from public.examination_marks as saved_mark
        where saved_mark.assessment_id = assessment.id
          and saved_mark.student_id = new.id
      );
    return new;
  end if;

  delete from public.assessment_student_roster as roster
  using public.assessments as assessment
  where roster.assessment_id = assessment.id
    and assessment.class_id = old.class_id
    and assessment.workflow_status = 'open'
    and roster.student_id = new.id
    and not exists (
      select 1 from public.examination_marks as saved_mark
      where saved_mark.assessment_id = assessment.id
        and saved_mark.student_id = new.id
    );

  insert into public.assessment_student_roster (assessment_id, student_id)
  select assessment.id, new.id
  from public.classes as learner_class
  join public.student_subject_selections as selection
    on selection.student_id = new.id
   and selection.academic_year_id = learner_class.academic_year_id
   and selection.status = 'current'
  join public.assessments as assessment
    on assessment.class_id = new.class_id
   and assessment.subject_id = selection.subject_id
  join public.terms as assessment_term
    on assessment_term.id = assessment.term_id
   and assessment_term.academic_year_id = selection.academic_year_id
  where learner_class.id = new.class_id
    and assessment.workflow_status = 'open'
  on conflict (assessment_id, student_id) do nothing;
  return new;
end;
$$;
revoke all on function public.sync_student_placement_to_assessment_rosters() from public, anon, authenticated;
drop trigger if exists students_sync_assessment_rosters on public.students;
create trigger students_sync_assessment_rosters
after update of class_id on public.students
for each row
when (new.class_id is distinct from old.class_id)
execute function public.sync_student_placement_to_assessment_rosters();

create or replace function public.create_class_academic_exam(
  target_name text,
  target_academic_year_id uuid,
  target_grade_level text,
  target_class_id uuid,
  target_term_id uuid,
  target_examination_kind text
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
  grading_scale_row public.assessment_grading_scales%rowtype;
  created_exam_id uuid;
  approved_subject_count integer;
begin
  if actor_id is null or actor_role is null
    or actor_role not in ('academics_admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may create class examinations.';
  end if;
  if target_name is null or length(btrim(target_name)) not between 1 and 150 then
    raise exception using errcode = '22023', message = 'Enter an examination name of 1 to 150 characters.';
  end if;
  if target_examination_kind not in ('opener','mid_term','end_term','continuous','mock','other') then
    raise exception using errcode = '22023', message = 'Choose a supported examination type.';
  end if;

  select * into class_row
  from public.classes as school_class
  where school_class.id = target_class_id and school_class.is_active
  for share;
  if not found or class_row.grade_level is distinct from target_grade_level
    or class_row.academic_year_id is distinct from target_academic_year_id then
    raise exception using errcode = '23514', message = 'Choose an active class matching the selected grade and academic year.';
  end if;
  if class_row.grade_level not in ('Grade 10','Grade 11','Grade 12') then
    raise exception using errcode = '23514', message = 'Examinations are currently configured for Grade 10, Grade 11 and Grade 12.';
  end if;

  select * into term_row
  from public.terms as school_term
  where school_term.id = target_term_id
  for share;
  if not found or term_row.academic_year_id is distinct from class_row.academic_year_id then
    raise exception using errcode = '23514', message = 'The selected term must belong to the selected academic year.';
  end if;

  select * into grading_scale_row
  from public.assessment_grading_scales as grading_scale
  where grading_scale.academic_year_id = class_row.academic_year_id
    and grading_scale.grade_level = class_row.grade_level
    and grading_scale.status = 'active'
  order by grading_scale.version desc, grading_scale.created_at desc
  limit 1
  for share;
  if not found then
    raise exception using errcode = '23514', message = 'An approved grading scale must be configured for this grade and academic year.';
  end if;

  select count(*) into approved_subject_count
  from public.grade_subject_offerings as offering
  join public.subjects as approved_subject
    on approved_subject.id = offering.subject_id
   and approved_subject.is_active
  where offering.academic_year_id = class_row.academic_year_id
    and offering.grade_level = class_row.grade_level
    and offering.is_active
    and offering.approval_status = 'approved';
  if approved_subject_count = 0 then
    raise exception using errcode = '23514', message = 'No approved subjects are available for this grade and academic year.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    class_row.id::text || ':' || term_row.id::text || ':' || lower(btrim(target_name)) || ':' || target_examination_kind,
    81923
  ));
  if exists (
    select 1 from public.academic_exams as existing_exam
    where existing_exam.class_id = class_row.id
      and existing_exam.term_id = term_row.id
      and lower(existing_exam.name) = lower(btrim(target_name))
      and existing_exam.examination_kind = target_examination_kind
  ) then
    raise exception using errcode = '23505', message = 'An examination with this name and type already exists for the selected class and term.';
  end if;

  insert into public.academic_exams (
    name, academic_year_id, grade_level, class_id, term_id,
    assessment_type_id, examination_kind, grading_scale_id, max_score, created_by
  ) values (
    btrim(target_name), class_row.academic_year_id, class_row.grade_level, class_row.id,
    term_row.id, null, target_examination_kind, grading_scale_row.id, null, actor_id
  ) returning id into created_exam_id;

  insert into public.assessments (
    class_id, subject_id, term_id, name, max_score, max_score_configured,
    assessed_on, assessment_type_id, examination_kind, grading_scale_id,
    workflow_status, exam_id
  )
  select
    class_row.id, offering.subject_id, term_row.id, btrim(target_name), 100, false,
    current_date, null, target_examination_kind, grading_scale_row.id,
    'open', created_exam_id
  from public.grade_subject_offerings as offering
  join public.subjects as approved_subject
    on approved_subject.id = offering.subject_id
   and approved_subject.is_active
  where offering.academic_year_id = class_row.academic_year_id
    and offering.grade_level = class_row.grade_level
    and offering.is_active
    and offering.approval_status = 'approved';

  insert into public.assessment_student_roster (assessment_id, student_id)
  select assessment.id, learner.id
  from public.assessments as assessment
  join public.students as learner on learner.class_id = assessment.class_id
  join public.student_subject_selections as selection
    on selection.student_id = learner.id
   and selection.subject_id = assessment.subject_id
   and selection.academic_year_id = class_row.academic_year_id
   and selection.status = 'current'
  where assessment.exam_id = created_exam_id
  on conflict (assessment_id, student_id) do nothing;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    actor_id, 'class_academic_exam_created', 'academic_exams', created_exam_id,
    jsonb_build_object(
      'class_id', class_row.id,
      'academic_year_id', class_row.academic_year_id,
      'grade_level', class_row.grade_level,
      'term_id', term_row.id,
      'subject_count', approved_subject_count
    )
  );
  return created_exam_id;
end;
$$;
revoke all on function public.create_class_academic_exam(text,uuid,text,uuid,uuid,text) from public, anon;
grant execute on function public.create_class_academic_exam(text,uuid,text,uuid,uuid,text) to authenticated;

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
    or actor_role not in ('academics_admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may set subject maxima.';
  end if;
  if target_max_score is null or target_max_score <= 0 or target_max_score > 10000 then
    raise exception using errcode = '22023', message = 'Subject maximum must be greater than zero and at most 10,000.';
  end if;

  select * into assessment_row
  from public.assessments as subject_assessment
  where subject_assessment.id = target_assessment_id
  for update;
  if not found or assessment_row.exam_id is null or assessment_row.workflow_status <> 'open' then
    raise exception using errcode = '23514', message = 'Only an open class examination subject can have its maximum score configured.';
  end if;
  if exists (
    select 1 from public.examination_marks as saved_mark
    where saved_mark.assessment_id = assessment_row.id
      and saved_mark.workflow_status = 'published'
  ) then
    raise exception using errcode = '23514', message = 'Published subject marks cannot have their maximum changed.';
  end if;
  if exists (
    select 1 from public.examination_marks as saved_mark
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
    actor_id, 'academic_subject_maximum_set', 'assessments', assessment_row.id,
    jsonb_build_object('exam_id', assessment_row.exam_id, 'subject_id', assessment_row.subject_id, 'max_score', target_max_score)
  );
end;
$$;
revoke all on function public.set_academic_assessment_maximum(uuid,numeric) from public, anon;
grant execute on function public.set_academic_assessment_maximum(uuid,numeric) to authenticated;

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
  zero_count integer := 0;
  total_students integer := 0;
  published_marks integer := 0;
  already_published_marks integer := 0;
  incomplete_students integer := 0;
  unmatched_marks integer := 0;
  cleaned_reason text := nullif(btrim(transition_reason), '');
begin
  if actor_id is null then
    raise exception using errcode = '42501', message = 'Authentication is required.';
  end if;
  select * into assessment_row
  from public.assessments as subject_assessment
  where subject_assessment.id = target_assessment_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The assessment was not found.';
  end if;

  if actor_role = 'teacher' and target_status = 'submitted' then
    if assessment_row.workflow_status <> 'open'
      or (assessment_row.assigned_teacher_profile_id is not null and assessment_row.assigned_teacher_profile_id <> actor_id)
      or not public.can_teach_subject(assessment_row.class_id, assessment_row.subject_id) then
      raise exception using errcode = '42501', message = 'You are not assigned to submit marks for this assessment.';
    end if;
    update public.examination_marks as saved_mark
    set workflow_status = 'submitted', submitted_at = now()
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
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may review or publish marks.';
  end if;

  if target_status = 'under_review' then
    update public.examination_marks set workflow_status = 'under_review'
    where assessment_id = target_assessment_id and workflow_status = 'submitted';
  elsif target_status = 'returned' then
    update public.examination_marks set workflow_status = 'returned'
    where assessment_id = target_assessment_id and workflow_status in ('submitted','under_review');
  elsif target_status = 'approved' then
    update public.examination_marks
    set workflow_status = 'approved', approved_by = actor_id, approved_at = now()
    where assessment_id = target_assessment_id and workflow_status = 'under_review';
  elsif target_status = 'published' then
    if not assessment_row.max_score_configured then
      raise exception using errcode = '23514', message = 'Set the subject maximum before publishing results.';
    end if;
    perform 1 from public.examination_marks
    where assessment_id = target_assessment_id
    for update;
    select count(*) into total_students
    from (
      select roster.student_id
      from public.assessment_student_roster as roster
      where roster.assessment_id = target_assessment_id
      union
      select saved_mark.student_id
      from public.examination_marks as saved_mark
      where saved_mark.assessment_id = target_assessment_id
    ) as subject_cohort;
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
      raise exception using errcode = '23514', message = 'Configure and assign a grading scale before publishing results.';
    end if;
    incomplete_students := greatest(total_students - published_marks - already_published_marks, 0);
    if incomplete_students > 0 and not allow_incomplete then
      raise exception using errcode = '23514', message = format('%s enrolled learners have missing or unapproved marks. Resolve them or provide an authorized incomplete-publication override and reason.', incomplete_students);
    end if;
    if incomplete_students > 0 and (cleaned_reason is null or length(cleaned_reason) < 10) then
      raise exception using errcode = '22023', message = 'An incomplete-publication override requires a reason of at least 10 characters.';
    end if;

    select count(*) into unmatched_marks
    from public.examination_marks as saved_mark
    where saved_mark.assessment_id = target_assessment_id
      and saved_mark.workflow_status = 'approved'
      and saved_mark.score <> 0
      and not exists (
        select 1 from public.assessment_grading_scale_levels as scale_level
        where scale_level.grading_scale_id = assessment_row.grading_scale_id
          and floor(saved_mark.score / assessment_row.max_score * 100) between scale_level.min_percent and scale_level.max_percent
      );
    if unmatched_marks > 0 then
      raise exception using errcode = '23514', message = 'The configured grading scale does not cover every approved positive score. Update the scale version before publishing.';
    end if;

    perform set_config('app.apply_mark_amendment', 'on', true);
    update public.examination_marks as saved_mark
    set workflow_status = 'published',
        published_at = now(),
        grade_label = scale_level.label,
        grade_points = scale_level.points,
        grade_remark = coalesce(scale_level.remark, scale_level.description)
    from public.assessment_grading_scale_levels as scale_level
    where saved_mark.assessment_id = target_assessment_id
      and saved_mark.workflow_status = 'approved'
      and saved_mark.score <> 0
      and scale_level.grading_scale_id = assessment_row.grading_scale_id
      and floor(saved_mark.score / assessment_row.max_score * 100) between scale_level.min_percent and scale_level.max_percent;
    get diagnostics affected_count = row_count;
    update public.examination_marks
    set workflow_status = 'published',
        published_at = now(),
        grade_label = 'BE0',
        grade_points = 0,
        grade_remark = 'Zero score; below the lowest positive CBE band'
    where assessment_id = target_assessment_id
      and workflow_status = 'approved'
      and score = 0;
    get diagnostics zero_count = row_count;
    affected_count := affected_count + zero_count;
    perform set_config('app.apply_mark_amendment', 'off', true);
    update public.assessments set workflow_status = 'published' where id = target_assessment_id;
    insert into public.assessment_result_publication_history (
      assessment_id, action, actor_profile_id, reason, total_students, published_marks, incomplete_students
    ) values (
      target_assessment_id, 'published', actor_id, cleaned_reason, total_students,
      affected_count + already_published_marks, incomplete_students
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
    if cleaned_reason is null or length(cleaned_reason) < 10 then
      raise exception using errcode = '22023', message = 'Unpublishing results requires a reason of at least 10 characters.';
    end if;
    perform 1 from public.examination_marks
    where assessment_id = target_assessment_id and workflow_status = 'published'
    for update;
    select count(*) into published_marks
    from public.examination_marks
    where assessment_id = target_assessment_id and workflow_status = 'published';
    select count(*) into total_students
    from (
      select roster.student_id
      from public.assessment_student_roster as roster
      where roster.assessment_id = target_assessment_id
      union
      select saved_mark.student_id
      from public.examination_marks as saved_mark
      where saved_mark.assessment_id = target_assessment_id
    ) as subject_cohort;
    perform set_config('app.apply_mark_amendment', 'on', true);
    update public.examination_marks set workflow_status = 'returned', published_at = null
    where assessment_id = target_assessment_id and workflow_status = 'published';
    get diagnostics affected_count = row_count;
    perform set_config('app.apply_mark_amendment', 'off', true);
    update public.assessments set workflow_status = 'open' where id = target_assessment_id;
    insert into public.assessment_result_publication_history (
      assessment_id, action, actor_profile_id, reason, total_students, published_marks, incomplete_students
    ) values (
      target_assessment_id, 'unpublished', actor_id, cleaned_reason, total_students,
      published_marks, greatest(total_students - published_marks, 0)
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
revoke all on function public.transition_academic_assessment_marks(uuid,text,boolean,text) from public, anon, authenticated;
grant execute on function public.transition_academic_assessment_marks(uuid,text,boolean,text) to authenticated;

commit;
