begin;

alter table public.profiles
  add column if not exists username text,
  add column if not exists account_status text not null default 'active',
  add column if not exists password_change_required boolean not null default false,
  add column if not exists password_change_required_at timestamptz,
  add column if not exists account_status_changed_at timestamptz not null default now();

alter table public.profiles
  add constraint profiles_account_status_check
  check (account_status in ('active', 'suspended', 'disabled'));

alter table public.profiles
  alter column is_active set default false,
  alter column account_status set default 'disabled';

create unique index if not exists profiles_role_username_unique
  on public.profiles (role, lower(username))
  where username is not null;

create or replace function public.protect_school_profile_security_fields()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if old.id = (select auth.uid()) and (
    new.role is distinct from old.role
    or new.username is distinct from old.username
    or new.account_status is distinct from old.account_status
    or new.password_change_required is distinct from old.password_change_required
    or new.password_change_required_at is distinct from old.password_change_required_at
    or new.is_active is distinct from old.is_active
  ) then
    raise exception using
      errcode = '42501',
      message = 'School role, username, account status and password requirements are managed by authorized school workflows.';
  end if;
  return new;
end;
$$;

revoke all on function public.protect_school_profile_security_fields()
  from public, anon, authenticated, service_role;

drop trigger if exists protect_school_profile_security_fields on public.profiles;
create trigger protect_school_profile_security_fields
before update on public.profiles
for each row execute function public.protect_school_profile_security_fields();

create table if not exists public.school_login_attempts (
  bucket_key text primary key,
  window_started_at timestamptz not null,
  attempt_count integer not null check (attempt_count >= 0),
  updated_at timestamptz not null default now()
);
alter table public.school_login_attempts enable row level security;
revoke all on public.school_login_attempts from public, anon, authenticated, service_role;

create or replace function public.consume_school_login_attempt(
  attempt_bucket_key text,
  attempt_limit integer default 8,
  window_seconds integer default 900
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  current_attempts integer;
  current_window timestamptz;
begin
  if auth.role() is distinct from 'service_role'
    or attempt_bucket_key is null
    or attempt_bucket_key !~ '^[a-f0-9]{64}$'
    or attempt_limit < 1
    or window_seconds < 1 then
    raise exception using errcode = '42501', message = 'Login limiter access denied.';
  end if;

  insert into public.school_login_attempts(bucket_key, window_started_at, attempt_count)
  values (attempt_bucket_key, now(), 1)
  on conflict (bucket_key) do nothing;

  select attempt_count, window_started_at
  into current_attempts, current_window
  from public.school_login_attempts
  where bucket_key = attempt_bucket_key
  for update;

  if current_window <= now() - make_interval(secs => window_seconds) then
    update public.school_login_attempts
    set window_started_at = now(), attempt_count = 1, updated_at = now()
    where bucket_key = attempt_bucket_key;
    return true;
  end if;

  if current_attempts >= attempt_limit then
    return false;
  end if;

  update public.school_login_attempts
  set attempt_count = attempt_count + 1, updated_at = now()
  where bucket_key = attempt_bucket_key;
  return true;
end;
$$;

revoke all on function public.consume_school_login_attempt(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_school_login_attempt(text, integer, integer)
  to service_role;

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select profile.role
  from public.profiles as profile
  where profile.id = (select auth.uid())
    and profile.is_active
    and profile.account_status = 'active'
    and not profile.password_change_required
$$;

revoke all on function public.current_app_role() from public, anon;
grant execute on function public.current_app_role() to authenticated;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name, is_active, account_status)
  values (
    new.id,
    coalesce(left(new.raw_user_meta_data ->> 'full_name', 160), ''),
    false,
    'disabled'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.create_profile_for_new_user() from public, anon, authenticated, service_role;

create or replace function public.can_access_student(target_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select public.is_school_admin()
    or exists (
      select 1 from public.students as student
      where student.id = target_student_id
        and student.profile_id = (select auth.uid())
        and public.current_app_role() = 'student'
    )
    or exists (
      select 1 from public.student_guardians as link
      where link.student_id = target_student_id
        and link.guardian_profile_id = (select auth.uid())
        and public.current_app_role() = 'parent'
    )
    or exists (
      select 1 from public.students as student
      join public.teaching_assignments as assignment on assignment.class_id = student.class_id
      where student.id = target_student_id
        and assignment.staff_profile_id = (select auth.uid())
        and public.current_app_role() = 'teacher'
    )
$$;

create or replace function public.can_view_student_finances(target_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select public.is_school_admin()
    or exists (
      select 1 from public.students as student
      where student.id = target_student_id
        and student.profile_id = (select auth.uid())
        and public.current_app_role() = 'student'
    )
    or exists (
      select 1 from public.student_guardians as link
      where link.student_id = target_student_id
        and link.guardian_profile_id = (select auth.uid())
        and public.current_app_role() = 'parent'
    )
$$;

revoke all on function public.can_access_student(uuid) from public, anon;
revoke all on function public.can_view_student_finances(uuid) from public, anon;
grant execute on function public.can_access_student(uuid) to authenticated;
grant execute on function public.can_view_student_finances(uuid) to authenticated;

create or replace function public.record_fee_payment(
  target_fee_account_id uuid,
  payment_amount numeric,
  payment_method text,
  payment_reference text default null
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  account_due numeric(12, 2);
  account_paid numeric(12, 2);
  new_payment_id uuid := gen_random_uuid();
  new_receipt_number text := 'RCPT-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
begin
  if public.current_app_role() is null
    or public.current_app_role() not in ('finance_admin', 'principal_admin', 'admin') then
    raise exception using errcode = '42501', message = 'Only authorized Finance staff may record fee payments.';
  end if;
  if payment_amount is null or payment_amount <= 0 or payment_amount > 9999999999.99
    or payment_amount <> round(payment_amount, 2) then
    raise exception using errcode = '22023', message = 'Payment amount must be positive and use no more than two decimal places.';
  end if;
  if payment_method is null or payment_method not in ('cash', 'bank_transfer', 'cheque', 'other')
    or length(payment_reference) > 100 then
    raise exception using errcode = '22023', message = 'Payment method or reference is invalid.';
  end if;

  select account.amount_due_kes into account_due
  from public.fee_accounts as account
  where account.id = target_fee_account_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Fee account was not found.';
  end if;
  select coalesce(sum(payment.amount_kes), 0) into account_paid
  from public.fee_payments as payment
  where payment.fee_account_id = target_fee_account_id;
  if payment_amount > account_due - account_paid then
    raise exception using errcode = '23514', message = 'Payment exceeds the outstanding fee balance.';
  end if;

  insert into public.fee_payments (id, fee_account_id, receipt_number, amount_kes, method, reference, recorded_by)
  values (new_payment_id, target_fee_account_id, new_receipt_number, payment_amount,
          payment_method, nullif(btrim(payment_reference), ''), (select auth.uid()));
  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values ((select auth.uid()), 'fee_payment_recorded', 'fee_payments', new_payment_id,
          jsonb_build_object('fee_account_id', target_fee_account_id,
                             'amount_kes', payment_amount,
                             'receipt_number', new_receipt_number));
  return new_receipt_number;
end;
$$;

revoke all on function public.record_fee_payment(uuid, numeric, text, text) from public, anon;
grant execute on function public.record_fee_payment(uuid, numeric, text, text) to authenticated;

drop policy if exists fee_accounts_finance_read on public.fee_accounts;
create policy fee_accounts_finance_read on public.fee_accounts
for select to authenticated
using (public.current_app_role() in ('finance_admin', 'principal_admin', 'admin'));

drop policy if exists fee_accounts_finance_manage on public.fee_accounts;
create policy fee_accounts_finance_manage on public.fee_accounts
for all to authenticated
using (public.current_app_role() in ('finance_admin', 'principal_admin', 'admin'))
with check (public.current_app_role() in ('finance_admin', 'principal_admin', 'admin'));

drop policy if exists fee_payments_finance_read on public.fee_payments;
create policy fee_payments_finance_read on public.fee_payments
for select to authenticated
using (public.current_app_role() in ('finance_admin', 'principal_admin', 'admin'));

drop policy if exists fee_structures_finance_manage on public.fee_structures;
create policy fee_structures_finance_manage on public.fee_structures
for all to authenticated
using (public.current_app_role() in ('finance_admin', 'principal_admin', 'admin'))
with check (public.current_app_role() in ('finance_admin', 'principal_admin', 'admin'));

drop policy if exists deputy_attendance_read on public.attendance;
create policy deputy_attendance_read on public.attendance
for select to authenticated
using (public.current_app_role() in ('deputy_principal', 'principal_admin', 'admin'));

drop policy if exists deputy_students_read on public.students;
create policy deputy_students_read on public.students
for select to authenticated
using (public.current_app_role() in ('deputy_principal', 'principal_admin', 'admin'));

drop policy if exists principal_staff_read on public.staff;
create policy principal_staff_read on public.staff
for select to authenticated
using (public.current_app_role() in ('principal_admin', 'admin'));

drop policy if exists principal_staff_employment_manage on public.staff_employment_records;
create policy principal_staff_employment_manage on public.staff_employment_records
for all to authenticated
using (public.current_app_role() in ('principal_admin', 'admin'))
with check (public.current_app_role() in ('principal_admin', 'admin'));

drop policy if exists principal_staff_appraisals_manage on public.staff_appraisals;
create policy principal_staff_appraisals_manage on public.staff_appraisals
for all to authenticated
using (public.current_app_role() in ('principal_admin', 'admin'))
with check (public.current_app_role() in ('principal_admin', 'admin'));

drop policy if exists principal_staff_attendance_manage on public.staff_attendance;
create policy principal_staff_attendance_manage on public.staff_attendance
for all to authenticated
using (public.current_app_role() in ('principal_admin', 'admin'))
with check (public.current_app_role() in ('principal_admin', 'admin'));

drop policy if exists principal_staff_leave_manage on public.staff_leave_requests;
create policy principal_staff_leave_manage on public.staff_leave_requests
for all to authenticated
using (public.current_app_role() in ('principal_admin', 'admin'))
with check (public.current_app_role() in ('principal_admin', 'admin'));

drop policy if exists public_enquiries_principal_manage on public.public_enquiries;
create policy public_enquiries_principal_manage on public.public_enquiries
for all to authenticated
using (public.current_app_role() in ('principal_admin', 'admin'))
with check (public.current_app_role() in ('principal_admin', 'admin'));

drop policy if exists admission_applications_admissions_manage on public.admission_applications;
create policy admission_applications_admissions_manage on public.admission_applications
for all to authenticated
using (public.current_app_role() in ('admissions_admin', 'principal_admin', 'admin'))
with check (public.current_app_role() in ('admissions_admin', 'principal_admin', 'admin'));

drop policy if exists student_guardians_read_linked on public.student_guardians;
create policy student_guardians_read_linked on public.student_guardians
for select to authenticated
using (
  (guardian_profile_id = (select auth.uid()) and public.current_app_role() = 'parent')
  or public.is_school_admin()
  or exists (
    select 1 from public.students as student
    where student.id = public.student_guardians.student_id
      and student.profile_id = (select auth.uid())
      and public.current_app_role() = 'student'
  )
);

drop function if exists public.list_school_account_access();
create function public.list_school_account_access()
returns table (
  id uuid,
  full_name text,
  role text,
  username text,
  is_active boolean,
  account_status text,
  password_change_required boolean
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if public.current_app_role() is distinct from 'system_super_admin' then
    raise exception using errcode = '42501', message = 'Only an active system super administrator may view school account access.';
  end if;

  return query
  select account_profile.id, account_profile.full_name, account_profile.role,
         account_profile.username, account_profile.is_active,
         account_profile.account_status, account_profile.password_change_required
  from public.profiles as account_profile
  order by account_profile.full_name;
end;
$$;

revoke all on function public.list_school_account_access() from public, anon, authenticated, service_role;
grant execute on function public.list_school_account_access() to authenticated;

create or replace function public.set_school_profile_active(
  target_profile_id uuid,
  target_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
  target_role text;
  admin_count bigint;
  super_admin_count bigint;
begin
  if actor_role is distinct from 'system_super_admin' then
    raise exception using errcode = '42501', message = 'Only a system super administrator may manage school account status.';
  end if;
  if target_profile_id is null or target_is_active is null then
    raise exception using errcode = '22023', message = 'A profile and account status are required.';
  end if;
  if target_profile_id = (select auth.uid()) and not target_is_active then
    raise exception using errcode = '42501', message = 'Administrators cannot suspend their own account.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(781204, 1);
  select profile.role into target_role
  from public.profiles as profile
  where profile.id = target_profile_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The school profile was not found.';
  end if;

  if not target_is_active and target_role in ('principal_admin', 'system_super_admin') then
    select count(*) into admin_count
    from public.profiles
    where is_active and account_status = 'active'
      and not password_change_required
      and role in ('principal_admin', 'system_super_admin')
      and id <> target_profile_id;
    if admin_count = 0 then
      raise exception using errcode = '23514', message = 'At least one active school administrator must remain.';
    end if;
    if target_role = 'system_super_admin' then
      select count(*) into super_admin_count
      from public.profiles
      where is_active and account_status = 'active'
        and not password_change_required
        and role = 'system_super_admin'
        and id <> target_profile_id;
      if super_admin_count = 0 then
        raise exception using errcode = '23514', message = 'At least one active system super administrator must remain.';
      end if;
    end if;
  end if;

  update public.profiles
  set is_active = target_is_active,
      account_status = case when target_is_active then 'active' else 'suspended' end,
      account_status_changed_at = now(),
      updated_at = now()
  where id = target_profile_id;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values ((select auth.uid()), 'school_account_status_changed', 'profiles', target_profile_id,
          jsonb_build_object('account_status', case when target_is_active then 'active' else 'suspended' end));
end;
$$;

revoke all on function public.set_school_profile_active(uuid, boolean) from public, anon;
grant execute on function public.set_school_profile_active(uuid, boolean) to authenticated;

create or replace function public.set_school_profile_status(
  target_profile_id uuid,
  target_status text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  target_role text;
  remaining_admins bigint;
  remaining_super_admins bigint;
begin
  if public.current_app_role() is distinct from 'system_super_admin' then
    raise exception using errcode = '42501', message = 'Only a System Super Admin may manage school account status.';
  end if;
  if target_status is null or target_status not in ('active', 'suspended', 'disabled') then
    raise exception using errcode = '22023', message = 'The requested account status is invalid.';
  end if;
  if target_profile_id = (select auth.uid()) and target_status <> 'active' then
    raise exception using errcode = '42501', message = 'Administrators cannot suspend or disable their own account.';
  end if;

  perform pg_advisory_xact_lock(781204, 1);
  select role into target_role from public.profiles where id = target_profile_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The school profile was not found.';
  end if;
  if target_status <> 'active' and target_role in ('principal_admin', 'system_super_admin') then
    select count(*) into remaining_admins from public.profiles
    where is_active and account_status = 'active'
      and not password_change_required
      and role in ('principal_admin', 'system_super_admin') and id <> target_profile_id;
    if remaining_admins = 0 then
      raise exception using errcode = '23514', message = 'At least one active school administrator must remain.';
    end if;
  end if;
  if target_status <> 'active' and target_role = 'system_super_admin' then
    select count(*) into remaining_super_admins from public.profiles
    where is_active and account_status = 'active'
      and not password_change_required
      and role = 'system_super_admin' and id <> target_profile_id;
    if remaining_super_admins = 0 then
      raise exception using errcode = '23514', message = 'At least one active System Super Admin must remain.';
    end if;
  end if;

  update public.profiles
  set account_status = target_status,
      is_active = target_status = 'active',
      account_status_changed_at = now(),
      updated_at = now()
  where id = target_profile_id;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values ((select auth.uid()), 'school_account_status_changed', 'profiles', target_profile_id,
          jsonb_build_object('account_status', target_status));
end;
$$;

revoke all on function public.set_school_profile_status(uuid, text) from public, anon;
grant execute on function public.set_school_profile_status(uuid, text) to authenticated;

drop function if exists public.assign_school_profile_role(uuid, text);
drop function if exists public.assign_school_invited_staff_role(uuid, text);

alter table public.students
  add column if not exists admission_status text not null default 'approved',
  add column if not exists account_provisioning_status text not null default 'created';

alter table public.students
  add constraint students_account_provisioning_status_check
  check (account_provisioning_status in ('pending', 'created', 'failed'));

alter table public.guardians
  add column if not exists full_name text,
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists account_provisioning_status text not null default 'created';

alter table public.guardians
  add constraint guardians_account_provisioning_status_check
  check (account_provisioning_status in ('pending', 'created', 'failed'));

alter table public.admission_applications
  add column if not exists date_of_birth date,
  add column if not exists gender text,
  add column if not exists academic_year text,
  add column if not exists guardian_relationship text,
  add column if not exists admission_number text unique,
  add column if not exists account_provisioning_status text not null default 'not_started';

alter table public.admission_applications
  add constraint admission_applications_account_provisioning_status_check
  check (account_provisioning_status in ('not_started', 'pending', 'created', 'failed'));

drop function if exists public.submit_admission_application(text, text, text, text, text, text, boolean);
create function public.submit_admission_application(
  applicant_name text,
  guardian_name text,
  guardian_relationship text,
  requested_class text,
  guardian_email text,
  guardian_phone text,
  current_school text,
  applicant_date_of_birth date,
  applicant_gender text,
  intended_academic_year text,
  acknowledge_storage boolean
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  application_number text;
  normalized_email text;
  tracking_token text;
  recent_submissions bigint;
begin
  if applicant_name is null or length(btrim(applicant_name)) not between 2 and 100
    or guardian_name is null or length(btrim(guardian_name)) not between 2 and 100
    or guardian_relationship is null or length(btrim(guardian_relationship)) not between 2 and 50
    or requested_class is null or length(btrim(requested_class)) not between 1 and 100 then
    raise exception using errcode = '22023', message = 'Complete the learner, guardian, relationship, and grade details.';
  end if;
  if applicant_date_of_birth is null or applicant_date_of_birth > current_date then
    raise exception using errcode = '22023', message = 'Enter a valid learner date of birth.';
  end if;
  if applicant_gender is null or applicant_gender not in ('female', 'male', 'prefer_not_to_say') then
    raise exception using errcode = '22023', message = 'Select a valid learner gender option.';
  end if;
  if guardian_email is null or length(btrim(guardian_email)) not between 5 and 254
    or guardian_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception using errcode = '22023', message = 'Enter a valid guardian email address.';
  end if;
  if guardian_phone is null or length(btrim(guardian_phone)) not between 6 and 30 then
    raise exception using errcode = '22023', message = 'Enter a valid guardian phone number.';
  end if;
  if intended_academic_year is null or intended_academic_year !~ '^20[0-9]{2}$' then
    raise exception using errcode = '22023', message = 'Select a valid academic year.';
  end if;
  if current_school is not null and length(current_school) > 150 then
    raise exception using errcode = '22023', message = 'Current school cannot exceed 150 characters.';
  end if;
  if acknowledge_storage is distinct from true then
    raise exception using errcode = '22023', message = 'Acknowledge application data storage before submitting.';
  end if;

  normalized_email := lower(btrim(guardian_email));
  perform pg_advisory_xact_lock(734921, hashtext(normalized_email));
  select count(*) into recent_submissions
  from public.admission_applications as application
  where lower(application.guardian_email) = normalized_email
    and application.created_at >= now() - interval '24 hours';
  if recent_submissions >= 3 then
    raise exception using errcode = 'P0001', message = 'Too many applications were submitted for this email recently.';
  end if;

  application_number := 'APP-' || to_char(now(), 'YYYY') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  tracking_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.admission_applications (
    application_number, applicant_name, guardian_name, guardian_relationship,
    requested_class, guardian_email, guardian_phone, current_school,
    date_of_birth, gender, academic_year, status, applicant_profile_id,
    tracking_token_hash, consent_acknowledged_at
  ) values (
    application_number, btrim(applicant_name), btrim(guardian_name), btrim(guardian_relationship),
    btrim(requested_class), normalized_email, btrim(guardian_phone), nullif(btrim(current_school), ''),
    applicant_date_of_birth, applicant_gender, intended_academic_year, 'received', (select auth.uid()),
    md5(tracking_token), now()
  );

  return jsonb_build_object('application_number', application_number, 'tracking_token', tracking_token);
end;
$$;

revoke all on function public.submit_admission_application(text, text, text, text, text, text, text, date, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.submit_admission_application(text, text, text, text, text, text, text, date, text, text, boolean)
  to anon, authenticated;

create index if not exists students_admission_number_idx
  on public.students (admission_number);
create index if not exists student_guardians_guardian_idx
  on public.student_guardians (guardian_profile_id, student_id);

alter table public.students
  add column if not exists date_of_birth date,
  add column if not exists gender text;

create unique index if not exists guardians_email_unique
  on public.guardians (lower(email))
  where email is not null;

create table if not exists public.profile_login_aliases (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('student', 'parent')),
  username text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists profile_login_aliases_role_username_unique
  on public.profile_login_aliases (role, lower(username));
create unique index if not exists profile_login_aliases_profile_username_unique
  on public.profile_login_aliases (profile_id, role, lower(username));
alter table public.profile_login_aliases enable row level security;
revoke all on public.profile_login_aliases from public, anon, authenticated;
grant select, insert on public.profile_login_aliases to service_role;

create table if not exists public.school_admission_counters (
  academic_year integer primary key,
  next_number bigint not null check (next_number > 0)
);
alter table public.school_admission_counters enable row level security;
revoke all on public.school_admission_counters from public, anon, authenticated, service_role;

create or replace function public.approve_admission_for_provisioning(target_application_id uuid)
returns table (student_id uuid, admission_number text)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
  application_row public.admission_applications%rowtype;
  assigned_number text;
  generated_number bigint;
  admission_year integer;
  linked_student_id uuid;
  first_name text;
  last_name text;
  assigned_class_id uuid;
begin
  if actor_role is null or actor_role not in ('admissions_admin', 'principal_admin') then
    raise exception using errcode = '42501', message = 'Only authorized admissions administrators may approve applications.';
  end if;

  select application.* into application_row
  from public.admission_applications as application
  where application.id = target_application_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The admission application was not found.';
  end if;
  if application_row.status = 'declined' then
    raise exception using errcode = '23514', message = 'A declined application cannot be provisioned.';
  end if;

  admission_year := coalesce(nullif(application_row.academic_year, '')::integer, extract(year from now())::integer);

  perform pg_advisory_xact_lock(734921, admission_year);
  assigned_number := application_row.admission_number;
  if assigned_number is null then
    insert into public.school_admission_counters(academic_year, next_number)
    values (
      admission_year,
      coalesce((
        select max(substring(student.admission_number from '[0-9]+$')::bigint) + 1
        from public.students as student
        where student.admission_number ~ ('^LET/' || admission_year::text || '/[0-9]+$')
      ), 1)
    )
    on conflict (academic_year) do nothing;
    update public.school_admission_counters as counter
    set next_number = greatest(counter.next_number, coalesce((
        select max(substring(student.admission_number from '[0-9]+$')::bigint) + 1
        from public.students as student
        where student.admission_number ~ ('^LET/' || admission_year::text || '/[0-9]+$')
      ), 1)) + 1
    where counter.academic_year = admission_year
    returning next_number - 1 into generated_number;
    assigned_number := 'LET/' || admission_year::text || '/' || lpad(generated_number::text, 5, '0');
  end if;

  select student.id into linked_student_id
  from public.students as student
  where student.admission_number = assigned_number;

  if linked_student_id is null then
    first_name := split_part(btrim(application_row.applicant_name), ' ', 1);
    last_name := nullif(btrim(substr(btrim(application_row.applicant_name), length(first_name) + 1)), '');
    if last_name is null then
      last_name := first_name;
    end if;
    select school_class.id into assigned_class_id
    from public.classes as school_class
    where lower(school_class.name) = lower(btrim(application_row.requested_class))
    order by school_class.created_at desc
    limit 1;

    insert into public.students (
      admission_number, first_name, last_name, class_id,
      date_of_birth, gender, admission_status, account_provisioning_status
    ) values (
      assigned_number, first_name, last_name, assigned_class_id,
      application_row.date_of_birth, application_row.gender, 'approved', 'pending'
    ) returning id into linked_student_id;
  end if;

  update public.admission_applications
  set status = 'accepted',
      admission_number = assigned_number,
      account_provisioning_status = 'pending',
      updated_at = now()
  where id = target_application_id;

  return query select linked_student_id, assigned_number;
end;
$$;

create or replace function public.set_admission_provisioning_status(
  target_application_id uuid,
  target_status text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
  assigned_number text;
begin
  if actor_role is null or actor_role not in ('admissions_admin', 'principal_admin') then
    raise exception using errcode = '42501', message = 'Only authorized admissions administrators may update account provisioning status.';
  end if;
  if target_status is null or target_status not in ('pending', 'created', 'failed') then
    raise exception using errcode = '22023', message = 'The account provisioning status is invalid.';
  end if;
  select application.admission_number into assigned_number
  from public.admission_applications as application
  where application.id = target_application_id
    and application.status = 'accepted'
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'An approved admission application was not found.';
  end if;
  update public.admission_applications
  set account_provisioning_status = target_status,
      updated_at = now()
  where id = target_application_id;
  update public.students
  set account_provisioning_status = target_status,
      updated_at = now()
  where admission_number = assigned_number;
end;
$$;

create or replace function public.reject_admission_application(
  target_application_id uuid,
  decision_note text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
begin
  if actor_role is null or actor_role not in ('admissions_admin', 'principal_admin') then
    raise exception using errcode = '42501', message = 'Only authorized admissions staff may reject applications.';
  end if;
  if decision_note is null or length(btrim(decision_note)) not between 3 and 1000 then
    raise exception using errcode = '22023', message = 'Provide a rejection reason between 3 and 1000 characters.';
  end if;
  update public.admission_applications
  set status = 'declined',
      review_note = btrim(decision_note),
      updated_at = now()
  where id = target_application_id
    and status in ('received', 'under_review');
  if not found then
    raise exception using errcode = 'P0002', message = 'A pending admission application was not found.';
  end if;
end;
$$;

revoke all on function public.approve_admission_for_provisioning(uuid) from public, anon;
grant execute on function public.approve_admission_for_provisioning(uuid) to authenticated;
revoke all on function public.set_admission_provisioning_status(uuid, text) from public, anon;
grant execute on function public.set_admission_provisioning_status(uuid, text) to authenticated;
revoke all on function public.reject_admission_application(uuid, text) from public, anon;
grant execute on function public.reject_admission_application(uuid, text) to authenticated;

create or replace function public.claim_first_system_super_admin(
  target_profile_id uuid,
  target_username text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
begin
  if auth.role() is distinct from 'service_role'
    or target_profile_id is null
    or target_username is null
    or target_username !~ '^[A-Za-z0-9._/-]{3,64}$' then
    raise exception using errcode = '42501', message = 'First Super Admin setup is not authorized.';
  end if;

  perform pg_advisory_xact_lock(734921, 180124);
  if exists (
    select 1 from public.profiles
    where role = 'system_super_admin'
  ) then
    raise exception using errcode = '23505', message = 'The first System Super Admin has already been created.';
  end if;
  if not exists (select 1 from auth.users where id = target_profile_id) then
    raise exception using errcode = 'P0002', message = 'The Auth account was not found.';
  end if;

  update public.profiles
  set role = 'system_super_admin',
      username = target_username,
      is_active = true,
      account_status = 'active',
      password_change_required = false,
      password_change_required_at = null,
      updated_at = now()
  where id = target_profile_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'The school profile was not found.';
  end if;
end;
$$;

revoke all on function public.claim_first_system_super_admin(uuid, text)
  from public, anon, authenticated;
grant execute on function public.claim_first_system_super_admin(uuid, text)
  to service_role;

commit;
