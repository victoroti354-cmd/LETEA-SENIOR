-- LETTEA Senior School: TARGETED CLEANUP TEMPLATE
-- STATUS: NOT APPROVED - DO NOT APPLY
-- This script is intentionally non-executable until explicit UUID allowlists are added.

begin;

set local statement_timeout = '30s';

create temporary table approved_cleanup_ids (
  profile_id uuid,
  student_id uuid,
  staff_profile_id uuid
) on commit drop;

-- APPROVAL REQUIRED:
-- Insert exact approved personal UUID pairs here only after a user-by-user review.
-- Protected roles and shared-role accounts must never appear here.
insert into approved_cleanup_ids (profile_id, student_id, staff_profile_id)
values
  -- (profile_uuid, student_uuid, null),
  -- (null, null, teacher_profile_uuid)
;

-- The script must stop if no explicit approval is present.
do $$
begin
  if not exists (select 1 from approved_cleanup_ids) then
    raise exception 'Cleanup stopped: no approved personal records are listed.';
  end if;
end;
$$;

-- Safety reject: protected roles can never be included.
do $$
begin
  if exists (
    select 1
    from approved_cleanup_ids a
    join public.profiles p on p.id in (a.profile_id, a.staff_profile_id)
    where p.role in ('principal_admin','deputy_principal','director_of_studies','system_super_admin')
  ) then
    raise exception 'Cleanup stopped: protected administrator profile included.';
  end if;
end;
$$;

-- Safety reject: student profiles must be role=student.
do $$
begin
  if exists (
    select 1
    from approved_cleanup_ids a
    join public.profiles p on p.id=a.profile_id
    where p.role <> 'student'
  ) then
    raise exception 'Cleanup stopped: approved profile is not a student profile.';
  end if;
end;
$$;

-- Safety reject: teacher profiles must be role=teacher only, never an administrator role.
do $$
begin
  if exists (
    select 1
    from approved_cleanup_ids a
    join public.profiles p on p.id=a.staff_profile_id
    where p.role <> 'teacher'
  ) then
    raise exception 'Cleanup stopped: approved staff profile is not exclusively a teacher role.';
  end if;
end;
$$;

-- Preview only. Apply-stage implementation must delete, in a transaction,
-- only the direct personal relationships of the approved IDs, and verify
-- that no fee records or shared guardianships are present before profile/auth removal.

rollback;
