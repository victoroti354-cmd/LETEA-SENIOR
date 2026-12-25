begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(5);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'subjects'
      and policyname = 'subjects_academics_create'
      and cmd = 'INSERT'
      and coalesce(with_check, '') ilike '%academics_admin%'
  )
  and exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'subjects'
      and policyname = 'subjects_academics_update'
      and cmd = 'UPDATE'
      and coalesce(qual, '') ilike '%academics_admin%'
      and coalesce(with_check, '') ilike '%academics_admin%'
  )
  and not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'subjects'
      and cmd in ('DELETE','ALL')
      and (coalesce(qual, '') ilike '%academics_admin%' or coalesce(with_check, '') ilike '%academics_admin%')
  ),
  'academic administrators can manage the shared subject catalogue'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'grade_subject_offerings'
      and policyname = 'grade_subject_offerings_academics_create'
      and cmd = 'INSERT'
      and coalesce(with_check, '') ilike '%academics_admin%'
  )
  and exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'grade_subject_offerings'
      and policyname = 'grade_subject_offerings_academics_update'
      and cmd = 'UPDATE'
      and coalesce(qual, '') ilike '%academics_admin%'
      and coalesce(with_check, '') ilike '%academics_admin%'
  )
  and not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'grade_subject_offerings'
      and cmd in ('DELETE','ALL')
      and (coalesce(qual, '') ilike '%academics_admin%' or coalesce(with_check, '') ilike '%academics_admin%')
  ),
  'academic administrators can make grade subjects available directly'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'curriculum_subject_assignments'
      and policyname = 'curriculum_subject_assignments_academics_create'
      and cmd = 'INSERT'
      and coalesce(with_check, '') ilike '%auth.uid%'
  ),
  'curriculum assignment access is available to academic administrators and scoped to their account'
);

select extensions.ok(
  not exists (
    select 1 from public.grade_subject_offerings
    where (is_active and approval_status <> 'approved')
       or (not is_active and approval_status <> 'inactive')
  ),
  'subject availability is not blocked by a pending or rejected approval state'
);

select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'academic_years'
      and policyname = 'academic_years_academics_update'
      and cmd = 'UPDATE'
  )
  and exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'terms'
      and policyname = 'terms_academics_update'
      and cmd = 'UPDATE'
  )
  and exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'classes'
      and policyname = 'classes_academics_update'
      and cmd = 'UPDATE'
  ),
  'academic administration operates on shared year, term, and class records'
);

select * from extensions.finish();
rollback;
