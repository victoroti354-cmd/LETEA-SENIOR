begin;

create table public.website_content_entries (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in (
    'home', 'about', 'academics', 'student-life', 'facilities',
    'admissions', 'news', 'events', 'gallery', 'contact'
  )),
  content_kind text not null default 'page_section'
    check (content_kind in ('page_section', 'hero', 'news', 'event', 'gallery_item', 'document')),
  title text not null check (length(btrim(title)) between 2 and 180),
  slug text not null check (length(btrim(slug)) between 2 and 180),
  summary text,
  body text not null default '',
  category text,
  media_path text,
  media_alt text,
  media_url text,
  document_path text,
  scheduled_at timestamptz,
  published_at timestamptz,
  sort_order integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'published', 'unpublished')),
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(section, slug),
  check (media_url is null or media_url ~ '^https://'),
  check (status <> 'published' or published_at is not null)
);

create index website_content_public_section_idx
  on public.website_content_entries(section, sort_order, published_at desc)
  where status = 'published';

create table public.website_settings (
  id smallint primary key default 1 check (id = 1),
  school_name text not null default 'LETEA SENIOR SCHOOL',
  website_title text not null default 'LETEA SENIOR SCHOOL',
  website_description text not null default '',
  physical_address text not null default '',
  postal_address text not null default 'P.O. BOX 23-30501 KAKUMA',
  telephone text not null default '0711166277',
  alternate_telephone text,
  email text not null default 'leteasecondary@gmail.com',
  alternate_email text,
  office_hours text not null default '',
  map_url text,
  social_links jsonb not null default '{}'::jsonb,
  footer_text text not null default '',
  logo_path text,
  favicon_path text,
  navigation_visibility jsonb not null default
    '{"about":true,"academics":true,"student-life":true,"facilities":true,"admissions":true,"news":true,"gallery":true,"contact":true,"learning-resources":true}'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (map_url is null or map_url ~ '^https://')
);

insert into public.website_settings (id)
values (1)
on conflict (id) do nothing;

create table public.public_learning_resources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 3 and 180),
  description text not null default '',
  resource_type text not null check (resource_type in (
    'notes', 'revision', 'questions', 'exam_preparation', 'assignment', 'guide', 'other'
  )),
  grade_level text not null check (length(btrim(grade_level)) between 2 and 50),
  class_id uuid not null references public.classes(id) on delete restrict,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  subject_name text not null,
  academic_year_id uuid references public.academic_years(id) on delete set null,
  topic text,
  keywords text[] not null default '{}',
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null check (mime_type in (
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain'
  )),
  file_size_bytes bigint not null check (file_size_bytes between 1 and 20971520),
  status text not null default 'draft' check (status in (
    'draft', 'pending_approval', 'approved', 'rejected', 'published', 'unpublished'
  )),
  rejection_reason text,
  submitted_by uuid not null references public.profiles(id) on delete restrict,
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  published_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    status <> 'published'
    or (reviewed_by is not null and published_by is not null and published_at is not null)
  )
);

create index public_learning_resources_public_idx
  on public.public_learning_resources(published_at desc)
  where status = 'published';
create index public_learning_resources_subject_grade_idx
  on public.public_learning_resources(subject_id, grade_level, status);
create index public_learning_resources_submitter_idx
  on public.public_learning_resources(submitted_by, created_at desc);

alter table public.website_content_entries enable row level security;
alter table public.website_settings enable row level security;
alter table public.public_learning_resources enable row level security;

grant select on public.website_content_entries, public.website_settings,
  public.public_learning_resources to anon, authenticated;
grant insert, update, delete on public.website_content_entries,
  public.website_settings, public.public_learning_resources to authenticated;

create policy website_content_public_read
  on public.website_content_entries for select to anon, authenticated
  using (
    status = 'published'
    and published_at <= now()
    and (scheduled_at is null or scheduled_at <= now())
  );
create policy website_content_super_admin_manage
  on public.website_content_entries for all to authenticated
  using (public.current_app_role() = 'system_super_admin')
  with check (public.current_app_role() = 'system_super_admin');

create policy website_settings_public_read
  on public.website_settings for select to anon, authenticated
  using (id = 1);
create policy website_settings_super_admin_manage
  on public.website_settings for all to authenticated
  using (public.current_app_role() = 'system_super_admin')
  with check (public.current_app_role() = 'system_super_admin');

create policy public_learning_resources_public_read
  on public.public_learning_resources for select to anon, authenticated
  using (
    status = 'published'
    and published_at is not null
    and published_at <= now()
  );
create policy public_learning_resources_teacher_read_own
  on public.public_learning_resources for select to authenticated
  using (
    submitted_by = (select auth.uid())
    and public.current_app_role() = 'teacher'
  );
create policy public_learning_resources_teacher_submit
  on public.public_learning_resources for insert to authenticated
  with check (
    submitted_by = (select auth.uid())
    and public.current_app_role() = 'teacher'
    and status in ('draft', 'pending_approval')
    and public.can_teach_subject(class_id, subject_id)
  );
create policy public_learning_resources_teacher_update_own
  on public.public_learning_resources for update to authenticated
  using (
    submitted_by = (select auth.uid())
    and public.current_app_role() = 'teacher'
    and status in ('draft', 'rejected')
  )
  with check (
    submitted_by = (select auth.uid())
    and public.current_app_role() = 'teacher'
    and status in ('draft', 'pending_approval')
    and public.can_teach_subject(class_id, subject_id)
  );
create policy public_learning_resources_teacher_delete_own
  on public.public_learning_resources for delete to authenticated
  using (
    submitted_by = (select auth.uid())
    and public.current_app_role() = 'teacher'
    and status in ('draft', 'rejected')
  );
create policy public_learning_resources_super_admin_manage
  on public.public_learning_resources for all to authenticated
  using (public.current_app_role() = 'system_super_admin')
  with check (public.current_app_role() = 'system_super_admin');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'website-content-media',
  'website-content-media',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'public-learning-resources',
  'public-learning-resources',
  false,
  20971520,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy website_media_admin_read
  on storage.objects for select to authenticated
  using (
    bucket_id = 'website-content-media'
    and public.current_app_role() = 'system_super_admin'
  );
create policy website_media_published_read
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'website-content-media'
    and (
      exists (
        select 1
        from public.website_content_entries as content
        where content.media_path = storage.objects.name
          and content.status = 'published'
          and content.published_at <= now()
          and (content.scheduled_at is null or content.scheduled_at <= now())
      )
      or exists (
        select 1
        from public.website_settings as settings
        where settings.id = 1
          and storage.objects.name in (settings.logo_path, settings.favicon_path)
      )
    )
  );
create policy website_media_admin_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'website-content-media'
    and public.current_app_role() = 'system_super_admin'
  );
create policy website_media_admin_update
  on storage.objects for update to authenticated
  using (bucket_id = 'website-content-media' and public.current_app_role() = 'system_super_admin')
  with check (bucket_id = 'website-content-media' and public.current_app_role() = 'system_super_admin');
create policy website_media_admin_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'website-content-media' and public.current_app_role() = 'system_super_admin');

create policy public_resource_file_public_read
  on storage.objects for select to anon
  using (
    bucket_id = 'public-learning-resources'
    and exists (
      select 1
      from public.public_learning_resources as resource
      where resource.storage_path = storage.objects.name
        and resource.status = 'published'
        and resource.published_at <= now()
    )
  );
create policy public_resource_file_authorized_read
  on storage.objects for select to authenticated
  using (
    bucket_id = 'public-learning-resources'
    and (
      exists (
        select 1
        from public.public_learning_resources as resource
        where resource.storage_path = storage.objects.name
          and resource.status = 'published'
          and resource.published_at <= now()
      )
      or (
        public.current_app_role() = 'teacher'
        and (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text
      )
      or public.current_app_role() = 'system_super_admin'
    )
  );
create policy public_resource_teacher_upload
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'public-learning-resources'
    and public.current_app_role() = 'teacher'
    and (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text
  );
create policy public_resource_teacher_delete_own
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'public-learning-resources'
    and public.current_app_role() = 'teacher'
    and (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text
    and not exists (
      select 1
      from public.public_learning_resources as resource
      where resource.storage_path = storage.objects.name
        and resource.status not in ('draft', 'rejected')
    )
  );
create policy public_resource_admin_manage
  on storage.objects for all to authenticated
  using (
    bucket_id = 'public-learning-resources'
    and public.current_app_role() = 'system_super_admin'
  )
  with check (
    bucket_id = 'public-learning-resources'
    and public.current_app_role() = 'system_super_admin'
  );

create or replace function public.audit_website_management_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  changed_row jsonb;
  entity_id_value uuid;
begin
  if tg_op = 'DELETE' then
    changed_row := to_jsonb(old);
  else
    changed_row := to_jsonb(new);
  end if;

  if changed_row ? 'id' and tg_table_name <> 'website_settings' then
    entity_id_value := nullif(changed_row ->> 'id', '')::uuid;
  end if;

  insert into public.audit_logs (
    actor_profile_id,
    action,
    entity,
    entity_id,
    details
  )
  values (
    auth.uid(),
    lower(tg_table_name || '_' || tg_op),
    tg_table_name,
    entity_id_value,
    jsonb_strip_nulls(jsonb_build_object(
      'status', changed_row ->> 'status',
      'section', changed_row ->> 'section'
    ))
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.audit_website_management_change() from public, anon, authenticated;

create trigger website_content_entries_updated_at
  before update on public.website_content_entries
  for each row execute function public.set_updated_at();
create trigger website_settings_updated_at
  before update on public.website_settings
  for each row execute function public.set_updated_at();
create trigger public_learning_resources_updated_at
  before update on public.public_learning_resources
  for each row execute function public.set_updated_at();

create trigger website_content_entries_audit
  after insert or update or delete on public.website_content_entries
  for each row execute function public.audit_website_management_change();
create trigger website_settings_audit
  after insert or update on public.website_settings
  for each row execute function public.audit_website_management_change();
create trigger public_learning_resources_audit
  after insert or update or delete on public.public_learning_resources
  for each row execute function public.audit_website_management_change();

notify pgrst, 'reload schema';
commit;
