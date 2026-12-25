begin;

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
  actor_id uuid := (select auth.uid());
  actor_role text := public.current_app_role();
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
  if actor_id is null or actor_role is null
    or actor_role not in ('admissions_admin','academics_admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized Admissions or academic staff may register students.';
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

  if target_class_id is not null then
    select * into class_row
    from public.classes as school_class
    where school_class.id = target_class_id and school_class.is_active;
    if not found or class_row.grade_level is null then
      raise exception using errcode = '23514', message = 'Choose an active configured class.';
    end if;
    select * into year_row
    from public.academic_years as academic_year
    where academic_year.id = class_row.academic_year_id and academic_year.starts_on is not null;
    if not found then
      raise exception using errcode = '23514', message = 'The selected class must have a configured academic year and start date.';
    end if;
  else
    select * into year_row
    from public.academic_years as academic_year
    where academic_year.starts_on is not null
    order by academic_year.is_current desc, academic_year.starts_on desc
    limit 1;
  end if;

  details := jsonb_build_object(
    'manual_registration', true,
    'registration_id', target_registration_id,
    'placement_status', case when target_class_id is null then 'unallocated' else 'pending' end,
    'requested_academic_year_id', year_row.id,
    'requested_grade_level', class_row.grade_level,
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
    coalesce(class_row.grade_level, 'Unallocated'),
    btrim(target_guardian_name),
    btrim(target_guardian_relationship),
    guardian_email_value,
    btrim(target_guardian_phone),
    nullif(btrim(coalesce(target_previous_school,'')), ''),
    target_date_of_birth,
    target_gender,
    coalesce(year_row.name, extract(year from current_date)::integer::text),
    'approved',
    null,
    details,
    'pending',
    class_row.id
  ) on conflict (application_number) do nothing;

  select * into application_row
  from public.admission_applications as application
  where application.application_number = application_ref
  for update;
  if not found or application_row.application_details->>'manual_registration' is distinct from 'true'
    or application_row.assigned_class_id is distinct from target_class_id
    or application_row.applicant_name is distinct from concat_ws(
      ' ', nullif(btrim(target_first_name), ''),
      nullif(btrim(coalesce(target_middle_name,'')), ''),
      nullif(btrim(target_last_name), '')
    )
    or application_row.date_of_birth is distinct from target_date_of_birth
    or application_row.gender is distinct from target_gender
    or application_row.guardian_name is distinct from btrim(target_guardian_name)
    or application_row.guardian_relationship is distinct from btrim(target_guardian_relationship)
    or application_row.guardian_email is distinct from guardian_email_value
    or application_row.guardian_phone is distinct from btrim(target_guardian_phone)
    or application_row.current_school is distinct from nullif(btrim(coalesce(target_previous_school,'')), '')
    or application_row.application_details->>'middle_name' is distinct from nullif(btrim(coalesce(target_middle_name,'')), '')
    or application_row.application_details->>'nationality' is distinct from nullif(btrim(coalesce(target_nationality,'')), '')
    or application_row.application_details->>'birth_certificate_number' is distinct from nullif(btrim(coalesce(target_birth_certificate_number,'')), '')
    or application_row.application_details->>'boarding_status' is distinct from target_boarding_status
    or application_row.application_details->>'guardian_alternate_phone' is distinct from nullif(btrim(coalesce(target_guardian_alternate_phone,'')), '')
    or application_row.application_details->>'guardian_address' is distinct from nullif(btrim(coalesce(target_guardian_address,'')), '')
    or application_row.application_details->>'guardian_national_id' is distinct from nullif(btrim(coalesce(target_guardian_national_id,'')), '') then
    raise exception using errcode = '23514', message = 'This registration token is already associated with different details.';
  end if;
  if application_row.student_id is null then
    perform pg_advisory_xact_lock(hashtextextended(
      'student-name:' || lower(btrim(target_first_name)) || '|' ||
        lower(btrim(coalesce(target_middle_name,''))) || '|' ||
        lower(btrim(target_last_name)) || '|' || target_date_of_birth::text,
      71824
    ));
    if nullif(btrim(coalesce(target_birth_certificate_number,'')), '') is not null then
      perform pg_advisory_xact_lock(hashtextextended(
        'student-certificate:' || lower(btrim(target_birth_certificate_number)),
        71824
      ));
    end if;
  end if;
  if application_row.student_id is null and exists (
    select 1
    from public.students as duplicate_student
    where (
      nullif(btrim(coalesce(target_birth_certificate_number,'')), '') is not null
      and lower(btrim(duplicate_student.birth_certificate_number)) = lower(btrim(target_birth_certificate_number))
    ) or (
      lower(btrim(duplicate_student.first_name)) = lower(btrim(target_first_name))
      and lower(btrim(coalesce(duplicate_student.middle_name,''))) = lower(btrim(coalesce(target_middle_name,'')))
      and lower(btrim(duplicate_student.last_name)) = lower(btrim(target_last_name))
      and duplicate_student.date_of_birth = target_date_of_birth
    )
  ) then
    raise exception using errcode = '23505', message = 'A student with this birth certificate number or name and date of birth is already registered.';
  end if;
  if application_row.student_id is not null then
    return query select application_row.id, application_row.student_id, application_row.admission_number;
    return;
  end if;

  admission_year := coalesce(extract(year from year_row.starts_on)::integer, extract(year from current_date)::integer);
  perform pg_advisory_xact_lock(734922, admission_year);
  select settings.admission_number_prefix, settings.admission_number_padding
  into prefix, padding
  from public.admission_settings as settings
  where settings.id = 1;
  if prefix is null or padding is null then
    raise exception using errcode = '23514', message = 'Admission number settings are not configured.';
  end if;

  insert into public.school_admission_counters (academic_year, next_number)
  values (admission_year, 1)
  on conflict (academic_year) do nothing;
  select greatest(
    counter.next_number,
    coalesce((
      select max(substring(existing_student.admission_number from '[0-9]+$')::bigint) + 1
      from public.students as existing_student
      where existing_student.admission_number ~ ('^' || prefix || '/' || admission_year::text || '/[0-9]+$')
    ), 1)
  ) into next_number
  from public.school_admission_counters as counter
  where counter.academic_year = admission_year
  for update;
  update public.school_admission_counters as counter
  set next_number = next_number + 1
  where counter.academic_year = admission_year;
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

  update public.admission_applications as application
  set student_id = application_row.student_id,
      assigned_class_id = class_row.id,
      admission_number = assigned_number,
      updated_at = now()
  where application.id = application_row.id;
  if class_row.id is not null then
    insert into public.student_enrollment_history (
      application_id, student_id, academic_year_id, class_id, status, recorded_by
    ) values (
      application_row.id, application_row.student_id, year_row.id, class_row.id, 'pending', actor_id
    );
  end if;
  insert into public.admission_status_history (
    application_id, previous_status, new_status, actor_profile_id, note
  ) values (
    application_row.id, null, 'approved', actor_id,
    case when class_row.id is null then 'Manual registration; academic placement pending.' else 'Manual in-person registration.' end
  );

  return query select application_row.id, application_row.student_id, assigned_number;
end;
$$;
revoke all on function public.prepare_manual_student_registration(
  uuid,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text
) from public, anon;
grant execute on function public.prepare_manual_student_registration(
  uuid,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text
) to authenticated;

create or replace function public.prepare_manual_student_registration_with_placement(
  target_registration_id uuid,
  target_class_id uuid,
  target_academic_year_id uuid,
  target_grade_level text,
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
  actor_role text := public.current_app_role();
  selected_year public.academic_years%rowtype;
  selected_class public.classes%rowtype;
  prepared_application_id uuid;
  prepared_student_id uuid;
  prepared_admission_number text;
begin
  if actor_role is null
    or actor_role not in ('admissions_admin','academics_admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized Admissions or academic staff may register students.';
  end if;
  if target_class_id is not null then
    select * into selected_class
    from public.classes as school_class
    where school_class.id = target_class_id and school_class.is_active;
    if not found then
      raise exception using errcode = '23514', message = 'Choose an active configured class.';
    end if;
    if target_academic_year_id is not null
      and target_academic_year_id is distinct from selected_class.academic_year_id then
      raise exception using errcode = '23514', message = 'The selected class does not belong to the chosen academic year.';
    end if;
    if target_grade_level is not null
      and target_grade_level is distinct from selected_class.grade_level then
      raise exception using errcode = '23514', message = 'The selected class does not belong to the chosen grade.';
    end if;
    target_academic_year_id := selected_class.academic_year_id;
    target_grade_level := selected_class.grade_level;
  elsif target_academic_year_id is null then
    if target_grade_level is not null then
      select school_class.academic_year_id into target_academic_year_id
      from public.classes as school_class
      join public.academic_years as academic_year
        on academic_year.id = school_class.academic_year_id
      where school_class.is_active
        and school_class.grade_level = target_grade_level
      order by academic_year.is_current desc, academic_year.starts_on desc nulls last
      limit 1;
    else
      select academic_year.id into target_academic_year_id
      from public.academic_years as academic_year
      order by academic_year.is_current desc, academic_year.starts_on desc nulls last
      limit 1;
    end if;
  end if;

  if target_academic_year_id is not null then
    select * into selected_year
    from public.academic_years as academic_year
    where academic_year.id = target_academic_year_id;
    if not found then
      raise exception using errcode = '23514', message = 'Choose a configured academic year.';
    end if;
  end if;
  if target_grade_level is not null and not exists (
    select 1
    from public.classes as school_class
    where school_class.is_active
      and school_class.grade_level = target_grade_level
      and (target_academic_year_id is null or school_class.academic_year_id = target_academic_year_id)
  ) then
    raise exception using errcode = '23514', message = 'Choose a configured grade for the selected academic year.';
  end if;

  if target_admission_number is null then
    select registration.application_id, registration.student_id, registration.admission_number
    into prepared_application_id, prepared_student_id, prepared_admission_number
    from public.prepare_manual_student_registration(
      target_registration_id, target_class_id, target_first_name, target_middle_name,
      target_last_name, target_gender, target_date_of_birth, target_nationality,
      target_birth_certificate_number, target_previous_school, target_boarding_status,
      target_guardian_name, target_guardian_relationship, target_guardian_phone,
      target_guardian_email, target_guardian_alternate_phone, target_guardian_address,
      target_guardian_national_id
    ) as registration;
  else
    select registration.application_id, registration.student_id, registration.admission_number
    into prepared_application_id, prepared_student_id, prepared_admission_number
    from public.prepare_manual_student_registration_with_number(
      target_registration_id, target_class_id, target_first_name, target_middle_name,
      target_last_name, target_gender, target_date_of_birth, target_nationality,
      target_birth_certificate_number, target_previous_school, target_boarding_status,
      target_guardian_name, target_guardian_relationship, target_guardian_phone,
      target_guardian_email, target_guardian_alternate_phone, target_guardian_address,
      target_guardian_national_id, target_admission_number
    ) as registration;
  end if;
  if prepared_application_id is null or prepared_student_id is null then
    raise exception using errcode = '23514', message = 'Student registration could not be prepared.';
  end if;

  update public.admission_applications as application
  set academic_year = coalesce(selected_year.name, application.academic_year),
      requested_class = coalesce(target_grade_level, application.requested_class),
      application_details = application.application_details || jsonb_build_object(
        'placement_status', case when target_class_id is null then 'unallocated' else 'pending' end,
        'requested_academic_year_id', target_academic_year_id,
        'requested_grade_level', target_grade_level
      ),
      updated_at = now()
  where application.id = prepared_application_id;

  return query select prepared_application_id, prepared_student_id, prepared_admission_number;
end;
$$;
revoke all on function public.prepare_manual_student_registration_with_placement(
  uuid,uuid,uuid,text,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text
) from public, anon;
grant execute on function public.prepare_manual_student_registration_with_placement(
  uuid,uuid,uuid,text,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text
) to authenticated;

create or replace function public.complete_manual_student_registration(
  target_application_id uuid,
  target_student_profile_id uuid,
  target_guardian_profile_id uuid
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role text := public.current_app_role();
  application_row public.admission_applications%rowtype;
  student_row public.students%rowtype;
  class_row public.classes%rowtype;
  year_row public.academic_years%rowtype;
  guardian_relationship_value text;
  letter_reference_value text;
begin
  if actor_id is null or actor_role is null
    or actor_role not in ('admissions_admin','academics_admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized Admissions or academic staff may complete a manual registration.';
  end if;
  select * into application_row
  from public.admission_applications as application
  where application.id = target_application_id
  for update;
  if not found
    or application_row.application_details->>'manual_registration' is distinct from 'true'
    or application_row.status not in ('approved','admitted')
    or application_row.student_id is null then
    raise exception using errcode = '23514', message = 'The manual student registration is not ready for account provisioning.';
  end if;
  if actor_role <> 'admissions_admin'
    and application_row.application_details->>'manual_registration' is distinct from 'true' then
    raise exception using errcode = '42501', message = 'Only Admissions Admin may complete an external admission.';
  end if;

  select * into student_row
  from public.students as registered_student
  where registered_student.id = application_row.student_id
  for update;
  if not found then
    raise exception using errcode = '23514', message = 'The student record could not be verified.';
  end if;
  select * into class_row
  from public.classes as school_class
  where school_class.id = student_row.class_id;
  if application_row.assigned_class_id is distinct from student_row.class_id then
    raise exception using errcode = '23514', message = 'Student class placement is inconsistent; reconcile the record before provisioning.';
  end if;
  if student_row.class_id is not null then
    select * into year_row
    from public.academic_years as academic_year
    where academic_year.id = class_row.academic_year_id;
    if class_row.id is null or year_row.id is null then
      raise exception using errcode = '23514', message = 'The selected class or academic year is no longer available.';
    end if;
  elsif application_row.application_details->>'placement_status' is distinct from 'unallocated' then
    raise exception using errcode = '23514', message = 'A class placement is required for this registration.';
  end if;

  if not exists (
    select 1
    from public.profiles as student_profile
    where student_profile.id = target_student_profile_id
      and student_profile.role = 'student'
      and student_profile.username = lower(application_row.admission_number)
  ) then
    raise exception using errcode = '23514', message = 'The student account is not linked to this admission number.';
  end if;
  if not exists (
    select 1 from public.profiles as guardian_profile
    where guardian_profile.id = target_guardian_profile_id
      and guardian_profile.role = 'parent'
  ) then
    raise exception using errcode = '23514', message = 'A separate Parent / Guardian account is required.';
  end if;
  if target_student_profile_id = target_guardian_profile_id then
    raise exception using errcode = '23514', message = 'Student and guardian identities must be separate accounts.';
  end if;

  guardian_relationship_value := coalesce(nullif(btrim(application_row.guardian_relationship),''),'Guardian');
  insert into public.guardians (
    profile_id, full_name, email, phone, alternate_phone,
    physical_address, national_id_number, account_provisioning_status
  )
  values (
    target_guardian_profile_id,
    application_row.guardian_name,
    application_row.guardian_email,
    application_row.guardian_phone,
    nullif(application_row.application_details->>'guardian_alternate_phone',''),
    nullif(application_row.application_details->>'guardian_address',''),
    nullif(application_row.application_details->>'guardian_national_id',''),
    'created'
  )
  on conflict (profile_id) do update
  set full_name = coalesce(public.guardians.full_name, excluded.full_name),
      email = coalesce(public.guardians.email, excluded.email),
      phone = coalesce(public.guardians.phone, excluded.phone),
      alternate_phone = coalesce(excluded.alternate_phone, public.guardians.alternate_phone),
      physical_address = coalesce(excluded.physical_address, public.guardians.physical_address),
      national_id_number = coalesce(excluded.national_id_number, public.guardians.national_id_number),
      account_provisioning_status = 'created';

  insert into public.student_guardians (student_id, guardian_profile_id, relationship)
  values (student_row.id, target_guardian_profile_id, guardian_relationship_value)
  on conflict (student_id, guardian_profile_id) do update
  set relationship = excluded.relationship;

  update public.students as registered_student
  set profile_id = target_student_profile_id,
      status = 'active',
      admission_status = 'admitted',
      account_provisioning_status = 'created',
      updated_at = now()
  where registered_student.id = student_row.id;
  update public.profiles as student_profile
  set is_active = true,
      account_status = 'active',
      account_status_changed_at = now(),
      password_change_required = false,
      password_change_required_at = null,
      updated_at = now()
  where student_profile.id = target_student_profile_id;
  update public.profiles as guardian_profile
  set is_active = true,
      account_status = 'active',
      account_status_changed_at = now(),
      password_change_required_at = case
        when guardian_profile.password_change_required then coalesce(guardian_profile.password_change_required_at, now())
        else null
      end,
      updated_at = now()
  where guardian_profile.id = target_guardian_profile_id;

  if class_row.id is not null and year_row.id is not null then
    update public.student_enrollment_history as enrollment
    set pathway_id = null,
        track_id = null,
        status = 'current',
        enrolled_at = coalesce(enrollment.enrolled_at, now()),
        updated_at = now()
    where enrollment.application_id = application_row.id;

    insert into public.fee_accounts (student_id, fee_structure_id, amount_due_kes)
    select student_row.id, fee_structure.id, fee_structure.amount_kes
    from public.fee_structures as fee_structure
    where fee_structure.class_id = class_row.id
      and fee_structure.academic_year_id = year_row.id
    on conflict (student_id, fee_structure_id) do nothing;
  end if;

  update public.admission_applications as application
  set status = 'admitted',
      account_provisioning_status = 'created',
      reviewed_by = actor_id,
      reviewed_at = now(),
      updated_at = now()
  where application.id = application_row.id;

  letter_reference_value := 'ADM-' || replace(application_row.application_number, 'APP-', '');
  insert into public.admission_letter_records (
    application_id, student_id, letter_reference, issued_by
  ) values (
    application_row.id, student_row.id, letter_reference_value, actor_id
  ) on conflict (letter_reference) do nothing;

  if class_row.id is not null then
    insert into public.notifications (profile_id, title, body)
    select finance_profile.id,
      'New student admitted',
      student_row.first_name || ' ' || student_row.last_name || ' joined ' || class_row.name || '.'
    from public.profiles as finance_profile
    where finance_profile.role = 'finance_admin'
      and finance_profile.is_active
      and finance_profile.account_status = 'active';
  end if;
  insert into public.notifications (profile_id, title, body)
  values
    (target_student_profile_id, 'Admission confirmed', 'Your enrollment at LETTEA SENIOR SCHOOL has been confirmed.'),
    (target_guardian_profile_id, 'Learner admission confirmed', student_row.first_name || ' ' || student_row.last_name || ' has been enrolled.')
  on conflict do nothing;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    actor_id,
    'manual_student_registration_completed',
    'admission_applications',
    application_row.id,
    jsonb_build_object(
      'student_id', student_row.id,
      'student_profile_id', target_student_profile_id,
      'guardian_profile_id', target_guardian_profile_id,
      'admission_number', application_row.admission_number,
      'class_id', class_row.id,
      'academic_year_id', year_row.id,
      'placement_status', case when class_row.id is null then 'unallocated' else 'current' end
    )
  );
  return application_row.admission_number;
end;
$$;
revoke all on function public.complete_manual_student_registration(uuid,uuid,uuid)
  from public, anon;
grant execute on function public.complete_manual_student_registration(uuid,uuid,uuid)
  to authenticated;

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
  actor_role text := public.current_app_role();
  student_row public.students%rowtype;
  class_row public.classes%rowtype;
  year_row public.academic_years%rowtype;
  registration_id uuid;
begin
  if actor_role is null
    or actor_role not in ('admissions_admin','academics_admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized Admissions or academic staff may update student placement.';
  end if;
  if target_boarding_status is null or target_boarding_status not in ('day_scholar','boarder') then
    raise exception using errcode = '22023', message = 'Select day scholar or boarder status.';
  end if;
  select * into student_row
  from public.students as registered_student
  where registered_student.id = target_student_id
  for update;
  select * into class_row
  from public.classes as school_class
  where school_class.id = target_class_id and school_class.is_active;
  if student_row.id is null or class_row.id is null or class_row.grade_level is null then
    raise exception using errcode = '23514', message = 'Choose a student and configured class.';
  end if;
  select application.id into registration_id
  from public.admission_applications as application
  where application.student_id = target_student_id
  order by application.created_at desc
  limit 1;
  if registration_id is null then
    raise exception using errcode = '23514', message = 'Student has no enrollment history link; reconcile the record before moving placement.';
  end if;
  select * into year_row
  from public.academic_years as academic_year
  where academic_year.id = class_row.academic_year_id;
  if year_row.id is null then
    raise exception using errcode = '23514', message = 'The selected class has no configured academic year.';
  end if;

  update public.student_enrollment_history as enrollment
  set status = 'completed', updated_at = now()
  where enrollment.student_id = target_student_id and enrollment.status = 'current';
  insert into public.student_enrollment_history (
    application_id, student_id, academic_year_id, class_id, status, enrolled_at, recorded_by
  ) values (
    registration_id, target_student_id, year_row.id, class_row.id, 'current', now(), (select auth.uid())
  );
  update public.students as registered_student
  set class_id = class_row.id,
      boarding_status = target_boarding_status,
      updated_at = now()
  where registered_student.id = target_student_id;
  update public.admission_applications as application
  set assigned_class_id = class_row.id,
      requested_class = class_row.grade_level,
      academic_year = year_row.name,
      application_details = application.application_details
        || jsonb_build_object('placement_status', 'current', 'requested_academic_year_id', year_row.id, 'requested_grade_level', class_row.grade_level),
      updated_at = now()
  where application.id = registration_id;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()), 'student_placement_updated', 'students', target_student_id,
    jsonb_build_object('class_id', class_row.id, 'academic_year_id', year_row.id, 'boarding_status', target_boarding_status)
  );
end;
$$;
revoke all on function public.update_manual_student_placement(uuid,uuid,text)
  from public, anon;
grant execute on function public.update_manual_student_placement(uuid,uuid,text)
  to authenticated;

commit;
