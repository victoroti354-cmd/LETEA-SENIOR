-- LETTEA SENIOR SCHOOL — NOT APPROVED — DO NOT EXECUTE
-- Multi-administrator role and position migration preview.
-- Requires staging migration history review and direct RLS/Storage policy testing.

begin;

alter table public.profiles
  add column if not exists administrator_position text;

alter table public.profiles
  add column if not exists administrator_position_changed_at timestamptz;

alter table public.profiles
  add column if not exists administrator_position_changed_by uuid references public.profiles(id) on delete set null;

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
  drop constraint if exists profiles_administrator_position_check;

alter table public.profiles
  add constraint profiles_administrator_position_check
  check (
    administrator_position is null
    or administrator_position in ('principal', 'deputy_principal', 'director_of_studies')
  );

create or replace function public.is_complete_school_administrator()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce(public.current_app_role() in (
    'system_super_admin',
    'principal_admin',
    'deputy_principal',
    'director_of_studies'
  ), false)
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
  select coalesce(public.current_app_role() = 'system_super_admin', false)
$$;

revoke all on function public.is_primary_super_admin() from public, anon;
grant execute on function public.is_primary_super_admin() to authenticated;

create or replace function public.prevent_administrator_self_removal()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  remaining_admins bigint;
begin
  if tg_op = 'UPDATE' and old.role in (
    'system_super_admin', 'principal_admin', 'deputy_principal', 'director_of_studies'
  ) and (
    new.is_active is distinct from old.is_active
    or new.account_status is distinct from old.account_status
  ) and (
    new.is_active = false or new.account_status <> 'active'
  ) then
    select count(*) into remaining_admins
    from public.profiles as profile
    where profile.id <> old.id
      and profile.role in (
        'system_super_admin', 'principal_admin', 'deputy_principal', 'director_of_studies'
      )
      and profile.is_active
      and profile.account_status = 'active'
      and not profile.password_change_required;

    if remaining_admins = 0 then
      raise exception using
        errcode = '23514',
        message = 'At least one active school administrator must remain.';
    end if if;
  end if;

  if tg_op = 'DELETE' and old.role in (
    'system_super_admin', 'principal_admin', 'deputy_principal', 'director_of_studies'
  ) then
    select count(*) into remaining_admins
    from public.profiles as profile
    where profile.id <> old.id
      and profile.role in (
        'system_super_admin', 'principal_admin', 'deputy_principal', 'director_of_studies'
      )
      and profile.is_active
      and profile.account_status = 'active'
      and not profile.password_change_required;

    if remaining_admins = 0 then
      raise exception using
        errcode = '23514',
        message = 'At least one active school administrator must remain.';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_administrator_self_removal() from public, anon, authenticated, service_role;

drop trigger if exists prevent_administrator_self_removal on public.profiles;
create trigger prevent_administrator_self_removal
before update or delete on public.profiles
for each row execute function public.prevent_administrator_self_removal();

commit;

-- RLS and Storage follow-up required, not included as a blind global replacement:
-- 1. Replace every policy explicitly requiring only system_super_admin with
--    public.is_complete_school_administrator() where complete access is intended.
-- 2. Replace every policy explicitly requiring only system_super_admin in
--    account-management operations with public.is_primary_super_admin() for owner-only actions.
-- 3. Add director_of_studies to role checks in page-level and RPC authorization.
-- 4. Update Supabase Storage policies for website, learning, admissions and assignment buckets.
-- 5. Inventory and test all existing policies against staging role identities.
-- 6. Add session revocation verification for suspended/disabled/removed accounts.
-- 7. Add Auth email-change reauthentication, pending-verification and audit tests.

-- ROLLBACK PREVIEW:
-- begin;
-- alter table public.profiles drop column if exists administrator_position_changed_by;
-- alter table public.profiles drop column if exists administrator_position_changed_at;
-- alter table public.profiles drop column if exists administrator_position;
-- drop trigger if exists prevent_administrator_self_removal on public.profiles;
-- drop function if exists public.prevent_administrator_self_removal();
-- drop function if exists public.is_primary_super_admin();
-- drop function if exists public.is_complete_school_administrator();
-- restore the previous profiles_role_check constraint exactly as it existed before migration;
-- restore all replaced RLS and Storage policies from staging backups;
-- commit;
