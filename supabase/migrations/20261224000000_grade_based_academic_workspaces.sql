begin;

alter table public.academic_years
  alter column starts_on drop not null,
  alter column ends_on drop not null;

alter table public.terms
  alter column starts_on drop not null,
  alter column ends_on drop not null;

alter table public.subjects
  add column if not exists category text,
  add column if not exists pathway_group text,
  add column if not exists description text,
  add column if not exists is_active boolean not null default true;

with configured_subjects(code, name, category, pathway_group) as (
  values
    ('BIO', 'Biology', 'STEM', 'STEM Pathway'),
    ('CHEM', 'Chemistry', 'STEM', 'STEM Pathway'),
    ('AGRIC', 'Agriculture', 'STEM', 'STEM Pathway'),
    ('HOME-SCI', 'Home Science', 'STEM', 'STEM Pathway'),
    ('GEO', 'Geography', 'Social Sciences', 'Social Sciences Pathway'),
    ('HISTORY', 'History', 'Social Sciences', 'Social Sciences Pathway'),
    ('BUS-STUD', 'Business Studies', 'Social Sciences', 'Social Sciences Pathway'),
    ('CRE', 'CRE', 'Social Sciences', 'Social Sciences Pathway'),
    ('KIS', 'Kiswahili', 'Languages', 'Languages'),
    ('ENG', 'English', 'Languages', 'Languages'),
    ('LIT', 'Literature', 'Languages', 'Languages'),
    ('CORE-MATH', 'Core Mathematics', 'Mathematics', 'Mathematics'),
    ('ESS-MATH', 'Essential Mathematics', 'Mathematics', 'Mathematics')
)
update public.subjects as subject
set category = configured.category,
    pathway_group = configured.pathway_group,
    is_active = true
from configured_subjects as configured
where lower(subject.name) = lower(configured.name)
   or lower(subject.code) = lower(configured.code);

with configured_subjects(code, name, category, pathway_group) as (
  values
    ('BIO', 'Biology', 'STEM', 'STEM Pathway'),
    ('CHEM', 'Chemistry', 'STEM', 'STEM Pathway'),
    ('AGRIC', 'Agriculture', 'STEM', 'STEM Pathway'),
    ('HOME-SCI', 'Home Science', 'STEM', 'STEM Pathway'),
    ('GEO', 'Geography', 'Social Sciences', 'Social Sciences Pathway'),
    ('HISTORY', 'History', 'Social Sciences', 'Social Sciences Pathway'),
    ('BUS-STUD', 'Business Studies', 'Social Sciences', 'Social Sciences Pathway'),
    ('CRE', 'CRE', 'Social Sciences', 'Social Sciences Pathway'),
    ('KIS', 'Kiswahili', 'Languages', 'Languages'),
    ('ENG', 'English', 'Languages', 'Languages'),
    ('LIT', 'Literature', 'Languages', 'Languages'),
    ('CORE-MATH', 'Core Mathematics', 'Mathematics', 'Mathematics'),
    ('ESS-MATH', 'Essential Mathematics', 'Mathematics', 'Mathematics')
)
insert into public.subjects (code, name, category, pathway_group, is_active)
select configured.code, configured.name, configured.category, configured.pathway_group, true
from configured_subjects as configured
where not exists (
  select 1 from public.subjects as existing
  where lower(existing.name) = lower(configured.name)
     or lower(existing.code) = lower(configured.code)
);

create table if not exists public.grade_subject_offerings (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  grade_level text not null check (grade_level in ('Grade 10','Grade 11','Grade 12')),
  subject_id uuid not null references public.subjects(id) on delete restrict,
  is_active boolean not null default true,
  configured_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academic_year_id, grade_level, subject_id)
);
create index if not exists grade_subject_offerings_lookup_idx
  on public.grade_subject_offerings (academic_year_id, grade_level, is_active);

create table if not exists public.grade_teacher_allocations (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  grade_level text not null check (grade_level in ('Grade 10','Grade 11','Grade 12')),
  subject_id uuid not null references public.subjects(id) on delete restrict,
  teacher_profile_id uuid not null references public.profiles(id) on delete restrict,
  status text not null default 'active' check (status in ('active','ended','cancelled')),
  starts_on date not null default current_date,
  ends_on date,
  configured_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
create unique index if not exists grade_teacher_allocations_one_active_subject_idx
  on public.grade_teacher_allocations (academic_year_id, grade_level, subject_id)
  where status = 'active';
create index if not exists grade_teacher_allocations_teacher_idx
  on public.grade_teacher_allocations (teacher_profile_id, academic_year_id, grade_level)
  where status = 'active';

alter table public.learning_materials
  alter column class_id drop not null,
  add column if not exists academic_year_id uuid references public.academic_years(id) on delete restrict,
  add column if not exists grade_level text,
  add column if not exists file_size_bytes bigint check (file_size_bytes is null or file_size_bytes between 1 and 26214400);
alter table public.learning_materials
  add constraint learning_materials_grade_year_check
  check (
    (class_id is not null)
    or (
      academic_year_id is not null
      and grade_level in ('Grade 10','Grade 11','Grade 12')
    )
  );
create index if not exists learning_materials_grade_scope_idx
  on public.learning_materials (academic_year_id, grade_level, subject_id, published_at desc);

alter table public.assignment_records
  alter column class_id drop not null,
  add column if not exists academic_year_id uuid references public.academic_years(id) on delete restrict,
  add column if not exists grade_level text,
  add column if not exists term_id uuid references public.terms(id) on delete restrict,
  add column if not exists topic text,
  add column if not exists assignment_type text not null default 'written',
  add column if not exists submission_type text not null default 'file_or_text';
alter table public.assignment_records
  add constraint assignment_records_grade_year_check
  check (
    (class_id is not null)
    or (
      academic_year_id is not null
      and grade_level in ('Grade 10','Grade 11','Grade 12')
    )
  );
alter table public.assignment_records
  add constraint assignment_records_type_check
  check (assignment_type in ('written','homework','research_project','practical','revision','worksheet','group_project','other'));
alter table public.assignment_records
  add constraint assignment_records_submission_type_check
  check (submission_type in ('file','text','file_or_text'));
create index if not exists assignment_records_grade_scope_idx
  on public.assignment_records (academic_year_id, term_id, grade_level, subject_id, due_at);

alter table public.assignment_submissions
  add column if not exists student_id uuid references public.students(id) on delete set null,
  add column if not exists is_late boolean not null default false;
update public.assignment_submissions as submission
set student_id = student.id
from public.students as student
where student.profile_id = submission.student_profile_id
  and submission.student_id is null;
update public.assignment_submissions as submission
set is_late = assignment.due_at is not null and assignment.due_at < submission.submitted_at
from public.assignment_records as assignment
where assignment.id = submission.assignment_id;

create or replace function public.set_assignment_submission_lateness()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  assignment_due_at timestamptz;
begin
  select assignment.due_at into assignment_due_at
  from public.assignment_records as assignment
  where assignment.id = new.assignment_id;
  if not found then
    raise exception using errcode = '23503', message = 'The assignment does not exist.';
  end if;
  new.is_late := assignment_due_at is not null
    and assignment_due_at < coalesce(new.submitted_at, now());
  return new;
end;
$$;
revoke all on function public.set_assignment_submission_lateness() from public, anon, authenticated;
drop trigger if exists assignment_submissions_set_lateness on public.assignment_submissions;
create trigger assignment_submissions_set_lateness
before insert or update of assignment_id, submitted_at on public.assignment_submissions
for each row execute function public.set_assignment_submission_lateness();

insert into public.academic_years (name, starts_on, ends_on, is_current)
values ('2027', null, null, false)
on conflict (name) do nothing;

update public.academic_years
set is_current = false
where is_current;
update public.academic_years
set is_current = true
where name = '2027';

create unique index if not exists academic_years_single_current_idx
  on public.academic_years (is_current)
  where is_current;

insert into public.terms (academic_year_id, name, starts_on, ends_on)
select year.id, term.name, null, null
from public.academic_years as year
cross join (values ('Term 1'), ('Term 2'), ('Term 3')) as term(name)
where year.name = '2027'
  and not exists (
    select 1 from public.terms as existing
    where existing.academic_year_id = year.id
      and existing.name = term.name
  );
create unique index if not exists terms_year_name_uidx
  on public.terms (academic_year_id, name);

create or replace function public.can_teach_grade_subject(
  target_academic_year_id uuid,
  target_grade_level text,
  target_subject_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select
    public.current_app_role() in ('academics_admin','principal_admin','admin')
    or (
      public.current_app_role() = 'teacher'
      and exists (
        select 1
        from public.grade_teacher_allocations as allocation
        join public.profiles as teacher on teacher.id = allocation.teacher_profile_id
        where allocation.academic_year_id = target_academic_year_id
          and allocation.grade_level = target_grade_level
          and allocation.subject_id = target_subject_id
          and allocation.teacher_profile_id = (select auth.uid())
          and allocation.status = 'active'
          and teacher.is_active
          and teacher.account_status = 'active'
      )
    )
$$;
revoke all on function public.can_teach_grade_subject(uuid, text, uuid) from public, anon;
grant execute on function public.can_teach_grade_subject(uuid, text, uuid) to authenticated;

create or replace function public.student_has_grade_subject(
  target_student_id uuid,
  target_academic_year_id uuid,
  target_grade_level text,
  target_subject_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select exists (
    select 1
    from public.students as student
    join public.classes as learner_class on learner_class.id = student.class_id
    join public.student_subject_selections as selection
      on selection.student_id = student.id
     and selection.academic_year_id = target_academic_year_id
     and selection.subject_id = target_subject_id
    where student.id = target_student_id
      and learner_class.academic_year_id = target_academic_year_id
      and learner_class.grade_level = target_grade_level
  )
$$;
revoke all on function public.student_has_grade_subject(uuid, uuid, text, uuid) from public, anon;
grant execute on function public.student_has_grade_subject(uuid, uuid, text, uuid) to authenticated;

create or replace function public.list_student_grade_teacher_allocations(
  target_student_id uuid,
  target_academic_year_id uuid,
  target_grade_level text
)
returns table(subject_id uuid, teacher_name text)
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select allocation.subject_id, teacher.full_name
  from public.grade_teacher_allocations as allocation
  join public.profiles as teacher on teacher.id = allocation.teacher_profile_id
  where public.current_app_role() in ('student','parent')
    and public.can_access_student(target_student_id)
    and public.student_has_grade_subject(
      target_student_id,
      target_academic_year_id,
      target_grade_level,
      allocation.subject_id
    )
    and allocation.academic_year_id = target_academic_year_id
    and allocation.grade_level = target_grade_level
    and allocation.status = 'active'
    and teacher.is_active
$$;
revoke all on function public.list_student_grade_teacher_allocations(uuid, uuid, text) from public, anon;
grant execute on function public.list_student_grade_teacher_allocations(uuid, uuid, text) to authenticated;

create or replace function public.set_active_academic_year(target_academic_year_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if public.current_app_role() not in ('academics_admin','principal_admin','admin') then
    raise exception using errcode = '42501', message = 'Only an authorized academic administrator may activate an academic year.';
  end if;
  if not exists (select 1 from public.academic_years where id = target_academic_year_id) then
    raise exception using errcode = 'P0002', message = 'The academic year does not exist.';
  end if;
  update public.academic_years set is_current = false where is_current;
  update public.academic_years set is_current = true where id = target_academic_year_id;
end;
$$;
revoke all on function public.set_active_academic_year(uuid) from public, anon;
grant execute on function public.set_active_academic_year(uuid) to authenticated;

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
  if public.current_app_role() not in ('academics_admin','principal_admin','admin') then
    raise exception using errcode = '42501', message = 'Only an authorized academic administrator may create an academic year.';
  end if;
  if target_name is null or length(btrim(target_name)) not between 4 and 30 then
    raise exception using errcode = '22023', message = 'Enter a valid academic year name.';
  end if;
  if (target_starts_on is null) <> (target_ends_on is null)
     or (target_starts_on is not null and target_ends_on < target_starts_on) then
    raise exception using errcode = '22023', message = 'Provide both valid year dates, or leave both unset until confirmed.';
  end if;

  insert into public.academic_years (name, starts_on, ends_on, is_current)
  values (btrim(target_name), target_starts_on, target_ends_on, false)
  returning id into new_year_id;

  insert into public.terms (academic_year_id, name)
  values
    (new_year_id, 'Term 1'),
    (new_year_id, 'Term 2'),
    (new_year_id, 'Term 3');
  return new_year_id;
end;
$$;
revoke all on function public.create_academic_year(text, date, date) from public, anon;
grant execute on function public.create_academic_year(text, date, date) to authenticated;

create or replace function public.replace_grade_teacher_allocation(
  target_academic_year_id uuid,
  target_grade_level text,
  target_subject_id uuid,
  target_teacher_profile_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  active_allocation_id uuid;
  new_allocation_id uuid;
begin
  if public.current_app_role() not in ('academics_admin','principal_admin','admin') then
    raise exception using errcode = '42501', message = 'Only an authorized academic administrator may allocate teachers.';
  end if;
  if target_grade_level not in ('Grade 10','Grade 11','Grade 12') then
    raise exception using errcode = '22023', message = 'Choose Grade 10, Grade 11 or Grade 12.';
  end if;
  if not exists (
    select 1 from public.grade_subject_offerings as offering
    join public.subjects as subject on subject.id = offering.subject_id
    where offering.academic_year_id = target_academic_year_id
      and offering.grade_level = target_grade_level
      and offering.subject_id = target_subject_id
      and offering.is_active
      and subject.is_active
  ) then
    raise exception using errcode = '23514', message = 'Offer this active subject in the selected grade and academic year before allocating a teacher.';
  end if;
  if not exists (
    select 1
    from public.profiles as teacher
    join public.staff as staff_record on staff_record.profile_id = teacher.id
    where teacher.id = target_teacher_profile_id
      and teacher.role = 'teacher'
      and teacher.is_active
      and teacher.account_status = 'active'
      and staff_record.employment_status = 'active'
  ) then
    raise exception using errcode = '23514', message = 'Select an active teacher from the staff register.';
  end if;

  select allocation.id into active_allocation_id
  from public.grade_teacher_allocations as allocation
  where allocation.academic_year_id = target_academic_year_id
    and allocation.grade_level = target_grade_level
    and allocation.subject_id = target_subject_id
    and allocation.status = 'active'
  for update;

  if active_allocation_id is not null then
    if exists (
      select 1 from public.grade_teacher_allocations
      where id = active_allocation_id
        and teacher_profile_id = target_teacher_profile_id
    ) then
      return active_allocation_id;
    end if;
    update public.grade_teacher_allocations
    set status = 'ended', ends_on = current_date
    where id = active_allocation_id;
  end if;

  insert into public.grade_teacher_allocations (
    academic_year_id, grade_level, subject_id, teacher_profile_id, configured_by
  )
  values (
    target_academic_year_id, target_grade_level, target_subject_id,
    target_teacher_profile_id, (select auth.uid())
  )
  returning id into new_allocation_id;
  return new_allocation_id;
end;
$$;
revoke all on function public.replace_grade_teacher_allocation(uuid, text, uuid, uuid) from public, anon;
grant execute on function public.replace_grade_teacher_allocation(uuid, text, uuid, uuid) to authenticated;

create or replace function public.end_grade_teacher_allocation(target_allocation_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if public.current_app_role() not in ('academics_admin','principal_admin','admin') then
    raise exception using errcode = '42501', message = 'Only an authorized academic administrator may end teacher allocations.';
  end if;
  update public.grade_teacher_allocations
  set status = 'ended', ends_on = current_date
  where id = target_allocation_id and status = 'active';
  if not found then
    raise exception using errcode = 'P0002', message = 'An active teacher allocation was not found.';
  end if;
end;
$$;
revoke all on function public.end_grade_teacher_allocation(uuid) from public, anon;
grant execute on function public.end_grade_teacher_allocation(uuid) to authenticated;

create or replace function public.list_assignment_submission_learners(target_assignment_ids uuid[])
returns table(
  assignment_id uuid,
  student_profile_id uuid,
  first_name text,
  last_name text,
  admission_number text
)
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select submission.assignment_id, student.profile_id,
         student.first_name, student.last_name, student.admission_number
  from public.assignment_submissions as submission
  join public.students as student on student.profile_id = submission.student_profile_id
  join public.assignment_records as assignment on assignment.id = submission.assignment_id
  where submission.assignment_id = any(coalesce(target_assignment_ids, '{}'))
    and (
      public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin')
      or (
        public.current_app_role() = 'teacher'
        and (
          (
            assignment.academic_year_id is not null
            and public.can_teach_grade_subject(assignment.academic_year_id, assignment.grade_level, assignment.subject_id)
          )
          or (
            assignment.class_id is not null
            and public.can_teach_subject(assignment.class_id, assignment.subject_id)
          )
        )
      )
    )
$$;
revoke all on function public.list_assignment_submission_learners(uuid[]) from public, anon;
grant execute on function public.list_assignment_submission_learners(uuid[]) to authenticated;

create or replace function public.validate_grade_assignment_relation()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.academic_year_id is not null then
    if new.class_id is not null
       or new.grade_level not in ('Grade 10','Grade 11','Grade 12')
       or not exists (
         select 1
         from public.terms as term
         where term.id = new.term_id
           and term.academic_year_id = new.academic_year_id
       ) then
      raise exception using errcode = '23514', message = 'Grade assignments must use a term from the selected academic year and must not reference a class.';
    end if;
    if not exists (
      select 1
      from public.grade_subject_offerings as offering
      join public.subjects as subject on subject.id = offering.subject_id
      where offering.academic_year_id = new.academic_year_id
        and offering.grade_level = new.grade_level
        and offering.subject_id = new.subject_id
        and offering.is_active
        and subject.is_active
    ) then
      raise exception using errcode = '23514', message = 'The subject is not currently offered in this grade and academic year.';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.validate_grade_assignment_relation() from public, anon, authenticated;
drop trigger if exists assignment_records_validate_grade_relation on public.assignment_records;
create trigger assignment_records_validate_grade_relation
before insert or update of academic_year_id, grade_level, term_id, subject_id, class_id
on public.assignment_records
for each row execute function public.validate_grade_assignment_relation();

alter table public.grade_subject_offerings enable row level security;
alter table public.grade_teacher_allocations enable row level security;
grant select, insert, update on public.grade_subject_offerings to authenticated;
grant select on public.grade_teacher_allocations to authenticated;

drop policy if exists grade_subject_offerings_read on public.grade_subject_offerings;
create policy grade_subject_offerings_read on public.grade_subject_offerings
for select to authenticated using (true);
drop policy if exists grade_subject_offerings_manage on public.grade_subject_offerings;
create policy grade_subject_offerings_manage on public.grade_subject_offerings
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','admin'));

drop policy if exists grade_teacher_allocations_read on public.grade_teacher_allocations;
create policy grade_teacher_allocations_read on public.grade_teacher_allocations
for select to authenticated
using (
  public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin')
  or (
    public.current_app_role() = 'teacher'
    and teacher_profile_id = (select auth.uid())
  )
);
drop policy if exists grade_teacher_allocations_super_admin_read on public.grade_teacher_allocations;
create policy grade_teacher_allocations_super_admin_read on public.grade_teacher_allocations
for select to authenticated using (public.current_app_role() = 'system_super_admin');
drop policy if exists grade_teacher_allocations_student_read on public.grade_teacher_allocations;
create policy grade_teacher_allocations_student_read on public.grade_teacher_allocations
for select to authenticated using (
  public.current_app_role() in ('student','parent')
  and exists (
    select 1 from public.students as student
    where public.can_access_student(student.id)
      and public.student_has_grade_subject(
        student.id,
        grade_teacher_allocations.academic_year_id,
        grade_teacher_allocations.grade_level,
        grade_teacher_allocations.subject_id
      )
  )
);

drop policy if exists learning_materials_read_class on public.learning_materials;
create policy learning_materials_read_class on public.learning_materials
for select to authenticated using (
  public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin')
  or (
    public.current_app_role() = 'teacher'
    and (
      created_by = (select auth.uid())
      or (
        class_id is not null
        and public.can_teach_subject(class_id, subject_id)
      )
      or (
        academic_year_id is not null
        and public.can_teach_grade_subject(academic_year_id, grade_level, subject_id)
        and exists (
          select 1 from public.grade_subject_offerings as offering
          join public.subjects as subject on subject.id = offering.subject_id
          where offering.academic_year_id = learning_materials.academic_year_id
            and offering.grade_level = learning_materials.grade_level
            and offering.subject_id = learning_materials.subject_id
            and offering.is_active
            and subject.is_active
        )
      )
    )
  )
  or (
    published_at is not null
    and (available_at is null or available_at <= now())
    and (expires_at is null or expires_at > now())
    and public.current_app_role() in ('student','parent')
    and exists (
      select 1
      from public.students as student
      where public.can_access_student(student.id)
        and (
          (
            learning_materials.academic_year_id is not null
            and public.student_has_grade_subject(
              student.id,
              learning_materials.academic_year_id,
              learning_materials.grade_level,
              learning_materials.subject_id
            )
          )
          or (
            learning_materials.class_id is not null
            and (
              (learning_materials.visibility_scope = 'class' and student.class_id = learning_materials.class_id)
              or (learning_materials.visibility_scope = 'selected' and student.id = any(learning_materials.selected_student_ids))
              or (
                learning_materials.visibility_scope in ('grade','stream')
                and exists (
                  select 1 from public.classes as learner_class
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
    )
  )
);

drop policy if exists learning_materials_teacher_manage on public.learning_materials;
create policy learning_materials_teacher_manage on public.learning_materials
for all to authenticated
using (
  public.current_app_role() in ('academics_admin','admin')
  or (
    created_by = (select auth.uid())
    and public.current_app_role() = 'teacher'
    and (
      (
        academic_year_id is not null
        and public.can_teach_grade_subject(academic_year_id, grade_level, subject_id)
        and exists (
          select 1 from public.grade_subject_offerings as offering
          join public.subjects as subject on subject.id = offering.subject_id
          where offering.academic_year_id = learning_materials.academic_year_id
            and offering.grade_level = learning_materials.grade_level
            and offering.subject_id = learning_materials.subject_id
            and offering.is_active
            and subject.is_active
        )
      )
      or (
        class_id is not null
        and public.can_teach_subject(class_id, subject_id)
      )
    )
  )
)
with check (
  public.current_app_role() in ('academics_admin','admin')
  or (
    created_by = (select auth.uid())
    and public.current_app_role() = 'teacher'
    and (
      (
        academic_year_id is not null
        and public.can_teach_grade_subject(academic_year_id, grade_level, subject_id)
        and exists (
          select 1 from public.grade_subject_offerings as offering
          join public.subjects as subject on subject.id = offering.subject_id
          where offering.academic_year_id = learning_materials.academic_year_id
            and offering.grade_level = learning_materials.grade_level
            and offering.subject_id = learning_materials.subject_id
            and offering.is_active
            and subject.is_active
        )
      )
      or (
        class_id is not null
        and public.can_teach_subject(class_id, subject_id)
      )
    )
  )
);

drop policy if exists assignment_records_authorized_read on public.assignment_records;
create policy assignment_records_authorized_read on public.assignment_records
for select to authenticated using (
  public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin')
  or (
    public.current_app_role() = 'teacher'
    and (
      created_by = (select auth.uid())
      or (
        class_id is not null
        and public.can_teach_subject(class_id, subject_id)
      )
      or (
        academic_year_id is not null
        and public.can_teach_grade_subject(academic_year_id, grade_level, subject_id)
      )
    )
  )
  or (
    published_at is not null
    and public.current_app_role() in ('student','parent')
    and exists (
      select 1 from public.students as student
      where public.can_access_student(student.id)
        and (
          (
            assignment_records.academic_year_id is not null
            and public.student_has_grade_subject(
              student.id,
              assignment_records.academic_year_id,
              assignment_records.grade_level,
              assignment_records.subject_id
            )
          )
          or (
            assignment_records.class_id is not null
            and student.class_id = assignment_records.class_id
          )
        )
    )
  )
);

drop policy if exists assignment_records_academic_manage on public.assignment_records;
create policy assignment_records_academic_manage on public.assignment_records
for all to authenticated
using (public.current_app_role() in ('academics_admin','admin'))
with check (public.current_app_role() in ('academics_admin','admin'));

drop policy if exists assignment_records_teacher_manage on public.assignment_records;
create policy assignment_records_teacher_manage on public.assignment_records
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.current_app_role() = 'teacher'
  and (
    (
      academic_year_id is not null
      and public.can_teach_grade_subject(academic_year_id, grade_level, subject_id)
      and exists (
        select 1
        from public.grade_subject_offerings as offering
        join public.subjects as subject on subject.id = offering.subject_id
        where offering.academic_year_id = assignment_records.academic_year_id
          and offering.grade_level = assignment_records.grade_level
          and offering.subject_id = assignment_records.subject_id
          and offering.is_active
          and subject.is_active
      )
    )
    or (
      class_id is not null
      and public.can_teach_subject(class_id, subject_id)
    )
  )
);
drop policy if exists assignment_records_teacher_publish on public.assignment_records;
create policy assignment_records_teacher_publish on public.assignment_records
for update to authenticated
using (
  created_by = (select auth.uid())
  and public.current_app_role() = 'teacher'
  and published_at is null
  and (
    (
      academic_year_id is not null
      and public.can_teach_grade_subject(academic_year_id, grade_level, subject_id)
    )
    or (
      class_id is not null
      and public.can_teach_subject(class_id, subject_id)
    )
  )
)
with check (
  created_by = (select auth.uid())
  and public.current_app_role() = 'teacher'
  and (
    (
      academic_year_id is not null
      and public.can_teach_grade_subject(academic_year_id, grade_level, subject_id)
    )
    or (
      class_id is not null
      and public.can_teach_subject(class_id, subject_id)
    )
  )
);
drop policy if exists assignment_records_teacher_delete_draft on public.assignment_records;
create policy assignment_records_teacher_delete_draft on public.assignment_records
for delete to authenticated
using (
  created_by = (select auth.uid())
  and public.current_app_role() = 'teacher'
  and published_at is null
  and academic_year_id is not null
  and public.can_teach_grade_subject(academic_year_id, grade_level, subject_id)
);

revoke insert, update, delete on public.assignment_records from authenticated;
grant insert (
  class_id, subject_id, created_by, title, instructions, due_at, issued_at, max_score,
  attachment_path, published_at, academic_year_id, grade_level, term_id, topic,
  assignment_type, submission_type
) on public.assignment_records to authenticated;
grant update (
  title, instructions, due_at, issued_at, max_score, attachment_path, published_at,
  term_id, topic, assignment_type, submission_type
) on public.assignment_records to authenticated;
grant delete on public.assignment_records to authenticated;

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
      join public.assignment_records as assignment on assignment.id = assignment_submissions.assignment_id
      where student.profile_id = assignment_submissions.student_profile_id
        and public.can_access_student(student.id)
        and assignment.published_at is not null
    )
  )
  or (
    public.current_app_role() = 'teacher'
    and exists (
      select 1
      from public.assignment_records as assignment
      where assignment.id = assignment_submissions.assignment_id
        and (
          (
            assignment.academic_year_id is not null
            and public.can_teach_grade_subject(assignment.academic_year_id, assignment.grade_level, assignment.subject_id)
          )
          or (
            assignment.class_id is not null
            and public.can_teach_subject(assignment.class_id, assignment.subject_id)
          )
        )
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
    from public.students as student
    join public.assignment_records as assignment on assignment.id = assignment_submissions.assignment_id
    where student.profile_id = (select auth.uid())
      and assignment_submissions.student_id = student.id
      and assignment.published_at is not null
      and assignment_submissions.is_late = (assignment.due_at is not null and assignment.due_at < now())
      and (
        (
          assignment.academic_year_id is not null
          and public.student_has_grade_subject(
            student.id, assignment.academic_year_id, assignment.grade_level, assignment.subject_id
          )
        )
        or (
          assignment.class_id is not null
          and student.class_id = assignment.class_id
        )
      )
      and (assignment.submission_type <> 'file' or assignment_submissions.storage_path is not null)
      and (assignment.submission_type <> 'text' or nullif(btrim(assignment_submissions.submission_text), '') is not null)
  )
);
revoke insert, update, delete on public.assignment_submissions from authenticated;
grant insert (assignment_id, student_id, student_profile_id, submission_text, storage_path, status, is_late)
  on public.assignment_submissions to authenticated;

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
  assignment_year_id uuid;
  assignment_grade_level text;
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

  select assignment.class_id, assignment.subject_id, assignment.academic_year_id,
         assignment.grade_level, assignment.max_score
  into assignment_class_id, assignment_subject_id, assignment_year_id,
       assignment_grade_level, assignment_max_score
  from public.assignment_submissions as submission
  join public.assignment_records as assignment on assignment.id = submission.assignment_id
  where submission.id = target_submission_id
    and submission.status = 'submitted'
  for update of submission;
  if not found then
    raise exception using errcode = 'P0002', message = 'A submitted assignment was not found.';
  end if;
  if reviewer_role = 'teacher'
    and not (
      (
        assignment_year_id is not null
        and public.can_teach_grade_subject(assignment_year_id, assignment_grade_level, assignment_subject_id)
      )
      or (
        assignment_class_id is not null
        and public.can_teach_subject(assignment_class_id, assignment_subject_id)
      )
    ) then
    raise exception using errcode = '42501', message = 'Teachers may grade only their assigned grade and subject.';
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
declare
  submission_row public.assignment_submissions%rowtype;
  assignment_row public.assignment_records%rowtype;
  learner_id uuid;
begin
  if public.current_app_role() is distinct from 'student' then
    raise exception using errcode = '42501', message = 'Only the submitting learner may resubmit work.';
  end if;
  if (new_submission_text is null or length(btrim(new_submission_text)) < 1)
     and (new_submission_storage_path is null or length(new_submission_storage_path) < 1) then
    raise exception using errcode = '22023', message = 'Provide submission text or a file.';
  end if;
  if new_submission_text is not null and length(new_submission_text) > 10000 then
    raise exception using errcode = '22023', message = 'Submission text cannot exceed 10000 characters.';
  end if;
  if new_submission_storage_path is not null
     and new_submission_storage_path not like (select auth.uid())::text || '/submissions/%' then
    raise exception using errcode = '42501', message = 'The submission file path is invalid.';
  end if;

  select * into submission_row
  from public.assignment_submissions as submission
  where submission.id = target_submission_id
    and submission.student_profile_id = (select auth.uid())
    and submission.status = 'returned'
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'A returned submission was not found.';
  end if;
  select * into assignment_row
  from public.assignment_records
  where id = submission_row.assignment_id and published_at is not null;
  if not found then
    raise exception using errcode = '42501', message = 'The assignment is no longer available for resubmission.';
  end if;
  select id into learner_id
  from public.students
  where profile_id = (select auth.uid());
  if learner_id is null or not (
    (
      assignment_row.academic_year_id is not null
      and public.student_has_grade_subject(
        learner_id, assignment_row.academic_year_id, assignment_row.grade_level, assignment_row.subject_id
      )
    )
    or (
      assignment_row.class_id is not null
      and exists (
        select 1 from public.students
        where id = learner_id and class_id = assignment_row.class_id
      )
    )
  ) then
    raise exception using errcode = '42501', message = 'The assignment is not available to the learner’s current enrollment.';
  end if;
  if assignment_row.submission_type = 'file' and new_submission_storage_path is null then
    raise exception using errcode = '22023', message = 'This assignment requires a file upload.';
  end if;
  if assignment_row.submission_type = 'text' and nullif(btrim(new_submission_text), '') is null then
    raise exception using errcode = '22023', message = 'This assignment requires a written response.';
  end if;

  update public.assignment_submissions as submission
  set submission_text = nullif(btrim(new_submission_text), ''),
      storage_path = new_submission_storage_path,
      status = 'submitted',
      feedback = null,
      graded_by = null,
      submitted_at = now(),
      is_late = assignment_row.due_at is not null and assignment_row.due_at < now()
  where submission.id = target_submission_id;
end;
$$;
revoke all on function public.resubmit_assignment_submission(uuid, text, text) from public, anon;
grant execute on function public.resubmit_assignment_submission(uuid, text, text) to authenticated;

update storage.buckets
set public = false,
    file_size_limit = 26214400,
    allowed_mime_types = array[
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/jpeg',
      'image/png'
    ]
where id = 'academic-assignment-files';

drop policy if exists academic_learning_authorized_download on storage.objects;
create policy academic_learning_authorized_download on storage.objects
for select to authenticated using (
  bucket_id = 'academic-learning-centre'
  and exists (
    select 1 from public.learning_materials as material
    where material.storage_path = name
  )
);
drop policy if exists academic_learning_authorized_delete on storage.objects;
create policy academic_learning_authorized_delete on storage.objects
for delete to authenticated using (
  bucket_id = 'academic-learning-centre'
  and exists (
    select 1 from public.learning_materials as material
    where material.storage_path = name
      and (
        public.current_app_role() in ('academics_admin','admin')
        or (
          material.created_by = (select auth.uid())
          and public.current_app_role() = 'teacher'
          and material.academic_year_id is not null
          and public.can_teach_grade_subject(material.academic_year_id, material.grade_level, material.subject_id)
        )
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
      select 1 from public.assignment_submissions as submission
      where submission.storage_path = name
        and (
          submission.student_profile_id = (select auth.uid())
          or public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin')
          or exists (
            select 1 from public.assignment_records as assignment
            where assignment.id = submission.assignment_id
              and (
                (
                  assignment.academic_year_id is not null
                  and public.can_teach_grade_subject(assignment.academic_year_id, assignment.grade_level, assignment.subject_id)
                )
                or (
                  assignment.class_id is not null
                  and public.can_teach_subject(assignment.class_id, assignment.subject_id)
                )
              )
          )
        )
    )
  )
);

drop trigger if exists grade_subject_offerings_updated_at on public.grade_subject_offerings;
create trigger grade_subject_offerings_updated_at before update on public.grade_subject_offerings
for each row execute function public.set_updated_at();
drop trigger if exists grade_teacher_allocations_updated_at on public.grade_teacher_allocations;
create trigger grade_teacher_allocations_updated_at before update on public.grade_teacher_allocations
for each row execute function public.set_updated_at();

commit;
