begin;

alter table public.profiles
  add column if not exists is_active boolean not null default true;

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
$$;

revoke all on function public.current_app_role() from public, anon;
grant execute on function public.current_app_role() to authenticated;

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
  active_admin_count bigint;
  active_super_admin_count bigint;
begin
  if actor_role is null
    or actor_role not in ('principal_admin', 'system_super_admin', 'admin') then
    raise exception using errcode = '42501', message = 'Only authorized school administrators may manage account access.';
  end if;
  if target_profile_id is null or target_is_active is null then
    raise exception using errcode = '22023', message = 'A profile and account status are required.';
  end if;
  if target_profile_id = (select auth.uid()) and target_is_active = false then
    raise exception using errcode = '42501', message = 'Administrators cannot suspend their own account.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(781204, 1);

  select profile.role
  into target_role
  from public.profiles as profile
  where profile.id = target_profile_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'The school profile was not found.';
  end if;
  if target_role = 'system_super_admin' and actor_role <> 'system_super_admin' then
    raise exception using errcode = '42501', message = 'Only a system super administrator may manage another system super administrator.';
  end if;

  if target_is_active = false and target_role in ('admin', 'principal_admin', 'system_super_admin') then
    select pg_catalog.count(*)
    into active_admin_count
    from public.profiles as profile
    where profile.is_active
      and profile.role in ('admin', 'principal_admin', 'system_super_admin')
      and profile.id <> target_profile_id;

    if active_admin_count = 0 then
      raise exception using errcode = '23514', message = 'At least one active school administrator must remain.';
    end if;

    if target_role = 'system_super_admin' then
      select pg_catalog.count(*)
      into active_super_admin_count
      from public.profiles as profile
      where profile.is_active
        and profile.role = 'system_super_admin'
        and profile.id <> target_profile_id;

      if active_super_admin_count = 0 then
        raise exception using errcode = '23514', message = 'At least one active system super administrator must remain.';
      end if;
    end if;
  end if;

  update public.profiles as profile
  set is_active = target_is_active,
      updated_at = pg_catalog.now()
  where profile.id = target_profile_id;
end;
$$;

revoke all on function public.set_school_profile_active(uuid, boolean)
  from public, anon;
grant execute on function public.set_school_profile_active(uuid, boolean)
  to authenticated;

commit;
