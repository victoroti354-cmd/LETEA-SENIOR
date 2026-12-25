# LETTEA SENIOR SCHOOL: GitHub Setup Guide

## Repository state

- The existing remote is `https://github.com/victoroti354-cmd/LETEA-SENIOR.git`.
- The app is the `lettea-senior-school/` subdirectory.
- The repository is on branch `copilot/publish-school-project-clean` and is one commit ahead of `main` at the last inspection.
- No remote, branch, commit, or push was changed during this review.

## Before pushing

1. Make the GitHub repository private.
2. Review `git status --short` and inspect the exact diff.
3. Confirm `.env.local`, `.env`, build output, and `node_modules` are not staged.
4. Confirm `.env.example` contains variable names and placeholders only.
5. Do not paste the Supabase service-role key, setup secret, signing secret, or database passwords into issues, commits, README text, or screenshots.
6. Do not rewrite Git history unless an actual credential is confirmed and you explicitly authorize history cleanup.

## Secret scan result

The tracked-file scan found no secret-named credential files or assigned secret values. The only tracked `.env`-style file is `.env.example`, which is intended to remain safe to commit.

If a credential has been committed outside this review, rotate that credential before publishing or pushing again. GitHub push protection and secret scanning can provide an additional check after the repository is private.

## Git ignore

The repository ignores:

- `node_modules/`
- `.next/`
- `.env` and `.env.*`, except `.env.example`
- `out/`, `dist/`, `*.tsbuildjson`, and Supabase temp files

Keep this policy. Add additional secret files only with deliberate review.

## Recommended GitHub settings

- Make the repository private.
- Protect `main` from direct pushes.
- Require pull-request review for production changes.
- Enable secret scanning and push protection where available.
- Restrict repository Actions and environments if CI is enabled.
- Do not store Vercel or Supabase secrets in GitHub Actions YAML or repository variables.

## Vercel connection

1. Import the private GitHub repository only after the school explicitly approves a deployment.
2. Set the Vercel Root Directory to `lettea-senior-school`.
3. Set Framework Preset to Next.js.
4. Leave the custom Output Directory unset.
5. Use `npm ci` and `npm run build` unless Vercel's Next.js defaults are intentionally changed.
6. Configure separate production and preview environment variables.

A push to the Vercel-connected production branch can trigger a deployment. No production deployment should be enabled until the database, RLS, upload, and role verification gates are resolved.

## Safe commit sequence

```powershell
cd "C:\Users\GEORGE PICKENS\Desktop\LETTEA SENIOR SCHOOL\lettea-senior-school"
git status --short
git diff --stat
git diff -- ".env.example" "next.config.ts" "supabase/migrations/20261212000000_secure_school_admin_provisioning.sql"
git add -A
git diff --cached --stat
git diff --cached --name-only
git status --short
```

Review the staged diff before any explicit commit or push. Commands to commit and push should be run only after your authorization.
