begin;

drop policy if exists curriculum_learning_areas_hod_manage on public.curriculum_learning_areas;
create policy curriculum_learning_areas_hod_manage
on public.curriculum_learning_areas
for all to authenticated
using (
  public.current_app_role() in ('academics_admin', 'principal_admin', 'system_super_admin', 'admin')
  or (
    public.current_app_role() = 'hod'
    and exists (
      select 1
      from public.departments as department
      where department.id = curriculum_learning_areas.department_id
        and department.hod_profile_id = (select auth.uid())
    )
  )
)
with check (
  public.current_app_role() in ('academics_admin', 'principal_admin', 'system_super_admin', 'admin')
  or (
    public.current_app_role() = 'hod'
    and exists (
      select 1
      from public.departments as department
      where department.id = curriculum_learning_areas.department_id
        and department.hod_profile_id = (select auth.uid())
    )
  )
);

drop policy if exists curriculum_strands_hod_manage on public.curriculum_strands;
create policy curriculum_strands_hod_manage
on public.curriculum_strands
for all to authenticated
using (
  public.current_app_role() in ('academics_admin', 'principal_admin', 'system_super_admin', 'admin')
  or (
    public.current_app_role() = 'hod'
    and exists (
      select 1
      from public.curriculum_learning_areas as learning_area
      join public.departments as department
        on department.id = learning_area.department_id
      where learning_area.id = curriculum_strands.learning_area_id
        and department.hod_profile_id = (select auth.uid())
    )
  )
)
with check (
  public.current_app_role() in ('academics_admin', 'principal_admin', 'system_super_admin', 'admin')
  or (
    public.current_app_role() = 'hod'
    and exists (
      select 1
      from public.curriculum_learning_areas as learning_area
      join public.departments as department
        on department.id = learning_area.department_id
      where learning_area.id = curriculum_strands.learning_area_id
        and department.hod_profile_id = (select auth.uid())
    )
  )
);

drop policy if exists curriculum_sub_strands_hod_manage on public.curriculum_sub_strands;
create policy curriculum_sub_strands_hod_manage
on public.curriculum_sub_strands
for all to authenticated
using (
  public.current_app_role() in ('academics_admin', 'principal_admin', 'system_super_admin', 'admin')
  or (
    public.current_app_role() = 'hod'
    and exists (
      select 1
      from public.curriculum_strands as strand
      join public.curriculum_learning_areas as learning_area
        on learning_area.id = strand.learning_area_id
      join public.departments as department
        on department.id = learning_area.department_id
      where strand.id = curriculum_sub_strands.strand_id
        and department.hod_profile_id = (select auth.uid())
    )
  )
)
with check (
  public.current_app_role() in ('academics_admin', 'principal_admin', 'system_super_admin', 'admin')
  or (
    public.current_app_role() = 'hod'
    and exists (
      select 1
      from public.curriculum_strands as strand
      join public.curriculum_learning_areas as learning_area
        on learning_area.id = strand.learning_area_id
      join public.departments as department
        on department.id = learning_area.department_id
      where strand.id = curriculum_sub_strands.strand_id
        and department.hod_profile_id = (select auth.uid())
    )
  )
);

drop policy if exists curriculum_learning_outcomes_hod_manage on public.curriculum_learning_outcomes;
create policy curriculum_learning_outcomes_hod_manage
on public.curriculum_learning_outcomes
for all to authenticated
using (
  public.current_app_role() in ('academics_admin', 'principal_admin', 'system_super_admin', 'admin')
  or (
    public.current_app_role() = 'hod'
    and exists (
      select 1
      from public.curriculum_sub_strands as sub_strand
      join public.curriculum_strands as strand
        on strand.id = sub_strand.strand_id
      join public.curriculum_learning_areas as learning_area
        on learning_area.id = strand.learning_area_id
      join public.departments as department
        on department.id = learning_area.department_id
      where sub_strand.id = curriculum_learning_outcomes.sub_strand_id
        and department.hod_profile_id = (select auth.uid())
    )
  )
)
with check (
  public.current_app_role() in ('academics_admin', 'principal_admin', 'system_super_admin', 'admin')
  or (
    public.current_app_role() = 'hod'
    and exists (
      select 1
      from public.curriculum_sub_strands as sub_strand
      join public.curriculum_strands as strand
        on strand.id = sub_strand.strand_id
      join public.curriculum_learning_areas as learning_area
        on learning_area.id = strand.learning_area_id
      join public.departments as department
        on department.id = learning_area.department_id
      where sub_strand.id = curriculum_learning_outcomes.sub_strand_id
        and department.hod_profile_id = (select auth.uid())
    )
  )
);

drop policy if exists lesson_plans_teacher_manage on public.lesson_plans;
drop policy if exists lesson_plans_teacher_read on public.lesson_plans;
create policy lesson_plans_teacher_read
on public.lesson_plans
for select to authenticated
using (
  teacher_profile_id = (select auth.uid())
  and public.current_app_role() = 'teacher'
  and public.can_teach_subject(class_id, subject_id)
);

drop policy if exists lesson_plans_teacher_create on public.lesson_plans;
create policy lesson_plans_teacher_create
on public.lesson_plans
for insert to authenticated
with check (
  teacher_profile_id = (select auth.uid())
  and public.current_app_role() = 'teacher'
  and public.can_teach_subject(class_id, subject_id)
  and status = 'draft'
  and reviewed_by is null
  and reviewed_at is null
);

drop policy if exists lesson_plans_teacher_update on public.lesson_plans;
create policy lesson_plans_teacher_update
on public.lesson_plans
for update to authenticated
using (
  teacher_profile_id = (select auth.uid())
  and public.current_app_role() = 'teacher'
  and public.can_teach_subject(class_id, subject_id)
  and status in ('draft', 'revision_required')
)
with check (
  teacher_profile_id = (select auth.uid())
  and public.current_app_role() = 'teacher'
  and public.can_teach_subject(class_id, subject_id)
  and status in ('draft', 'revision_required')
  and reviewed_by is null
  and reviewed_at is null
);

revoke insert, update, delete on public.lesson_plans from authenticated;
grant insert (teacher_profile_id, class_id, subject_id, term_id, title, objectives, activities, resources, lesson_date)
  on public.lesson_plans to authenticated;
grant update (term_id, title, objectives, activities, resources, lesson_date)
  on public.lesson_plans to authenticated;

create or replace function public.submit_lesson_plan(target_lesson_plan_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if public.current_app_role() is distinct from 'teacher' then
    raise exception using errcode = '42501', message = 'Only the lesson-plan author may submit this plan.';
  end if;

  update public.lesson_plans as plan
  set status = 'submitted',
      reviewed_by = null,
      reviewed_at = null
  where plan.id = target_lesson_plan_id
    and plan.teacher_profile_id = (select auth.uid())
    and public.can_teach_subject(plan.class_id, plan.subject_id)
    and plan.status in ('draft', 'revision_required');

  if not found then
    raise exception using errcode = 'P0002', message = 'An editable lesson plan was not found.';
  end if;
end;
$$;

create or replace function public.review_lesson_plan(
  target_lesson_plan_id uuid,
  review_status text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  reviewer_role text := public.current_app_role();
begin
  if reviewer_role is null
    or reviewer_role not in ('academics_admin', 'principal_admin', 'system_super_admin', 'admin') then
    raise exception using errcode = '42501', message = 'Only an authorized academic reviewer may review lesson plans.';
  end if;
  if review_status is null or review_status not in ('approved', 'revision_required') then
    raise exception using errcode = '22023', message = 'The review status is invalid.';
  end if;

  update public.lesson_plans as plan
  set status = review_status,
      reviewed_by = (select auth.uid()),
      reviewed_at = pg_catalog.now()
  where plan.id = target_lesson_plan_id
    and plan.status = 'submitted';

  if not found then
    raise exception using errcode = 'P0002', message = 'A submitted lesson plan was not found.';
  end if;
end;
$$;

revoke all on function public.submit_lesson_plan(uuid) from public, anon;
revoke all on function public.review_lesson_plan(uuid, text) from public, anon;
grant execute on function public.submit_lesson_plan(uuid) to authenticated;
grant execute on function public.review_lesson_plan(uuid, text) to authenticated;

drop policy if exists assignment_submissions_student_manage on public.assignment_submissions;
drop policy if exists assignment_submissions_student_read on public.assignment_submissions;
create policy assignment_submissions_student_read
on public.assignment_submissions
for select to authenticated
using (
  student_profile_id = (select auth.uid())
  and public.current_app_role() = 'student'
);

drop policy if exists assignment_submissions_student_insert on public.assignment_submissions;
create policy assignment_submissions_student_insert
on public.assignment_submissions
for insert to authenticated
with check (
  student_profile_id = (select auth.uid())
  and public.current_app_role() = 'student'
  and status = 'submitted'
  and feedback is null
  and graded_by is null
  and storage_path is null
  and exists (
    select 1
    from public.assignment_records as assignment
    join public.students as student
      on student.class_id = assignment.class_id
    where assignment.id = assignment_submissions.assignment_id
      and student.profile_id = (select auth.uid())
      and assignment.published_at is not null
  )
);

alter table public.assignment_submissions
  alter column submitted_at set default pg_catalog.now();
revoke insert, update, delete on public.assignment_submissions from authenticated;
grant insert (assignment_id, student_profile_id, submission_text, status)
  on public.assignment_submissions to authenticated;

create or replace function public.resubmit_assignment_submission(
  target_submission_id uuid,
  new_submission_text text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if public.current_app_role() is distinct from 'student' then
    raise exception using errcode = '42501', message = 'Only the submitting learner may resubmit work.';
  end if;
  if new_submission_text is null
    or pg_catalog.length(pg_catalog.btrim(new_submission_text)) < 1
    or pg_catalog.length(new_submission_text) > 10000 then
    raise exception using errcode = '22023', message = 'Submission text must contain 1 to 10000 characters.';
  end if;

  update public.assignment_submissions as submission
  set submission_text = pg_catalog.btrim(new_submission_text),
      status = 'submitted',
      feedback = null,
      graded_by = null,
      submitted_at = pg_catalog.now()
  where submission.id = target_submission_id
    and submission.student_profile_id = (select auth.uid())
    and submission.status = 'returned';

  if not found then
    raise exception using errcode = 'P0002', message = 'A returned submission was not found.';
  end if;
end;
$$;

create or replace function public.grade_assignment_submission(
  target_submission_id uuid,
  review_status text,
  teacher_feedback text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  assignment_class_id uuid;
  assignment_subject_id uuid;
  reviewer_role text := public.current_app_role();
begin
  if reviewer_role is null
    or reviewer_role not in ('teacher', 'academics_admin', 'principal_admin', 'system_super_admin', 'admin') then
    raise exception using errcode = '42501', message = 'Only an authorized teacher or academic reviewer may grade submissions.';
  end if;
  if review_status is null or review_status not in ('returned', 'accepted') then
    raise exception using errcode = '22023', message = 'The grading status is invalid.';
  end if;
  if pg_catalog.length(teacher_feedback) > 2000 then
    raise exception using errcode = '22023', message = 'Feedback cannot exceed 2000 characters.';
  end if;

  select assignment.class_id, assignment.subject_id
  into assignment_class_id, assignment_subject_id
  from public.assignment_submissions as submission
  join public.assignment_records as assignment
    on assignment.id = submission.assignment_id
  where submission.id = target_submission_id
    and submission.status = 'submitted'
  for update of submission;

  if not found then
    raise exception using errcode = 'P0002', message = 'A submitted assignment was not found.';
  end if;
  if reviewer_role = 'teacher'
    and not public.can_teach_subject(assignment_class_id, assignment_subject_id) then
    raise exception using errcode = '42501', message = 'Teachers may grade only their assigned class and subject.';
  end if;

  update public.assignment_submissions as submission
  set status = review_status,
      feedback = nullif(pg_catalog.btrim(teacher_feedback), ''),
      graded_by = (select auth.uid())
  where submission.id = target_submission_id;
end;
$$;

revoke all on function public.resubmit_assignment_submission(uuid, text) from public, anon;
revoke all on function public.grade_assignment_submission(uuid, text, text) from public, anon;
grant execute on function public.resubmit_assignment_submission(uuid, text) to authenticated;
grant execute on function public.grade_assignment_submission(uuid, text, text) to authenticated;

alter table public.admission_applications
  add column if not exists guardian_name text,
  add column if not exists current_school text,
  add column if not exists tracking_token_hash text,
  add column if not exists consent_acknowledged_at timestamptz;

create index if not exists admission_applications_email_created_idx
  on public.admission_applications (pg_catalog.lower(guardian_email), created_at desc);

drop function if exists public.submit_admission_application(text, text, text, text);
drop function if exists public.submit_admission_application(text, text, text, text, text, text, boolean);
create function public.submit_admission_application(
  applicant_name text,
  guardian_name text,
  requested_class text,
  guardian_email text,
  guardian_phone text,
  current_school text,
  acknowledge_storage boolean
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  application_number text;
  normalized_email text;
  tracking_token text;
  recent_submissions bigint;
begin
  if pg_catalog.length(pg_catalog.btrim(applicant_name)) < 2
    or pg_catalog.length(applicant_name) > 100 then
    raise exception 'A valid applicant name is required.';
  end if;
  if pg_catalog.length(pg_catalog.btrim(guardian_name)) < 2
    or pg_catalog.length(guardian_name) > 100 then
    raise exception 'A valid guardian name is required.';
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
  if current_school is not null and pg_catalog.length(current_school) > 150 then
    raise exception 'Current school cannot exceed 150 characters.';
  end if;
  if acknowledge_storage is distinct from true then
    raise exception using errcode = '22023', message = 'Acknowledge application data storage before submitting.';
  end if;

  normalized_email := pg_catalog.lower(pg_catalog.btrim(guardian_email));
  perform pg_catalog.pg_advisory_xact_lock(734921, pg_catalog.hashtext(normalized_email));
  select pg_catalog.count(*) into recent_submissions
  from public.admission_applications as application
  where pg_catalog.lower(application.guardian_email) = normalized_email
    and application.created_at >= pg_catalog.now() - interval '24 hours';
  if recent_submissions >= 3 then
    raise exception using errcode = 'P0001', message = 'Too many applications were submitted for this email recently.';
  end if;

  application_number :=
    'APP-' || pg_catalog.to_char(pg_catalog.now(), 'YYYY') ||
    '-' || pg_catalog.upper(pg_catalog.substr(
      pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''),
      1,
      8
    ));
  tracking_token := pg_catalog.replace(
    pg_catalog.gen_random_uuid()::text || pg_catalog.gen_random_uuid()::text,
    '-',
    ''
  );

  insert into public.admission_applications (
    application_number,
    applicant_name,
    guardian_name,
    requested_class,
    guardian_email,
    guardian_phone,
    current_school,
    status,
    applicant_profile_id,
    tracking_token_hash,
    consent_acknowledged_at
  )
  values (
    application_number,
    pg_catalog.btrim(applicant_name),
    pg_catalog.btrim(guardian_name),
    pg_catalog.btrim(requested_class),
    normalized_email,
    pg_catalog.btrim(guardian_phone),
    nullif(pg_catalog.btrim(current_school), ''),
    'received',
    (select auth.uid()),
    pg_catalog.md5(tracking_token),
    pg_catalog.now()
  );

  return pg_catalog.jsonb_build_object(
    'application_number', application_number,
    'tracking_token', tracking_token
  );
end;
$$;

create or replace function public.lookup_admission_application(tracking_token text)
returns table(application_number text, status text, submitted_at timestamptz)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if tracking_token is null or pg_catalog.length(tracking_token) <> 64 then
    return;
  end if;

  return query
  select application.application_number, application.status, application.created_at
  from public.admission_applications as application
  where application.tracking_token_hash = pg_catalog.md5(tracking_token);
end;
$$;

revoke all on function public.submit_admission_application(text, text, text, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.submit_admission_application(text, text, text, text, text, text, boolean)
  to anon, authenticated;
revoke all on function public.lookup_admission_application(text)
  from public, anon, authenticated;
grant execute on function public.lookup_admission_application(text)
  to anon, authenticated;

create or replace function public.record_fee_payment(
  target_fee_account_id uuid,
  payment_amount numeric,
  payment_method text,
  payment_reference text default null
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  account_due numeric(12, 2);
  account_paid numeric(12, 2);
  new_payment_id uuid := pg_catalog.gen_random_uuid();
  new_receipt_number text :=
    'RCPT-' || pg_catalog.to_char(pg_catalog.now(), 'YYYYMMDD') ||
    '-' || pg_catalog.upper(pg_catalog.substr(
      pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''),
      1,
      8
    ));
begin
  if public.current_app_role() is null
    or public.current_app_role() not in ('finance_admin', 'principal_admin', 'system_super_admin', 'admin') then
    raise exception 'Only authorized finance staff may record fee payments.';
  end if;
  if payment_amount is null or payment_amount <= 0 then
    raise exception 'Payment amount must be greater than zero.';
  end if;
  if payment_amount > 9999999999.99
    or payment_amount <> pg_catalog.round(payment_amount, 2) then
    raise exception 'Payment amount must fit the fee account and use no more than two decimal places.';
  end if;
  if pg_catalog.length(payment_reference) > 100 then
    raise exception 'Payment reference is too long.';
  end if;
  if payment_method is null
    or payment_method not in ('cash', 'bank_transfer', 'cheque', 'other') then
    raise exception 'Payment method is invalid.';
  end if;

  select account.amount_due_kes into account_due
  from public.fee_accounts as account
  where account.id = target_fee_account_id
  for update;
  if not found then
    raise exception 'Fee account was not found.';
  end if;

  select coalesce(pg_catalog.sum(payment.amount_kes), 0) into account_paid
  from public.fee_payments as payment
  where payment.fee_account_id = target_fee_account_id;
  if payment_amount > account_due - account_paid then
    raise exception 'Payment exceeds the outstanding fee balance.';
  end if;

  insert into public.fee_payments (
    id, fee_account_id, receipt_number, amount_kes, method, reference, recorded_by
  )
  values (
    new_payment_id,
    target_fee_account_id,
    new_receipt_number,
    payment_amount,
    payment_method,
    nullif(pg_catalog.btrim(payment_reference), ''),
    (select auth.uid())
  );

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'fee_payment_recorded',
    'fee_payments',
    new_payment_id,
    pg_catalog.jsonb_build_object(
      'fee_account_id', target_fee_account_id,
      'amount_kes', payment_amount,
      'receipt_number', new_receipt_number
    )
  );
  return new_receipt_number;
end;
$$;

revoke all on function public.record_fee_payment(uuid, numeric, text, text) from public, anon;
grant execute on function public.record_fee_payment(uuid, numeric, text, text) to authenticated;

commit;
