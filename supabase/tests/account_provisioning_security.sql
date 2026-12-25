begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(11);

select extensions.ok(
  pg_get_functiondef('public.prepare_manual_student_registration(uuid,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text)'::regprocedure)
    ilike '%set next_number = counter.next_number + 1%'
  and pg_get_functiondef('public.prepare_manual_student_registration(uuid,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text)'::regprocedure)
    not ilike '%set next_number = next_number + 1%',
  'manual admission-number generation qualifies the counter column against the PL/pgSQL variable'
);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data
)
values (
  '91000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'account-state-test@lettea.test', '',
  now(), now(), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Account State Test"}'
)
on conflict (id) do nothing;

select extensions.is(
  (select account_status from public.profiles where id = '91000000-0000-0000-0000-000000000001'),
  'disabled'::text,
  'unprovisioned Auth signups receive a disabled school profile'
);

update public.profiles
set role = 'teacher', username = 'let-test-100', password_change_required = true,
    is_active = true, account_status = 'active'
where id = '91000000-0000-0000-0000-000000000001';

select extensions.ok(
  (select relrowsecurity from pg_class where oid = 'public.school_login_attempts'::regclass),
  'login attempt buckets have row-level security enabled'
);
select extensions.ok(
  not has_function_privilege('anon', 'public.consume_school_login_attempt(text, integer, integer)', 'EXECUTE'),
  'anonymous users cannot consume or inspect login buckets'
);
select extensions.ok(
  not has_function_privilege('authenticated', 'public.claim_first_system_super_admin(uuid, text)', 'EXECUTE'),
  'authenticated users cannot claim the first Super Admin role directly'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '91000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"sub":"91000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.throws_ok(
  $$update public.profiles set role = 'system_super_admin' where id = '91000000-0000-0000-0000-000000000001'$$,
  '42501',
  'School role, username, account status and password requirements are managed by authorized school workflows.',
  'a user cannot change their own trusted school role'
);
select extensions.is(
  public.current_app_role(),
  null::text,
  'users who must change their password receive no RLS role'
);
reset role;
select set_config('request.jwt.claim.sub', '92000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"92000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

update public.profiles
set password_change_required = false
where id = '91000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '91000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"sub":"91000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.is(
  public.current_app_role(),
  'teacher'::text,
  'an active account receives its trusted role after first-login requirements are complete'
);
reset role;
select set_config('request.jwt.claim.sub', '92000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"92000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

update public.profiles
set account_status = 'suspended', is_active = false
where id = '91000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '91000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"sub":"91000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.is(
  public.current_app_role(),
  null::text,
  'suspended accounts receive no RLS role'
);
reset role;

set local role service_role;
select set_config('request.jwt.claim.role', 'service_role', true);
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select extensions.is(
  public.consume_school_login_attempt('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 1, 900),
  true,
  'the first login attempt inside a window is allowed'
);
select extensions.is(
  public.consume_school_login_attempt('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 1, 900),
  false,
  'the configured login attempt limit is enforced'
);
reset role;

select * from extensions.finish();
rollback;
