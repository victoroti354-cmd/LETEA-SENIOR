-- Follow-up hardening migration.
-- This migration does not provision administrators, change fee-payment behavior,
-- add admission application policies, or introduce application data.

drop policy if exists subjects_read_authorized on public.subjects;

create policy subjects_read_authorized on public.subjects
for select to authenticated using (
  public.is_school_admin()
  or exists (
    select 1
    from public.class_subjects as link
    where link.subject_id = subjects.id
      and public.can_access_class(link.class_id)
  )
);

-- Trigger helpers must only execute through their triggers.
revoke all on function public.prevent_fee_balance_below_payments()
  from public, anon, authenticated, service_role;
revoke all on function public.create_profile_for_new_user()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_school_record_change()
  from public, anon, authenticated, service_role;

create or replace function public.prevent_fee_balance_below_payments()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  total_paid numeric(12, 2);
begin
  select COALESCE(pg_catalog.sum(payment.amount_kes), 0) into total_paid
  from public.fee_payments as payment
  where payment.fee_account_id = new.id;

  if new.amount_due_kes < total_paid then
    raise exception 'Fee amount cannot be lower than payments already recorded.';
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_fee_balance_below_payments()
  from public, anon, authenticated, service_role;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    COALESCE(pg_catalog.left(new.raw_user_meta_data ->> 'full_name', 160), '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.create_profile_for_new_user()
  from public, anon, authenticated, service_role;

create or replace function public.audit_school_record_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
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
    select 1
    from public.profiles as profile
    where profile.id = actor_id
  ) then
    actor_id := null;
  end if;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    actor_id,
    pg_catalog.lower(tg_op),
    tg_table_name,
    record_id,
    pg_catalog.jsonb_build_object('operation', pg_catalog.lower(tg_op))
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.audit_school_record_change()
  from public, anon, authenticated, service_role;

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
$$;

revoke all on function public.current_app_role() from public, anon;
grant execute on function public.current_app_role() to authenticated;

create or replace function public.is_school_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select COALESCE(public.current_app_role() = 'admin', false)
$$;

revoke all on function public.is_school_admin() from public, anon;
grant execute on function public.is_school_admin() to authenticated;

create or replace function public.can_teach_class(target_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select public.is_school_admin()
    or (
      public.current_app_role() = 'teacher'
      and exists (
        select 1
        from public.teaching_assignments as assignment
        where assignment.class_id = target_class_id
          and assignment.staff_profile_id = (select auth.uid())
      )
    )
$$;

revoke all on function public.can_teach_class(uuid) from public, anon;
grant execute on function public.can_teach_class(uuid) to authenticated;

create or replace function public.can_teach_subject(
  target_class_id uuid,
  target_subject_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select public.is_school_admin()
    or (
      public.current_app_role() = 'teacher'
      and exists (
        select 1
        from public.teaching_assignments as assignment
        where assignment.class_id = target_class_id
          and assignment.subject_id = target_subject_id
          and assignment.staff_profile_id = (select auth.uid())
      )
    )
$$;

revoke all on function public.can_teach_subject(uuid, uuid) from public, anon;
grant execute on function public.can_teach_subject(uuid, uuid) to authenticated;

create or replace function public.can_access_student(target_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select public.is_school_admin()
    or exists (
      select 1
      from public.students as student
      where student.id = target_student_id
        and public.current_app_role() = 'student'
        and student.profile_id = (select auth.uid())
    )
    or exists (
      select 1
      from public.student_guardians as link
      join public.profiles as guardian_profile
        on guardian_profile.id = link.guardian_profile_id
      where link.student_id = target_student_id
        and link.guardian_profile_id = (select auth.uid())
        and guardian_profile.role = 'parent'
    )
    or exists (
      select 1
      from public.students as student
      join public.teaching_assignments as assignment
        on assignment.class_id = student.class_id
      join public.profiles as teacher_profile
        on teacher_profile.id = assignment.staff_profile_id
      where student.id = target_student_id
        and teacher_profile.role = 'teacher'
        and assignment.staff_profile_id = (select auth.uid())
    )
$$;

revoke all on function public.can_access_student(uuid) from public, anon;
grant execute on function public.can_access_student(uuid) to authenticated;

create or replace function public.can_view_student_finances(target_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select public.is_school_admin()
    or exists (
      select 1
      from public.students as student
      where student.id = target_student_id
        and public.current_app_role() = 'student'
        and student.profile_id = (select auth.uid())
    )
    or exists (
      select 1
      from public.student_guardians as link
      join public.profiles as guardian_profile
        on guardian_profile.id = link.guardian_profile_id
      where link.student_id = target_student_id
        and link.guardian_profile_id = (select auth.uid())
        and guardian_profile.role = 'parent'
    )
$$;

revoke all on function public.can_view_student_finances(uuid) from public, anon;
grant execute on function public.can_view_student_finances(uuid) to authenticated;

create or replace function public.can_access_class(target_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select public.can_teach_class(target_class_id)
    or exists (
      select 1
      from public.students as student
      where student.class_id = target_class_id
        and public.can_access_student(student.id)
    )
$$;

revoke all on function public.can_access_class(uuid) from public, anon;
grant execute on function public.can_access_class(uuid) to authenticated;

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
  new_receipt_number text :=
    'RCPT-' || pg_catalog.to_char(now(), 'YYYYMMDD') ||
    '-' || pg_catalog.upper(pg_catalog.substr(
      pg_catalog.replace(gen_random_uuid()::text, '-', ''),
      1,
      8
    ));
begin
  if not public.is_school_admin() then
    raise exception 'Only administrators may record fee payments.';
  end if;
  if payment_amount is null or payment_amount <= 0 then
    raise exception 'Payment amount must be greater than zero.';
  end if;
  if payment_amount > 9999999999.99
    or payment_amount <> pg_catalog.round(payment_amount, 2) then
    raise exception 'Payment amount must fit the fee account and use no more than two decimal places.';
  end if;
  if pg_catalog.length(payment_reference) > 100 then
    raise exception 'Payment reference is too long.';
  end if;
  if payment_method is null
    or payment_method not in ('cash', 'bank_transfer', 'cheque', 'other') then
    raise exception 'Payment method is invalid.';
  end if;

  select account.amount_due_kes into account_due
  from public.fee_accounts as account
  where account.id = target_fee_account_id
  for update;

  if not found then
    raise exception 'Fee account was not found.';
  end if;

  select COALESCE(pg_catalog.sum(payment.amount_kes), 0) into account_paid
  from public.fee_payments as payment
  where payment.fee_account_id = target_fee_account_id;

  if payment_amount > account_due - account_paid then
    raise exception 'Payment exceeds the outstanding fee balance.';
  end if;

  insert into public.fee_payments (
    id,
    fee_account_id,
    receipt_number,
    amount_kes,
    method,
    reference,
    recorded_by
  )
  values (
    new_payment_id,
    target_fee_account_id,
    new_receipt_number,
    payment_amount,
    payment_method,
    NULLIF(pg_catalog.btrim(payment_reference), ''),
    (select auth.uid())
  );

  insert into public.audit_logs (
    actor_profile_id,
    action,
    entity,
    entity_id,
    details
  )
  values (
    (select auth.uid()),
    'fee_payment_recorded',
    'fee_payments',
    new_payment_id,
    pg_catalog.jsonb_build_object(
      'fee_account_id',
      target_fee_account_id,
      'amount_kes',
      payment_amount,
      'receipt_number',
      new_receipt_number
    )
  );

  return new_receipt_number;
end;
$$;

revoke all on function public.record_fee_payment(uuid, numeric, text, text)
  from public, anon;
grant execute on function public.record_fee_payment(uuid, numeric, text, text)
  to authenticated;

create or replace function public.provision_first_school_admin(target_email text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  target_user_id uuid;
begin
  if target_email is null or pg_catalog.btrim(target_email) = '' then
    raise exception 'A confirmed Auth account email is required.';
  end if;

  perform pg_advisory_xact_lock(734921, 180122);

  if exists (
    select 1
    from public.profiles as profile
    where profile.role = 'admin'
  ) then
    raise exception 'An administrator already exists; use the administrator role-management procedure.';
  end if;

  select account.id into target_user_id
  from auth.users as account
  where pg_catalog.lower(account.email) =
        pg_catalog.lower(pg_catalog.btrim(target_email))
    and account.email_confirmed_at is not null;

  if target_user_id is null then
    raise exception 'No confirmed Auth account matches that email.';
  end if;

  if not exists (
    select 1
    from public.profiles as profile
    where profile.id = target_user_id
  ) then
    raise exception 'The account has no school profile; retry after profile provisioning completes.';
  end if;

  update public.profiles
  set role = 'admin'
  where id = target_user_id;

  insert into public.audit_logs (
    actor_profile_id,
    action,
    entity,
    entity_id,
    details
  )
  values (
    null,
    'first_admin_provisioned',
    'profiles',
    target_user_id,
    '{}'::jsonb
  );

  return target_user_id;
end;
$$;

revoke all on function public.provision_first_school_admin(text)
  from public, anon, authenticated, service_role;

create or replace function public.assign_school_profile_role(
  target_profile_id uuid,
  target_role text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  existing_role text;
  administrator_count bigint;
begin
  if not public.is_school_admin() then
    raise exception using
      errcode = '42501',
      message = 'Only administrators may assign school roles.';
  end if;

  if target_role is null
    or target_role not in ('admin', 'teacher', 'student', 'parent') then
    raise exception using
      errcode = '22023',
      message = 'The requested school role is invalid.';
  end if;

  perform pg_advisory_xact_lock(734921, 180123);

  select profile.role into existing_role
  from public.profiles as profile
  where profile.id = target_profile_id
  for update;

  if not found then
    raise exception using
      errcode = 'P0002',
      message = 'The school profile was not found.';
  end if;

  if existing_role = 'admin' and target_role <> 'admin' then
    select pg_catalog.count(*) into administrator_count
    from public.profiles as profile
    where profile.role = 'admin';

    if administrator_count <= 1 then
      raise exception using
        errcode = '23514',
        message = 'The last administrator cannot be demoted.';
    end if;
  end if;

  update public.profiles
  set role = target_role
  where id = target_profile_id;
end;
$$;

revoke all on function public.assign_school_profile_role(uuid, text)
  from public, anon;
grant execute on function public.assign_school_profile_role(uuid, text)
  to authenticated;

-- Preserve least-privilege profile column updates.
revoke update on public.profiles from authenticated;
revoke insert, delete on public.profiles from authenticated;
grant update (full_name, phone, updated_at)
  on public.profiles
  to authenticated;
