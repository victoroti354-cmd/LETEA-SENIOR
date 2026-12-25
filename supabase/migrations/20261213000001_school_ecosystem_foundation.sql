begin;

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text not null unique,
  hod_profile_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.staff_employment_records (
  id uuid primary key default gen_random_uuid(),
  staff_profile_id uuid not null references public.profiles(id) on delete cascade,
  department_id uuid references public.departments(id) on delete set null,
  position_title text not null,
  employment_type text not null check (employment_type in ('teaching','non-teaching')),
  contract_status text not null default 'active' check (contract_status in ('draft','active','suspended','terminated','completed')),
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.staff_leave_requests (
  id uuid primary key default gen_random_uuid(),
  staff_profile_id uuid not null references public.profiles(id) on delete cascade,
  leave_type text not null,
  starts_on date not null,
  ends_on date not null,
  reason text,
  status text not null default 'pending' check (status in ('pending','approved','declined','cancelled')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

create table if not exists public.staff_attendance (
  id uuid primary key default gen_random_uuid(),
  staff_profile_id uuid not null references public.profiles(id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('present','absent','late','excused','leave')),
  recorded_by uuid not null references public.profiles(id) on delete restrict,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (staff_profile_id, attendance_date)
);

create table if not exists public.staff_appraisals (
  id uuid primary key default gen_random_uuid(),
  staff_profile_id uuid not null references public.profiles(id) on delete cascade,
  appraisal_period text not null,
  appraiser_profile_id uuid not null references public.profiles(id) on delete restrict,
  overall_rating text,
  summary text,
  goals text,
  status text not null default 'draft' check (status in ('draft','submitted','reviewed','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.curriculum_learning_areas (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  grade_level text not null,
  department_id uuid references public.departments(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.curriculum_strands (
  id uuid primary key default gen_random_uuid(),
  learning_area_id uuid not null references public.curriculum_learning_areas(id) on delete cascade,
  name text not null,
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (learning_area_id, name)
);

create table if not exists public.curriculum_sub_strands (
  id uuid primary key default gen_random_uuid(),
  strand_id uuid not null references public.curriculum_strands(id) on delete cascade,
  name text not null,
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (strand_id, name)
);

create table if not exists public.curriculum_learning_outcomes (
  id uuid primary key default gen_random_uuid(),
  sub_strand_id uuid not null references public.curriculum_sub_strands(id) on delete cascade,
  code text,
  description text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assessment_evidence (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  evidence_type text not null check (evidence_type in ('observation','practical','project','portfolio','oral','written','other')),
  title text not null,
  description text,
  storage_path text,
  recorded_by uuid not null references public.profiles(id) on delete restrict,
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assessment_rubrics (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  subject_id uuid references public.subjects(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete restrict,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rubric_criteria (
  id uuid primary key default gen_random_uuid(),
  rubric_id uuid not null references public.assessment_rubrics(id) on delete cascade,
  name text not null,
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.learner_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  learning_area_id uuid references public.curriculum_learning_areas(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete set null,
  competency_descriptor text,
  progress_text text,
  support_needed text,
  recommendations text,
  term_id uuid references public.terms(id) on delete set null,
  recorded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lesson_plans (
  id uuid primary key default gen_random_uuid(),
  teacher_profile_id uuid not null references public.profiles(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  term_id uuid references public.terms(id) on delete set null,
  title text not null,
  objectives text,
  activities text,
  resources text,
  status text not null default 'draft' check (status in ('draft','submitted','approved','revision_required')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  lesson_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.curriculum_coverage (
  id uuid primary key default gen_random_uuid(),
  lesson_plan_id uuid references public.lesson_plans(id) on delete set null,
  teacher_profile_id uuid not null references public.profiles(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  sub_strand_id uuid references public.curriculum_sub_strands(id) on delete set null,
  learning_outcome_id uuid references public.curriculum_learning_outcomes(id) on delete set null,
  coverage_date date not null,
  coverage_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assignment_records (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  instructions text,
  due_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignment_records(id) on delete cascade,
  student_profile_id uuid not null references public.profiles(id) on delete cascade,
  submission_text text,
  storage_path text,
  submitted_at timestamptz,
  status text not null default 'not_submitted' check (status in ('not_submitted','submitted','returned','accepted')),
  feedback text,
  graded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (assignment_id, student_profile_id)
);

create table if not exists public.approval_requests (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid not null references public.profiles(id) on delete cascade,
  assigned_role text,
  entity text not null,
  entity_id uuid,
  status text not null default 'pending' check (status in ('pending','approved','declined','cancelled')),
  request_note text,
  decision_note text,
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.school_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null,
  storage_path text not null,
  mime_type text not null,
  published_at timestamptz,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.incident_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.students(id) on delete cascade,
  category text not null,
  title text not null,
  description text not null,
  occurred_at timestamptz,
  status text not null default 'open' check (status in ('open','investigating','resolved','closed')),
  recorded_by uuid not null references public.profiles(id) on delete restrict,
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ict_assets (
  id uuid primary key default gen_random_uuid(),
  asset_tag text not null unique,
  category text not null,
  name text not null,
  serial_number text,
  location text,
  assigned_to uuid references public.profiles(id) on delete set null,
  status text not null default 'working' check (status in ('working','maintenance','faulty','retired','lost')),
  purchase_date date,
  warranty_end date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ict_support_tickets (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid not null references public.profiles(id) on delete cascade,
  asset_id uuid references public.ict_assets(id) on delete set null,
  title text not null,
  description text not null,
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','assigned','in_progress','resolved','closed')),
  assigned_to uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ict_maintenance_records (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.ict_assets(id) on delete cascade,
  maintenance_type text not null,
  description text,
  performed_by uuid references public.profiles(id) on delete set null,
  performed_at timestamptz,
  next_due_at timestamptz,
  cost_kes numeric(12,2) check (cost_kes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.departments enable row level security;
alter table public.staff_employment_records enable row level security;
alter table public.staff_leave_requests enable row level security;
alter table public.staff_attendance enable row level security;
alter table public.staff_appraisals enable row level security;
alter table public.curriculum_learning_areas enable row level security;
alter table public.curriculum_strands enable row level security;
alter table public.curriculum_sub_strands enable row level security;
alter table public.curriculum_learning_outcomes enable row level security;
alter table public.assessment_evidence enable row level security;
alter table public.assessment_rubrics enable row level security;
alter table public.rubric_criteria enable row level security;
alter table public.learner_progress enable row level security;
alter table public.lesson_plans enable row level security;
alter table public.curriculum_coverage enable row level security;
alter table public.assignment_records enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.approval_requests enable row level security;
alter table public.school_documents enable row level security;
alter table public.incident_reports enable row level security;
alter table public.ict_assets enable row level security;
alter table public.ict_support_tickets enable row level security;
alter table public.ict_maintenance_records enable row level security;

grant usage on schema public to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'departments',
    'staff_employment_records',
    'staff_leave_requests',
    'staff_attendance',
    'staff_appraisals',
    'curriculum_learning_areas',
    'curriculum_strands',
    'curriculum_sub_strands',
    'curriculum_learning_outcomes',
    'assessment_evidence',
    'assessment_rubrics',
    'rubric_criteria',
    'learner_progress',
    'lesson_plans',
    'curriculum_coverage',
    'assignment_records',
    'assignment_submissions',
    'approval_requests',
    'school_documents',
    'incident_reports',
    'ict_assets',
    'ict_support_tickets',
    'ict_maintenance_records'
  ]
  loop
    execute format(
      'grant select, insert, update, delete on public.%I to authenticated',
      table_name
    );
    execute format(
      'drop trigger if exists set_updated_at on public.%I',
      table_name
    );
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      table_name
    );
  end loop;
end;
$$;

do $$
declare
  table_name text;
  policy_name text;
begin
  foreach table_name in array array[
    'departments',
    'staff_employment_records',
    'staff_leave_requests',
    'staff_attendance',
    'staff_appraisals',
    'curriculum_learning_areas',
    'curriculum_strands',
    'curriculum_sub_strands',
    'curriculum_learning_outcomes',
    'assessment_evidence',
    'assessment_rubrics',
    'rubric_criteria',
    'learner_progress',
    'lesson_plans',
    'curriculum_coverage',
    'assignment_records',
    'assignment_submissions',
    'approval_requests',
    'school_documents',
    'incident_reports',
    'ict_assets',
    'ict_support_tickets',
    'ict_maintenance_records'
  ]
  loop
    policy_name := table_name || '_principal_manage';
    execute format('drop policy if exists %I on public.%I', policy_name, table_name);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin())',
      policy_name,
      table_name
    );
  end loop;
end;
$$;

drop policy if exists staff_leave_requests_own_read on public.staff_leave_requests;
create policy staff_leave_requests_own_read
on public.staff_leave_requests
for select to authenticated
using (
  staff_profile_id = (select auth.uid())
);

drop policy if exists staff_leave_requests_own_create on public.staff_leave_requests;
create policy staff_leave_requests_own_create
on public.staff_leave_requests
for insert to authenticated
with check (
  staff_profile_id = (select auth.uid())
  and status = 'pending'
  and reviewed_by is null
  and reviewed_at is null
);

drop policy if exists staff_leave_requests_own_cancel on public.staff_leave_requests;
create policy staff_leave_requests_own_cancel
on public.staff_leave_requests
for update to authenticated
using (
  staff_profile_id = (select auth.uid())
  and status = 'pending'
)
with check (
  staff_profile_id = (select auth.uid())
  and status = 'cancelled'
);

drop policy if exists staff_attendance_own_read on public.staff_attendance;
create policy staff_attendance_own_read
on public.staff_attendance
for select to authenticated
using (
  staff_profile_id = (select auth.uid())
);

drop policy if exists staff_appraisals_own_read on public.staff_appraisals;
create policy staff_appraisals_own_read
on public.staff_appraisals
for select to authenticated
using (
  staff_profile_id = (select auth.uid())
);

drop policy if exists lesson_plans_teacher_manage on public.lesson_plans;
create policy lesson_plans_teacher_manage
on public.lesson_plans
for all to authenticated
using (
  teacher_profile_id = (select auth.uid())
  and public.current_app_role() = 'teacher'
)
with check (
  teacher_profile_id = (select auth.uid())
  and public.current_app_role() = 'teacher'
);

drop policy if exists curriculum_coverage_teacher_manage on public.curriculum_coverage;
create policy curriculum_coverage_teacher_manage
on public.curriculum_coverage
for all to authenticated
using (
  teacher_profile_id = (select auth.uid())
  and public.current_app_role() = 'teacher'
)
with check (
  teacher_profile_id = (select auth.uid())
  and public.current_app_role() = 'teacher'
);

drop policy if exists assessment_evidence_teacher_manage on public.assessment_evidence;
create policy assessment_evidence_teacher_manage
on public.assessment_evidence
for all to authenticated
using (
  public.is_school_admin()
  or (
    recorded_by = (select auth.uid())
    and public.current_app_role() = 'teacher'
  )
)
with check (
  public.is_school_admin()
  or (
    recorded_by = (select auth.uid())
    and public.current_app_role() = 'teacher'
  )
);

drop policy if exists learner_progress_authorized_read on public.learner_progress;
create policy learner_progress_authorized_read
on public.learner_progress
for select to authenticated
using (
  public.is_school_admin()
  or (
    public.current_app_role() = 'teacher'
    and exists (
      select 1
      from public.students as student
      join public.teaching_assignments as assignment
        on assignment.class_id = student.class_id
      where student.id = learner_progress.student_id
        and assignment.staff_profile_id = (select auth.uid())
    )
  )
  or exists (
    select 1
    from public.students as student
    where student.id = learner_progress.student_id
      and (
        student.profile_id = (select auth.uid())
        or exists (
          select 1
          from public.student_guardians as link
          where link.student_id = student.id
            and link.guardian_profile_id = (select auth.uid())
        )
      )
  )
);

drop policy if exists assignment_records_authorized_read on public.assignment_records;
create policy assignment_records_authorized_read
on public.assignment_records
for select to authenticated
using (
  public.is_school_admin()
  or public.can_teach_class(class_id)
  or exists (
    select 1
    from public.students as student
    where student.class_id = assignment_records.class_id
      and student.profile_id = (select auth.uid())
  )
);

drop policy if exists assignment_records_teacher_manage on public.assignment_records;
create policy assignment_records_teacher_manage
on public.assignment_records
for all to authenticated
using (
  created_by = (select auth.uid())
  and public.can_teach_subject(class_id, subject_id)
)
with check (
  created_by = (select auth.uid())
  and public.can_teach_subject(class_id, subject_id)
);

drop policy if exists assignment_submissions_student_manage on public.assignment_submissions;
create policy assignment_submissions_student_manage
on public.assignment_submissions
for all to authenticated
using (
  student_profile_id = (select auth.uid())
)
with check (
  student_profile_id = (select auth.uid())
);

drop policy if exists assignment_submissions_teacher_read on public.assignment_submissions;
create policy assignment_submissions_teacher_read
on public.assignment_submissions
for select to authenticated
using (
  public.is_school_admin()
  or exists (
    select 1
    from public.assignment_records as assignment
    where assignment.id = assignment_submissions.assignment_id
      and public.can_teach_subject(assignment.class_id, assignment.subject_id)
  )
);

drop policy if exists ict_assets_ict_manage on public.ict_assets;
create policy ict_assets_ict_manage
on public.ict_assets
for all to authenticated
using (
  public.current_app_role() in ('ict_admin', 'system_super_admin', 'principal_admin', 'admin')
)
with check (
  public.current_app_role() in ('ict_admin', 'system_super_admin', 'principal_admin', 'admin')
);

drop policy if exists ict_support_tickets_requester_read on public.ict_support_tickets;
create policy ict_support_tickets_requester_read
on public.ict_support_tickets
for select to authenticated
using (
  requested_by = (select auth.uid())
  or assigned_to = (select auth.uid())
  or public.current_app_role() in ('ict_admin', 'system_super_admin', 'principal_admin', 'admin')
);

drop policy if exists ict_support_tickets_requester_create on public.ict_support_tickets;
create policy ict_support_tickets_requester_create
on public.ict_support_tickets
for insert to authenticated
with check (
  requested_by = (select auth.uid())
  and status = 'open'
  and assigned_to is null
  and resolved_at is null
);

drop policy if exists ict_support_tickets_ict_manage on public.ict_support_tickets;
create policy ict_support_tickets_ict_manage
on public.ict_support_tickets
for update to authenticated
using (
  public.current_app_role() in ('ict_admin', 'system_super_admin', 'principal_admin', 'admin')
)
with check (
  public.current_app_role() in ('ict_admin', 'system_super_admin', 'principal_admin', 'admin')
);

drop policy if exists incident_reports_operational_manage on public.incident_reports;
create policy incident_reports_operational_manage
on public.incident_reports
for all to authenticated
using (
  public.current_app_role() in ('deputy_principal', 'principal_admin', 'admin')
)
with check (
  public.current_app_role() in ('deputy_principal', 'principal_admin', 'admin')
);

commit;
