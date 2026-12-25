begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(5);

select extensions.ok(
  has_function_privilege('service_role', 'public.generate_school_role_number(text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.generate_school_role_number(text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.generate_school_role_number(text)', 'EXECUTE'),
  'role-number allocation is restricted to the service role'
);

set local role service_role;
select set_config('request.jwt.claim.role', 'service_role', true);
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

create temporary table generated_role_numbers (role_number text not null);
insert into generated_role_numbers values
  (public.generate_school_role_number('teacher')),
  (public.generate_school_role_number('teacher'));

select extensions.ok(
  (select bool_and(role_number ~ '^TCH-[0-9]{4,}$') from generated_role_numbers),
  'teacher role numbers use the TCH prefix and at least four digits'
);
select extensions.is(
  (select substring(role_number from '([0-9]+)$')::bigint from generated_role_numbers order by role_number limit 1 offset 1),
  (select substring(role_number from '([0-9]+)$')::bigint + 1 from generated_role_numbers order by role_number limit 1),
  'successive role numbers increment without collision'
);
select extensions.throws_ok(
  $$select public.generate_school_role_number('student')$$,
  '22023',
  'The requested role has no staff-number sequence.',
  'non-staff roles cannot receive staff role numbers'
);
select extensions.ok(
  (select count(distinct role_number) = 2 from generated_role_numbers),
  'two allocations in the same role are unique'
);

reset role;
select * from extensions.finish();
rollback;
