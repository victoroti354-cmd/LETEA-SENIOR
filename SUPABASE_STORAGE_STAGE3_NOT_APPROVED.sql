-- LETTEA SENIOR SCHOOL — NOT APPROVED — DO NOT EXECUTE
-- Storage deletion hardening draft. Generated only from source-policy review.
-- It must not be applied until direct Storage behavior is reproduced in staging.

-- Draft diagnosis:
-- academic_assignment_file_delete_own currently permits delete when the first
-- object path component equals auth.uid(), because it does not verify the
-- database submission or assignment lifecycle.

-- Proposed staging migration body (subject to direct test and review):
begin;

-- 1. Replace delete policy for assignment objects.
-- The application should use a service-role workflow or a narrowly guarded RPC
-- for legitimate resubmission. This policy is intentionally conservative:
drop policy if exists academic_assignment_file_delete_own on storage.objects;
create policy academic_assignment_file_delete_own on storage.objects
for delete to authenticated using (
  bucket_id = 'academic-assignment-files'
  and (
    public.current_app_role() in ('academics_admin','principal_admin','admin','system_super_admin')
    or (
      public.current_app_role() = 'teacher'
      and exists (
        select 1
        from public.assignment_records as assignment
        where assignment.attachment_path = storage.objects.name
          and assignment.created_by = (select auth.uid())
          and assignment.published_at is null
      )
    )
  )
);

-- 2. Student direct deletion remains denied. Legitimate removal/replacement
-- must occur through an audited workflow after confirming the assignment
-- permits resubmission and after the database record is updated.

-- 3. Re-run direct Storage tests before committing this policy.
-- Tests must cover: another student's object, own submitted object, own draft
-- attachment, assigned teacher, unassigned teacher, and Super Admin.

commit;

-- Rollback:
drop policy if exists academic_assignment_file_delete_own on storage.objects;
create policy academic_assignment_file_delete_own on storage.objects
for delete to authenticated using (
  bucket_id = 'academic-assignment-files'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
