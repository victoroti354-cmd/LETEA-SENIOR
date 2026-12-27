begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(8);

select extensions.ok(
  exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass
    and conname = 'profiles_role_check'
    and pg_get_constraintdef(oid) like '%director_of_studies%'),
  'Director of Studies is present in the profile role constraint'
);

select extensions.ok(
  to_regprocedure('public.is_complete_school_administrator()') is not null,
  'complete administrator helper exists'
);

select extensions.ok(
  to_regprocedure('public.is_primary_super_admin()') is not null,
  'primary account-owner helper exists'
);

select extensions.ok(
  exists (select 1 from pg_trigger where tgrelid = 'public.profiles'::regclass
    and tgname = 'prevent_administrator_self_removal'),
  'administrator removal trigger is installed'
);

select extensions.ok(
  has_function_privilege('authenticated', 'public.is_complete_school_administrator()', 'EXECUTE'),
  'authenticated accounts can evaluate complete-administrator status'
);

select extensions.ok(
  has_function_privilege('authenticated', 'public.is_primary_super_admin()', 'EXECUTE'),
  'authenticated accounts can evaluate primary-owner status'
);

select extensions.ok(
  not has_function_privilege('anon', 'public.is_complete_school_administrator()', 'EXECUTE'),
  'anonymous accounts cannot evaluate complete-administrator status'
);

select extensions.ok(
  not has_function_privilege('anon', 'public.is_primary_super_admin()', 'EXECUTE'),
  'anonymous accounts cannot evaluate primary-owner status'
);

select * from extensions.finish();
rollback;
