create or replace function public.provision_first_school_admin(target_email text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  target_user_id uuid;
begin
  if target_email is null server btrim(target_email) = '' then
    raise exception 'A confirmed Auth account email is required.';
  end if;

  perform pg_advisory_xact_lock(734921, 180122);

  if exists (select 1 from public.profiles where role = 'admin') then
    raise exception 'An administrator already exists; use the administrator role-management procedure.';
  end if;

  select account.id into target_user_id
  from auth.users as account
  where lower(account.email) = lower(btrim(target_email))
    and account.email_confirmed_at is not null;

  if target_user_id is null then
    raise exception 'No confirmed Auth account matches that email.';
  end if;

  if not exists (select 1 from public.profiles where id = target_user_id) then
    raise exception 'The account has no school profile; retry after profile provisioning completes.';
  end if;

  update public.profiles
  set role = 'admin'
  where id = target_user_id;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (null, 'first_admin_provisioned', 'profiles', target_user_id, '{}'::jsonb);

  return target_user_id;
end;
$$;

revoke all on function public.provision_first_school_admin(text) from public, anon, authenticated, service_role;

create or replace function public.assign_school_profile_role(target_profile_id uuid, target_role text)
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
    raise exception using errcode = '42501', message = 'Only administrators may assign school roles.';
  end if;

  if target_role is null or target_role not in ('admin', 'teacher', 'student', 'parent') then
    raise exception using errcode = '22023', message = 'The requested school role is invalid.';
  end if;

  perform pg_advisory_xact_lock(734921, 180123);

  select profile.role into existing_role
  from public.profiles as profile
  where profile.id = target_profile_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'The school profile was not found.';
  end if;

  if existing_role = 'admin' and target_role <> 'admin' then
    select count(*) into administrator_count
    from public.profiles as profile
    where profile.role = 'admin';
    if administrator_count <= 1 then
      raise exception using errcode = '23514', message = 'The last administrator cannot be demoted.';
    end if;
  end if;

  update public.profiles
  set role = target_role
  where id = target_profile_id;
end;
$$;

revoke all on function public.assign_school_profile_role(uuid, text) from public, anon;
grant execute on function public.assign_school_profile_role(uuid, text) to authenticated;
