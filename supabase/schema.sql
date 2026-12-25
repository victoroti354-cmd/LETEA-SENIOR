-- LETEA SENIOR SCHOOL initial database schema (PostgreSQL / Supabase)
create extension if not exists pgcrypto;

create type public.app_role as enum ('admin','teacher','student','parent');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text unique not null,
  phone text,
  role public.app_role not null default 'student',
  created_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  admission_number text unique not null,
  profile_id uuid unique references public.profiles(id) on delete set null,
  class_name text not null,
  stream text,
  date_of_birth date,
  status text not null default 'active' check (status in ('active','inactive','graduated','transferred')),
  created_at timestamptz not null default now()
);

create table public.parents (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  relationship text
);

create table public.student_guardians (
  student_id uuid references public.students(id) on delete cascade,
  parent_id uuid references public.parents(id) on delete cascade,
  primary key (student_id,parent_id)
);

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  staff_number text unique,
  department text,
  job_title text
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  name text not null
);

create table public.class_subjects (
  id uuid primary key default gen_random_uuid(),
  class_name text not null,
  stream text,
  subject_id uuid not null references public.subjects(id),
  teacher_id uuid references public.staff(id)
);

create table public.academic_terms (
  id uuid primary key default gen_random_uuid(),
  academic_year int not null,
  term_number int not null check (term_number between 1 and 3),
  start_date date,
  end_date date,
  unique (academic_year,term_number)
);

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  term_id uuid references public.academic_terms(id),
  class_name text not null,
  subject_id uuid references public.subjects(id),
  max_score numeric(7,2) not null check (max_score > 0),
  assessment_date date
);

create table public.marks (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  score numeric(7,2) not null check (score >= 0),
  entered_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (assessment_id,student_id)
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('present','absent','late','excused')),
  recorded_by uuid references public.profiles(id),
  unique (student_id,attendance_date)
);

create table public.fee_accounts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  academic_year int not null,
  term_number int not null,
  amount_due numeric(12,2) not null default 0 check (amount_due >= 0),
  unique(student_id,academic_year,term_number)
);

create table public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  fee_account_id uuid not null references public.fee_accounts(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  method text not null default 'manual',
  external_reference text unique,
  status text not null default 'pending' check (status in ('pending','confirmed','failed','reversed')),
  paid_at timestamptz,
  recorded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.admission_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_name text not null,
  guardian_name text not null,
  guardian_email text not null,
  guardian_phone text not null,
  requested_class text not null,
  message text,
  status text not null default 'received' check (status in ('received','under_review','accepted','declined')),
  created_at timestamptz not null default now()
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  audience text not null default 'all',
  published boolean not null default false,
  published_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text,
  published boolean not null default false
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Enable RLS. Add role-specific policies before exposing any table to clients.
alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.parents enable row level security;
alter table public.student_guardians enable row level security;
alter table public.staff enable row level security;
alter table public.subjects enable row level security;
alter table public.class_subjects enable row level security;
alter table public.academic_terms enable row level security;
alter table public.assessments enable row level security;
alter table public.marks enable row level security;
alter table public.attendance enable row level security;
alter table public.fee_accounts enable row level security;
alter table public.fee_payments enable row level security;
alter table public.admission_applications enable row level security;
alter table public.announcements enable row level security;
alter table public.events enable row level security;
alter table public.audit_logs enable row level security;

-- IMPORTANT: This schema intentionally does not grant broad access policies.
-- Configure and test least-privilege policies for each role before production.
