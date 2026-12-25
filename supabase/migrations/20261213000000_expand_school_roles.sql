begin;

alter table public.profiles
  drop constraint if exists profiles_role_check;

update public.profiles
set role = 'principal_admin'
where role = 'admin';

alter table public.profiles
  add constraint profiles_role_check
  check (
    role in (
      'system_super_admin',
      'principal_admin',
      'academics_admin',
      'hod',
      'finance_admin',
      'admissions_admin',
      'deputy_principal',
      'ict_admin',
      'teacher',
      'student',
      'parent'
    )
  );

create or replace function public.is_school_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce(public.current_app_role() = 'principal_admin', false)
$$;

revoke all on function public.is_school_admin() from public, anon;
grant execute on function public.is_school_admin() to authenticated;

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
    where profile.role in ('system_super_admin', 'principal_admin')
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
  set role = 'principal_admin'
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
      message = 'Only the principal or school administrator may assign school roles.';
  end if;

  if target_role is null
    or target_role not in (
      'system_super_admin',
      'principal_admin',
      'academics_admin',
      'hod',
      'finance_admin',
      'admissions_admin',
      'deputy_principal',
      'ict_admin',
      'teacher',
      'student',
      'parent'
    ) then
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

  if existing_role in ('system_super_admin', 'principal_admin')
    and target_role not in ('system_super_admin', 'principal_admin') then
    select pg_catalog.count(*) into administrator_count
    from public.profiles as profile
    where profile.role in ('system_super_admin', 'principal_admin');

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

commit;
