# LETTEA SENIOR SCHOOL — Stage 3 Security Hardening Report

## Status

Stage 3 code hardening was implemented locally. MFA remains deferred and was not changed.
No database migration, production database change, Vercel change, deployment, account change, or data deletion was performed.

## Implemented in code

### Trusted ingress rate limiting

- Login and first-Super-Admin setup now use `resolveRateLimitAddress`.
- Vercel deployments use only `x-vercel-forwarded-for`; client-controlled forwarding headers are ignored.
- Missing, malformed, comma-containing, or multiple Vercel address values fail to a shared `unknown` bucket rather than disabling limits.
- Non-Vercel deployments do not trust `x-forwarded-for` or `x-real-ip` unless the resolver is supplied a separately verified ingress contract.
- Automated tests cover valid IPv4/IPv6, spoofed forwarding headers, missing headers, malformed headers, comma-separated values, and non-Vercel environments.

Manual verification required: confirm whether production is directly served by Vercel or behind a separately managed trusted proxy. The proxy must overwrite and not merely append forwarding headers.

### File validation

- Shared validation requires a matching file extension, declared MIME type, and magic-byte or supported file signature.
- It rejects empty and oversized files and sanitizes path components and unsafe filename characters.
- Existing size limits are preserved:
  - Academic learning materials: 25 MB
  - Holiday and academic assignments/submissions: 25 MB
  - Public teacher resources: 20 MB
  - Website images: 10 MB
  - Admission documents: 12 MB each and 30 MB overall
- Academic material, public resource, website, assignment, and submission workflows call the validator.

The Office ZIP check remains a practical signature check, not a complete document parser or malware scan.

### Admissions workflow

- The missing `/api/admissions/applications` POST route was restored without a database migration.
- The browser now validates documents and obtains server-authorized signed-upload intents from `/api/admissions/uploads`.
- Files are uploaded directly to the existing private `school-admission-documents` bucket.
- `/api/admissions/applications` verifies HMAC-bound intents, downloads each private object, rechecks size/signatures, then calls the existing `submit_full_admission_application` RPC.
- Failed submissions perform best-effort cleanup of unreferenced paths.
- `ADMISSIONS_UPLOAD_SIGNING_SECRET` is optional and recommended; the existing service-role key remains a server-only fallback.

### CSP report-only mode

- `Content-Security-Policy-Report-Only` was added in `next.config.ts`.
- Existing security headers remain unchanged.
- The policy is intentionally report-only and may use `unsafe-inline` and `unsafe-eval` only as compatibility allowances during observation.
- Enforcement must wait for browser report review and a compatibility pass.

### Safe API errors

- Admissions report and private/public download routes now return generic responses and log only operation and error codes.
- Server-side diagnostics do not print database messages or token values to ordinary users.

## Storage authorization status

No Supabase Storage policy or migration was applied.

Source review found that the later academic learning policy replaces the earlier policy and currently authorizes object reads according to `learning_materials` metadata. The assignment-file read policy is broader and includes published/unpublished attachment records; direct delete behavior could not be reproduced because Docker/Supabase local services are unavailable.

The following remain unverified:

- Whether a student can delete a submission object while the database row remains.
- Whether direct `storage.objects` access matches the application route behavior.
- Whether unpublished learning materials are hidden at object level for every role.
- Whether assignment attachments require publication or remain draft-visible to authorized teachers.

A migration must not be written as application-ready until these behaviors are reproduced in staging.

## Audit status

Existing database workflows and application actions already include targeted audit records for account changes, admissions, publications, assessment transitions, fee payments, website management, and account provisioning. This pass did not add duplicate audit writes.

Required future verification:

- Confirm no ordinary role can update or delete `audit_logs`.
- Add or verify actor/outcome metadata for all upload delete, mark withdrawal, and permission-change workflows.
- Verify audit timestamp and actor values in staging.

## Remaining unresolved work

- Super Admin MFA is explicitly deferred.
- Malware scanning/quarantine is not implemented. This requires an external or Supabase-compatible scanning integration and quarantine workflow.
- Some 25 MB Server Actions remain. Admissions now uses direct Storage uploads, but academic, assignment, and CMS workflows should be migrated to direct uploads if Vercel request limits require it.
- CSP enforcement is not active.
- Supabase Storage policies are not live-verified.
- Database tests and restoration testing are blocked by unavailable Docker/Supabase services.
- Backup and retention require dashboard confirmation and a restoration test.

## Validation commands

```powershell
npm run typecheck
npm run lint
npm run test:security
npm run test:analysis
npm run build
npm audit --audit-level=low
npm run test:db
```

Do not run `npm run test:db` or apply Supabase SQL against production.

## Final local result

- `npm run typecheck`: passed.
- `npm run lint`: passed with no warnings after cleanup.
- `npm run test:security`: passed, 9 tests.
- `npm run test:analysis`: passed, 9 tests.
- `npm run build`: passed; the admissions applications and uploads routes were discovered.
- `npm audit --audit-level=low`: passed, zero vulnerabilities.
- `npm run test:db`: blocked. Docker/Supabase local PostgreSQL is unavailable at `127.0.0.1:54322`; no remote database was used.
- Production deployment: not performed.
- Production database migrations: not prepared inside the migration chain and not executed.
