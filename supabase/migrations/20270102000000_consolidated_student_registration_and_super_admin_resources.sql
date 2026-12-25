begin;

alter table public.admission_applications
  alter column guardian_name drop not null,
  alter column guardian_relationship drop not null,
  alter column guardian_email drop not null,
  alter column guardian_phone drop not null;

create or replace function public.prepare_manual_student_registration_without_guardian(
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
  registration_row record;
  placeholder_guardian_name constant text := 'Guardian not supplied';
  placeholder_guardian_relationship constant text := 'Not provided';
  placeholder_guardian_phone constant text := '0000000';
  placeholder_guardian_address constant text := 'Not provided';
  placeholder_guardian_email text := 'manual-' || target_registration_id::text || '@accounts.invalid';
begin
  if actor_role is null
    or actor_role not in ('admissions_admin','academics_admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized school administrators may register students.';
  end if;
  if target_registration_id is null then
    raise exception using errcode = '22023', message = 'A registration token is required.';
  end if;
  if target_academic_year_id is null
    or target_grade_level not in ('Grade 10','Grade 11','Grade 12') then
    raise exception using errcode = '22023', message = 'Choose a configured academic year and Grade 10, 11 or 12.';
  end if;
  select academic_year.*
  into selected_year
  from public.academic_years as academic_year
  where academic_year.id = target_academic_year_id;
  if not found then
    raise exception using errcode = '23514', message = 'The selected academic year is unavailable.';
  end if;
  if target_class_id is not null then
    select school_class.*
    into selected_class
    from public.classes as school_class
    where school_class.id = target_class_id
      and school_class.is_active
      and school_class.academic_year_id = target_academic_year_id
      and school_class.grade_level = target_grade_level;
    if not found then
      raise exception using errcode = '23514', message = 'The selected class is unavailable for the chosen academic year and grade.';
    end if;
  end if;

  update public.admission_applications as application
  set guardian_name = placeholder_guardian_name,
      guardian_relationship = placeholder_guardian_relationship,
      guardian_email = placeholder_guardian_email,
      guardian_phone = placeholder_guardian_phone,
      application_details = application.application_details
        || jsonb_build_object('guardian_address', placeholder_guardian_address),
      updated_at = now()
  where application.application_number = 'MANUAL-' || target_registration_id::text
    and application.application_details->>'manual_registration' = 'true'
    and application.application_details->>'guardian_not_required' = 'true';

  if target_admission_number is null then
    select registration.application_id, registration.student_id, registration.admission_number
    into registration_row
    from public.prepare_manual_student_registration(
      target_registration_id,
      target_class_id,
      target_first_name,
      target_middle_name,
      target_last_name,
      target_gender,
      target_date_of_birth,
      target_nationality,
      target_birth_certificate_number,
      target_previous_school,
      target_boarding_status,
      placeholder_guardian_name,
      placeholder_guardian_relationship,
      placeholder_guardian_phone,
      placeholder_guardian_email,
      null,
      placeholder_guardian_address,
      null
    ) as registration;
  else
    select registration.application_id, registration.student_id, registration.admission_number
    into registration_row
    from public.prepare_manual_student_registration_with_number(
      target_registration_id,
      target_class_id,
      target_first_name,
      target_middle_name,
      target_last_name,
      target_gender,
      target_date_of_birth,
      target_nationality,
      target_birth_certificate_number,
      target_previous_school,
      target_boarding_status,
      placeholder_guardian_name,
      placeholder_guardian_relationship,
      placeholder_guardian_phone,
      placeholder_guardian_email,
      null,
      placeholder_guardian_address,
      null,
      target_admission_number
    ) as registration;
  end if;

  if registration_row.application_id is null or registration_row.student_id is null then
    raise exception using errcode = '23514', message = 'Student registration could not be prepared.';
  end if;

  update public.admission_applications as application
  set guardian_name = null,
      guardian_relationship = null,
      guardian_email = null,
      guardian_phone = null,
      application_details = (
        application.application_details
        - 'guardian_alternate_phone'
        - 'guardian_address'
        - 'guardian_national_id'
      ) || jsonb_build_object(
        'guardian_not_required', true,
        'placement_status', case when target_class_id is null then 'unallocated' else 'pending' end,
        'requested_academic_year_id', target_academic_year_id,
        'requested_grade_level', target_grade_level
      ),
      academic_year = selected_year.name,
      requested_class = target_grade_level,
      updated_at = now()
  where application.id = registration_row.application_id;

  return query
  select registration_row.application_id, registration_row.student_id, registration_row.admission_number;
end;
$$;

revoke all on function public.prepare_manual_student_registration_without_guardian(
  uuid,uuid,uuid,text,text,text,text,text,date,text,text,text,text,text
) from public, anon;
grant execute on function public.prepare_manual_student_registration_without_guardian(
  uuid,uuid,uuid,text,text,text,text,text,date,text,text,text,text,text
) to authenticated;

create or replace function public.complete_manual_student_registration_without_guardian(
  target_application_id uuid,
  target_student_profile_id uuid,
  target_subject_ids uuid[]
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
  selected_subject_ids uuid[] := coalesce(target_subject_ids, '{}'::uuid[]);
  selected_academic_year_id uuid;
  selected_grade_level text;
  requested_year_text text;
  letter_reference_value text;
begin
  if actor_id is null or actor_role is null
    or actor_role not in ('admissions_admin','academics_admin','system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized school administrators may complete student registration.';
  end if;

  select application.*
  into application_row
  from public.admission_applications as application
  where application.id = target_application_id
  for update;
  if not found
    or application_row.application_details->>'manual_registration' is distinct from 'true'
    or application_row.application_details->>'guardian_not_required' is distinct from 'true'
    or application_row.status not in ('approved','admitted')
    or application_row.student_id is null then
    raise exception using errcode = '23514', message = 'The manual student registration is not ready for account provisioning.';
  end if;

  select registered_student.*
  into student_row
  from public.students as registered_student
  where registered_student.id = application_row.student_id
  for update;
  if not found then
    raise exception using errcode = '23514', message = 'The student record could not be verified.';
  end if;

  if application_row.status = 'admitted'
    and application_row.account_provisioning_status = 'created'
    and student_row.profile_id = target_student_profile_id then
    return application_row.admission_number;
  end if;

  if student_row.class_id is not null then
    select school_class.*
    into class_row
    from public.classes as school_class
    where school_class.id = student_row.class_id;
    if not found or application_row.assigned_class_id is distinct from student_row.class_id then
      raise exception using errcode = '23514', message = 'Student class placement is inconsistent; reconcile the record before provisioning.';
    end if;
    select academic_year.*
    into year_row
    from public.academic_years as academic_year
    where academic_year.id = class_row.academic_year_id;
    if not found then
      raise exception using errcode = '23514', message = 'The selected class academic year is no longer available.';
    end if;
    selected_academic_year_id := year_row.id;
    selected_grade_level := class_row.grade_level;
  else
    requested_year_text := nullif(application_row.application_details->>'requested_academic_year_id', '');
    if requested_year_text is not null then
      begin
        selected_academic_year_id := requested_year_text::uuid;
      exception when invalid_text_representation then
        raise exception using errcode = '23514', message = 'The requested academic year is invalid.';
      end;
      select academic_year.*
      into year_row
      from public.academic_years as academic_year
      where academic_year.id = selected_academic_year_id;
      if not found then
        raise exception using errcode = '23514', message = 'The requested academic year is no longer available.';
      end if;
    end if;
    selected_grade_level := nullif(application_row.application_details->>'requested_grade_level', '');
    if application_row.application_details->>'placement_status' is distinct from 'unallocated' then
      raise exception using errcode = '23514', message = 'A class placement is required for this registration.';
    end if;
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

  if cardinality(selected_subject_ids) > 30
    or cardinality(selected_subject_ids) <> (
      select count(distinct requested_subject.subject_id)
      from unnest(selected_subject_ids) as requested_subject(subject_id)
    ) then
    raise exception using errcode = '22023', message = 'The selected subject list is invalid.';
  end if;
  if cardinality(selected_subject_ids) > 0 then
    if selected_academic_year_id is null or selected_grade_level not in ('Grade 10','Grade 11','Grade 12') then
      raise exception using errcode = '23514', message = 'Choose a configured academic year and grade before selecting subjects.';
    end if;
    if exists (
      select requested_subject.subject_id
      from unnest(selected_subject_ids) as requested_subject(subject_id)
      where not exists (
        select 1
        from public.grade_subject_offerings as offering
        where offering.academic_year_id = selected_academic_year_id
          and offering.grade_level = selected_grade_level
          and offering.subject_id = requested_subject.subject_id
          and offering.is_active
      )
    ) then
      raise exception using errcode = '23514', message = 'A selected subject is not offered for this grade and academic year.';
    end if;
  end if;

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

  if class_row.id is not null then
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

  if cardinality(selected_subject_ids) > 0 then
    insert into public.student_subject_selections (
      student_id, subject_id, academic_year_id, selected_by, status, effective_from, change_reason
    )
    select student_row.id, requested_subject.subject_id, selected_academic_year_id,
      actor_id, 'current', current_date, 'Initial student registration'
    from unnest(selected_subject_ids) as requested_subject(subject_id)
    on conflict do nothing;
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
  values (
    target_student_profile_id,
    'Admission confirmed',
    'Your enrollment at LETTEA SENIOR SCHOOL has been confirmed.'
  );

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    actor_id,
    'manual_student_registration_completed',
    'admission_applications',
    application_row.id,
    jsonb_build_object(
      'student_id', student_row.id,
      'student_profile_id', target_student_profile_id,
      'admission_number', application_row.admission_number,
      'class_id', class_row.id,
      'academic_year_id', selected_academic_year_id,
      'grade_level', selected_grade_level,
      'subject_ids', selected_subject_ids,
      'placement_status', case when class_row.id is null then 'unallocated' else 'current' end
    )
  );

  return application_row.admission_number;
end;
$$;

revoke all on function public.complete_manual_student_registration_without_guardian(uuid,uuid,uuid[])
  from public, anon;
grant execute on function public.complete_manual_student_registration_without_guardian(uuid,uuid,uuid[])
  to authenticated;

drop policy if exists learning_materials_super_admin_manage on public.learning_materials;
create policy learning_materials_super_admin_manage
on public.learning_materials for all to authenticated
using (public.current_app_role() = 'system_super_admin')
with check (public.current_app_role() = 'system_super_admin');

drop policy if exists academic_learning_super_admin_upload on storage.objects;
create policy academic_learning_super_admin_upload
on storage.objects for insert to authenticated
with check (
  bucket_id = 'academic-learning-centre'
  and public.current_app_role() = 'system_super_admin'
  and split_part(name, '/', 1) = (select auth.uid())::text
);

drop policy if exists academic_learning_super_admin_delete on storage.objects;
create policy academic_learning_super_admin_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'academic-learning-centre'
  and public.current_app_role() = 'system_super_admin'
  and exists (
    select 1
    from public.learning_materials as material
    where material.storage_path = storage.objects.name
  )
);

commit;
