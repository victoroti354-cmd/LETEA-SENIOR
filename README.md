# LETEA SENIOR SCHOOL

A Next.js App Router application for the LETEA SENIOR SCHOOL public website and live school-management portals.

This repository uses the existing Supabase project, migration chain, authentication, and school records. It must not be configured against a replacement database or used with real records before migrations, RLS, storage policies, role flows, and the required test accounts have been verified.

## Stack

- Next.js App Router and TypeScript
- Tailwind CSS
- Lucide React
- Recharts (available for future dashboard charts)
- Supabase SSR/auth packages, typed domain contracts and an RLS migration are included; credentials remain optional for local previews

## Run locally

1. Install Node.js 20.9 or later.
2. Open a terminal in this project directory.
3. Run `npm install`.
4. Run `npm run dev` and open http://localhost:3000.
5. Run `npm run lint`, `npm run typecheck` and `npm run build` to validate the project.
6. For this configured project, open the Supabase SQL Editor and run `supabase/migrations/20261210000000_school_management.sql` once before using real Supabase authentication.

The public website can be previewed without Supabase credentials. Protected live portals require the existing Supabase environment and verified role accounts; browser localStorage demo services must not be used as authoritative school records.

To use live authentication and provisioning, create a Supabase project, apply the migrations in order, and copy `.env.example` to `.env.local`. Set the project's public URL and publishable/anon key plus `SUPABASE_SERVICE_ROLE_KEY` and a long random `SYSTEM_ADMIN_SETUP_SECRET`. The service-role key and setup secret are server-only. Never put either in a `NEXT_PUBLIC_*` variable, source control, or browser code.

## Run with Docker

Docker Desktop and Compose are required. Configure `.env.local` as described above, then build and start the production container:

```powershell
docker compose --env-file .env.local up --build -d
```

Open http://localhost:3001. Compose builds the public Supabase URL and publishable key into the Next.js client bundle; `.env.local` is excluded from the build image and supplied only to the running container for server-side settings and secrets. To stop the container, run `docker compose down`.

## Phase 1: public website

The public pages include Home, About, Academics, Admissions, Student Life, Facilities, News & Events, Gallery, Contact and Portal Login.

The contact and admissions forms validate input and save demo submissions to the current browser's local storage only. They do not contact LETEA SENIOR SCHOOL or create official applications. Use fictional information only. No document uploads are enabled.

Gallery images are illustrative stock imagery, not photographs of the school. School history, official vision and mission, contact information, facilities, curriculum, dates and other school-specific facts should be confirmed by school leadership before publication. Obtain appropriate consent before publishing identifiable learner photographs.

## Phase 2: administrator demo portal

Open `/admin` directly, or choose **Administrator** on the portal login preview and select **Open demo portal**. The portal includes overview charts, student and staff records, classes, subjects, academic years and terms, examinations, marks, attendance, fee structures, fee balances and manual payments, admissions decisions, announcements, events, CSV reports, demo role assignments and school settings.

Administrator demo records are saved to this browser's local storage and survive refreshes. Changes, role assignments and manual payments are recorded in a local demo activity log. Student and staff lists can be searched and filtered; attendance can also be filtered by class and date. Deleting a record requires confirmation. Fee receipts and report CSVs are explicitly marked or named as demos.

**Security limitation:** without Supabase credentials, `/admin` is an openly accessible fictional demo. With Supabase configured, `/admin` shows a read-only overview queried from Supabase; its individual management pages are live-only placeholders and do not load demo records. Other portals require a verified account and role, but remain unavailable until their live data services are implemented. Never enter real student, staff, guardian, financial or other personal information into the demo.

## Phase 3: teacher demo portal

Open `/teacher` directly, or choose **Teacher** on the portal login preview and select **Open demo portal**. The teacher workspace includes assigned class rosters, attendance entry, examination marks entry/editing, performance summaries, class reports, a weekly timetable, teacher announcements and events, and PDF learning materials.

The sample teacher is assigned to Form 1 East and Form 2 East, with English and Kiswahili. Student records shown in each class are filtered to those assignments. Attendance and marks updates are saved to the shared local school demo data and appear in the administrator preview. PDF materials are limited to 500 KB and stay in this browser's local storage; don't use real learner or confidential information. Timetable and assignments are illustrative and must be confirmed by school leadership.

**Security limitation:** without Supabase credentials, `/teacher` is an openly accessible fictional demo. With Supabase configured, portal routes require a verified account and role; the demo workspace is blocked until live data services are implemented. Do not use the demo with genuine school records or confidential teaching materials.

## Phase 4: student demo portal

Open `/student` directly, or choose **Student** on the portal login preview and select **Open demo portal**. The portal includes one fictional learner's profile, assessment results and downloadable demo report card, attendance history, matching class timetable, learning materials for that class, student-facing announcements and events, and a fee summary with that learner's demo payment history.

The sample account is fixed to admission number `DEMO-1001`. The student service builds a limited view filtered to that admission number; it does not pass other students' results, attendance or fee records into the student UI.

**Security limitation:** without Supabase credentials, `/student` is an openly accessible fictional demo. With Supabase configured, portal routes require a verified account and role; the demo workspace is blocked until learner-owned data services are implemented and tested.

## Phase 5: parent / guardian demo portal

Open `/parent` or select **Parent / Guardian** on the login preview. The responsive family portal lets the fictional demo guardian switch between two linked sample learners, review each learner's results, attendance and fee ledger, download clearly labelled demo reports/statements, view a class timetable and published events, and open parent-facing announcements and school contact details.

The demo guardian's links are fixed to fictional sample records. They are not tied to an authenticated identity. The portal is read-only and its data comes from the same local mock records as the other demo portals.

## Phase 6: shared school-management foundation

The administrator portal continues to hold shared demo records for student/staff management, classes/subjects, terms, assessments/marks, attendance, fees/payments, admissions, announcements, events, reports and settings. Teacher, student and parent previews filter those records to their demo scope. `src/lib/school-domain.ts` defines typed interfaces and a provider contract for the corresponding school entities so future data adapters have one shared model.

These client-side local-storage services are useful for previews only. They are not transactional, protected storage or an authoritative school record system.

## Phase 7: Supabase authentication and database foundation

The Supabase public URL and publishable key may be configured in `.env.local`. Provisioning also requires the server-only `SUPABASE_SERVICE_ROLE_KEY` and `SYSTEM_ADMIN_SETUP_SECRET`. Never expose either secret. Public REST responses do not verify table definitions, foreign keys, RLS flags or policy behavior; use the SQL tests against the database.

The optional Supabase foundation includes:

- Browser and server-side SSR clients with explicit missing-environment errors.
- Server-side email/role-number login resolution, database-backed attempt limiting, profile-derived roles, account status checks, mandatory first-login password changes, authenticated self-service password changes with current-password verification, password recovery, POST-only sign-out, and server-side portal checks.
- An in-place notification popover shared by the school portals, with per-user unread counts and read actions enforced by notification RLS. Public school notices are managed separately as announcements and appear on the public homepage and News & Events page when published to everyone.
- Middleware role checks for `/admin`, `/teacher`, `/student` and `/parent` whenever Supabase public credentials are configured. With no credentials, the openly labelled demo portals remain available.
- `supabase/migrations/20261210000000_school_management.sql` defining the school entities, private storage bucket, default-student profile bootstrap and row-level policies for student/guardian ownership, teacher class/subject assignments, financial privacy, announcements and files.
- `supabase/migrations/20261217000000_role_number_auth_and_account_state.sql` adds disabled-by-default Auth profiles, usernames, password-change/account-state enforcement, server-only login rate limiting, controlled one-time Super Admin claiming, admission provisioning state, role-number aliases, and least-privilege RLS updates. Apply it only after the earlier migrations that define the referenced tables and functions.
- `/system-admin/setup` is a one-time first-Super-Admin signup. It requires `SYSTEM_ADMIN_SETUP_SECRET` and closes after an administrator exists. Further public Super Admin signups are rejected.
- The System Super Admin account manager creates staff Auth accounts directly with an assigned role, username, initial password, and staff record. The initial password is not stored in school tables and must be changed before portal access. Existing invitation acceptance remains a separate route but is no longer the staff provisioning workflow.
- System Super Admin can grant an active, fully activated Principal temporary or ongoing System Super Admin access and later return that account to Principal access. The database operation is audited, refuses self-demotion, and prevents removing the last active Super Admin.
- `/system-admin/settings` and the Principal Settings sidebar item link to role-authorized portal configuration areas. `/system-admin/announcements` lets a Principal or System Super Admin create drafts, publish or unpublish notices, and delete them; audience `Everyone` publishes on the public website without login.
- Announcement mutations use an authenticated same-origin JSON endpoint, with Supabase operation errors logged server-side and sanitized messages shown in the manager.
- Admissions review creates a unique admission number and idempotently links separate student and guardian Auth identities. Student accounts use a non-routable `.invalid` internal Auth identifier, with the admission number as the temporary password; students must set a private password at first sign-in. If a manual registration's account provisioning fails, Admissions Admin can retry activation from Student Register; the retry uses the same enrollment transaction and creates no separate activation code.
- TypeScript database shapes in `src/lib/supabase/database.types.ts` and a server `requireSchoolRole` helper for protected server pages/actions.
- The authenticated administrator overview reads record counts directly from Supabase using the session-bound server client. Database RLS remains authoritative. Other management pages remain explicitly unavailable in production until their live operations are implemented; they do not fall back to local demo records.
- `supabase/tests/rls.sql`, a pgTAP regression suite covering expected table/RLS presence, foreign-key relationships, role escalation, linked-family ownership, teacher subject scope, financial privacy and atomic payment recording. Run it with `npm run test:db` after installing the Supabase CLI and starting its local Docker stack.

The historical base migration is not idempotent; do not run it a second time. Apply migrations in timestamp order after checking which ones are already deployed. Before deployment, configure both server-only secrets. A trusted operator should generate and deliver the one-time setup secret securely, open `/system-admin/setup` to create the first System Super Admin, then provision school accounts through the portal. New Auth users remain disabled until a trusted provisioning workflow activates their profile. Do not manually assign roles in SQL or Auth metadata.

The local migration `supabase/migrations/20270108000000_admin_delegation_and_public_announcements.sql` adds the audited Principal-to-Super-Admin role action and grants System Super Admin the RLS policy required to manage announcements. It has not been applied to production. The connected production database was unavailable for schema inspection or a remote dry-run preview; review the SQL and verify migration status before applying it. Do not deploy it without authorized approval.

**Important integration boundary:** the new admissions approval/provisioning and Super Admin account workflows require the migration and service-role secret before they can run. Most administrative data modules and student/guardian portals remain partial/read-only; this implementation does not complete every module or acceptance criterion in the broader portal specification. Do not use production student data until migrations, RLS, and end-to-end flows have been verified with test accounts.

In Supabase Authentication URL Configuration, allow the local recovery redirect `http://localhost:3000/login?recovery=1` and the exact HTTPS production equivalent. Password recovery and live sign-in were not exercised because no test account credentials were provided.

## Role expansion and live public submissions

The role-expansion and school-ecosystem migrations are stored locally under `supabase/migrations/20261213000000_expand_school_roles.sql`, `20261213000001_school_ecosystem_foundation.sql`, `20261213000002_live_admissions_and_contact.sql`, and `20261213000003_specialist_role_permissions.sql`.

These migrations have not been applied to the linked production Supabase project. Do not assume the 11-role constraint or admission/enquiry RPCs exist remotely until the migrations are reviewed and applied by an authorised operator.

## Phase 8: validation and launch readiness

TypeScript, ESLint and production build checks are available through the npm scripts. pgTAP requires the Supabase local stack (`supabase start`, with Docker) before `npm run test:db`. In this workspace the local database was unavailable, so the new pgTAP tests and live Super Admin, Principal, student, guardian, suspension, and RLS workflows have not been executed. Run them with newly provisioned test accounts before launch.

M-Pesa is intentionally not implemented. Before production, connect each portal to server-side database services, enforce ownership and role policies at the database and server layers, add automated authorization tests, validate public submissions server-side, review the migration and RLS policies with the school's security/privacy stakeholders, protect children's personal information under Kenya's Data Protection Act, 2019, and confirm all real school content and learner-photo consents.

## Assessment and result workflows

The academic workspace provides administrator-configured examination types and dates, grade/year-specific grading scales, marksheet entry with spreadsheet paste and CSV import/export, role-checked moderation and publication, an audited publication history, published-score reports, printable result slips, and published results for authenticated learners and linked guardians. One active scale can be assigned to multiple exams. Scale bands can be edited after assignment, and the changes are shared by those exams; already-published result records retain their saved grade labels. A new scale can be created for policy changes, and an unassigned draft can be deleted. Grading bands are deliberately not seeded with assumed school thresholds. Result slips and reports use browser printing; they are not digitally signed or generated as server-side PDFs.

The production project has migrations through `20261226000000_assessment_publication_guard.sql`. The assessment schema, grading tables, publication history, relationships, and RLS flags were checked against the linked database. The follow-up migration synchronizes legacy assessment publication state and blocks direct published-mark inserts or status transitions outside the audited workflow. This does not substitute for authenticated end-to-end testing.

Known gaps: marks currently store one score per assessment rather than weighted CAT/exam components; absent, exempt, and not-sat statuses are not modeled; browser draft recovery is not server autosave; and result-slip branding, bulk PDF generation, and configurable remarks/performance comparisons remain incomplete. The local Supabase test stack was unavailable during validation, so `npm run test:db` and the live multi-role RLS suite must be run in a local or dedicated test project before launch. Do not run fixture-based database tests against production.
