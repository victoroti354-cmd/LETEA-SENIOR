begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(10);

select extensions.ok(
  exists (
    select 1 from storage.buckets
    where id = 'academic-learning-centre' and public = false
  ),
  'academic learning bucket is private'
);
select extensions.ok(
  exists (
    select 1 from storage.buckets
    where id = 'academic-assignment-files' and public = false
  ),
  'academic assignment bucket is private'
);
select extensions.ok(
  exists (
    select 1 from storage.buckets
    where id = 'school-admission-documents' and public = false
  ),
  'admission document bucket is private'
);
select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'academic_learning_authorized_download'
      and cmd = 'SELECT'
  ),
  'learning materials have a storage read policy'
);
select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'academic_assignment_file_read'
      and cmd = 'SELECT'
  ),
  'assignment files have a storage read policy'
);
select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'academic_assignment_file_delete_own'
      and cmd = 'DELETE'
  ),
  'assignment files have an existing delete policy'
);
select extensions.ok(
  not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'academic_assignment_file_delete_own'
      and coalesce(qual, '') ilike '%attachment_path%'
  ),
  'assignment delete policy is not yet confirmed to validate database attachment lifecycle'
);
select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'admission_documents_authorized_download'
      and cmd = 'SELECT'
  ),
  'admission documents have an authorized storage read policy'
);
select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'public_resource_file_public_read'
      and cmd = 'SELECT'
  ),
  'public learning resources have a public read policy'
);
select extensions.ok(
  not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'public_resource_file_public_read'
      and coalesce(qual, '') not ilike '%published%'
  ),
  'public resource policy is source-linked to publication metadata'
);

select * from extensions.finish();
rollback;
