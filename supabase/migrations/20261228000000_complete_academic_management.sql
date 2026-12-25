begin;

alter table public.classes
  add column if not exists is_active boolean not null default true;

alter table public.classes
  drop constraint if exists classes_grade_level_check;
alter table public.classes
  add constraint classes_grade_level_check
  check (grade_level is null or grade_level in ('Grade 10','Grade 11','Grade 12'));

create index if not exists classes_active_grade_year_idx
  on public.classes (academic_year_id, grade_level, is_active);

create or replace function public.create_academic_class(
  target_name text,
  target_stream text,
  target_academic_year_id uuid,
  target_grade_level text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
  new_class_id uuid;
begin
  if actor_role is null or actor_role not in ('academics_admin','principal_admin','admin','system_super_admin') then
    raise exception using errcode='42501', message='Only authorized academic administrators may create classes.';
  end if;
  if target_name is null or length(btrim(target_name)) not between 2 and 100 then
    raise exception using errcode='22023', message='Enter a valid class name.';
  end if;
  if target_grade_level not in ('Grade 10','Grade 11','Grade 12') then
    raise exception using errcode='22023', message='Choose Grade 10, Grade 11 or Grade 12.';
  end if;
  if target_stream is not null and length(btrim(target_stream))>100 then
    raise exception using errcode='22023', message='Stream name cannot exceed 100 characters.';
  end if;
  if not exists (select 1 from public.academic_years where id=target_academic_year_id) then
    raise exception using errcode='23503', message='Choose a configured academic year.';
  end if;
  insert into public.classes(name,stream,academic_year_id,grade_level,is_active)
  values (btrim(target_name), nullif(btrim(coalesce(target_stream,'')),''), target_academic_year_id,target_grade_level,true)
  returning id into new_class_id;
  return new_class_id;
end;
$$;
revoke all on function public.create_academic_class(text,text,uuid,text) from public, anon;
grant execute on function public.create_academic_class(text,text,uuid,text) to authenticated;

create or replace function public.update_academic_class(
  target_class_id uuid,
  target_name text,
  target_stream text,
  target_academic_year_id uuid,
  target_grade_level text,
  target_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
  class_row public.classes%rowtype;
begin
  if actor_role is null or actor_role not in ('academics_admin','principal_admin','admin','system_super_admin') then
    raise exception using errcode='42501', message='Only authorized academic administrators may update classes.';
  end if;
  if target_name is null or length(btrim(target_name)) not between 2 and 100 then
    raise exception using errcode='22023', message='Enter a valid class name.';
  end if;
  if target_grade_level not in ('Grade 10','Grade 11','Grade 12') then
    raise exception using errcode='22023', message='Choose Grade 10, Grade 11 or Grade 12.';
  end if;
  if target_stream is not null and length(btrim(target_stream))>100 then
    raise exception using errcode='22023', message='Stream name cannot exceed 100 characters.';
  end if;
  if not exists (select 1 from public.academic_years where id=target_academic_year_id) then
    raise exception using errcode='23503', message='Choose a configured academic year.';
  end if;
  select * into class_row from public.classes where id=target_class_id for update;
  if not found then
    raise exception using errcode='P0002', message='The class was not found.';
  end if;
  if (class_row.name is distinct from btrim(target_name)
      or class_row.stream is distinct from nullif(btrim(coalesce(target_stream,'')),'')
      or class_row.academic_year_id is distinct from target_academic_year_id
      or class_row.grade_level is distinct from target_grade_level)
    and (
      exists (select 1 from public.students where class_id=target_class_id)
      or exists (select 1 from public.student_enrollment_history where class_id=target_class_id)
      or exists (select 1 from public.assessments where class_id=target_class_id)
    ) then
    raise exception using errcode='23514', message='This class has student or assessment history. Create a new class and use the enrollment workflow to move students; historical class records cannot be rewritten.';
  end if;
  update public.classes
  set name=btrim(target_name),
      stream=nullif(btrim(coalesce(target_stream,'')),''),
      academic_year_id=target_academic_year_id,
      grade_level=target_grade_level,
      is_active=coalesce(target_is_active,true),
      updated_at=now()
  where id=target_class_id;
end;
$$;
revoke all on function public.update_academic_class(uuid,text,text,uuid,text,boolean) from public, anon;
grant execute on function public.update_academic_class(uuid,text,text,uuid,text,boolean) to authenticated;

create or replace function public.prevent_duplicate_active_enrollment()
returns trigger
language plpgsql
set search_path=pg_catalog, public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.student_id::text || ':' || new.academic_year_id::text, 81024));
  if new.status='current' and exists (
    select 1
    from public.student_enrollment_history existing
    where existing.student_id=new.student_id
      and existing.academic_year_id=new.academic_year_id
      and existing.status='current'
      and existing.id is distinct from new.id
  ) then
    raise exception using errcode='23505', message='The student already has a current class enrollment for this academic year.';
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_duplicate_active_enrollment() from public, anon, authenticated;
drop trigger if exists student_enrollment_history_one_current on public.student_enrollment_history;
create trigger student_enrollment_history_one_current
before insert or update of student_id, academic_year_id, status
on public.student_enrollment_history
for each row execute function public.prevent_duplicate_active_enrollment();

do $$
declare
  year_row record;
  grade_name text;
  scale_id uuid;
  next_version integer;
begin
  for year_row in
    select id,name from public.academic_years order by starts_on nulls last,name
  loop
    foreach grade_name in array array['Grade 10','Grade 11','Grade 12']
    loop
      select id into scale_id
      from public.assessment_grading_scales
      where academic_year_id=year_row.id
        and grade_level=grade_name
        and status='active'
      limit 1;

      if scale_id is null then
        select coalesce(max(version),0)+1 into next_version
        from public.assessment_grading_scales
        where academic_year_id=year_row.id and grade_level=grade_name;
        insert into public.assessment_grading_scales(
          academic_year_id,grade_level,name,version,status
        )
        values(year_row.id,grade_name,'Kenyan CBE Senior School Grading Scale',next_version,'active')
        on conflict do nothing
        returning id into scale_id;
      end if;

      if scale_id is not null and not exists (
        select 1 from public.assessment_grading_scale_levels where grading_scale_id=scale_id
      ) then
        insert into public.assessment_grading_scale_levels(
          grading_scale_id,label,description,min_percent,max_percent,points,remark,sort_order
        ) values
          (scale_id,'EE1','Exceptional',90,100,8,'Exceeding Expectations',1),
          (scale_id,'EE2','Very Good',75,89,7,'Exceeding Expectations',2),
          (scale_id,'ME1','Good',58,74,6,'Meeting Expectations',3),
          (scale_id,'ME2','Fair',41,57,5,'Meeting Expectations',4),
          (scale_id,'AE1','Needs Improvement',31,40,4,'Approaching Expectations',5),
          (scale_id,'AE2','Below Average',21,30,3,'Approaching Expectations',6),
          (scale_id,'BE1','Well Below Average',11,20,2,'Below Expectations',7),
          (scale_id,'BE2','Minimal',1,10,1,'Below Expectations',8);
      end if;
    end loop;
  end loop;
end;
$$;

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
    raise exception using errcode='42501', message='Grade details are calculated from the configured grading scale.';
  end if;

  if new.workflow_status='published' and new.score is distinct from old.score then
    select max_score,grading_scale_id into assessment_max,scale_id
    from public.assessments where id=new.assessment_id;
    if scale_id is not null then
      if new.score=0 then
        new.grade_label='BE0';
        new.grade_points=0;
        new.grade_remark='Zero score; below the lowest positive CBE band';
      else
        select * into selected_level
        from public.assessment_grading_scale_levels as level
        where level.grading_scale_id=scale_id
          and floor(new.score/assessment_max*100) between level.min_percent and level.max_percent;
        if not found then
          raise exception using errcode='23514', message='The score has no matching configured grading level.';
        end if;
        new.grade_label=selected_level.label;
        new.grade_points=selected_level.points;
        new.grade_remark=coalesce(selected_level.remark,selected_level.description);
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.maintain_published_mark_grade() from public, anon, authenticated;

create or replace function public.create_academic_year(
  target_name text,
  target_starts_on date,
  target_ends_on date
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  new_year_id uuid;
begin
  if public.current_app_role() is null or public.current_app_role() not in ('academics_admin','principal_admin','admin','system_super_admin') then
    raise exception using errcode='42501', message='Only authorized academic administrators may create an academic year.';
  end if;
  if target_name is null or length(btrim(target_name)) not between 4 and 30 then
    raise exception using errcode='22023', message='Enter a valid academic year name.';
  end if;
  if (target_starts_on is null) <> (target_ends_on is null)
     or (target_starts_on is not null and target_ends_on < target_starts_on) then
    raise exception using errcode='22023', message='Provide both valid year dates, or leave both unset until confirmed.';
  end if;
  insert into public.academic_years(name,starts_on,ends_on,is_current)
  values(btrim(target_name),target_starts_on,target_ends_on,false)
  returning id into new_year_id;
  insert into public.terms(academic_year_id,name)
  values(new_year_id,'Term 1'),(new_year_id,'Term 2'),(new_year_id,'Term 3');
  return new_year_id;
end;
$$;
revoke all on function public.create_academic_year(text,date,date) from public, anon;
grant execute on function public.create_academic_year(text,date,date) to authenticated;

create or replace function public.set_active_academic_year(target_academic_year_id uuid)
returns void
language plpgsql
security definer
set search_path=pg_catalog, public, pg_temp
as $$
begin
  if public.current_app_role() is null or public.current_app_role() not in ('academics_admin','principal_admin','admin','system_super_admin') then
    raise exception using errcode='42501', message='Only authorized academic administrators may activate an academic year.';
  end if;
  if not exists(select 1 from public.academic_years where id=target_academic_year_id) then
    raise exception using errcode='P0002', message='Academic year not found.';
  end if;
  update public.academic_years set is_current=false where is_current;
  update public.academic_years set is_current=true where id=target_academic_year_id;
end;
$$;
revoke all on function public.set_active_academic_year(uuid) from public, anon;
grant execute on function public.set_active_academic_year(uuid) to authenticated;

drop policy if exists academic_years_super_admin_manage on public.academic_years;
create policy academic_years_super_admin_manage on public.academic_years
for all to authenticated
using (public.current_app_role()='system_super_admin')
with check (public.current_app_role()='system_super_admin');

drop policy if exists terms_super_admin_manage on public.terms;
create policy terms_super_admin_manage on public.terms
for all to authenticated
using (public.current_app_role()='system_super_admin')
with check (public.current_app_role()='system_super_admin');

drop policy if exists classes_super_admin_manage on public.classes;
create policy classes_super_admin_manage on public.classes
for all to authenticated
using (public.current_app_role()='system_super_admin')
with check (public.current_app_role()='system_super_admin');

drop policy if exists subjects_super_admin_manage on public.subjects;
create policy subjects_super_admin_manage on public.subjects
for all to authenticated
using (public.current_app_role()='system_super_admin')
with check (public.current_app_role()='system_super_admin');
drop policy if exists subjects_academics_manage on public.subjects;
drop policy if exists subjects_admin_manage on public.subjects;

drop policy if exists grade_offerings_super_admin_manage on public.grade_subject_offerings;
create policy grade_offerings_super_admin_manage on public.grade_subject_offerings
for all to authenticated
using (public.current_app_role()='system_super_admin')
with check (public.current_app_role()='system_super_admin');

drop policy if exists grading_scales_super_admin_manage on public.assessment_grading_scales;
create policy grading_scales_super_admin_manage on public.assessment_grading_scales
for all to authenticated
using (public.current_app_role()='system_super_admin')
with check (public.current_app_role()='system_super_admin');

drop policy if exists grading_levels_super_admin_manage on public.assessment_grading_scale_levels;
create policy grading_levels_super_admin_manage on public.assessment_grading_scale_levels
for all to authenticated
using (public.current_app_role()='system_super_admin')
with check (public.current_app_role()='system_super_admin');
drop policy if exists assessment_grading_scales_manage on public.assessment_grading_scales;
drop policy if exists assessment_grading_scale_levels_manage on public.assessment_grading_scale_levels;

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
  if public.current_app_role() is distinct from 'system_super_admin' then
    raise exception using errcode = '42501', message = 'Only Super Admin may activate a grading scale.';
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
    auth.uid(),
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

drop policy if exists pathways_super_admin_manage on public.academic_pathways;
create policy pathways_super_admin_manage on public.academic_pathways
for all to authenticated
using (public.current_app_role()='system_super_admin')
with check (public.current_app_role()='system_super_admin');
drop policy if exists academic_pathways_manage on public.academic_pathways;

drop policy if exists tracks_super_admin_manage on public.academic_tracks;
create policy tracks_super_admin_manage on public.academic_tracks
for all to authenticated
using (public.current_app_role()='system_super_admin')
with check (public.current_app_role()='system_super_admin');
drop policy if exists academic_tracks_manage on public.academic_tracks;

drop policy if exists curriculum_subjects_super_admin_manage on public.curriculum_subject_assignments;
create policy curriculum_subjects_super_admin_manage on public.curriculum_subject_assignments
for all to authenticated
using (public.current_app_role()='system_super_admin')
with check (public.current_app_role()='system_super_admin' and created_by=(select auth.uid()));
drop policy if exists curriculum_subject_assignments_manage on public.curriculum_subject_assignments;

drop policy if exists grade_offerings_super_admin_manage on public.grade_subject_offerings;
create policy grade_offerings_super_admin_manage on public.grade_subject_offerings
for all to authenticated
using (public.current_app_role()='system_super_admin')
with check (public.current_app_role()='system_super_admin');
drop policy if exists grade_subject_offerings_manage on public.grade_subject_offerings;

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
  actor_id uuid := auth.uid();
  actor_role text := public.current_app_role();
  affected_count integer := 0;
  zero_count integer := 0;
  total_students integer := 0;
  published_marks integer := 0;
  already_published_marks integer := 0;
  incomplete_students integer := 0;
  unmatched_marks integer := 0;
  cleaned_reason text := nullif(btrim(transition_reason),'');
begin
  if actor_id is null then
    raise exception using errcode='42501', message='Authentication is required.';
  end if;
  select * into assessment_row from public.assessments where id=target_assessment_id for update;
  if not found then raise exception using errcode='P0002', message='The assessment was not found.'; end if;

  if actor_role='teacher' and target_status='submitted' then
    if assessment_row.workflow_status<>'open'
      or (assessment_row.assigned_teacher_profile_id is not null and assessment_row.assigned_teacher_profile_id<>actor_id)
      or not public.can_teach_subject(assessment_row.class_id,assessment_row.subject_id) then
      raise exception using errcode='42501', message='You are not assigned to submit marks for this assessment.';
    end if;
    update public.examination_marks set workflow_status='submitted',submitted_at=now()
    where assessment_id=target_assessment_id and recorded_by=actor_id and workflow_status in ('draft','returned');
    get diagnostics affected_count=row_count;
    if affected_count=0 then raise exception using errcode='P0002', message='No draft marks are eligible for submission.'; end if;
    return;
  end if;
  if actor_role is null or actor_role not in ('academics_admin','admin') then
    raise exception using errcode='42501', message='Only authorized academic administrators may review or publish marks.';
  end if;

  if target_status='under_review' then
    update public.examination_marks set workflow_status='under_review'
    where assessment_id=target_assessment_id and workflow_status='submitted';
  elsif target_status='returned' then
    update public.examination_marks set workflow_status='returned'
    where assessment_id=target_assessment_id and workflow_status in ('submitted','under_review');
  elsif target_status='approved' then
    update public.examination_marks set workflow_status='approved',approved_by=actor_id,approved_at=now()
    where assessment_id=target_assessment_id and workflow_status='under_review';
  elsif target_status='published' then
    perform 1 from public.examination_marks where assessment_id=target_assessment_id for update;
    select count(*) into total_students
    from (
      select id student_id from public.students where class_id=assessment_row.class_id
      union
      select student_id from public.examination_marks where assessment_id=target_assessment_id
    ) assessment_cohort;
    select count(*) filter (where workflow_status='approved'),count(*) filter (where workflow_status='published')
    into published_marks,already_published_marks
    from public.examination_marks where assessment_id=target_assessment_id;
    if published_marks=0 then raise exception using errcode='23514', message='Approve at least one mark before publishing results.'; end if;
    if assessment_row.grading_scale_id is null then raise exception using errcode='23514', message='Configure and assign a grading scale before publishing results.'; end if;
    incomplete_students:=greatest(total_students-published_marks-already_published_marks,0);
    if incomplete_students>0 and not allow_incomplete then
      raise exception using errcode='23514', message=format('%s learners have missing or unapproved marks. Resolve them or provide an authorized incomplete-publication override and reason.',incomplete_students);
    end if;
    if incomplete_students>0 and (cleaned_reason is null or length(cleaned_reason)<10) then
      raise exception using errcode='22023', message='An incomplete-publication override requires a reason of at least 10 characters.';
    end if;

    select count(*) into unmatched_marks
    from public.examination_marks mark
    where mark.assessment_id=target_assessment_id
      and mark.workflow_status='approved'
      and mark.score<>0
      and not exists (
        select 1 from public.assessment_grading_scale_levels level
        where level.grading_scale_id=assessment_row.grading_scale_id
          and floor(mark.score/assessment_row.max_score*100) between level.min_percent and level.max_percent
      );
    if unmatched_marks>0 then raise exception using errcode='23514', message='The configured grading scale does not cover every approved positive score. Update the scale version before publishing.'; end if;

    perform set_config('app.apply_mark_amendment','on',true);
    update public.examination_marks mark
    set workflow_status='published',published_at=now(),
        grade_label=level.label,grade_points=level.points,
        grade_remark=coalesce(level.remark,level.description)
    from public.assessment_grading_scale_levels level
    where mark.assessment_id=target_assessment_id
      and mark.workflow_status='approved'
      and mark.score<>0
      and level.grading_scale_id=assessment_row.grading_scale_id
      and floor(mark.score/assessment_row.max_score*100) between level.min_percent and level.max_percent;
    get diagnostics affected_count=row_count;
    update public.examination_marks
    set workflow_status='published',published_at=now(),
        grade_label='BE0',grade_points=0,
        grade_remark='Zero score; below the lowest positive CBE band'
    where assessment_id=target_assessment_id and workflow_status='approved' and score=0;
    get diagnostics zero_count=row_count;
    affected_count:=affected_count+zero_count;
    perform set_config('app.apply_mark_amendment','off',true);
    update public.assessments set workflow_status='published' where id=target_assessment_id;
    insert into public.assessment_result_publication_history(
      assessment_id,action,actor_profile_id,reason,total_students,published_marks,incomplete_students
    ) values(
      target_assessment_id,'published',actor_id,cleaned_reason,total_students,
      affected_count+already_published_marks,incomplete_students
    );
    insert into public.audit_logs(actor_profile_id,action,entity,entity_id,details)
    values(actor_id,'assessment_results_published','assessments',target_assessment_id,
      jsonb_build_object('published_marks',affected_count+already_published_marks,
        'total_students',total_students,'incomplete_students',incomplete_students,
        'override_reason',case when incomplete_students>0 then cleaned_reason else null end));
    return;
  elsif target_status='unpublished' then
    if assessment_row.workflow_status<> 'published' then
      raise exception using errcode='23514', message='Only a published assessment can be unpublished.';
    end if;
    if cleaned_reason is null or length(cleaned_reason)<10 then
      raise exception using errcode='22023', message='Unpublishing results requires a reason of at least 10 characters.';
    end if;
    perform 1 from public.examination_marks where assessment_id=target_assessment_id and workflow_status='published' for update;
    select count(*) into published_marks from public.examination_marks where assessment_id=target_assessment_id and workflow_status='published';
    select count(*) into total_students
    from (
      select id student_id from public.students where class_id=assessment_row.class_id
      union
      select student_id from public.examination_marks where assessment_id=target_assessment_id
    ) assessment_cohort;
    perform set_config('app.apply_mark_amendment','on',true);
    update public.examination_marks set workflow_status='returned',published_at=null
    where assessment_id=target_assessment_id and workflow_status='published';
    get diagnostics affected_count=row_count;
    perform set_config('app.apply_mark_amendment','off',true);
    update public.assessments set workflow_status='open' where id=target_assessment_id;
    insert into public.assessment_result_publication_history(
      assessment_id,action,actor_profile_id,reason,total_students,published_marks,incomplete_students
    ) values(
      target_assessment_id,'unpublished',actor_id,cleaned_reason,total_students,published_marks,
      greatest(total_students-published_marks,0)
    );
    insert into public.audit_logs(actor_profile_id,action,entity,entity_id,details)
    values(actor_id,'assessment_results_unpublished','assessments',target_assessment_id,
      jsonb_build_object('unpublished_marks',affected_count,'reason',cleaned_reason));
    return;
  else
    raise exception using errcode='22023', message='The requested result workflow transition is invalid.';
  end if;
  get diagnostics affected_count=row_count;
  if affected_count=0 then
    raise exception using errcode='P0002', message='No marks were eligible for this review transition.';
  end if;
end;
$$;
revoke all on function public.transition_academic_assessment_marks(uuid,text,boolean,text) from public, anon, authenticated;
grant execute on function public.transition_academic_assessment_marks(uuid,text,boolean,text) to authenticated;

commit;
