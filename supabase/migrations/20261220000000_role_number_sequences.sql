begin;

create table if not exists public.staff_role_number_counters (
  role text primary key,
  prefix text not null unique,
  next_number bigint not null check (next_number > 0)
);

alter table public.staff_role_number_counters enable row level security;
revoke all on public.staff_role_number_counters from public, anon, authenticated, service_role;

with role_prefixes(role, prefix) as (
  values
    ('principal_admin', 'PRI'),
    ('academics_admin', 'ACA'),
    ('hod', 'HOD'),
    ('finance_admin', 'FIN'),
    ('admissions_admin', 'ADM'),
    ('deputy_principal', 'DPR'),
    ('ict_admin', 'ICT'),
    ('teacher', 'TCH')
)
insert into public.staff_role_number_counters(role, prefix, next_number)
select role_prefixes.role,
       role_prefixes.prefix,
       coalesce(max(substring(existing_numbers.number from ('^' || role_prefixes.prefix || '-([0-9]+)$'))::bigint) + 1, 1)
from role_prefixes
left join (
  select staff_number as number from public.staff
  union all
  select username as number from public.profiles where username is not null
) as existing_numbers
  on existing_numbers.number ~ ('^' || role_prefixes.prefix || '-[0-9]+$')
group by role_prefixes.role, role_prefixes.prefix
on conflict (role) do nothing;

create or replace function public.generate_school_role_number(target_role text)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  role_prefix text;
  allocated_number bigint;
begin
  if auth.role() is distinct from 'service_role' or target_role is null then
    raise exception using errcode = '42501', message = 'Role-number generation is restricted to server-side account provisioning.';
  end if;

  update public.staff_role_number_counters
  set next_number = next_number + 1
  where role = target_role
  returning prefix, next_number - 1 into role_prefix, allocated_number;

  if not found then
    raise exception using errcode = '22023', message = 'The requested role has no staff-number sequence.';
  end if;

  return role_prefix || '-' || lpad(allocated_number::text, greatest(4, length(allocated_number::text)), '0');
end;
$$;

revoke all on function public.generate_school_role_number(text) from public, anon, authenticated;
grant execute on function public.generate_school_role_number(text) to service_role;

commit;
