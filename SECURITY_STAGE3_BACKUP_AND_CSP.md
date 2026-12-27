# Stage 3 — Backup, Restoration, and CSP Configuration

## Supabase database backups

Confirmed locally: no Supabase Dashboard backup configuration was inspected and no restoration test was performed.

Before production approval:

1. In Supabase Dashboard, confirm the active plan and daily backup availability.
2. Confirm point-in-time recovery availability and retention if offered by the plan.
3. Record the backup region and exact retention period.
4. Restrict dashboard backup/export access to the authorized school technical owner and nominated backup administrator.
5. Create at least one independent, encrypted backup copy outside the primary project region if the subscription permits it.

Recommended target until school operations are profiled:

- Daily automated database backup.
- 30-day daily retention.
- Weekly storage export/inventory or storage backup procedure.
- Monthly restoration exercise in staging.
- Quarterly restoration report and access review.

Do not claim that these targets are active until they are visible in the Supabase Dashboard and tested.

## Storage backups

Private buckets may contain admission documents, submissions, reports, learning materials, and website media.

Before production approval:

1. Inventory bucket names and object counts.
2. Export only to an encrypted backup location using authorized server credentials.
3. Preserve object paths and database metadata relationships.
4. Test restore by recreating objects in staging and matching metadata paths.
5. Restrict backup credentials to server-side secret stores.
6. Exclude temporary and orphaned objects if staging cleanup has proven reliable.

## Restoration procedure

When an authorized restoration is required:

1. Stop application writes or schedule a maintenance window.
2. Export current migration history and configuration.
3. Preserve current audit evidence before restoration.
4. Restore the database in a separate staging project.
5. Restore storage objects in staging private buckets.
6. Verify critical users, RLS, Storage policies, public published resources, and private document access.
7. Run migrations and application builds against staging.
8. Obtain explicit school/technical approval.
9. Apply the restore to production only through the approved Supabase recovery mechanism.
10. Re-run login, teacher/student/guardian role, admission, marks, fees, and download smoke tests.
11. Document restored timestamp, RPO, RTO, responsible operator, and verification results.

Do not perform a production restoration test in this implementation stage.

## CSP report-only compatibility

The application now emits `Content-Security-Policy-Report-Only` for all paths.

Review browser console and reporting data for:

- Next.js scripts and inline runtime scripts.
- Supabase authentication and realtime/WebSocket origins.
- Supabase Storage signed URLs.
- Vercel Live or preview tooling.
- School images, website media, fonts, PDFs, and external map/social integrations.
- QR, Recharts, XLSX, print, and browser-generated blob URLs.

Before enforcement:

1. Deploy only to Preview.
2. Exercise public pages and every role portal.
3. Exercise login, password recovery, file upload/download, PDF/report preview, and print flows.
4. Remove unnecessary `unsafe-inline`/`unsafe-eval` allowances or document a narrow exception.
5. Replace `https://*.supabase.co` wildcard origins with exact project origins when possible.
6. Add a monitoring/report endpoint if browser reporting is retained.
7. Obtain review approval before changing `Report-Only` to `Content-Security-Policy`.

## Vercel proxy verification

The IP resolver trusts `x-vercel-forwarded-for` only when `VERCEL=1`.

A deployment operator must confirm:

- Production is served directly by Vercel or through a proxy that overwrites forwarding headers.
- `x-vercel-forwarded-for` is present and contains one valid address.
- Preview deployments intentionally use the same resolver behavior.
- Reverse-proxy configuration does not append attacker-controlled addresses.
- An alternative proxy contract is implemented before trusting custom forwarding headers.

## Manual configuration pending

- Add `ADMISSIONS_UPLOAD_SIGNING_SECRET` to server-only Preview/Production environments and rotate it if the fallback service-role key is used.
- Confirm MFA remains disabled/deferred.
- Confirm Supabase Auth recovery redirect URLs and session settings.
- Verify Supabase backup/PITR configuration.
- Review CSP reports before enforcement.
