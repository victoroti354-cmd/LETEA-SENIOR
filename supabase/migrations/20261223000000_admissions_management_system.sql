begin;

alter table public.admission_applications
  add column if not exists application_details jsonb not null default '{}'::jsonb,
  add column if not exists student_id uuid references public.students(id) on delete set null,
  add column if not exists assigned_class_id uuid references public.classes(id) on delete set null,
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

alter table public.admission_applications
  drop constraint if exists admission_applications_status_check;
update public.admission_applications
set status = case status
  when 'accepted' then 'approved'
  when 'declined' then 'rejected'
  else status
end;
alter table public.admission_applications
  add constraint admission_applications_status_check
  check (status in (
    'received','submitted','under_review','shortlisted','approved',
    'rejected','waitlisted','withdrawn','admitted'
  ));

create unique index if not exists admission_applications_student_id_uidx
  on public.admission_applications (student_id)
  where student_id is not null;
create index if not exists admission_applications_status_created_idx
  on public.admission_applications (status, created_at desc);
create index if not exists admission_applications_grade_year_idx
  on public.admission_applications ((application_details->>'requested_grade'), academic_year);

create table if not exists public.admission_document_requirements (
  id uuid primary key default gen_random_uuid(),
  grade_level text not null check (grade_level in ('Grade 10','Grade 11','Grade 12')),
  document_type text not null check (document_type in (
    'birth_certificate','previous_school_report','transfer_certificate',
    'photograph','identification','other'
  )),
  label text not null check (length(btrim(label)) between 2 and 100),
  is_required boolean not null default true,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (grade_level, document_type)
);

create table if not exists public.admission_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.admission_applications(id) on delete cascade,
  document_type text not null,
  storage_path text not null unique,
  original_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 12582912),
  status text not null default 'received' check (status in ('received','verified','missing','rejected')),
  review_note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists admission_documents_application_idx
  on public.admission_documents (application_id, created_at);

create table if not exists public.admission_decisions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.admission_applications(id) on delete cascade,
  decision text not null check (decision in ('under_review','shortlisted','approved','rejected','waitlisted','withdrawn','admitted')),
  decision_note text,
  decided_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists admission_decisions_application_idx
  on public.admission_decisions (application_id, created_at desc);

create table if not exists public.admission_status_history (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.admission_applications(id) on delete cascade,
  previous_status text,
  new_status text not null,
  actor_profile_id uuid references public.profiles(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists admission_status_history_application_idx
  on public.admission_status_history (application_id, created_at desc);

create table if not exists public.student_enrollment_history (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references public.admission_applications(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete restrict,
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  class_id uuid not null references public.classes(id) on delete restrict,
  pathway_id uuid references public.academic_pathways(id) on delete set null,
  track_id uuid references public.academic_tracks(id) on delete set null,
  enrolled_at timestamptz,
  status text not null default 'pending' check (status in ('pending','current','completed','cancelled')),
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists student_enrollment_history_student_idx
  on public.student_enrollment_history (student_id, created_at desc);

create table if not exists public.student_subject_selections (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  selected_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (student_id, subject_id, academic_year_id)
);

create table if not exists public.admission_letter_records (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.admission_applications(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete restrict,
  letter_reference text not null unique,
  issued_by uuid references public.profiles(id) on delete set null,
  issued_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists admission_letter_records_student_idx
  on public.admission_letter_records (student_id, issued_at desc);

create table if not exists public.admission_settings (
  id smallint primary key default 1 check (id = 1),
  admission_number_prefix text not null default 'LSS'
    check (admission_number_prefix ~ '^[A-Z0-9-]{2,12}$'),
  admission_number_padding smallint not null default 4
    check (admission_number_padding between 3 and 8),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.admission_settings (id) values (1) on conflict (id) do nothing;

alter table public.admission_document_requirements enable row level security;
alter table public.admission_documents enable row level security;
alter table public.admission_decisions enable row level security;
alter table public.admission_status_history enable row level security;
alter table public.student_enrollment_history enable row level security;
alter table public.student_subject_selections enable row level security;
alter table public.admission_letter_records enable row level security;
alter table public.admission_settings enable row level security;

grant select on public.admission_document_requirements, public.admission_documents,
  public.admission_decisions, public.admission_status_history,
  public.student_enrollment_history, public.student_subject_selections,
  public.admission_letter_records, public.admission_settings to authenticated;
grant select, insert, update, delete on public.admission_documents,
  public.admission_document_requirements, public.admission_decisions,
  public.admission_status_history, public.student_enrollment_history,
  public.student_subject_selections, public.admission_letter_records,
  public.admission_settings to service_role;

drop policy if exists admission_applications_admin_manage on public.admission_applications;
drop policy if exists admission_applications_applicant_view on public.admission_applications;
drop policy if exists admission_applications_admissions_manage on public.admission_applications;
create policy admission_applications_authorized_read
on public.admission_applications for select to authenticated
using (
  public.current_app_role() in ('admissions_admin','principal_admin','system_super_admin')
  or applicant_profile_id = (select auth.uid())
);

drop policy if exists admissions_class_placement_read on public.classes;
create policy admissions_class_placement_read
on public.classes for select to authenticated
using (public.current_app_role() in ('admissions_admin','principal_admin'));
drop policy if exists admissions_students_read on public.students;
create policy admissions_students_read
on public.students for select to authenticated
using (public.current_app_role() in ('admissions_admin','principal_admin','system_super_admin'));
drop policy if exists admissions_guardians_read on public.guardians;
create policy admissions_guardians_read
on public.guardians for select to authenticated
using (public.current_app_role() in ('admissions_admin','principal_admin','system_super_admin'));
drop policy if exists admissions_student_guardians_read on public.student_guardians;
create policy admissions_student_guardians_read
on public.student_guardians for select to authenticated
using (public.current_app_role() in ('admissions_admin','principal_admin','system_super_admin'));

create policy admission_document_requirements_read
on public.admission_document_requirements for select to authenticated
using (public.current_app_role() in ('admissions_admin','principal_admin','system_super_admin'));
create policy admission_documents_staff_read
on public.admission_documents for select to authenticated
using (public.current_app_role() in ('admissions_admin','principal_admin','system_super_admin'));
create policy admission_decisions_staff_read
on public.admission_decisions for select to authenticated
using (public.current_app_role() in ('admissions_admin','principal_admin','system_super_admin'));
create policy admission_status_history_staff_read
on public.admission_status_history for select to authenticated
using (public.current_app_role() in ('admissions_admin','principal_admin','system_super_admin'));
create policy student_enrollment_history_authorized_read
on public.student_enrollment_history for select to authenticated
using (
  public.current_app_role() in ('admissions_admin','principal_admin','system_super_admin')
  or (
    public.current_app_role() in ('student','parent')
    and public.can_access_student(student_id)
  )
);
create policy student_subject_selections_authorized_read
on public.student_subject_selections for select to authenticated
using (
  public.current_app_role() in ('admissions_admin','principal_admin','system_super_admin','academics_admin')
  or (
    public.current_app_role() in ('student','parent')
    and public.can_access_student(student_id)
  )
);
create policy admission_letters_authorized_read
on public.admission_letter_records for select to authenticated
using (
  public.current_app_role() in ('admissions_admin','principal_admin','system_super_admin')
  or (
    public.current_app_role() in ('student','parent')
    and public.can_access_student(student_id)
  )
);
create policy admission_settings_staff_read
on public.admission_settings for select to authenticated
using (public.current_app_role() in ('admissions_admin','principal_admin','system_super_admin'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'school-admission-documents',
  'school-admission-documents',
  false,
  12582912,
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists admission_documents_authorized_download on storage.objects;
create policy admission_documents_authorized_download
on storage.objects for select to authenticated
using (
  bucket_id = 'school-admission-documents'
  and public.current_app_role() in ('admissions_admin','principal_admin','system_super_admin')
  and exists (
    select 1 from public.admission_documents as document
    where document.storage_path = storage.objects.name
  )
);

create or replace function public.record_admission_status_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.admission_status_history (
      application_id, previous_status, new_status, actor_profile_id, note
    ) values (
      new.id, null, new.status, (select auth.uid()), 'Application received'
    );
    return new;
  end if;

  if new.status is distinct from old.status then
    if old.applicant_profile_id is not null
      and old.applicant_profile_id = (select auth.uid())
      and new.status in ('shortlisted','approved','admitted') then
      raise exception using errcode = '42501', message = 'Applicants cannot make admission decisions on their own applications.';
    end if;

    insert into public.admission_status_history (
      application_id, previous_status, new_status, actor_profile_id, note
    ) values (
      new.id, old.status, new.status, (select auth.uid()), nullif(new.review_note, '')
    );

    insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
    values (
      (select auth.uid()),
      'admission_status_changed',
      'admission_applications',
      new.id,
      jsonb_build_object('previous_status', old.status, 'new_status', new.status)
    );
  end if;
  return new;
end;
$$;

revoke all on function public.record_admission_status_change()
  from public, anon, authenticated, service_role;
drop trigger if exists admission_applications_status_history on public.admission_applications;
create trigger admission_applications_status_history
after insert or update of status on public.admission_applications
for each row execute function public.record_admission_status_change();

create or replace function public.get_public_admission_options()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select jsonb_build_object(
    'years', coalesce((
      select jsonb_agg(jsonb_build_object('id', year.id, 'name', year.name) order by year.starts_on)
      from public.academic_years as year
      where year.ends_on >= current_date
    ), '[]'::jsonb),
    'pathways', coalesce((
      select jsonb_agg(jsonb_build_object('id', pathway.id, 'name', pathway.name) order by pathway.name)
      from public.academic_pathways as pathway
      where pathway.is_active
    ), '[]'::jsonb),
    'tracks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', track.id, 'name', track.name, 'grade_level', track.grade_level, 'pathway_id', track.pathway_id
      ) order by track.grade_level, track.name)
      from public.academic_tracks as track
      where track.is_active
    ), '[]'::jsonb),
    'subjects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', subject.id,
        'name', subject.name,
        'grade_level', assignment.grade_level,
        'pathway_id', assignment.pathway_id,
        'track_id', assignment.track_id
      ) order by assignment.grade_level, subject.name)
      from public.curriculum_subject_assignments as assignment
      join public.subjects as subject on subject.id = assignment.subject_id
    ), '[]'::jsonb),
    'requirements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'grade_level', requirement.grade_level,
        'document_type', requirement.document_type,
        'label', requirement.label,
        'is_required', requirement.is_required
      ) order by requirement.grade_level, requirement.label)
      from public.admission_document_requirements as requirement
      where requirement.is_active
    ), '[]'::jsonb)
  )
$$;
revoke all on function public.get_public_admission_options() from public;
grant execute on function public.get_public_admission_options() to anon, authenticated;

create or replace function public.submit_full_admission_application(
  application_data jsonb,
  document_data jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  application_number text;
  tracking_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  application_id uuid;
  normalized_email text;
  submitted_count bigint;
  document jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'Applications must be submitted through the protected admissions endpoint.';
  end if;
  if jsonb_typeof(application_data) <> 'object' or jsonb_typeof(document_data) <> 'array' then
    raise exception using errcode = '22023', message = 'Application details or documents are invalid.';
  end if;
  if length(btrim(coalesce(application_data->>'applicant_name',''))) not between 2 and 100
    or (application_data->>'date_of_birth')::date is null
    or (application_data->>'date_of_birth')::date > current_date
    or application_data->>'gender' not in ('female','male','prefer_not_to_say')
    or application_data->>'requested_grade' not in ('Grade 10','Grade 11','Grade 12')
    or length(btrim(coalesce(application_data->>'guardian_name',''))) not between 2 and 100
    or length(btrim(coalesce(application_data->>'guardian_relationship',''))) not between 2 and 50
    or length(btrim(coalesce(application_data->>'guardian_email',''))) not between 5 and 254
    or (application_data->>'guardian_email') !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or length(btrim(coalesce(application_data->>'guardian_phone',''))) not between 6 and 30
    or length(btrim(coalesce(application_data->>'academic_year',''))) not between 4 and 30
    or application_data->>'declaration_acknowledged' is distinct from 'true' then
    raise exception using errcode = '22023', message = 'Complete all required learner, guardian, grade, year, and declaration fields.';
  end if;
  if jsonb_array_length(document_data) > 6 then
    raise exception using errcode = '22023', message = 'You can attach no more than six application documents.';
  end if;
  if not exists (
    select 1
    from public.academic_years as year
    where year.name = btrim(application_data->>'academic_year')
      and year.ends_on >= current_date
  ) then
    raise exception using errcode = '22023', message = 'Choose a configured academic year that is still open for applications.';
  end if;
  if nullif(application_data->'details'->>'pathway_preference','') is not null
    and not exists (
      select 1 from public.academic_pathways as pathway
      where pathway.id = (application_data->'details'->>'pathway_preference')::uuid
        and pathway.is_active
    ) then
    raise exception using errcode = '22023', message = 'The selected pathway is not currently configured.';
  end if;
  if nullif(application_data->'details'->>'track_preference','') is not null
    and not exists (
      select 1 from public.academic_tracks as track
      where track.id = (application_data->'details'->>'track_preference')::uuid
        and track.grade_level = application_data->>'requested_grade'
        and track.pathway_id = nullif(application_data->'details'->>'pathway_preference','')::uuid
        and track.is_active
    ) then
    raise exception using errcode = '22023', message = 'The selected track is not configured for this grade and pathway.';
  end if;
  if application_data->'details' ? 'subject_preferences'
    and jsonb_typeof(application_data->'details'->'subject_preferences') <> 'array' then
    raise exception using errcode = '22023', message = 'Subject preferences must be a list.';
  end if;
  if jsonb_array_length(coalesce(application_data->'details'->'subject_preferences','[]'::jsonb)) > 12
    or exists (
      select 1
      from jsonb_array_elements_text(coalesce(application_data->'details'->'subject_preferences','[]'::jsonb)) as requested(subject_id)
      where not exists (
        select 1
        from public.curriculum_subject_assignments as assignment
        where assignment.subject_id = requested.subject_id::uuid
          and assignment.grade_level = application_data->>'requested_grade'
          and (assignment.pathway_id is null or assignment.pathway_id = nullif(application_data->'details'->>'pathway_preference','')::uuid)
          and (assignment.track_id is null or assignment.track_id = nullif(application_data->'details'->>'track_preference','')::uuid)
      )
    ) then
    raise exception using errcode = '22023', message = 'One or more subject preferences are not configured for the selected grade, pathway, or track.';
  end if;
  normalized_email := lower(btrim(application_data->>'guardian_email'));
  perform pg_advisory_xact_lock(734921, hashtext(normalized_email));
  select count(*) into submitted_count
  from public.admission_applications as application
  where lower(application.guardian_email) = normalized_email
    and application.created_at >= now() - interval '24 hours';
  if submitted_count >= 3 then
    raise exception using errcode = 'P0001', message = 'Too many applications were submitted for this guardian email recently.';
  end if;

  application_number := 'APP-' || to_char(now(), 'YYYY') || '-' ||
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.admission_applications (
    application_number, applicant_name, requested_class, guardian_name,
    guardian_relationship, guardian_email, guardian_phone, current_school,
    date_of_birth, gender, academic_year, status, application_details,
    tracking_token_hash, consent_acknowledged_at
  ) values (
    application_number,
    btrim(application_data->>'applicant_name'),
    btrim(application_data->>'requested_grade'),
    btrim(application_data->>'guardian_name'),
    btrim(application_data->>'guardian_relationship'),
    normalized_email,
    btrim(application_data->>'guardian_phone'),
    nullif(btrim(application_data->>'previous_school_name'),''),
    (application_data->>'date_of_birth')::date,
    application_data->>'gender',
    btrim(application_data->>'academic_year'),
    'submitted',
    coalesce(application_data->'details','{}'::jsonb),
    md5(tracking_token),
    now()
  ) returning id into application_id;

  for document in select value from jsonb_array_elements(document_data)
  loop
    if document->>'document_type' not in (
      'birth_certificate','previous_school_report','transfer_certificate',
      'photograph','identification','other'
    )
      or document->>'storage_path' !~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,140}$'
      or document->>'mime_type' not in (
        'application/pdf','image/jpeg','image/png','application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      )
      or coalesce((document->>'size_bytes')::bigint,0) not between 1 and 12582912 then
      raise exception using errcode = '22023', message = 'An application document is invalid.';
    end if;
    insert into public.admission_documents (
      application_id, document_type, storage_path, original_name,
      mime_type, size_bytes, status
    ) values (
      application_id,
      document->>'document_type',
      document->>'storage_path',
      left(document->>'original_name',160),
      document->>'mime_type',
      (document->>'size_bytes')::bigint,
      'received'
    );
  end loop;

  insert into public.notifications (profile_id, title, body)
  select profile.id, 'New admission application', application_number || ' is ready for review.'
  from public.profiles as profile
  where profile.role = 'admissions_admin'
    and profile.is_active
    and profile.account_status = 'active';

  return jsonb_build_object(
    'id', application_id,
    'application_number', application_number,
    'tracking_token', tracking_token
  );
end;
$$;
revoke all on function public.submit_full_admission_application(jsonb,jsonb)
  from public, anon, authenticated;
grant execute on function public.submit_full_admission_application(jsonb,jsonb)
  to service_role;

create or replace function public.transition_admission_application(
  target_application_id uuid,
  target_status text,
  decision_note text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
  application_row public.admission_applications%rowtype;
  grade_level text;
begin
  if actor_role is distinct from 'admissions_admin' then
    raise exception using errcode = '42501', message = 'Only Admissions Admin may process applications.';
  end if;
  if target_status not in ('under_review','shortlisted','approved','rejected','waitlisted','withdrawn')
    or length(coalesce(decision_note,'')) > 2000
    or (target_status = 'rejected' and length(btrim(coalesce(decision_note,''))) < 3) then
    raise exception using errcode = '22023', message = 'Choose a valid application decision and provide a rejection reason when required.';
  end if;
  select * into application_row
  from public.admission_applications
  where id = target_application_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The application was not found.';
  end if;
  if application_row.applicant_profile_id = (select auth.uid()) then
    raise exception using errcode = '42501', message = 'Applicants cannot review or decide their own application.';
  end if;

  if not (
    (application_row.status in ('received','submitted') and target_status in ('under_review','withdrawn'))
    or (application_row.status = 'under_review' and target_status in ('shortlisted','approved','rejected','waitlisted','withdrawn'))
    or (application_row.status = 'shortlisted' and target_status in ('approved','rejected','waitlisted','withdrawn'))
    or (application_row.status = 'waitlisted' and target_status in ('approved','rejected','withdrawn'))
  ) then
    raise exception using errcode = '23514', message = 'That application status transition is not allowed.';
  end if;

  grade_level := coalesce(
    application_row.application_details->>'requested_grade',
    application_row.requested_class
  );
  if target_status = 'approved' and exists (
    select 1
    from public.admission_document_requirements as requirement
    where requirement.grade_level = grade_level
      and requirement.is_active
      and requirement.is_required
      and not exists (
        select 1
        from public.admission_documents as document
        where document.application_id = application_row.id
          and document.document_type = requirement.document_type
          and document.status = 'verified'
      )
  ) then
    raise exception using errcode = '23514', message = 'Verify all required application documents before approval.';
  end if;

  update public.admission_applications
  set status = target_status,
      review_note = nullif(btrim(coalesce(decision_note,'')),''),
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      updated_at = now()
  where id = application_row.id;
  insert into public.admission_decisions (application_id, decision, decision_note, decided_by)
  values (application_row.id, target_status, nullif(btrim(coalesce(decision_note,'')),''), (select auth.uid()));
end;
$$;
revoke all on function public.transition_admission_application(uuid,text,text)
  from public, anon;
grant execute on function public.transition_admission_application(uuid,text,text)
  to authenticated;

create or replace function public.review_admission_document(
  target_document_id uuid,
  review_status text,
  review_note text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
  application_id uuid;
begin
  if actor_role is distinct from 'admissions_admin' then
    raise exception using errcode = '42501', message = 'Only Admissions Admin may verify application documents.';
  end if;
  if review_status not in ('verified','missing','rejected')
    or length(coalesce(review_note,'')) > 1000 then
    raise exception using errcode = '22023', message = 'Choose a valid document review status and note.';
  end if;
  update public.admission_documents
  set status = review_status,
      review_note = nullif(btrim(coalesce(review_note,'')),''),
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      updated_at = now()
  where id = target_document_id
  returning admission_documents.application_id into application_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'The application document was not found.';
  end if;
  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'admission_document_reviewed',
    'admission_documents',
    target_document_id,
    jsonb_build_object('application_id', application_id, 'status', review_status, 'note', nullif(btrim(coalesce(review_note,'')),''))
  );
end;
$$;
revoke all on function public.review_admission_document(uuid,text,text)
  from public, anon;
grant execute on function public.review_admission_document(uuid,text,text)
  to authenticated;

create or replace function public.prepare_admission_enrollment(
  target_application_id uuid,
  target_class_id uuid
)
returns table(student_id uuid, admission_number text)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  actor_role text := public.current_app_role();
  application_row public.admission_applications%rowtype;
  class_row public.classes%rowtype;
  year_row public.academic_years%rowtype;
  prefix text;
  padding smallint;
  admission_year integer;
  next_number bigint;
  assigned_number text;
  student_uuid uuid;
  first_name text;
  last_name text;
  grade_level text;
begin
  if actor_role is distinct from 'admissions_admin' then
    raise exception using errcode = '42501', message = 'Only Admissions Admin may prepare student enrollment.';
  end if;
  select * into application_row
  from public.admission_applications
  where id = target_application_id
  for update;
  if not found or application_row.status <> 'approved' then
    raise exception using errcode = '23514', message = 'Only an approved application can be enrolled.';
  end if;
  if application_row.applicant_profile_id = (select auth.uid()) then
    raise exception using errcode = '42501', message = 'Applicants cannot enroll themselves.';
  end if;
  if application_row.student_id is not null then
    return query select application_row.student_id, application_row.admission_number;
    return;
  end if;

  select * into class_row
  from public.classes
  where id = target_class_id;
  if not found or class_row.grade_level is null
    or class_row.grade_level <> coalesce(application_row.application_details->>'requested_grade', application_row.requested_class) then
    raise exception using errcode = '23514', message = 'Choose a class belonging to the requested Senior School grade.';
  end if;
  select * into year_row
  from public.academic_years
  where id = class_row.academic_year_id;
  if not found or year_row.name <> application_row.academic_year then
    raise exception using errcode = '23514', message = 'The selected class must belong to the requested academic year.';
  end if;

  grade_level := class_row.grade_level;
  if exists (
    select 1
    from public.admission_document_requirements as requirement
    where requirement.grade_level = grade_level
      and requirement.is_active
      and requirement.is_required
      and not exists (
        select 1 from public.admission_documents as document
        where document.application_id = application_row.id
          and document.document_type = requirement.document_type
          and document.status = 'verified'
      )
  ) then
    raise exception using errcode = '23514', message = 'Verify all required documents before preparing enrollment.';
  end if;

  select admission_number_prefix, admission_number_padding
  into prefix, padding from public.admission_settings where id = 1;
  admission_year := extract(year from year_row.starts_on)::integer;
  perform pg_advisory_xact_lock(734922, admission_year);
  insert into public.school_admission_counters (academic_year, next_number)
  values (admission_year, 1)
  on conflict (academic_year) do nothing;
  select greatest(
    counter.next_number,
    coalesce((
      select max(substring(student.admission_number from '[0-9]+$')::bigint) + 1
      from public.students as student
      where student.admission_number ~ ('^' || prefix || '/' || admission_year::text || '/[0-9]+$')
    ), 1)
  )
  into next_number
  from public.school_admission_counters as counter
  where counter.academic_year = admission_year
  for update;
  update public.school_admission_counters
  set next_number = next_number + 1
  where academic_year = admission_year;
  assigned_number := prefix || '/' || admission_year::text || '/' || lpad(next_number::text, padding, '0');

  first_name := split_part(btrim(application_row.applicant_name), ' ', 1);
  last_name := nullif(btrim(substr(btrim(application_row.applicant_name), length(first_name) + 1)), '');
  if last_name is null then last_name := first_name; end if;
  insert into public.students (
    admission_number, first_name, last_name, class_id, date_of_birth, gender,
    status, admission_status, account_provisioning_status
  ) values (
    assigned_number, first_name, last_name, class_row.id,
    application_row.date_of_birth, application_row.gender,
    'inactive', 'pending', 'pending'
  ) returning id into student_uuid;

  update public.admission_applications
  set student_id = student_uuid,
      assigned_class_id = class_row.id,
      admission_number = assigned_number,
      account_provisioning_status = 'pending',
      updated_at = now()
  where id = application_row.id;
  insert into public.student_enrollment_history (
    application_id, student_id, academic_year_id, class_id, status, recorded_by
  ) values (
    application_row.id, student_uuid, year_row.id, class_row.id, 'pending', (select auth.uid())
  );
  return query select student_uuid, assigned_number;
end;
$$;
revoke all on function public.prepare_admission_enrollment(uuid,uuid)
  from public, anon;
grant execute on function public.prepare_admission_enrollment(uuid,uuid)
  to authenticated;

create or replace function public.complete_admission_enrollment(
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
  actor_role text := public.current_app_role();
  application_row public.admission_applications%rowtype;
  student_row public.students%rowtype;
  class_row public.classes%rowtype;
  year_row public.academic_years%rowtype;
  guardian_relationship text;
  letter_ref text;
  selected_pathway_id uuid;
  selected_track_id uuid;
  preferred_subject_id uuid;
begin
  if actor_role is distinct from 'admissions_admin' then
    raise exception using errcode = '42501', message = 'Only Admissions Admin may complete enrollment.';
  end if;
  select * into application_row
  from public.admission_applications
  where id = target_application_id
  for update;
  if not found or application_row.status <> 'approved' or application_row.student_id is null then
    raise exception using errcode = '23514', message = 'Prepare enrollment for an approved application first.';
  end if;
  if application_row.applicant_profile_id = (select auth.uid()) then
    raise exception using errcode = '42501', message = 'Applicants cannot enroll themselves.';
  end if;
  select * into student_row from public.students
  where id = application_row.student_id for update;
  select * into class_row from public.classes where id = application_row.assigned_class_id;
  select * into year_row from public.academic_years where id = class_row.academic_year_id;
  if student_row.id is null or class_row.id is null or year_row.id is null then
    raise exception using errcode = '23514', message = 'Student class placement or academic year is incomplete.';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = target_student_profile_id
      and role = 'student'
      and username = lower(application_row.admission_number)
  ) then
    raise exception using errcode = '23514', message = 'The student account is not linked to this admission number.';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = target_guardian_profile_id
      and role = 'parent'
  ) then
    raise exception using errcode = '23514', message = 'A separate Parent / Guardian account is required.';
  end if;

  selected_pathway_id := nullif(application_row.application_details->>'pathway_preference','')::uuid;
  selected_track_id := nullif(application_row.application_details->>'track_preference','')::uuid;
  if selected_track_id is not null and not exists (
    select 1 from public.academic_tracks as track
    where track.id = selected_track_id
      and track.pathway_id = selected_pathway_id
      and track.grade_level = class_row.grade_level
      and track.is_active
  ) then
    raise exception using errcode = '23514', message = 'The selected track is not valid for this grade and pathway.';
  end if;

  if jsonb_typeof(application_row.application_details->'subject_preferences') = 'array' then
    for preferred_subject_id in
      select value::uuid
      from jsonb_array_elements_text(application_row.application_details->'subject_preferences')
    loop
      if not exists (
        select 1 from public.curriculum_subject_assignments as assignment
        where assignment.subject_id = preferred_subject_id
          and assignment.grade_level = class_row.grade_level
          and (assignment.pathway_id is null or assignment.pathway_id = selected_pathway_id)
          and (assignment.track_id is null or assignment.track_id = selected_track_id)
      ) then
        raise exception using errcode = '23514', message = 'A selected subject is not configured for this grade, pathway, or track.';
      end if;
      insert into public.student_subject_selections (
        student_id, subject_id, academic_year_id, selected_by
      ) values (
        student_row.id, preferred_subject_id, year_row.id, (select auth.uid())
      ) on conflict (student_id, subject_id, academic_year_id) do nothing;
    end loop;
  end if;

  guardian_relationship := coalesce(nullif(btrim(application_row.guardian_relationship),''),'Guardian');
  insert into public.guardians (profile_id, full_name, email, phone, account_provisioning_status)
  values (
    target_guardian_profile_id,
    application_row.guardian_name,
    application_row.guardian_email,
    application_row.guardian_phone,
    'created'
  )
  on conflict (profile_id) do update
  set full_name = coalesce(public.guardians.full_name, excluded.full_name),
      email = coalesce(public.guardians.email, excluded.email),
      phone = coalesce(public.guardians.phone, excluded.phone),
      account_provisioning_status = 'created';

  insert into public.student_guardians (student_id, guardian_profile_id, relationship)
  values (student_row.id, target_guardian_profile_id, guardian_relationship)
  on conflict (student_id, guardian_profile_id) do update
  set relationship = excluded.relationship;

  update public.students
  set profile_id = target_student_profile_id,
      status = 'active',
      admission_status = 'admitted',
      account_provisioning_status = 'created',
      updated_at = now()
  where id = student_row.id;
  update public.profiles
  set is_active = true,
      account_status = 'active',
      account_status_changed_at = now(),
      password_change_required = false,
      password_change_required_at = null,
      updated_at = now()
  where id = target_student_profile_id;
  update public.profiles
  set is_active = true,
      account_status = 'active',
      account_status_changed_at = now(),
      password_change_required_at = case
        when password_change_required then coalesce(password_change_required_at, now())
        else null
      end,
      updated_at = now()
  where id = target_guardian_profile_id;

  update public.student_enrollment_history
  set pathway_id = selected_pathway_id,
      track_id = selected_track_id,
      status = 'current',
      enrolled_at = now(),
      updated_at = now()
  where application_id = application_row.id;

  insert into public.fee_accounts (student_id, fee_structure_id, amount_due_kes)
  select student_row.id, fee_structure.id, fee_structure.amount_kes
  from public.fee_structures as fee_structure
  where fee_structure.class_id = class_row.id
    and fee_structure.academic_year_id = year_row.id
  on conflict (student_id, fee_structure_id) do nothing;

  update public.admission_applications
  set status = 'admitted',
      account_provisioning_status = 'created',
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      updated_at = now()
  where id = application_row.id;

  letter_ref := 'ADM-' || replace(application_row.application_number, 'APP-', '');
  insert into public.admission_letter_records (
    application_id, student_id, letter_reference, issued_by
  ) values (
    application_row.id, student_row.id, letter_ref, (select auth.uid())
  ) on conflict (letter_reference) do nothing;

  insert into public.notifications (profile_id, title, body)
  select profile.id, 'New student admitted', student_row.first_name || ' ' || student_row.last_name || ' joined ' || class_row.name || '.'
  from public.profiles as profile
  where profile.role = 'finance_admin'
    and profile.is_active
    and profile.account_status = 'active';
  insert into public.notifications (profile_id, title, body)
  values
    (target_student_profile_id, 'Admission confirmed', 'Your enrollment at LETTEA SENIOR SCHOOL has been confirmed.'),
    (target_guardian_profile_id, 'Learner admission confirmed', student_row.first_name || ' ' || student_row.last_name || ' has been enrolled.');

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'admission_enrollment_completed',
    'admission_applications',
    application_row.id,
    jsonb_build_object(
      'student_id', student_row.id,
      'student_profile_id', target_student_profile_id,
      'guardian_profile_id', target_guardian_profile_id,
      'admission_number', application_row.admission_number,
      'class_id', class_row.id,
      'academic_year_id', year_row.id
    )
  );
  return application_row.admission_number;
end;
$$;
revoke all on function public.complete_admission_enrollment(uuid,uuid,uuid)
  from public, anon;
grant execute on function public.complete_admission_enrollment(uuid,uuid,uuid)
  to authenticated;

create or replace function public.set_admission_provisioning_status(
  target_application_id uuid,
  target_status text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if public.current_app_role() is distinct from 'admissions_admin'
    or target_status not in ('pending','failed') then
    raise exception using errcode = '42501', message = 'Only Admissions Admin may mark a pending enrollment for retry.';
  end if;
  update public.admission_applications
  set account_provisioning_status = target_status,
      updated_at = now()
  where id = target_application_id
    and status = 'approved';
  if not found then
    raise exception using errcode = 'P0002', message = 'An approved admission application was not found.';
  end if;
  update public.students
  set account_provisioning_status = target_status,
      updated_at = now()
  where id = (
    select student_id from public.admission_applications where id = target_application_id
  );
end;
$$;

create or replace function public.reject_admission_application(
  target_application_id uuid,
  decision_note text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  perform public.transition_admission_application(
    target_application_id,
    'rejected',
    decision_note
  );
end;
$$;

create or replace function public.update_admission_settings(
  target_prefix text,
  target_padding smallint
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if public.current_app_role() is distinct from 'admissions_admin' then
    raise exception using errcode = '42501', message = 'Only Admissions Admin may change admission-number settings.';
  end if;
  if target_prefix !~ '^[A-Z0-9-]{2,12}$' or target_padding not between 3 and 8 then
    raise exception using errcode = '22023', message = 'Use a 2–12 character uppercase prefix and 3–8 digit padding.';
  end if;
  update public.admission_settings
  set admission_number_prefix = target_prefix,
      admission_number_padding = target_padding,
      updated_by = (select auth.uid()),
      updated_at = now()
  where id = 1;
  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'admission_settings_updated',
    'admission_settings',
    '1',
    jsonb_build_object('prefix', target_prefix, 'padding', target_padding)
  );
end;
$$;
revoke all on function public.update_admission_settings(text,smallint)
  from public, anon;
grant execute on function public.update_admission_settings(text,smallint)
  to authenticated;

create or replace function public.configure_admission_document_requirement(
  target_grade_level text,
  target_document_type text,
  target_label text,
  target_is_required boolean,
  target_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if public.current_app_role() is distinct from 'admissions_admin' then
    raise exception using errcode = '42501', message = 'Only Admissions Admin may configure required documents.';
  end if;
  if target_grade_level not in ('Grade 10','Grade 11','Grade 12')
    or target_document_type not in (
      'birth_certificate','previous_school_report','transfer_certificate',
      'photograph','identification','other'
    )
    or length(btrim(coalesce(target_label,''))) not between 2 and 100 then
    raise exception using errcode = '22023', message = 'Choose a supported grade, document type, and label.';
  end if;
  insert into public.admission_document_requirements (
    grade_level, document_type, label, is_required, is_active, created_by
  ) values (
    target_grade_level, target_document_type, btrim(target_label),
    coalesce(target_is_required,true), coalesce(target_is_active,true), (select auth.uid())
  )
  on conflict (grade_level, document_type) do update
  set label = excluded.label,
      is_required = excluded.is_required,
      is_active = excluded.is_active,
      updated_at = now();
  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'admission_document_requirement_updated',
    'admission_document_requirements',
    null,
    jsonb_build_object(
      'grade_level', target_grade_level,
      'document_type', target_document_type,
      'is_required', target_is_required,
      'is_active', target_is_active
    )
  );
end;
$$;
revoke all on function public.configure_admission_document_requirement(text,text,text,boolean,boolean)
  from public, anon;
grant execute on function public.configure_admission_document_requirement(text,text,text,boolean,boolean)
  to authenticated;

drop function if exists public.approve_admission_for_provisioning(uuid);
revoke all on function public.reject_admission_application(uuid,text)
  from public, anon;
grant execute on function public.reject_admission_application(uuid,text)
  to authenticated;

drop trigger if exists admission_document_requirements_updated_at on public.admission_document_requirements;
create trigger admission_document_requirements_updated_at
before update on public.admission_document_requirements
for each row execute function public.set_updated_at();
drop trigger if exists admission_documents_updated_at on public.admission_documents;
create trigger admission_documents_updated_at
before update on public.admission_documents
for each row execute function public.set_updated_at();
drop trigger if exists admission_settings_updated_at on public.admission_settings;
create trigger admission_settings_updated_at
before update on public.admission_settings
for each row execute function public.set_updated_at();

commit;
