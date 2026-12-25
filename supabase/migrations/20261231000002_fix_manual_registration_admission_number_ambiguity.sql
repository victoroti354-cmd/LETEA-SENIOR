create or replace function public.prepare_manual_student_registration_with_number(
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
  target_guardian_national_id text,
  target_admission_number text
)
returns table(application_id uuid, student_id uuid, admission_number text)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  prepared_application_id uuid;
  prepared_student_id uuid;
  generated_admission_number text;
  requested_number text := upper(nullif(pg_catalog.btrim(target_admission_number), ''));
  student_row public.students%rowtype;
begin
  if public.current_app_role() is null
    or public.current_app_role() not in ('admissions_admin','academics_admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic or admissions staff may register students.';
  end if;
  if requested_number is null
    or length(requested_number) not between 2 and 40
    or requested_number !~ '^[A-Z0-9][A-Z0-9/_-]{1,39}$' then
    raise exception using errcode = '22023', message = 'The supplied admission number must be 2–40 letters, numbers, slashes, underscores or hyphens.';
  end if;

  select registration.application_id, registration.student_id, registration.admission_number
  into prepared_application_id, prepared_student_id, generated_admission_number
  from public.prepare_manual_student_registration(
    target_registration_id, target_class_id, target_first_name, target_middle_name,
    target_last_name, target_gender, target_date_of_birth, target_nationality,
    target_birth_certificate_number, target_previous_school, target_boarding_status,
    target_guardian_name, target_guardian_relationship, target_guardian_phone,
    target_guardian_email, target_guardian_alternate_phone, target_guardian_address,
    target_guardian_national_id
  ) as registration;
  if prepared_student_id is null or prepared_application_id is null then
    raise exception using errcode = '23514', message = 'Student registration could not be prepared.';
  end if;

  select * into student_row
  from public.students as registered_student
  where registered_student.id = prepared_student_id
  for update;
  if not found or student_row.profile_id is not null
    or student_row.account_provisioning_status is distinct from 'pending' then
    raise exception using errcode = '23514', message = 'An admission number cannot be changed after account provisioning has started.';
  end if;

  if exists (
    select 1
    from public.students as existing_student
    where upper(existing_student.admission_number) = requested_number
      and existing_student.id <> student_row.id
  ) or exists (
    select 1
    from public.admission_applications as existing_application
    where upper(existing_application.admission_number) = requested_number
      and existing_application.id <> prepared_application_id
  ) then
    raise exception using errcode = '23505', message = 'This admission number is already assigned to another learner.';
  end if;

  if generated_admission_number is distinct from requested_number then
    perform pg_catalog.set_config('app.allow_admission_number_change', 'on', true);
    update public.students as registered_student
    set admission_number = requested_number,
        updated_at = now()
    where registered_student.id = student_row.id;
    perform pg_catalog.set_config('app.allow_admission_number_change', 'off', true);

    update public.admission_applications as registered_application
    set admission_number = requested_number,
        updated_at = now()
    where registered_application.id = prepared_application_id;

    insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
    values (
      (select auth.uid()),
      'manual_admission_number_assigned',
      'students',
      student_row.id,
      jsonb_build_object(
        'application_id', prepared_application_id,
        'previous_admission_number', generated_admission_number,
        'admission_number', requested_number
      )
    );
  end if;

  return query select prepared_application_id, prepared_student_id, requested_number;
end;
$$;
revoke all on function public.prepare_manual_student_registration_with_number(
  uuid,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text
) from public, anon;
grant execute on function public.prepare_manual_student_registration_with_number(
  uuid,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text
) to authenticated;
