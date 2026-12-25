begin;

create or replace function public.list_school_account_access()
returns table (
  id uuid,
  full_name text,
  role text,
  is_active boolean
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if public.current_app_role() is distinct from 'system_super_admin' then
    raise exception using
      errcode = '42501',
      message = 'Only an active system super administrator may view school account access.';
  end if;

  return query
  select account_profile.id,
         account_profile.full_name,
         account_profile.role,
         account_profile.is_active
  from public.profiles as account_profile
  order by account_profile.full_name;
end;
$$;

revoke all on function public.list_school_account_access()
  from public, anon, authenticated, service_role;
grant execute on function public.list_school_account_access()
  to authenticated;

create or replace function public.assign_school_invited_staff_role(
  target_profile_id uuid,
  target_role text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
  existing_role text;
  invitation_sent_at timestamptz;
begin
  if actor_role is distinct from 'system_super_admin' then
    raise exception using
      errcode = '42501',
      message = 'Only an active system super administrator may assign roles to staff invitations.';
  end if;

  if target_profile_id is null
    or target_role is null
    or target_role not in (
      'system_super_admin',
      'principal_admin',
      'academics_admin',
      'hod',
      'finance_admin',
      'admissions_admin',
      'deputy_principal',
      'ict_admin',
      'teacher'
    ) then
    raise exception using
      errcode = '22023',
      message = 'A valid invited staff profile and role are required.';
  end if;

  select profile.role, account.invited_at
  into existing_role, invitation_sent_at
  from public.profiles as profile
  join auth.users as account on account.id = profile.id
  where profile.id = target_profile_id
  for update of profile;

  if not found then
    raise exception using
      errcode = 'P0002',
      message = 'The invited school profile was not found.';
  end if;

  if invitation_sent_at is null or existing_role <> 'student' then
    raise exception using
      errcode = '42501',
      message = 'Roles may only be assigned once to newly created Auth invitations.';
  end if;

  update public.profiles as profile
  set role = target_role,
      updated_at = pg_catalog.now()
  where profile.id = target_profile_id;
end;
$$;

revoke all on function public.assign_school_invited_staff_role(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.assign_school_invited_staff_role(uuid, text)
  to authenticated;

commit;
