# LETTEA SENIOR SCHOOL: Deployment Readiness Report

**Review date:** 2026-12-25

## Executive status

The application passes local TypeScript, ESLint, academic utility tests, and a Next.js production build. It is **not yet approved for production launch** because database migration state, RLS/storage scope, live role flows, and large uploads need verification in a dedicated test environment.

No production database migrations, production deployments, Git pushes, remote database changes, or credential rotation were performed.

## What was inspected

- Next.js 16.5.1 App Router, React 19, TypeScript, package scripts, standalone build, middleware, route handlers, and static/dynamic rendering
- Public pages and role portals: Super Admin/System Admin, Principal/admin, teacher, student, parent, and specialist administrative routes
- Supabase browser, SSR, route-handler, public, and service-role clients
- Authentication, role checks, password changes, setup, account provisioning, and same-origin request protection
- Supabase migrations, RLS policies, storage buckets, and current schema types
- Server Actions, API routes, admissions documents, assignments, learning materials, website media, and PDF/report flows
- Git status, remotes, tracked environment files, build outputs, and secret-value history indicators
- Existing README and deployment documentation

## Critical deployment blockers

1. **Database test environment is unavailable.** `npm run test:db` failed because PostgreSQL was not running at `127.0.0.1:54322`. Migration and RLS behavior has not been verified locally or remotely.
2. **Fresh-migration SQL defect corrected.** `20261212000000_secure_school_admin_provisioning.sql` contained invalid `is null server btrim(...)` syntax. It now uses `target_email is null or btrim(target_email) = ''`. If this migration was already applied remotely, editing a historical migration must be handled as a migration/checksum issue rather than an automatic retroactive repair.
3. **Vercel file uploads exceed the platform request-body safety boundary.** Server Actions allow 26 MB, and application paths advertise 25 MB or 30 MB operations. Vercel can reject large direct uploads with HTTP 413. Uploads must use authenticated direct-to-Supabase-Storage authorization and server-side metadata persistence.
4. **Live database and role integration is incomplete.** README and source indicate several demo, read-only, or partially implemented modules. Demo localStorage must not be treated as a school record system.
5. **Remote migration status is unknown.** The project has many accumulated migrations and repair migrations. They must be compared with Supabase migration history in a staging copy before production changes.

## Security findings

- Portal middleware and protected layouts call Supabase `getUser`, verify the profile, active status, and role, and redirect unauthorized roles.
- The service-role key is server-only in `src/lib/supabase/admin.ts`; no tracked assignment of it was found.
- The first-super-admin setup endpoint is secret-gated, same-origin protected, rate limited, and closes after one super admin exists.
- Password changes verify the current password and require strong passwords before using privileged Auth APIs.
- Admissions document downloads require an active admissions role and use short-lived signed URLs.
- Public learning-resource downloads check published status before creating short-lived signed URLs.
- Storage RLS is too broad for two workloads:
  - `academic-learning-centre` read policy currently allows every authenticated user to read a matching learning-material object without publication/student scope.
  - `academic-assignment-files` attachment reads allow any authenticated user to read any referenced assignment attachment; submission reads are more narrowly scoped.
- No CSP is enforced. Existing response headers include `nosniff`, frame denial, referrer policy, permissions policy, and HSTS.
- No evidence was found of service-role keys or setup/signing secrets assigned in tracked source or env files.
- Remaining risks require authenticated end-to-end tests: cross-student access, teacher assignment scope, parent links, published marks, unpublished assessments, private documents, role escalation, and storage direct access.

## Database and Supabase issues

- RLS is enabled across many tables, but the standalone `supabase/schema.sql` does not replace the ordered migration chain and grants no standalone application policies.
- The migration chain contains many `SECURITY DEFINER` functions and repair migrations. Each must be tested against a fresh local database and compared against the existing production migration history.
- The requested storage tightening is a database/infrastructure change and is not applied.
- Absent, exempt, and not-sat statuses are not modeled.
- Weighted CAT/exam components are not modeled; the current score model stores assessment scores directly.
- Database integration and RLS tests were not run against the existing project.

## Performance and scalability

- The initial 500-student target is plausible, but no production-like load test was run.
- Dashboard and report queries need query-count, pagination, and response-time checks against synthetic test data.
- Large result sets and PDF/report rendering should be limited by assessment, grade, term, class, and publication filters.
- Mark drafts use browser localStorage and are not server-authoritative autosaves.
- Report printing is browser-based; server-side PDF generation is not currently implemented.

## Minor improvements

- Set `"type": "module"` if Node warnings for `.ts` test imports are unwanted.
- Add test coverage for login, route authorization, assignment scope, and report publication.
- Add a report-only CSP and test it on a Preview deployment before enforcement.
- Add explicit API rate limiting and cache controls for public submissions and login/setup endpoints.
- Replace or supplement browser printing with server-side PDF generation only after a Vercel-compatible implementation is verified.

## Checks performed

- `npm run typecheck`: passed
- `npm run lint`: passed
- `npm run test:analysis`: passed, 9 tests
- `npm run build`: passed; 54 static/dynamic routes collected
- `npm run test:db`: not run successfully; local Supabase/PostgreSQL stack unavailable
- Remote Supabase/live auth tests: not run; no production credentials or test identities were used

## Files changed during this pass

- `supabase/migrations/20261212000000_secure_school_admin_provisioning.sql`: corrected one invalid PL/pgSQL condition.
- `DEPLOYMENT_READINESS_REPORT.md`: added.
- `GITHUB_SETUP_GUIDE.md`: added.
- `VERCEL_DEPLOYMENT_GUIDE.md`: existing guide retained and should be used alongside this report.
- `.env.example`: already contained placeholders only and remains safe.

## Proposed database and infrastructure changes requiring explicit approval

### 1. Correct the historical provisioning migration

The source correction is already in the workspace, but it must not be assumed to repair an already-applied remote migration. SQL preview:

```sql
begin
  if target_email is null or btrim(target_email) = '' then
    raise exception 'A confirmed Auth account email is required.';
  end if;
```

This is a one-line source correction within the existing migration. Apply only after comparing Supabase migration history and checksum behavior.

### 2. Tighten learning-material Storage RLS

The following is a proposed complete policy replacement. It has not been applied and should be tested with teacher, student, parent, and admin identities first.

```sql
drop policy if exists academic_learning_authorized_download on storage.objects;

create policy academic_learning_authorized_download on storage.objects
for select to authenticated using (
  bucket_id = 'academic-learning-centre'
  and exists (
    select 1
    from public.learning_materials as material
    where material.storage_path = name
      and (
        public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin')
        or (
          public.current_app_role() = 'teacher'
          and (
            material.created_by = (select auth.uid())
            or public.can_teach_subject(material.class_id, material.subject_id)
          )
        )
        or (
          material.published_at is not null
          and (material.available_at is null or material.available_at <= now())
          and (material.expires_at is null or material.expires_at > now())
          and exists (
            select 1
            from public.students as learner
            where public.can_access_student(learner.id)
              and (
                (material.visibility_scope = 'class' and learner.class_id = material.class_id)
                or (material.visibility_scope = 'selected' and learner.id = any(material.selected_student_ids))
              )
          )
        )
      )
  )
);
```

### 3. Tighten assignment attachment Storage RLS

The following is a proposed complete policy replacement. It has not been applied and should be tested for class and grade/stream assignments.

```sql
drop policy if exists academic_assignment_file_read on storage.objects;

create policy academic_assignment_file_read on storage.objects
for select to authenticated using (
  bucket_id = 'academic-assignment-files'
  and (
    exists (
      select 1
      from public.assignment_records as assignment
      where assignment.attachment_path = name
        and assignment.published_at is not null
        and (
          public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin')
          or (
            public.current_app_role() = 'teacher'
            and (
              (assignment.class_id is not null and public.can_teach_subject(assignment.class_id, assignment.subject_id))
              or (
                assignment.academic_year_id is not null
                and public.can_teach_grade_subject(assignment.academic_year_id, assignment.grade_level, assignment.subject_id)
              )
            )
          )
          or exists (
            select 1
            from public.students as learner
            where public.can_access_student(learner.id)
              and (
                (assignment.class_id is not null and learner.class_id = assignment.class_id)
                or (
                  assignment.academic_year_id is not null
                  and learner.class_id is not null
                  and exists (
                    select 1
                    from public.classes as learner_class
                    where learner_class.id = learner.class_id
                      and learner_class.academic_year_id = assignment.academic_year_id
                      and learner_class.grade_level = assignment.grade_level
                  )
                )
              )
          )
        )
    )
    or exists (
      select 1
      from public.assignment_submissions as submission
      where submission.storage_path = name
        and (
          submission.student_profile_id = (select auth.uid())
          or public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin')
          or exists (
            select 1
            from public.assignment_records as assignment
            where assignment.id = submission.assignment_id
              and (
                (assignment.class_id is not null and public.can_teach_subject(assignment.class_id, assignment.subject_id))
                or (
                  assignment.academic_year_id is not null
                  and public.can_teach_grade_subject(assignment.academic_year_id, assignment.grade_level, assignment.subject_id)
                )
              )
          )
        )
    )
  )
);
```

### 4. Infrastructure changes requiring approval

- Create or update a dedicated preview Supabase environment with test identities only.
- Configure Auth Site URL and exact HTTPS recovery redirect for the final domain.
- Add Vercel production and preview environment variables.
- Implement direct browser-to-Supabase uploads for files above the Vercel request boundary.
- Configure an index and pagination review only after actual query plans are measured.

## Required environment variables

| Variable | Scope | Requirement |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Required |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Preferred required key |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Optional legacy fallback |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only secret | Required for privileged account/document operations |
| `SYSTEM_ADMIN_SETUP_SECRET` | Server-only secret | Required only for one-time first Super Admin setup |
| `ASSESSMENT_REPORT_SIGNING_SECRET` | Server-only secret | Recommended independent report-signing secret |

No additional application environment variables were found in source or scripts.

## Remaining manual approvals

The following remain separate and require your explicit authorization:

1. Production migration application
2. Storage RLS tightening migration
3. GitHub repository push or remote/branch changes
4. Vercel Production deployment
5. Supabase Auth URL or site URL changes
6. Secret creation, rotation, or sharing with Vercel
