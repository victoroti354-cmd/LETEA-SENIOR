begin;

alter table public.profiles
  drop constraint if exists profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check
  check (
    role in (
      'system_super_admin',
      'principal_admin',
      'deputy_principal',
      'director_of_studies',
      'academics_admin',
      'hod',
      'finance_admin',
      'admissions_admin',
      'ict_admin',
      'teacher',
      'student',
      'parent'
    )
  );

alter table public.profiles
  add column if not exists administrator_position text;

alter table public.profiles
  drop constraint if exists profiles_administrator_position_check;

alter table public.profiles
  add constraint profiles_administrator_position_check
  check (
    administrator_position is null
    or administrator_position in ('principal', 'deputy_principal', 'director_of_studies')
  );

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select case profile.role
    when 'principal_admin' then 'system_super_admin'
    when 'deputy_principal' then 'system_super_admin'
    when 'director_of_studies' then 'system_super_admin'
    else profile.role
  end
  from public.profiles as profile
  where profile.id = (select auth.uid())
    and profile.is_active
    and profile.account_status = 'active'
    and not profile.password_change_required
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
  select coalesce(public.current_app_role() = 'system_super_admin', false)
$$;

revoke all on function public.is_school_admin() from public, anon;
grant execute on function public.is_school_admin() to authenticated;

create or replace function public.is_complete_school_administrator()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce(public.current_app_role() = 'system_super_admin', false)
$$;

revoke all on function public.is_complete_school_administrator() from public, anon;
grant execute on function public.is_complete_school_administrator() to authenticated;

create or replace function public.is_primary_super_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce((
    select profile.role = 'system_super_admin'
    from public.profiles as profile
    where profile.id = (select auth.uid())
      and profile.is_active
      and profile.account_status = 'active'
      and not profile.password_change_required
  ), false)
$$;

revoke all on function public.is_primary_super_admin() from public, anon;
grant execute on function public.is_primary_super_admin() to authenticated;

commit;
