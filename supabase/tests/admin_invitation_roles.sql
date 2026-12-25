begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(4);

select extensions.ok(
  to_regprocedure('public.assign_school_invited_staff_role(uuid,text)') is null,
  'the invitation-only staff role assignment RPC is retired'
);
select extensions.ok(
  has_function_privilege('authenticated', 'public.list_school_account_access()', 'EXECUTE')
  and not has_function_privilege('anon', 'public.list_school_account_access()', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.list_school_account_access()', 'EXECUTE'),
  'only authenticated school clients can call the gated account list'
);
select extensions.ok(
  has_function_privilege('authenticated', 'public.set_school_profile_status(uuid,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.set_school_profile_status(uuid,text)', 'EXECUTE'),
  'only authenticated callers can request status changes and the RPC authorizes the role'
);
select extensions.ok(
  not has_function_privilege('authenticated', 'public.claim_first_system_super_admin(uuid,text)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.claim_first_system_super_admin(uuid,text)', 'EXECUTE'),
  'first Super Admin role assignment is service-role-only'
);

select * from extensions.finish();
rollback;
