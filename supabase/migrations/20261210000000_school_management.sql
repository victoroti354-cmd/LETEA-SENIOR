create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  phone text,
  role text not null default 'student' check (role in ('admin', 'teacher', 'student', 'parent')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

create table public.terms (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years (id) on delete restrict,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academic_year_id, name),
  check (ends_on >= starts_on)
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  stream text,
  academic_year_id uuid not null references public.academic_years (id) on delete restrict,
  class_teacher_profile_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (name, stream, academic_year_id)
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  admission_number text not null unique,
  first_name text not null,
  last_name text not null,
  class_id uuid references public.classes (id) on delete set null,
  status text not null default 'active' check (status in ('active', 'inactive', 'graduated', 'transferred')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.guardians (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.student_guardians (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  guardian_profile_id uuid not null references public.profiles (id) on delete cascade,
  relationship text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, guardian_profile_id)
);

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  staff_number text not null unique,
  employment_type text not null check (employment_type in ('teaching', 'non-teaching')),
  department text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.class_subjects (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  teacher_profile_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (class_id, subject_id)
);

create table public.teaching_assignments (
  id uuid primary key default gen_random_uuid(),
  staff_profile_id uuid not null references public.profiles (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (staff_profile_id, class_id, subject_id)
);

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  term_id uuid not null references public.terms (id) on delete restrict,
  name text not null,
  max_score numeric(7, 2) not null check (max_score > 0),
  assessed_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.examination_marks (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  score numeric(7, 2) not null check (score >= 0),
  recorded_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (assessment_id, student_id)
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  recorded_by uuid not null references public.profiles (id) on delete restrict,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, attendance_date)
);

create table public.timetable (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  teacher_profile_id uuid not null references public.profiles (id) on delete restrict,
  weekday smallint not null check (weekday between 1 and 5),
  starts_at time not null,
  ends_at time not null,
  room text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table public.fee_structures (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years (id) on delete restrict,
  term_id uuid not null references public.terms (id) on delete restrict,
  class_id uuid not null references public.classes (id) on delete cascade,
  item text not null,
  amount_kes numeric(12, 2) not null check (amount_kes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.fee_accounts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  fee_structure_id uuid not null references public.fee_structures (id) on delete restrict,
  amount_due_kes numeric(12, 2) not null check (amount_due_kes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, fee_structure_id)
);

create table public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  fee_account_id uuid not null references public.fee_accounts (id) on delete restrict,
  receipt_number text not null unique,
  amount_kes numeric(12, 2) not null check (amount_kes > 0),
  method text not null check (method in ('cash', 'bank_transfer', 'cheque', 'other')),
  reference text,
  received_at timestamptz not null default now(),
  recorded_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.admission_applications (
  id uuid primary key default gen_random_uuid(),
  application_number text not null unique,
  applicant_name text not null,
  requested_class text not null,
  guardian_email text not null,
  guardian_phone text not null,
  status text not null default 'received' check (status in ('received', 'under_review', 'accepted', 'declined')),
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  audience text not null check (audience in ('all', 'students', 'parents', 'teachers', 'staff')),
  published_at timestamptz,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  location text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  published_at timestamptz,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);

create table public.learning_materials (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  title text not null,
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  created_by uuid not null references public.profiles (id) on delete restrict,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_profile_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index students_class_id_idx on public.students (class_id);
create index student_guardians_guardian_idx on public.student_guardians (guardian_profile_id, student_id);
create index teaching_assignments_teacher_class_idx on public.teaching_assignments (staff_profile_id, class_id);
create index examination_marks_student_idx on public.examination_marks (student_id, assessment_id);
create index attendance_student_date_idx on public.attendance (student_id, attendance_date desc);
create index fee_accounts_student_idx on public.fee_accounts (student_id);
create index fee_payments_account_idx on public.fee_payments (fee_account_id, received_at desc);
create index announcements_published_idx on public.announcements (published_at desc) where published_at is not null;
create index events_published_idx on public.events (starts_at) where published_at is not null;

create or replace function public.prevent_fee_balance_below_payments()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  total_paid numeric(12, 2);
begin
  select coalesce(sum(payment.amount_kes), 0) into total_paid
  from public.fee_payments as payment
  where payment.fee_account_id = new.id;
  if new.amount_due_kes < total_paid then
    raise exception 'Fee amount cannot be lower than payments already recorded.';
  end if;
  return new;
end;
$$;

create trigger fee_account_due_not_below_paid
before update of amount_due_kes on public.fee_accounts
for each row execute function public.prevent_fee_balance_below_payments();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles', 'academic_years', 'terms', 'classes', 'subjects', 'students',
    'guardians', 'student_guardians', 'staff', 'class_subjects',
    'teaching_assignments', 'assessments', 'examination_marks', 'attendance',
    'timetable', 'fee_structures', 'fee_accounts', 'fee_payments',
    'admission_applications', 'announcements', 'events', 'learning_materials',
    'notifications', 'audit_logs'
  ]
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      table_name
    );
  end loop;
end;
$$;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(left(new.raw_user_meta_data ->> 'full_name', 160), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger create_profile_after_signup
after insert on auth.users
for each row execute function public.create_profile_for_new_user();

create or replace function public.audit_school_record_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  record_id uuid;
  actor_id uuid := (select auth.uid());
begin
  if tg_op = 'DELETE' then
    record_id := old.id;
  else
    record_id := new.id;
  end if;
  if actor_id is not null and not exists (
    select 1 from public.profiles as profile where profile.id = actor_id
  ) then
    actor_id := null;
  end if;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    actor_id,
    lower(tg_op),
    tg_table_name,
    record_id,
    jsonb_build_object('operation', lower(tg_op))
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles', 'academic_years', 'terms', 'classes', 'subjects', 'students',
    'guardians', 'student_guardians', 'staff', 'class_subjects',
    'teaching_assignments', 'assessments', 'examination_marks', 'attendance',
    'timetable', 'fee_structures', 'fee_accounts', 'admission_applications',
    'announcements', 'events', 'learning_materials'
  ]
  loop
    execute format(
      'create trigger audit_school_record_change after insert or update or delete on public.%I for each row execute function public.audit_school_record_change()',
      table_name
    );
  end loop;
end;
$$;

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select profile.role
  from public.profiles as profile
  where profile.id = (select auth.uid())
$$;

create or replace function public.is_school_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(public.current_app_role() = 'admin', false)
$$;

create or replace function public.can_teach_class(target_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_school_admin()
    or (
      public.current_app_role() = 'teacher'
      and exists (
      select 1 from public.teaching_assignments as assignment
      where assignment.class_id = target_class_id
        and assignment.staff_profile_id = (select auth.uid())
      )
    )
$$;

create or replace function public.can_teach_subject(target_class_id uuid, target_subject_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_school_admin()
    or (
      public.current_app_role() = 'teacher'
      and exists (
      select 1 from public.teaching_assignments as assignment
      where assignment.class_id = target_class_id
        and assignment.subject_id = target_subject_id
        and assignment.staff_profile_id = (select auth.uid())
      )
    )
$$;

create or replace function public.can_access_student(target_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_school_admin()
    or exists (
      select 1 from public.students as student
      where student.id = target_student_id
        and public.current_app_role() = 'student'
        and student.profile_id = (select auth.uid())
    )
    or exists (
      select 1 from public.student_guardians as link
      join public.profiles as guardian_profile on guardian_profile.id = link.guardian_profile_id
      where link.student_id = target_student_id
        and link.guardian_profile_id = (select auth.uid())
        and guardian_profile.role = 'parent'
    )
    or exists (
      select 1
      from public.students as student
      join public.teaching_assignments as assignment on assignment.class_id = student.class_id
      join public.profiles as teacher_profile on teacher_profile.id = assignment.staff_profile_id
      where student.id = target_student_id
        and teacher_profile.role = 'teacher'
        and assignment.staff_profile_id = (select auth.uid())
    )
$$;

create or replace function public.can_view_student_finances(target_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_school_admin()
    or exists (
      select 1 from public.students as student
      where student.id = target_student_id
        and public.current_app_role() = 'student'
        and student.profile_id = (select auth.uid())
    )
    or exists (
      select 1 from public.student_guardians as link
      join public.profiles as guardian_profile on guardian_profile.id = link.guardian_profile_id
      where link.student_id = target_student_id
        and link.guardian_profile_id = (select auth.uid())
        and guardian_profile.role = 'parent'
    )
$$;

create or replace function public.can_access_class(target_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.can_teach_class(target_class_id)
    or exists (
      select 1 from public.students as student
      where student.class_id = target_class_id
        and public.can_access_student(student.id)
    )
$$;

create or replace function public.record_fee_payment(
  target_fee_account_id uuid,
  payment_amount numeric,
  payment_method text,
  payment_reference text default null
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  account_due numeric(12, 2);
  account_paid numeric(12, 2);
  new_payment_id uuid := gen_random_uuid();
  new_receipt_number text := 'RCPT-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
begin
  if not public.is_school_admin() then
    raise exception 'Only administrators may record fee payments.';
  end if;
  if payment_amount is null or payment_amount <= 0 then
    raise exception 'Payment amount must be greater than zero.';
  end if;
  if payment_amount > 9999999999.99 or payment_amount <> round(payment_amount, 2) then
    raise exception 'Payment amount must fit the fee account and use no more than two decimal places.';
  end if;
  if length(payment_reference) > 100 then
    raise exception 'Payment reference is too long.';
  end if;
  if payment_method is null or payment_method not in ('cash', 'bank_transfer', 'cheque', 'other') then
    raise exception 'Payment method is invalid.';
  end if;

  select account.amount_due_kes into account_due
  from public.fee_accounts as account
  where account.id = target_fee_account_id
  for update;
  if not found then
    raise exception 'Fee account was not found.';
  end if;

  select coalesce(sum(payment.amount_kes), 0) into account_paid
  from public.fee_payments as payment
  where payment.fee_account_id = target_fee_account_id;
  if payment_amount > account_due - account_paid then
    raise exception 'Payment exceeds the outstanding fee balance.';
  end if;

  insert into public.fee_payments (
    id, fee_account_id, receipt_number, amount_kes, method, reference, recorded_by
  )
  values (
    new_payment_id, target_fee_account_id, new_receipt_number,
    payment_amount, payment_method, nullif(trim(payment_reference), ''), (select auth.uid())
  );

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'fee_payment_recorded',
    'fee_payments',
    new_payment_id,
    jsonb_build_object('fee_account_id', target_fee_account_id, 'amount_kes', payment_amount, 'receipt_number', new_receipt_number)
  );
  return new_receipt_number;
end;
$$;

alter table public.profiles enable row level security;
alter table public.academic_years enable row level security;
alter table public.terms enable row level security;
alter table public.classes enable row level security;
alter table public.subjects enable row level security;
alter table public.students enable row level security;
alter table public.guardians enable row level security;
alter table public.student_guardians enable row level security;
alter table public.staff enable row level security;
alter table public.class_subjects enable row level security;
alter table public.teaching_assignments enable row level security;
alter table public.assessments enable row level security;
alter table public.examination_marks enable row level security;
alter table public.attendance enable row level security;
alter table public.timetable enable row level security;
alter table public.fee_structures enable row level security;
alter table public.fee_accounts enable row level security;
alter table public.fee_payments enable row level security;
alter table public.admission_applications enable row level security;
alter table public.announcements enable row level security;
alter table public.events enable row level security;
alter table public.learning_materials enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke update on public.profiles from authenticated;
grant update (full_name, phone, updated_at) on public.profiles to authenticated;
revoke update on public.notifications from authenticated;
grant update (read_at, updated_at) on public.notifications to authenticated;

revoke all on function public.current_app_role() from public, anon;
revoke all on function public.is_school_admin() from public, anon;
revoke all on function public.can_teach_class(uuid) from public, anon;
revoke all on function public.can_teach_subject(uuid, uuid) from public, anon;
revoke all on function public.can_access_student(uuid) from public, anon;
revoke all on function public.can_view_student_finances(uuid) from public, anon;
revoke all on function public.can_access_class(uuid) from public, anon;
revoke all on function public.record_fee_payment(uuid, numeric, text, text) from public, anon;
grant execute on function public.current_app_role() to authenticated;
grant execute on function public.is_school_admin() to authenticated;
grant execute on function public.can_teach_class(uuid) to authenticated;
grant execute on function public.can_teach_subject(uuid, uuid) to authenticated;
grant execute on function public.can_access_student(uuid) to authenticated;
grant execute on function public.can_view_student_finances(uuid) to authenticated;
grant execute on function public.can_access_class(uuid) to authenticated;
grant execute on function public.record_fee_payment(uuid, numeric, text, text) to authenticated;

create policy profiles_select_own_or_admin on public.profiles
for select to authenticated
using (id = (select auth.uid()) or public.is_school_admin());
create policy profiles_update_own on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy academic_years_read_authenticated on public.academic_years
for select to authenticated using (true);
create policy academic_years_admin_manage on public.academic_years
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());
create policy terms_read_authenticated on public.terms
for select to authenticated using (true);
create policy terms_admin_manage on public.terms
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());

create policy classes_read_authorized on public.classes
for select to authenticated using (public.can_access_class(id));
create policy classes_admin_manage on public.classes
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());
create policy subjects_read_authorized on public.subjects
for select to authenticated using (
  public.is_school_admin()
  or exists (
    select 1 from public.class_subjects as link
    where link.subject_id = id and public.can_access_class(link.class_id)
  )
);
create policy subjects_admin_manage on public.subjects
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());
create policy class_subjects_read_authorized on public.class_subjects
for select to authenticated using (public.can_access_class(class_id));
create policy class_subjects_admin_manage on public.class_subjects
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());

create policy students_read_authorized on public.students
for select to authenticated using (public.can_access_student(id));
create policy students_admin_manage on public.students
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());
create policy guardians_read_own_or_admin on public.guardians
for select to authenticated using (
  (profile_id = (select auth.uid()) and public.current_app_role() = 'parent')
  or public.is_school_admin()
);
create policy guardians_admin_manage on public.guardians
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());
create policy student_guardians_read_linked on public.student_guardians
for select to authenticated using (
  (guardian_profile_id = (select auth.uid()) and public.current_app_role() = 'parent')
  or public.is_school_admin()
  or exists (
    select 1 from public.students as student
    where student.id = public.student_guardians.student_id
      and student.profile_id = (select auth.uid())
      and public.current_app_role() = 'student'
  )
);
create policy student_guardians_admin_manage on public.student_guardians
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());
create policy staff_read_own_or_admin on public.staff
for select to authenticated using (profile_id = (select auth.uid()) or public.is_school_admin());
create policy staff_admin_manage on public.staff
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());

create policy teaching_assignments_read_own_or_admin on public.teaching_assignments
for select to authenticated using (staff_profile_id = (select auth.uid()) or public.is_school_admin());
create policy teaching_assignments_admin_manage on public.teaching_assignments
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());

create policy assessments_read_authorized on public.assessments
for select to authenticated using (
  public.can_teach_subject(class_id, subject_id)
  or (
    public.current_app_role() in ('parent', 'student')
    and exists (
      select 1 from public.students as student
      where student.class_id = assessments.class_id
        and public.can_access_student(student.id)
    )
  )
);
create policy assessments_teacher_manage on public.assessments
for all to authenticated using (public.can_teach_subject(class_id, subject_id))
with check (public.can_teach_subject(class_id, subject_id));
create policy marks_read_authorized on public.examination_marks
for select to authenticated using (
  public.is_school_admin()
  or (
    public.current_app_role() in ('parent', 'student')
    and public.can_access_student(student_id)
  )
  or exists (
    select 1
    from public.assessments as assessment
    join public.students as student on student.id = examination_marks.student_id
    where assessment.id = examination_marks.assessment_id
      and assessment.class_id = student.class_id
      and public.can_teach_subject(assessment.class_id, assessment.subject_id)
  )
);
create policy marks_teacher_manage on public.examination_marks
for all to authenticated using (
  exists (
    select 1 from public.assessments as assessment
    join public.students as student on student.id = examination_marks.student_id
    where assessment.id = assessment_id
      and assessment.class_id = student.class_id
      and public.can_teach_subject(assessment.class_id, assessment.subject_id)
  )
)
with check (
  recorded_by = (select auth.uid())
  and exists (
    select 1 from public.assessments as assessment
    join public.students as student on student.id = examination_marks.student_id
    where assessment.id = assessment_id
      and assessment.class_id = student.class_id
      and score <= assessment.max_score
      and public.can_teach_subject(assessment.class_id, assessment.subject_id)
  )
);

create policy attendance_read_authorized on public.attendance
for select to authenticated using (public.can_access_student(student_id));
create policy attendance_teacher_manage on public.attendance
for all to authenticated using (
  exists (
    select 1 from public.students as student
    where student.id = attendance.student_id and public.can_teach_class(student.class_id)
  )
)
with check (
  recorded_by = (select auth.uid())
  and exists (
    select 1 from public.students as student
    where student.id = attendance.student_id and public.can_teach_class(student.class_id)
  )
);
create policy timetable_read_authorized on public.timetable
for select to authenticated using (public.can_access_class(class_id));
create policy timetable_admin_manage on public.timetable
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());

create policy fee_structures_read_authenticated on public.fee_structures
for select to authenticated using (
  public.is_school_admin()
  or exists (
    select 1 from public.fee_accounts as account
    where account.fee_structure_id = fee_structures.id
      and public.can_view_student_finances(account.student_id)
  )
);
create policy fee_structures_admin_manage on public.fee_structures
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());
create policy fee_accounts_read_authorized on public.fee_accounts
for select to authenticated using (public.can_view_student_finances(student_id));
create policy fee_accounts_admin_manage on public.fee_accounts
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());
create policy fee_payments_read_authorized on public.fee_payments
for select to authenticated using (
  exists (
    select 1 from public.fee_accounts as account
    where account.id = fee_account_id
      and public.can_view_student_finances(account.student_id)
  )
);
create policy admission_applications_admin_manage on public.admission_applications
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());
create policy announcements_read_published_audience on public.announcements
for select to authenticated using (
  public.is_school_admin()
  or (
    published_at is not null
    and (
      audience = 'all'
      or (audience = 'students' and public.current_app_role() = 'student')
      or (audience = 'parents' and public.current_app_role() = 'parent')
      or (audience = 'teachers' and public.current_app_role() = 'teacher')
      or (audience = 'staff' and public.current_app_role() in ('teacher', 'admin'))
    )
  )
);
create policy announcements_admin_manage on public.announcements
for all to authenticated using (public.is_school_admin()) with check (
  public.is_school_admin()
);
create policy events_read_published on public.events
for select to authenticated using (public.is_school_admin() or published_at is not null);
create policy events_admin_manage on public.events
for all to authenticated using (public.is_school_admin()) with check (
  public.is_school_admin()
);

create policy learning_materials_read_class on public.learning_materials
for select to authenticated using (
  public.can_teach_subject(class_id, subject_id)
  or (
    public.current_app_role() in ('parent', 'student')
    and published_at is not null
    and exists (
      select 1 from public.students as student
      where student.class_id = learning_materials.class_id
        and public.can_access_student(student.id)
    )
  )
);
create policy learning_materials_teacher_manage on public.learning_materials
for all to authenticated using (
  public.is_school_admin()
  or (created_by = (select auth.uid()) and public.can_teach_subject(class_id, subject_id))
)
with check (
  public.is_school_admin()
  or (
    created_by = (select auth.uid())
    and public.can_teach_subject(class_id, subject_id)
  )
);

create policy notifications_read_own_or_admin on public.notifications
for select to authenticated using (profile_id = (select auth.uid()) or public.is_school_admin());
create policy notifications_update_own on public.notifications
for update to authenticated using (profile_id = (select auth.uid()))
with check (profile_id = (select auth.uid()));
create policy notifications_admin_manage on public.notifications
for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());
create policy audit_logs_admin_read on public.audit_logs
for select to authenticated using (public.is_school_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'school-private',
  'school-private',
  false,
  5242880,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy school_files_read_authorized on storage.objects
for select to authenticated using (
  storage.objects.bucket_id = 'school-private'
  and (storage.foldername(storage.objects.name))[1] = 'learning-materials'
  and exists (
    select 1 from public.classes as school_class
    where school_class.id::text = (storage.foldername(storage.objects.name))[2]
      and exists (
        select 1 from public.subjects as subject
        where subject.id::text = (storage.foldername(storage.objects.name))[3]
          and (
            public.can_teach_subject(school_class.id, subject.id)
            or (
              public.current_app_role() in ('parent', 'student')
              and public.can_access_class(school_class.id)
              and exists (
                select 1 from public.learning_materials as material
                where material.storage_path = storage.objects.name
                  and material.class_id = school_class.id
                  and material.subject_id = subject.id
                  and material.published_at is not null
              )
            )
          )
      )
  )
);
create policy school_files_teacher_upload on storage.objects
for insert to authenticated with check (
  storage.objects.bucket_id = 'school-private'
  and (storage.foldername(storage.objects.name))[1] = 'learning-materials'
  and exists (
    select 1
    from public.classes as school_class
    join public.subjects as subject on subject.id::text = (storage.foldername(storage.objects.name))[3]
    where school_class.id::text = (storage.foldername(storage.objects.name))[2]
      and public.can_teach_subject(school_class.id, subject.id)
  )
);
create policy school_files_authorized_delete on storage.objects
for delete to authenticated using (
  storage.objects.bucket_id = 'school-private'
  and (storage.foldername(storage.objects.name))[1] = 'learning-materials'
  and exists (
    select 1
    from public.classes as school_class
    join public.subjects as subject on subject.id::text = (storage.foldername(storage.objects.name))[3]
    where school_class.id::text = (storage.foldername(storage.objects.name))[2]
      and (public.is_school_admin() or public.can_teach_subject(school_class.id, subject.id))
  )
);
