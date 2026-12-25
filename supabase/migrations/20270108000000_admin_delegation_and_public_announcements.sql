begin;

create or replace function public.set_principal_super_admin_role(
  target_profile_id uuid,
  make_super_admin boolean
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role text := public.current_app_role();
  target_role text;
  target_is_active boolean;
  target_account_status text;
  target_requires_password_change boolean;
  active_super_admin_count bigint;
  new_role text;
begin
  if actor_role is distinct from 'system_super_admin' then
    raise exception using
      errcode = '42501',
      message = 'Only an active System Super Admin may change this role.';
  end if;

  if target_profile_id is null or make_super_admin is null then
    raise exception using
      errcode = '22023',
      message = 'A principal account and role action are required.';
  end if;
  if target_profile_id = actor_id then
    raise exception using
      errcode = '42501',
      message = 'You cannot change your own System Super Admin role.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(781204, 2);

  select profile.role,
         profile.is_active,
         profile.account_status,
         profile.password_change_required
  into target_role,
       target_is_active,
       target_account_status,
       target_requires_password_change
  from public.profiles as profile
  where profile.id = target_profile_id
  for update;

  if not found then
    raise exception using
      errcode = 'P0002',
      message = 'The school profile was not found.';
  end if;

  if make_super_admin then
    if target_role is distinct from 'principal_admin' then
      raise exception using
        errcode = '22023',
        message = 'Only a Principal account can be granted System Super Admin access.';
    end if;
    if not target_is_active
      or target_account_status is distinct from 'active'
      or target_requires_password_change then
      raise exception using
        errcode = '22023',
        message = 'The Principal must have an active account and complete the initial password change first.';
    end if;
    new_role := 'system_super_admin';
  else
    if target_role is distinct from 'system_super_admin' then
      raise exception using
        errcode = '22023',
        message = 'The selected account is not a System Super Admin.';
    end if;

    select pg_catalog.count(*)
    into active_super_admin_count
    from public.profiles as profile
    where profile.role = 'system_super_admin'
      and profile.is_active
      and profile.account_status = 'active'
      and profile.id <> target_profile_id;

    if active_super_admin_count = 0 then
      raise exception using
        errcode = '23514',
        message = 'At least one other active System Super Admin must remain.';
    end if;
    new_role := 'principal_admin';
  end if;

  update public.profiles as profile
  set role = new_role,
      updated_at = pg_catalog.now()
  where profile.id = target_profile_id;

  insert into public.audit_logs (
    actor_profile_id,
    action,
    entity,
    entity_id,
    details
  )
  values (
    actor_id,
    case when make_super_admin then 'principal_granted_system_super_admin' else 'system_super_admin_returned_to_principal' end,
    'profiles',
    target_profile_id,
    pg_catalog.jsonb_build_object('previous_role', target_role, 'new_role', new_role)
  );
end;
$$;

revoke all on function public.set_principal_super_admin_role(uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.set_principal_super_admin_role(uuid, boolean)
  to authenticated;

drop policy if exists announcements_system_super_admin_manage
  on public.announcements;
create policy announcements_system_super_admin_manage
on public.announcements
for all to authenticated
using (public.current_app_role() = 'system_super_admin')
with check (public.current_app_role() = 'system_super_admin');

commit;
