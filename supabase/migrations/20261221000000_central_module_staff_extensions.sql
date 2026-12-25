begin;

alter table public.staff
  add column if not exists job_title text,
  add column if not exists employment_status text not null default 'active'
    check (employment_status in ('active','probation','suspended','leave','terminated','retired')),
  add column if not exists phone text,
  add column if not exists email text,
  add column if not exists qualifications text,
  add column if not exists employment_history text;

create index if not exists staff_employment_status_idx
  on public.staff (employment_status);
create index if not exists staff_department_idx
  on public.staff (department);
create index if not exists staff_number_idx
  on public.staff (staff_number);

grant select, insert, update on public.staff to authenticated;
grant select, insert, update on public.staff_employment_records to authenticated;
grant select, insert, update on public.staff_leave_requests to authenticated;
grant select, insert, update on public.staff_attendance to authenticated;

commit;
