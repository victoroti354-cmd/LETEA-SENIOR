alter table public.grade_subject_offerings
  add column if not exists approval_status text not null default 'pending',
  add column if not exists approved_by uuid references public.profiles(id) on delete set null,
  add column if not exists approved_at timestamptz,
  add column if not exists rejection_reason text;

alter table public.examination_marks
  drop constraint if exists examination_marks_workflow_status_check;
alter table public.examination_marks
  add constraint examination_marks_workflow_status_check
  check (workflow_status in ('draft','submitted','under_review','returned','approved','published','voided'));

alter table public.assessment_mark_amendments
  add column if not exists proposed_action text not null default 'score_change';
alter table public.assessment_mark_amendments
  add constraint assessment_mark_amendments_proposed_action_check
  check (proposed_action in ('score_change','void'));
alter table public.assessment_mark_amendments
  add constraint assessment_mark_amendments_void_score_unchanged_check
  check (proposed_action <> 'void' or proposed_score = original_score);

alter table public.grade_subject_offerings
  add constraint grade_subject_offerings_approval_status_check
  check (approval_status in ('pending','approved','rejected','inactive'));

update public.grade_subject_offerings
set approval_status = case when is_active then 'approved' else 'inactive' end,
    approved_by = case when is_active then configured_by else null end,
    approved_at = case when is_active then created_at else null end
where approval_status = 'pending';

create table if not exists public.academic_configuration_requests (
  id uuid primary key default gen_random_uuid(),
  request_type text not null check (request_type in ('subject_offering')),
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  grade_level text not null check (grade_level in ('Grade 10','Grade 11','Grade 12')),
  subject_id uuid not null references public.subjects(id) on delete restrict,
  pathway_id uuid references public.academic_pathways(id) on delete restrict,
  requested_by uuid not null references public.profiles(id) on delete restrict,
  request_note text not null check (length(btrim(request_note)) between 5 and 2000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists academic_configuration_requests_status_idx
  on public.academic_configuration_requests (status, created_at desc);
alter table public.academic_configuration_requests enable row level security;
grant select, insert on public.academic_configuration_requests to authenticated;
drop policy if exists academic_configuration_requests_read on public.academic_configuration_requests;
create policy academic_configuration_requests_read
on public.academic_configuration_requests for select to authenticated
using (public.current_app_role() in ('academics_admin','system_super_admin'));
drop policy if exists academic_configuration_requests_submit on public.academic_configuration_requests;
create policy academic_configuration_requests_submit
on public.academic_configuration_requests for insert to authenticated
with check (
  public.current_app_role() = 'academics_admin'
  and requested_by = (select auth.uid())
  and status = 'pending'
  and reviewed_by is null
);
drop policy if exists academic_configuration_requests_review on public.academic_configuration_requests;
create policy academic_configuration_requests_review
on public.academic_configuration_requests for update to authenticated
using (public.current_app_role() = 'system_super_admin' and status = 'pending')
with check (
  public.current_app_role() = 'system_super_admin'
  and status in ('approved','rejected')
  and reviewed_by = (select auth.uid())
);

create or replace function public.review_academic_configuration_request(
  target_request_id uuid,
  decision text,
  decision_note text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  request_row public.academic_configuration_requests%rowtype;
begin
  if public.current_app_role() is distinct from 'system_super_admin' then
    raise exception using errcode = '42501', message = 'Only Super Admin may approve or reject academic configuration requests.';
  end if;
  if decision not in ('approved','rejected')
    or length(btrim(coalesce(decision_note,''))) > 2000
    or (decision = 'rejected' and length(btrim(coalesce(decision_note,''))) < 5) then
    raise exception using errcode = '22023', message = 'Choose an approval decision and provide a rejection reason of at least five characters.';
  end if;
  select * into request_row
  from public.academic_configuration_requests
  where id = target_request_id and status = 'pending'
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'A pending academic configuration request was not found.';
  end if;

  if decision = 'approved' then
    if not exists (select 1 from public.subjects where id = request_row.subject_id and is_active)
      or not exists (select 1 from public.academic_years where id = request_row.academic_year_id)
      or (request_row.pathway_id is not null and not exists (
        select 1 from public.academic_pathways where id = request_row.pathway_id and is_active
      )) then
      raise exception using errcode = '23514', message = 'The requested subject, academic year or pathway is no longer active.';
    end if;
    insert into public.grade_subject_offerings (
      academic_year_id, grade_level, subject_id, is_active, configured_by,
      approval_status, approved_by, approved_at, rejection_reason
    ) values (
      request_row.academic_year_id, request_row.grade_level, request_row.subject_id,
      true, (select auth.uid()), 'approved', (select auth.uid()), now(), null
    )
    on conflict (academic_year_id, grade_level, subject_id)
    do update set is_active = true,
      configured_by = (select auth.uid()),
      approval_status = 'approved',
      approved_by = (select auth.uid()),
      approved_at = now(),
      rejection_reason = null,
      updated_at = now();

    if not exists (
      select 1 from public.curriculum_subject_assignments assignment
      where assignment.grade_level = request_row.grade_level
        and assignment.subject_id = request_row.subject_id
        and assignment.pathway_id is not distinct from request_row.pathway_id
        and assignment.track_id is null
    ) then
      insert into public.curriculum_subject_assignments (
        grade_level, subject_id, pathway_id, track_id, created_by
      ) values (
        request_row.grade_level, request_row.subject_id, request_row.pathway_id,
        null, (select auth.uid())
      );
    end if;
  end if;

  update public.academic_configuration_requests
  set status = decision,
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      decision_note = nullif(btrim(coalesce(decision_note,'')), ''),
      updated_at = now()
  where id = request_row.id;
  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()), 'academic_configuration_request_' || decision,
    'academic_configuration_requests', request_row.id,
    jsonb_build_object(
      'request_type', request_row.request_type,
      'academic_year_id', request_row.academic_year_id,
      'grade_level', request_row.grade_level,
      'subject_id', request_row.subject_id,
      'pathway_id', request_row.pathway_id,
      'decision_note', nullif(btrim(coalesce(decision_note,'')), '')
    )
  );
end;
$$;
revoke all on function public.review_academic_configuration_request(uuid,text,text) from public, anon;
grant execute on function public.review_academic_configuration_request(uuid,text,text) to authenticated;

alter table public.student_enrollment_history
  add column if not exists change_reason text;
alter table public.student_subject_selections
  add column if not exists pathway_id uuid references public.academic_pathways(id) on delete set null,
  add column if not exists status text not null default 'current',
  add column if not exists effective_from date not null default current_date,
  add column if not exists effective_to date,
  add column if not exists change_reason text;

alter table public.student_subject_selections
  add constraint student_subject_selections_status_check
  check (status in ('current','withdrawn'));
alter table public.student_subject_selections
  add constraint student_subject_selections_effective_dates_check
  check (effective_to is null or effective_to >= effective_from);
alter table public.student_subject_selections
  drop constraint if exists student_subject_selections_student_id_subject_id_academic_year_id_key;
create unique index if not exists student_subject_selections_current_unique
  on public.student_subject_selections (student_id, subject_id, academic_year_id)
  where status = 'current';
create index if not exists student_subject_selections_student_year_status_idx
  on public.student_subject_selections (student_id, academic_year_id, status);

create policy students_academic_admin_read
on public.students for select to authenticated
using (public.current_app_role() = 'academics_admin');
create policy student_enrollment_history_academic_admin_read
on public.student_enrollment_history for select to authenticated
using (public.current_app_role() = 'academics_admin');

create or replace function public.set_student_academic_pathway(
  target_student_id uuid,
  target_pathway_id uuid,
  target_track_id uuid,
  target_subject_ids uuid[],
  target_reason text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
  student_row public.students%rowtype;
  class_row public.classes%rowtype;
  enrollment_row public.student_enrollment_history%rowtype;
  application_id uuid;
  previous_pathway_id uuid;
  previous_track_id uuid;
  selected_subject_id uuid;
  requested_subject_ids uuid[] := coalesce(target_subject_ids, '{}'::uuid[]);
begin
  if actor_role is null or actor_role not in ('academics_admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may change student pathways.';
  end if;
  if target_student_id is null or target_pathway_id is null
    or length(btrim(coalesce(target_reason,''))) not between 5 and 2000
    or cardinality(requested_subject_ids) > 7 then
    raise exception using errcode = '22023', message = 'Choose a pathway, no more than seven subjects, and provide a reason of 5 to 2,000 characters.';
  end if;
  if cardinality(requested_subject_ids) <> (
    select count(distinct subject_id) from unnest(requested_subject_ids) as selected(subject_id)
  ) then
    raise exception using errcode = '22023', message = 'A subject may only be selected once.';
  end if;

  select * into student_row from public.students
  where id = target_student_id for update;
  select * into class_row from public.classes
  where id = student_row.class_id;
  if student_row.id is null or class_row.id is null
    or class_row.grade_level not in ('Grade 10','Grade 11','Grade 12') then
    raise exception using errcode = '23514', message = 'The student must have a configured Grade 10, 11 or 12 class.';
  end if;
  if not exists (
    select 1 from public.academic_pathways
    where id = target_pathway_id and is_active
  ) then
    raise exception using errcode = '23514', message = 'Choose an active academic pathway.';
  end if;
  if target_track_id is not null and not exists (
    select 1 from public.academic_tracks
    where id = target_track_id and pathway_id = target_pathway_id
      and grade_level = class_row.grade_level and is_active
  ) then
    raise exception using errcode = '23514', message = 'The selected track is not active for this grade and pathway.';
  end if;

  foreach selected_subject_id in array requested_subject_ids loop
    if not exists (
      select 1
      from public.subjects subject
      join public.grade_subject_offerings offering
        on offering.subject_id = subject.id
       and offering.academic_year_id = class_row.academic_year_id
       and offering.grade_level = class_row.grade_level
       and offering.is_active
       and offering.approval_status = 'approved'
      join public.curriculum_subject_assignments assignment
        on assignment.subject_id = subject.id
       and assignment.grade_level = class_row.grade_level
       and (assignment.pathway_id is null or assignment.pathway_id = target_pathway_id)
       and (assignment.track_id is null or assignment.track_id = target_track_id)
      where subject.id = selected_subject_id and subject.is_active
    ) then
      raise exception using errcode = '23514', message = 'A selected subject is not approved for this academic year, grade and pathway.';
    end if;
  end loop;

  select * into enrollment_row
  from public.student_enrollment_history
  where student_id = student_row.id
    and academic_year_id = class_row.academic_year_id
    and status = 'current'
  order by created_at desc limit 1 for update;

  if enrollment_row.id is null then
    select application.id into application_id
    from public.admission_applications application
    where application.student_id = student_row.id
    order by application.created_at desc limit 1;
    if application_id is null then
      raise exception using errcode = '23514', message = 'No admission history is linked to this student; reconcile the record before changing pathways.';
    end if;
  else
    application_id := enrollment_row.application_id;
    previous_pathway_id := enrollment_row.pathway_id;
    previous_track_id := enrollment_row.track_id;
  end if;

  update public.student_subject_selections
  set status = 'withdrawn',
      effective_to = current_date,
      change_reason = btrim(target_reason)
  where student_id = student_row.id
    and academic_year_id = class_row.academic_year_id
    and status = 'current'
    and not (subject_id = any(requested_subject_ids));

  foreach selected_subject_id in array requested_subject_ids loop
    insert into public.student_subject_selections (
      student_id, subject_id, academic_year_id, selected_by, pathway_id,
      status, effective_from, effective_to, change_reason
    ) values (
      student_row.id, selected_subject_id, class_row.academic_year_id,
      (select auth.uid()), target_pathway_id, 'current', current_date, null,
      btrim(target_reason)
    )
    on conflict (student_id, subject_id, academic_year_id) where status = 'current'
    do update set pathway_id = excluded.pathway_id,
      change_reason = excluded.change_reason;
  end loop;

  if enrollment_row.id is null
    or previous_pathway_id is distinct from target_pathway_id
    or previous_track_id is distinct from target_track_id then
    update public.student_enrollment_history
    set status = 'completed', updated_at = now()
    where student_id = student_row.id
      and academic_year_id = class_row.academic_year_id
      and status = 'current';
    insert into public.student_enrollment_history (
      application_id, student_id, academic_year_id, class_id,
      pathway_id, track_id, enrolled_at, status, recorded_by, change_reason
    ) values (
      application_id, student_row.id, class_row.academic_year_id, class_row.id,
      target_pathway_id, target_track_id, now(), 'current',
      (select auth.uid()), btrim(target_reason)
    );
  end if;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()), 'student_pathway_updated', 'students', student_row.id,
    jsonb_build_object(
      'previous_pathway_id', previous_pathway_id,
      'new_pathway_id', target_pathway_id,
      'previous_track_id', previous_track_id,
      'new_track_id', target_track_id,
      'academic_year_id', class_row.academic_year_id,
      'subject_ids', requested_subject_ids,
      'reason', btrim(target_reason)
    )
  );
end;
$$;
revoke all on function public.set_student_academic_pathway(uuid,uuid,uuid,uuid[],text) from public, anon;
grant execute on function public.set_student_academic_pathway(uuid,uuid,uuid,uuid[],text) to authenticated;

create or replace function public.change_student_subject_selection(
  target_student_id uuid,
  target_subject_id uuid,
  selection_action text,
  target_reason text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
  student_row public.students%rowtype;
  class_row public.classes%rowtype;
  enrollment_row public.student_enrollment_history%rowtype;
begin
  if actor_role is null or actor_role not in ('academics_admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may change student subjects.';
  end if;
  if target_student_id is null or target_subject_id is null
    or selection_action not in ('add','remove')
    or length(btrim(coalesce(target_reason,''))) not between 5 and 2000 then
    raise exception using errcode = '22023', message = 'Choose a subject action and provide a reason of 5 to 2,000 characters.';
  end if;
  select * into student_row from public.students
  where id = target_student_id for update;
  select * into class_row from public.classes where id = student_row.class_id;
  if student_row.id is null or class_row.id is null then
    raise exception using errcode = '23514', message = 'The student must have a configured class placement.';
  end if;
  select * into enrollment_row from public.student_enrollment_history
  where student_id = student_row.id
    and academic_year_id = class_row.academic_year_id
    and status = 'current'
  order by created_at desc limit 1;

  if selection_action = 'add' then
    if enrollment_row.id is null or enrollment_row.pathway_id is null then
      raise exception using errcode = '23514', message = 'Set the student pathway before selecting subjects.';
    end if;
    if not exists (
      select 1
      from public.subjects subject
      join public.grade_subject_offerings offering
        on offering.subject_id = subject.id
       and offering.academic_year_id = class_row.academic_year_id
       and offering.grade_level = class_row.grade_level
       and offering.is_active
       and offering.approval_status = 'approved'
      join public.curriculum_subject_assignments assignment
        on assignment.subject_id = subject.id
       and assignment.grade_level = class_row.grade_level
       and (assignment.pathway_id is null or assignment.pathway_id = enrollment_row.pathway_id)
       and (assignment.track_id is null or assignment.track_id = enrollment_row.track_id)
      where subject.id = target_subject_id and subject.is_active
    ) then
      raise exception using errcode = '23514', message = 'This subject is not approved for the student’s year, grade and pathway.';
    end if;
    if (
      select count(*) from public.student_subject_selections
      where student_id = student_row.id
        and academic_year_id = class_row.academic_year_id
        and status = 'current'
    ) >= 7 and not exists (
      select 1 from public.student_subject_selections
      where student_id = student_row.id and subject_id = target_subject_id
        and academic_year_id = class_row.academic_year_id and status = 'current'
    ) then
      raise exception using errcode = '23514', message = 'A learner may have up to seven current assessed subjects.';
    end if;
    insert into public.student_subject_selections (
      student_id, subject_id, academic_year_id, selected_by, pathway_id,
      status, effective_from, change_reason
    ) values (
      student_row.id, target_subject_id, class_row.academic_year_id,
      (select auth.uid()), enrollment_row.pathway_id, 'current', current_date,
      btrim(target_reason)
    )
    on conflict (student_id, subject_id, academic_year_id) where status = 'current'
    do update set pathway_id = excluded.pathway_id, change_reason = excluded.change_reason;
  else
    update public.student_subject_selections
    set status = 'withdrawn', effective_to = current_date,
        change_reason = btrim(target_reason)
    where student_id = student_row.id
      and subject_id = target_subject_id
      and academic_year_id = class_row.academic_year_id
      and status = 'current';
    if not found then
      raise exception using errcode = 'P0002', message = 'No current subject selection was found for this learner.';
    end if;
  end if;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()), 'student_subject_selection_' || selection_action,
    'student_subject_selections', target_student_id,
    jsonb_build_object(
      'subject_id', target_subject_id,
      'academic_year_id', class_row.academic_year_id,
      'pathway_id', enrollment_row.pathway_id,
      'reason', btrim(target_reason)
    )
  );
end;
$$;
revoke all on function public.change_student_subject_selection(uuid,uuid,text,text) from public, anon;
grant execute on function public.change_student_subject_selection(uuid,uuid,text,text) to authenticated;

do $$
declare
  function_definition text;
  old_condition text;
  new_condition text := 'public.current_app_role() is null or public.current_app_role() not in (''admissions_admin'',''academics_admin'',''system_super_admin'')';
  signature regprocedure;
begin
  foreach signature in array array[
    'public.prepare_manual_student_registration(uuid,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text)'::regprocedure,
    'public.update_manual_student_placement(uuid,uuid,text)'::regprocedure,
    'public.prepare_admission_enrollment(uuid,uuid)'::regprocedure,
    'public.complete_admission_enrollment(uuid,uuid,uuid)'::regprocedure,
    'public.set_admission_provisioning_status(uuid,text)'::regprocedure
  ] loop
    function_definition := pg_get_functiondef(signature);
    function_definition := replace(
      function_definition,
      'update public.school_admission_counters',
      'update public.school_admission_counters as admission_counter'
    );
    function_definition := replace(
      function_definition,
      'set next_number = next_number + 1',
      'set next_number = admission_counter.next_number + 1'
    );
    function_definition := replace(
      function_definition,
      'where requirement.grade_level = grade_level',
      'where requirement.grade_level = class_row.grade_level'
    );
    function_definition := replace(
      function_definition,
      'on conflict (student_id, subject_id, academic_year_id) do nothing;',
      'on conflict (student_id, subject_id, academic_year_id) where status = ''current'' do nothing;'
    );
    old_condition := 'public.current_app_role() is distinct from ''admissions_admin''';
    function_definition := replace(function_definition, old_condition, new_condition);
    old_condition := 'actor_role is distinct from ''admissions_admin''';
    function_definition := replace(function_definition, old_condition, 'actor_role is null or actor_role not in (''admissions_admin'',''academics_admin'',''system_super_admin'')');
    if function_definition = pg_get_functiondef(signature) then
      raise exception 'Could not extend approved student workflow for %', signature;
    end if;
    execute function_definition;
  end loop;
end;
$$;

do $$
declare
  function_definition text;
  signature regprocedure;
  old_condition text;
  new_condition text;
begin
  foreach signature in array array[
    'public.validate_academic_mark_workflow()'::regprocedure,
    'public.transition_academic_assessment_marks(uuid,text,boolean,text)'::regprocedure,
    'public.apply_academic_mark_amendment(uuid)'::regprocedure,
    'public.reject_academic_mark_amendment(uuid)'::regprocedure
  ] loop
    function_definition := pg_get_functiondef(signature);
    old_condition := 'elsif actor_role in (''academics_admin'',''admin'') then' || E'\n' || '    if not (';
    new_condition := 'elsif actor_role in (''academics_admin'',''admin'',''system_super_admin'') then'
      || E'\n' || '    if old.workflow_status in (''draft'',''returned'',''voided'') and new.workflow_status = ''draft'' then'
      || E'\n' || '      null;' || E'\n' || '    elsif not (';
    function_definition := replace(function_definition, old_condition, new_condition);
    old_condition := '  if amendment.proposed_score > (';
    new_condition := '  if amendment.proposed_action <> ''score_change'' then' || E'\n'
      || '    raise exception using errcode = ''42501'', message = ''Void requests must use the controlled mark-voiding workflow.'';' || E'\n'
      || '  end if;' || E'\n' || old_condition;
    function_definition := replace(function_definition, old_condition, new_condition);
    old_condition := 'actor_role in (''academics_admin'',''admin'')';
    new_condition := 'actor_role in (''academics_admin'',''admin'',''system_super_admin'')';
    function_definition := replace(function_definition, old_condition, new_condition);
    old_condition := 'actor_role not in (''academics_admin'',''admin'')';
    new_condition := 'actor_role not in (''academics_admin'',''admin'',''system_super_admin'')';
    function_definition := replace(function_definition, old_condition, new_condition);
    old_condition := 'public.current_app_role() not in (''academics_admin'',''admin'')';
    new_condition := 'public.current_app_role() is null or public.current_app_role() not in (''academics_admin'',''admin'',''system_super_admin'')';
    function_definition := replace(function_definition, old_condition, new_condition);
    if function_definition = pg_get_functiondef(signature) then
      raise exception 'Could not extend academic marks workflow for %', signature;
    end if;
    execute function_definition;
  end loop;
end;
$$;

drop policy if exists assessments_academics_manage on public.assessments;
create policy assessments_academics_manage
on public.assessments for all to authenticated
using (public.current_app_role() in ('academics_admin','admin','system_super_admin'))
with check (public.current_app_role() in ('academics_admin','admin','system_super_admin'));

drop policy if exists marks_teacher_insert_draft on public.examination_marks;
create policy marks_teacher_insert_draft
on public.examination_marks for insert to authenticated
with check (
  workflow_status = 'draft'
  and recorded_by = (select auth.uid())
  and (
    public.current_app_role() in ('academics_admin','admin','system_super_admin')
    or (
      public.current_app_role() = 'teacher'
      and exists (
        select 1 from public.assessments assessment
        join public.students student on student.class_id = assessment.class_id
        where assessment.id = assessment_id
          and student.id = examination_marks.student_id
          and public.can_teach_subject(assessment.class_id, assessment.subject_id)
      )
    )
  )
);

drop policy if exists marks_academic_review on public.examination_marks;
create policy marks_academic_review
on public.examination_marks for update to authenticated
using (
  public.current_app_role() in ('academics_admin','admin','system_super_admin')
  and workflow_status in ('submitted','under_review','approved')
)
with check (
  public.current_app_role() in ('academics_admin','admin','system_super_admin')
  and workflow_status in ('under_review','returned','approved','published')
);

drop policy if exists marks_academic_draft_edit on public.examination_marks;
create policy marks_academic_draft_edit
on public.examination_marks for update to authenticated
using (
  public.current_app_role() in ('academics_admin','admin','system_super_admin')
  and workflow_status in ('draft','returned','voided')
)
with check (
  public.current_app_role() in ('academics_admin','admin','system_super_admin')
  and workflow_status in ('draft','returned')
);

drop policy if exists assessment_mark_amendments_request on public.assessment_mark_amendments;
create policy assessment_mark_amendments_request
on public.assessment_mark_amendments for insert to authenticated
with check (
  requested_by = (select auth.uid())
  and status = 'pending'
  and exists (
    select 1 from public.examination_marks mark
    join public.assessments assessment on assessment.id = mark.assessment_id
    where mark.id = examination_mark_id
      and mark.workflow_status = 'published'
      and (
        public.current_app_role() in ('academics_admin','admin','system_super_admin')
        or (
          public.current_app_role() = 'teacher'
          and public.can_teach_subject(assessment.class_id, assessment.subject_id)
        )
      )
  )
);

create or replace function public.remove_unpublished_academic_mark(
  target_mark_id uuid,
  removal_reason text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
  mark_row public.examination_marks%rowtype;
  assessment_status text;
  reason text := nullif(pg_catalog.btrim(removal_reason), '');
begin
  if actor_role is null or actor_role not in ('academics_admin','admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may remove unpublished marks.';
  end if;
  if target_mark_id is null or length(coalesce(reason, '')) not between 5 and 2000 then
    raise exception using errcode = '22023', message = 'Provide a removal reason of 5 to 2,000 characters.';
  end if;

  select * into mark_row
  from public.examination_marks
  where id = target_mark_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The mark was not found.';
  end if;

  select workflow_status into assessment_status
  from public.assessments
  where id = mark_row.assessment_id
  for update;
  if assessment_status = 'published' or mark_row.workflow_status = 'published' then
    raise exception using errcode = '42501', message = 'Published results cannot be removed; use the approved amendment workflow.';
  end if;
  if mark_row.workflow_status not in ('draft','returned') then
    raise exception using errcode = '42501', message = 'Only draft or returned marks may be removed.';
  end if;
  if exists (
    select 1 from public.assessment_mark_amendments
    where examination_mark_id = mark_row.id
  ) then
    raise exception using errcode = '23503', message = 'Marks with amendment history must be retained for audit purposes.';
  end if;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'academic_mark_removed',
    'examination_marks',
    mark_row.id,
    jsonb_build_object(
      'assessment_id', mark_row.assessment_id,
      'student_id', mark_row.student_id,
      'score', mark_row.score,
      'workflow_status', mark_row.workflow_status,
      'reason', reason
    )
  );
  delete from public.examination_marks where id = mark_row.id;
end;
$$;
revoke all on function public.remove_unpublished_academic_mark(uuid,text) from public, anon;
grant execute on function public.remove_unpublished_academic_mark(uuid,text) to authenticated;

create or replace function public.void_published_academic_mark(target_amendment_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
  amendment public.assessment_mark_amendments%rowtype;
  mark_row public.examination_marks%rowtype;
begin
  if actor_role is null or actor_role not in ('academics_admin','admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may approve mark voiding.';
  end if;

  select * into amendment
  from public.assessment_mark_amendments
  where id = target_amendment_id
    and status = 'pending'
    and proposed_action = 'void'
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'A pending mark-void request was not found.';
  end if;

  select * into mark_row
  from public.examination_marks
  where id = amendment.examination_mark_id
    and workflow_status = 'published'
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The published mark for this void request is no longer available.';
  end if;
  if mark_row.score is distinct from amendment.original_score then
    raise exception using errcode = '40001', message = 'The published mark changed after this void request was submitted. Review the current result before deciding.';
  end if;

  perform pg_catalog.set_config('app.apply_mark_amendment', 'on', true);
  update public.examination_marks
  set workflow_status = 'voided',
      published_at = null,
      grade_label = null,
      grade_points = null,
      grade_remark = null
  where id = mark_row.id;
  perform pg_catalog.set_config('app.apply_mark_amendment', 'off', true);

  update public.assessment_mark_amendments
  set status = 'approved',
      reviewed_by = (select auth.uid()),
      reviewed_at = now()
  where id = amendment.id;
  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'academic_mark_voided',
    'examination_marks',
    mark_row.id,
    jsonb_build_object(
      'assessment_id', mark_row.assessment_id,
      'student_id', mark_row.student_id,
      'score', mark_row.score,
      'grade_label', mark_row.grade_label,
      'grade_points', mark_row.grade_points,
      'grade_remark', mark_row.grade_remark,
      'reason', amendment.reason,
      'amendment_id', amendment.id
    )
  );
end;
$$;
revoke all on function public.void_published_academic_mark(uuid) from public, anon;
grant execute on function public.void_published_academic_mark(uuid) to authenticated;

create or replace function public.set_student_academic_status(
  target_student_id uuid,
  target_status text,
  status_reason text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
  student_row public.students%rowtype;
  reason text := nullif(pg_catalog.btrim(status_reason), '');
begin
  if actor_role is null or actor_role not in ('academics_admin','admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may change student status.';
  end if;
  if target_student_id is null or target_status is null
    or target_status not in ('active','inactive','graduated','transferred')
    or length(coalesce(reason, '')) not between 5 and 2000 then
    raise exception using errcode = '22023', message = 'Choose a valid student status and provide a reason of 5 to 2,000 characters.';
  end if;

  select * into student_row
  from public.students
  where id = target_student_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The student was not found.';
  end if;
  if student_row.status = target_status then
    raise exception using errcode = '22023', message = 'The student already has this status.';
  end if;

  update public.students
  set status = target_status,
      updated_at = now()
  where id = student_row.id;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'student_academic_status_changed',
    'students',
    student_row.id,
    jsonb_build_object(
      'previous_status', student_row.status,
      'new_status', target_status,
      'admission_number', student_row.admission_number,
      'reason', reason
    )
  );
end;
$$;
revoke all on function public.set_student_academic_status(uuid,text,text) from public, anon;
grant execute on function public.set_student_academic_status(uuid,text,text) to authenticated;

create or replace function public.prevent_admission_number_changes()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if old.admission_number is not null
    and new.admission_number is distinct from old.admission_number
    and current_setting('app.allow_admission_number_change', true) is distinct from 'on' then
    raise exception using errcode = '42501', message = 'An assigned admission number cannot be changed outside the secure registration workflow.';
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_admission_number_changes() from public, anon, authenticated;

create or replace function public.prepare_manual_student_registration_with_number(
  target_registration_id uuid,
  target_class_id uuid,
  target_first_name text,
  target_middle_name text,
  target_last_name text,
  target_gender text,
  target_date_of_birth date,
  target_nationality text,
  target_birth_certificate_number text,
  target_previous_school text,
  target_boarding_status text,
  target_guardian_name text,
  target_guardian_relationship text,
  target_guardian_phone text,
  target_guardian_email text,
  target_guardian_alternate_phone text,
  target_guardian_address text,
  target_guardian_national_id text,
  target_admission_number text
)
returns table(application_id uuid, student_id uuid, admission_number text)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  prepared_application_id uuid;
  prepared_student_id uuid;
  generated_admission_number text;
  requested_number text := upper(nullif(pg_catalog.btrim(target_admission_number), ''));
  student_row public.students%rowtype;
begin
  if public.current_app_role() is null
    or public.current_app_role() not in ('admissions_admin','academics_admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic or admissions staff may register students.';
  end if;
  if requested_number is null
    or length(requested_number) not between 2 and 40
    or requested_number !~ '^[A-Z0-9][A-Z0-9/_-]{1,39}$' then
    raise exception using errcode = '22023', message = 'The supplied admission number must be 2–40 letters, numbers, slashes, underscores or hyphens.';
  end if;

  select application_id, student_id, admission_number
  into prepared_application_id, prepared_student_id, generated_admission_number
  from public.prepare_manual_student_registration(
    target_registration_id, target_class_id, target_first_name, target_middle_name,
    target_last_name, target_gender, target_date_of_birth, target_nationality,
    target_birth_certificate_number, target_previous_school, target_boarding_status,
    target_guardian_name, target_guardian_relationship, target_guardian_phone,
    target_guardian_email, target_guardian_alternate_phone, target_guardian_address,
    target_guardian_national_id
  );
  if prepared_student_id is null or prepared_application_id is null then
    raise exception using errcode = '23514', message = 'Student registration could not be prepared.';
  end if;

  select * into student_row from public.students
  where id = prepared_student_id
  for update;
  if not found or student_row.profile_id is not null
    or student_row.account_provisioning_status is distinct from 'pending' then
    raise exception using errcode = '23514', message = 'An admission number cannot be changed after account provisioning has started.';
  end if;
  if exists (
    select 1 from public.students
    where upper(admission_number) = requested_number and id <> student_row.id
  ) or exists (
    select 1 from public.admission_applications
    where upper(admission_number) = requested_number and id <> prepared_application_id
  ) then
    raise exception using errcode = '23505', message = 'This admission number is already assigned to another learner.';
  end if;

  if generated_admission_number is distinct from requested_number then
    perform pg_catalog.set_config('app.allow_admission_number_change', 'on', true);
    update public.students
    set admission_number = requested_number,
        updated_at = now()
    where id = student_row.id;
    perform pg_catalog.set_config('app.allow_admission_number_change', 'off', true);
    update public.admission_applications
    set admission_number = requested_number,
        updated_at = now()
    where id = prepared_application_id;

    insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
    values (
      (select auth.uid()),
      'manual_admission_number_assigned',
      'students',
      student_row.id,
      jsonb_build_object(
        'application_id', prepared_application_id,
        'previous_admission_number', generated_admission_number,
        'admission_number', requested_number
      )
    );
  end if;

  return query select prepared_application_id, prepared_student_id, requested_number;
end;
$$;
revoke all on function public.prepare_manual_student_registration_with_number(
  uuid,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text
) from public, anon;
grant execute on function public.prepare_manual_student_registration_with_number(
  uuid,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text
) to authenticated;
