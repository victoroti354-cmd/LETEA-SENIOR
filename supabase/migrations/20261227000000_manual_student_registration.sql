begin;

do $$
declare
  signature text;
  existing_function regprocedure;
begin
  foreach signature in array array[
    'public.submit_admission_application(text,text,text,text)',
    'public.submit_admission_application(text,text,text,text,text,text,boolean)'
  ]
  loop
    existing_function := to_regprocedure(signature);
    if existing_function is not null then
      execute format(
        'revoke all on function %s from public, anon, authenticated',
        signature
      );
    end if;
  end loop;
end;
$$;
revoke all on function public.submit_admission_application(text,text,text,text,text,text,text,date,text,text,boolean)
  from public, anon, authenticated;
revoke all on function public.lookup_admission_application(text)
  from public, anon, authenticated;
revoke all on function public.get_public_admission_options()
  from public, anon, authenticated;

alter table public.students
  add column if not exists middle_name text,
  add column if not exists nationality text,
  add column if not exists birth_certificate_number text,
  add column if not exists previous_school text,
  add column if not exists boarding_status text not null default 'day_scholar'
    check (boarding_status in ('day_scholar','boarder'));

alter table public.guardians
  add column if not exists alternate_phone text,
  add column if not exists physical_address text,
  add column if not exists national_id_number text;

alter table public.student_enrollment_history
  drop constraint if exists student_enrollment_history_application_id_key;
create index if not exists student_enrollment_history_current_student_idx
  on public.student_enrollment_history (student_id, status, created_at desc);

create or replace function public.prepare_manual_student_registration(
  target_registration_id uuid,
  target_class_id uuid,
  target_first_name text,
  target_middle_name text,
  target_last_name text,
  target_gender text,
  target_date_of_birth date,
  target_nationality text,
  target_birth_certificate_number text,
  target_previous_school text,
  target_boarding_status text,
  target_guardian_name text,
  target_guardian_relationship text,
  target_guardian_phone text,
  target_guardian_email text,
  target_guardian_alternate_phone text,
  target_guardian_address text,
  target_guardian_national_id text
)
returns table(application_id uuid, student_id uuid, admission_number text)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_id uuid := auth.uid();
  class_row public.classes%rowtype;
  year_row public.academic_years%rowtype;
  application_row public.admission_applications%rowtype;
  prefix text;
  padding smallint;
  admission_year integer;
  next_number bigint;
  assigned_number text;
  application_ref text := 'MANUAL-' || target_registration_id::text;
  guardian_email_value text := coalesce(
    nullif(lower(btrim(target_guardian_email)), ''),
    'guardian-' || target_registration_id::text || '@accounts.invalid'
  );
  details jsonb;
begin
  if public.current_app_role() is distinct from 'admissions_admin' or actor_id is null then
    raise exception using errcode = '42501', message = 'Only authorized Admissions staff may register students.';
  end if;
  if target_registration_id is null
    or target_first_name is null or length(btrim(target_first_name)) not between 1 and 100
    or target_last_name is null or length(btrim(target_last_name)) not between 1 and 100
    or target_gender is null or target_gender not in ('female','male','prefer_not_to_say')
    or target_date_of_birth is null or target_date_of_birth > current_date
    or target_guardian_name is null or length(btrim(target_guardian_name)) not between 2 and 100
    or target_guardian_relationship is null or length(btrim(target_guardian_relationship)) not between 2 and 50
    or target_guardian_phone is null or length(btrim(target_guardian_phone)) not between 7 and 30
    or target_guardian_alternate_phone is not null and length(btrim(target_guardian_alternate_phone)) > 30
    or target_guardian_address is null or length(btrim(target_guardian_address)) not between 1 and 300
    or target_guardian_national_id is not null and length(btrim(target_guardian_national_id)) > 40
    or target_nationality is not null and length(btrim(target_nationality)) > 80
    or target_birth_certificate_number is not null and length(btrim(target_birth_certificate_number)) > 50
    or target_previous_school is not null and length(btrim(target_previous_school)) > 150
    or target_boarding_status is null or target_boarding_status not in ('day_scholar','boarder') then
    raise exception using errcode = '22023', message = 'Registration details are incomplete or invalid.';
  end if;

  select * into class_row from public.classes where id = target_class_id;
  if not found or class_row.grade_level not in ('Grade 10','Grade 11','Grade 12') then
    raise exception using errcode = '23514', message = 'Choose a configured Grade 10, Grade 11 or Grade 12 class.';
  end if;
  select * into year_row from public.academic_years
  where id = class_row.academic_year_id and starts_on is not null;
  if not found then
    raise exception using errcode = '23514', message = 'The selected class must have a configured academic year and start date.';
  end if;

  details := jsonb_build_object(
    'manual_registration', true,
    'registration_id', target_registration_id,
    'middle_name', nullif(btrim(coalesce(target_middle_name,'')), ''),
    'nationality', nullif(btrim(coalesce(target_nationality,'')), ''),
    'birth_certificate_number', nullif(btrim(coalesce(target_birth_certificate_number,'')), ''),
    'previous_school', nullif(btrim(coalesce(target_previous_school,'')), ''),
    'boarding_status', target_boarding_status,
    'guardian_alternate_phone', nullif(btrim(coalesce(target_guardian_alternate_phone,'')), ''),
    'guardian_address', nullif(btrim(coalesce(target_guardian_address,'')), ''),
    'guardian_national_id', nullif(btrim(coalesce(target_guardian_national_id,'')), '')
  );

  insert into public.admission_applications (
    application_number, applicant_name, requested_class, guardian_name,
    guardian_relationship, guardian_email, guardian_phone, current_school,
    date_of_birth, gender, academic_year, status, applicant_profile_id,
    application_details, account_provisioning_status, assigned_class_id
  ) values (
    application_ref,
    concat_ws(' ', nullif(btrim(target_first_name), ''), nullif(btrim(coalesce(target_middle_name,'')), ''), nullif(btrim(target_last_name), '')),
    class_row.grade_level,
    btrim(target_guardian_name),
    btrim(target_guardian_relationship),
    guardian_email_value,
    btrim(target_guardian_phone),
    nullif(btrim(coalesce(target_previous_school,'')), ''),
    target_date_of_birth,
    target_gender,
    year_row.name,
    'approved',
    null,
    details,
    'pending',
    class_row.id
  ) on conflict (application_number) do nothing;

  select * into application_row from public.admission_applications
  where application_number = application_ref for update;
  if not found or application_row.application_details->>'manual_registration' is distinct from 'true'
    or application_row.assigned_class_id is distinct from target_class_id
    or application_row.applicant_name is distinct from concat_ws(
      ' ', nullif(btrim(target_first_name), ''),
      nullif(btrim(coalesce(target_middle_name,'')), ''),
      nullif(btrim(target_last_name), '')
    )
    or application_row.guardian_email is distinct from guardian_email_value
    or application_row.guardian_phone is distinct from btrim(target_guardian_phone) then
    raise exception using errcode = '23514', message = 'This registration token is already associated with different details.';
  end if;
  if application_row.student_id is not null then
    return query select application_row.id, application_row.student_id, application_row.admission_number;
    return;
  end if;

  admission_year := extract(year from year_row.starts_on)::integer;
  perform pg_advisory_xact_lock(734922, admission_year);
  select admission_number_prefix, admission_number_padding
  into prefix, padding from public.admission_settings where id = 1;
  insert into public.school_admission_counters (academic_year, next_number)
  values (admission_year, 1) on conflict (academic_year) do nothing;
  select greatest(
    counter.next_number,
    coalesce((
      select max(substring(student.admission_number from '[0-9]+$')::bigint) + 1
      from public.students student
      where student.admission_number ~ ('^' || prefix || '/' || admission_year::text || '/[0-9]+$')
    ), 1)
  ) into next_number
  from public.school_admission_counters counter
  where counter.academic_year = admission_year for update;
  update public.school_admission_counters
  set next_number = next_number + 1 where academic_year = admission_year;
  assigned_number := prefix || '/' || admission_year::text || '/' || lpad(next_number::text, padding, '0');

  insert into public.students (
    admission_number, first_name, middle_name, last_name, class_id, date_of_birth,
    gender, nationality, birth_certificate_number, previous_school, boarding_status,
    status, admission_status, account_provisioning_status
  ) values (
    assigned_number, btrim(target_first_name), nullif(btrim(coalesce(target_middle_name,'')), ''),
    btrim(target_last_name), class_row.id, target_date_of_birth, target_gender,
    nullif(btrim(coalesce(target_nationality,'')), ''),
    nullif(btrim(coalesce(target_birth_certificate_number,'')), ''),
    nullif(btrim(coalesce(target_previous_school,'')), ''), target_boarding_status,
    'inactive', 'pending', 'pending'
  ) returning id into application_row.student_id;

  update public.admission_applications
  set student_id = application_row.student_id,
      assigned_class_id = class_row.id,
      admission_number = assigned_number,
      updated_at = now()
  where id = application_row.id;
  insert into public.student_enrollment_history (
    application_id, student_id, academic_year_id, class_id, status, recorded_by
  ) values (application_row.id, application_row.student_id, year_row.id, class_row.id, 'pending', actor_id);
  insert into public.admission_status_history (
    application_id, previous_status, new_status, actor_profile_id, note
  ) values (application_row.id, null, 'approved', actor_id, 'Manual in-person registration.');

  return query select application_row.id, application_row.student_id, assigned_number;
end;
$$;
revoke all on function public.prepare_manual_student_registration(
  uuid,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text
) from public, anon;
grant execute on function public.prepare_manual_student_registration(
  uuid,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text
) to authenticated;

create or replace function public.update_manual_student_placement(
  target_student_id uuid,
  target_class_id uuid,
  target_boarding_status text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  student_row public.students%rowtype;
  class_row public.classes%rowtype;
  year_row public.academic_years%rowtype;
  registration_id uuid;
begin
  if public.current_app_role() is distinct from 'admissions_admin' then
    raise exception using errcode = '42501', message = 'Only authorized Admissions staff may update student placement.';
  end if;
  if target_boarding_status is null or target_boarding_status not in ('day_scholar','boarder') then
    raise exception using errcode = '22023', message = 'Select day scholar or boarder status.';
  end if;
  select * into student_row from public.students where id = target_student_id for update;
  select * into class_row from public.classes where id = target_class_id;
  if student_row.id is null or class_row.id is null
    or class_row.grade_level not in ('Grade 10','Grade 11','Grade 12') then
    raise exception using errcode = '23514', message = 'Choose a student and configured senior-school class.';
  end if;
  select id into registration_id from public.admission_applications
  where student_id = target_student_id order by created_at desc limit 1;
  if registration_id is null then
    raise exception using errcode = '23514', message = 'Student has no enrollment history link; reconcile the record before moving placement.';
  end if;
  select * into year_row from public.academic_years where id = class_row.academic_year_id;
  update public.student_enrollment_history
  set status = 'completed'
  where student_id = target_student_id and status = 'current';
  insert into public.student_enrollment_history (
    application_id, student_id, academic_year_id, class_id, status, enrolled_at, recorded_by
  ) values (
    registration_id, target_student_id, year_row.id, class_row.id, 'current', now(), auth.uid()
  );
  update public.students
  set class_id = class_row.id, boarding_status = target_boarding_status, updated_at = now()
  where id = target_student_id;
  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    auth.uid(), 'student_placement_updated', 'students', target_student_id,
    jsonb_build_object('class_id', class_row.id, 'academic_year_id', year_row.id, 'boarding_status', target_boarding_status)
  );
end;
$$;
revoke all on function public.update_manual_student_placement(uuid,uuid,text) from public, anon;
grant execute on function public.update_manual_student_placement(uuid,uuid,text) to authenticated;

create or replace function public.prevent_admission_number_changes()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if old.admission_number is not null and new.admission_number is distinct from old.admission_number then
    raise exception using errcode = '42501', message = 'An assigned admission number cannot be changed.';
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_admission_number_changes() from public, anon, authenticated;
drop trigger if exists students_prevent_admission_number_change on public.students;
create trigger students_prevent_admission_number_change
before update of admission_number on public.students
for each row execute function public.prevent_admission_number_changes();

commit;
