begin;

create or replace function public.list_teacher_allocation_staff()
returns table (
  id uuid,
  full_name text,
  role text,
  is_active boolean,
  account_status text,
  employment_status text
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
begin
  if auth.uid() is null
    or actor_role is null
    or actor_role not in ('academics_admin', 'system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may view teacher allocation staff.';
  end if;

  return query
  select
    staff_profile.id,
    staff_profile.full_name,
    staff_profile.role,
    staff_profile.is_active,
    staff_profile.account_status,
    staff_record.employment_status
  from public.staff as staff_record
  join public.profiles as staff_profile on staff_profile.id = staff_record.profile_id
  where staff_profile.role in ('teacher', 'principal_admin', 'deputy_principal')
    or exists (
      select 1
      from public.grade_teacher_allocations as allocation
      where allocation.teacher_profile_id = staff_profile.id
    )
  order by staff_profile.full_name, staff_profile.id;
end;
$$;

revoke all on function public.list_teacher_allocation_staff() from public, anon;
grant execute on function public.list_teacher_allocation_staff() to authenticated;

notify pgrst, 'reload schema';

commit;
