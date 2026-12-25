begin;

alter table public.admission_applications
  add column if not exists applicant_profile_id uuid references public.profiles(id) on delete set null;

create table if not exists public.public_enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  topic text not null,
  message text not null,
  status text not null default 'received' check (status in ('received','reviewed','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.public_enquiries enable row level security;

create or replace function public.submit_admission_application(
  applicant_name text,
  requested_class text,
  guardian_email text,
  guardian_phone text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  application_number text;
begin
  if pg_catalog.length(pg_catalog.btrim(applicant_name)) < 2
    or pg_catalog.length(applicant_name) > 100 then
    raise exception 'A valid applicant name is required.';
  end if;
  if pg_catalog.length(pg_catalog.btrim(requested_class)) < 1
    or pg_catalog.length(requested_class) > 100 then
    raise exception 'A valid requested class is required.';
  end if;
  if pg_catalog.length(pg_catalog.btrim(guardian_email)) < 5
    or pg_catalog.length(guardian_email) > 254
    or guardian_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'A valid guardian email is required.';
  end if;
  if pg_catalog.length(pg_catalog.btrim(guardian_phone)) < 6
    or pg_catalog.length(guardian_phone) > 30 then
    raise exception 'A valid guardian phone number is required.';
  end if;

  application_number :=
    'APP-' || pg_catalog.to_char(now(), 'YYYY') ||
    '-' || pg_catalog.upper(pg_catalog.substr(
      pg_catalog.replace(gen_random_uuid()::text, '-', ''),
      1,
      8
    ));

  insert into public.admission_applications (
    application_number,
    applicant_name,
    requested_class,
    guardian_email,
    guardian_phone,
    status,
    applicant_profile_id
  )
  values (
    application_number,
    pg_catalog.btrim(applicant_name),
    pg_catalog.btrim(requested_class),
    pg_catalog.lower(pg_catalog.btrim(guardian_email)),
    pg_catalog.btrim(guardian_phone),
    'received',
    (select auth.uid())
  );

  return application_number;
end;
$$;

revoke all on function public.submit_admission_application(text, text, text, text)
  from public;
grant execute on function public.submit_admission_application(text, text, text, text)
  to anon, authenticated;

create or replace function public.submit_public_enquiry(
  enquiry_name text,
  enquiry_email text,
  enquiry_topic text,
  enquiry_message text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  enquiry_id uuid;
begin
  if pg_catalog.length(pg_catalog.btrim(enquiry_name)) < 2
    or pg_catalog.length(enquiry_name) > 100 then
    raise exception 'A valid name is required.';
  end if;
  if pg_catalog.length(pg_catalog.btrim(enquiry_email)) < 5
    or pg_catalog.length(enquiry_email) > 254
    or enquiry_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'A valid email address is required.';
  end if;
  if pg_catalog.length(pg_catalog.btrim(enquiry_topic)) < 2
    or pg_catalog.length(enquiry_topic) > 100 then
    raise exception 'A valid topic is required.';
  end if;
  if pg_catalog.length(pg_catalog.btrim(enquiry_message)) < 10
    or pg_catalog.length(enquiry_message) > 2000 then
    raise exception 'The enquiry message must contain 10 to 2000 characters.';
  end if;

  insert into public.public_enquiries (
    name,
    email,
    topic,
    message,
    status
  )
  values (
    pg_catalog.btrim(enquiry_name),
    pg_catalog.lower(pg_catalog.btrim(enquiry_email)),
    pg_catalog.btrim(enquiry_topic),
    pg_catalog.btrim(enquiry_message),
    'received'
  )
  returning id into enquiry_id;

  return enquiry_id;
end;
$$;

revoke all on function public.submit_public_enquiry(text, text, text, text)
  from public;
grant execute on function public.submit_public_enquiry(text, text, text, text)
  to anon, authenticated;

drop policy if exists public_enquiries_principal_manage on public.public_enquiries;
create policy public_enquiries_principal_manage
on public.public_enquiries
for all to authenticated
using (
  public.current_app_role() in ('principal_admin', 'system_super_admin', 'admin')
)
with check (
  public.current_app_role() in ('principal_admin', 'system_super_admin', 'admin')
);

drop policy if exists admission_applications_applicant_view on public.admission_applications;
create policy admission_applications_applicant_view
on public.admission_applications
for select to authenticated
using (
  applicant_profile_id = (select auth.uid())
);

drop policy if exists admission_applications_admissions_manage on public.admission_applications;
create policy admission_applications_admissions_manage
on public.admission_applications
for all to authenticated
using (
  public.current_app_role() in (
    'admissions_admin',
    'principal_admin',
    'system_super_admin',
    'admin'
  )
)
with check (
  public.current_app_role() in (
    'admissions_admin',
    'principal_admin',
    'system_super_admin',
    'admin'
  )
);

drop policy if exists fee_accounts_finance_read on public.fee_accounts;
create policy fee_accounts_finance_read
on public.fee_accounts
for select to authenticated
using (
  public.current_app_role() in (
    'finance_admin',
    'principal_admin',
    'system_super_admin',
    'admin'
  )
);

drop policy if exists fee_structures_finance_manage on public.fee_structures;
create policy fee_structures_finance_manage
on public.fee_structures
for all to authenticated
using (
  public.current_app_role() in (
    'finance_admin',
    'principal_admin',
    'system_super_admin',
    'admin'
  )
)
with check (
  public.current_app_role() in (
    'finance_admin',
    'principal_admin',
    'system_super_admin',
    'admin'
  )
);

drop policy if exists fee_payments_finance_read on public.fee_payments;
create policy fee_payments_finance_read
on public.fee_payments
for select to authenticated
using (
  public.current_app_role() in (
    'finance_admin',
    'principal_admin',
    'system_super_admin',
    'admin'
  )
);

drop policy if exists fee_accounts_finance_manage on public.fee_accounts;
create policy fee_accounts_finance_manage
on public.fee_accounts
for all to authenticated
using (
  public.current_app_role() in (
    'finance_admin',
    'principal_admin',
    'system_super_admin',
    'admin'
  )
)
with check (
  public.current_app_role() in (
    'finance_admin',
    'principal_admin',
    'system_super_admin',
    'admin'
  )
);

drop policy if exists announcements_public_read on public.announcements;
create policy announcements_public_read
on public.announcements
for select to anon, authenticated
using (
  published_at is not null
  and audience = 'all'
);

drop policy if exists events_public_read on public.events;
create policy events_public_read
on public.events
for select to anon, authenticated
using (
  published_at is not null
);

grant select, insert, update, delete on public.public_enquiries to authenticated;
grant select, update on public.admission_applications to authenticated;
grant select on public.announcements to anon, authenticated;
grant select on public.events to anon, authenticated;

drop trigger if exists set_updated_at on public.public_enquiries;
create trigger set_updated_at
before update on public.public_enquiries
for each row execute function public.set_updated_at();

commit;
