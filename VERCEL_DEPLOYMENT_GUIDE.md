# LETTEA SENIOR SCHOOL: Vercel Deployment Guide

## Readiness decision

The application currently passes its local TypeScript check, ESLint check, academic/name tests, and Next.js production build. The build discovers the public pages, dynamic portals, and API routes without forcing them all into static rendering.

This is **not yet ready for real student-data production use**. The repository's README documents incomplete live portal modules, unverified role/RLS flows, and migrations whose status must be checked by an authorized database operator. Large uploads also need a transport change before Vercel can support the current advertised file sizes. Do not use production student records until those gates are resolved.

## What is configured

- Next.js 16.5.1 App Router, React 19, TypeScript strict mode, and the existing npm lockfile.
- Supabase browser and server clients use the public URL/key; service-role operations are isolated in a `server-only` module.
- Portal middleware validates the Supabase user, active profile, and role. Protected server pages/actions also use `requireSchoolRole`.
- Live uploaded materials use Supabase Storage; confidential admissions documents use a private bucket and short-lived signed URLs.
- `.env.local`, `.env.*`, build output, and dependencies are ignored by the project `.gitignore`; `.env.example` is retained.
- Next.js response headers now include `nosniff`, frame denial, a restrictive referrer policy, permissions restrictions, and HSTS. No CSP is set: the production Supabase and asset origins need to be enumerated and tested before enforcing one.
- `vercel.json` is not needed for this Next.js project. Keep the existing standalone output and asset-copy script for the Docker workflow; do not set a custom Vercel Output Directory.

## Confirmed blockers and security follow-up

1. **Uploads:** Server Actions accept up to 26 MB, while individual code paths allow files up to 25 MB and admissions can accept up to 30 MB total. Vercel Functions have a 4.5 MB request-body limit by default; its documented 20 MiB option is a limited beta with plan/configuration requirements and still does not cover 25 MB or 30 MB submissions. Upload bytes directly from the browser to Supabase Storage using an authenticated, narrowly scoped upload authorization flow, then persist metadata server-side. Do not lower file limits silently. Until then, large uploads can fail with HTTP 413 on Vercel.
2. **Migration syntax:** `20261212000000_secure_school_admin_provisioning.sql` now has a corrected `target_email is null or btrim(target_email) = ''` condition. It has not been applied or tested against a database in this review. A historical migration edit must be reconciled with existing migration history and checksums before it is used against a deployed project.
3. **Live functionality:** The repository README identifies several admin/student/guardian workflows as partial, read-only, or not yet database-backed. Verify the exact modules needed by the school and finish their live data services before launch; never treat the browser-only demos as school records.
4. **Database state:** Local migrations exist beyond the production state described in the README. This workspace did not query the production project. Compare the remote migration history and inspect relevant RLS/storage policies with an authorized operator. Do not apply, reset, or repair production migrations from deployment automation.
5. **Authorization:** Middleware and server-side role checks exist, and database tests cover selected policy cases, but no authenticated end-to-end role tests were run here. Test Super Admin, teacher assignment scope, student self-ownership, published/unpublished marks, and private documents with dedicated test identities.
6. **CSP and abuse controls:** A Content Security Policy has not been enabled because an incorrect policy can break Supabase auth/storage and Next.js scripts. Test a report-only policy against the deployed origins before enforcement. Review rate limits on public and sensitive endpoints and test them at the edge; do not rely on UI restrictions.
7. **Capacity:** No 500-student production-like load test was run. Review query pagination and dashboard query counts using a test database before launch.

## Environment variables

Set these in Vercel Project Settings > Environment Variables. Add production secrets only to Production. Use a separate non-production Supabase project for Preview/Development; do not expose real school data through preview deployments.

| Variable | Scope | Requirement |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Required; URL of the existing Supabase project. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Required preferred key. Use the legacy anon key instead only if the project has not issued a publishable key. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Optional legacy alternative to the publishable key; do not set both unless intentionally managing precedence. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only secret | Required for privileged account provisioning and selected protected document operations. Never use a `NEXT_PUBLIC_` name. |
| `SYSTEM_ADMIN_SETUP_SECRET` | Server-only secret | Temporary and only required if the first System Super Admin still needs to be created. Remove it after setup is complete. |
| `ASSESSMENT_REPORT_SIGNING_SECRET` | Server-only secret | Recommended independent random secret for assessment-report verification. The current code falls back to the service-role key if this is absent. |

No other `process.env` application settings or third-party service credentials were found in the app source/scripts during this review. `VERCEL_SUPPORT_LARGE_REQUEST_BODY` is a Vercel platform setting, not an app secret; the documented beta limit does not support the current largest uploads.

Never copy real credentials into this guide or Git. The checked-in `.env.example` contains variable names and descriptions only. `.env.local` exists locally and is ignored; its contents were not inspected.

## GitHub preparation

- Confirm the GitHub repository is private before pushing or connecting it to Vercel.
- The Next.js app is in `lettea-senior-school/`; commit that directory's `package-lock.json` and source. Set Vercel Root Directory to `lettea-senior-school`.
- Do not commit `.env.local`, `.env.production*`, Supabase access tokens, service-role keys, generated reports, `.next`, or `node_modules`.
- From the app directory, a clean dependency install is `npm ci`. The root `package.json` is only for the Supabase CLI; it is not the Next.js project root.
- Review staged files and repository visibility before any push. A push to a connected Vercel production branch may start a deployment; do not enable that until the production gates below are approved.

## Vercel project settings

1. Import the **private** GitHub repository into Vercel; set Root Directory to `lettea-senior-school` and Framework Preset to Next.js.
2. Use Node.js `22.x` (Next.js 16 requires Node.js 20.9 or newer). Use the lockfile-based install command `npm ci` and build command `npm run build`.
3. Leave the Output Directory unset so Vercel's Next.js integration handles `.next`. Do not add `vercel.json` just to repeat framework defaults.
4. Add the environment variables above to the intended Vercel environments. Protect Preview deployments and use test identities/data only.
5. Connect a school domain only after an operator approves the deployment. Vercel supplies HTTPS for assigned domains; verify the final HTTPS domain and redirects before using it for authentication.
6. Initially deploy to Preview and run the checklist below. Promote to Production only after the data, security, and upload blockers are resolved. No deployment or production database migration is performed by this guide.

## Supabase production checklist

- Keep the existing Supabase project, Auth users, profiles, and school data. Do not create a replacement project.
- In Authentication > URL Configuration, set the production Site URL to the final HTTPS school origin. Add the exact HTTPS password-recovery redirect used by the app, equivalent to `/login?recovery=1`; retain the local recovery URL only where appropriate.
- Verify the Auth email/password and recovery settings, allowed redirect URLs, and that the production domain matches the configured URL exactly.
- Inspect migration history before considering any SQL. Review migration SQL and RLS/storage tests first; have an authorized operator provide a preview and approve any production change. Never run fixture tests against production.
- Verify private buckets and policies for admissions documents, assignments/submissions, and learning materials. Confirm signed URLs expire and are not emitted to logs.
- Provision and test accounts through the existing approved workflows. Do not manually assign roles through user-editable metadata or disable RLS.

## Pre-production verification

From `lettea-senior-school/` run:

```powershell
npm ci
npm run typecheck
npm run lint
npm run test:analysis
npm run build
```

`npm run test:db` requires the Supabase CLI and a local Supabase/Docker test stack. It was not executed as part of this readiness pass. Live auth, RLS, upload behavior, and production redirects require a dedicated test project and test accounts.

Before launch, verify:

- Login, logout, recovery, expired sessions, and redirects on the final HTTPS domain for each role.
- Server-side authorization for every read/write endpoint and direct attempts to access another student's records.
- Teacher grade/stream/subject assignments and unpublished assessment protection.
- Mark entry, configured grading bands, score maxima, publication state, reports, and result access against known test cases. Current schema does not model absent/exempt/not-sat statuses or weighted CAT/exam components per the repository README.
- Uploads both below and above the Vercel request limit after moving large-file transfer directly to Storage; validate MIME/signatures, object ownership, private access, and cleanup behavior.
- Pagination/query volume and dashboard/report responsiveness with approximately 500 synthetic test students.
- Response headers and a report-only CSP on Vercel Preview before any CSP enforcement.

## Deployment sequence

1. Resolve the blockers above in a test environment and obtain school approval for the final data/privacy review.
2. Verify the GitHub repository is private, inspect the exact commit and staged changes, then connect the private repository to Vercel using the settings above.
3. Configure production variables in Vercel without putting secrets in Git, build logs, or browser-visible settings.
4. Confirm Supabase Auth URLs, RLS, storage policies, and migration status with an authorized operator. Do not apply a migration as part of a Vercel build.
5. Deploy a protected Preview, run role and module acceptance tests with non-production accounts, and inspect logs for sensitive data.
6. Obtain explicit approval for Production, deploy, then repeat login, authorization, uploads, published-results, and recovery checks on the production domain.

## Checks run during this review

- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run test:analysis`: passed, 9 tests.
- `npm run build`: passed; Next.js reported the public/static and dynamic routes.
- Database tests and authenticated integration tests: not run; required local services/test credentials were not available.