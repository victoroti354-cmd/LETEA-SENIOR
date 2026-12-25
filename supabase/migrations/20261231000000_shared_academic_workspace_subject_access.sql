begin;

drop policy if exists subjects_academics_manage on public.subjects;
create policy subjects_academics_create on public.subjects
for insert to authenticated
with check (public.current_app_role() = 'academics_admin');
create policy subjects_academics_update on public.subjects
for update to authenticated
using (public.current_app_role() = 'academics_admin')
with check (public.current_app_role() = 'academics_admin');

drop policy if exists grade_subject_offerings_academics_manage on public.grade_subject_offerings;
create policy grade_subject_offerings_academics_create on public.grade_subject_offerings
for insert to authenticated
with check (
  public.current_app_role() = 'academics_admin'
  and configured_by = (select auth.uid())
);
create policy grade_subject_offerings_academics_update on public.grade_subject_offerings
for update to authenticated
using (public.current_app_role() = 'academics_admin')
with check (
  public.current_app_role() = 'academics_admin'
  and configured_by = (select auth.uid())
);

drop policy if exists academic_years_academics_manage on public.academic_years;
create policy academic_years_academics_update on public.academic_years
for update to authenticated
using (public.current_app_role() = 'academics_admin')
with check (public.current_app_role() = 'academics_admin');

drop policy if exists terms_academics_manage on public.terms;
create policy terms_academics_update on public.terms
for update to authenticated
using (public.current_app_role() = 'academics_admin')
with check (public.current_app_role() = 'academics_admin');

drop policy if exists classes_academics_manage on public.classes;
create policy classes_academics_update on public.classes
for update to authenticated
using (public.current_app_role() = 'academics_admin')
with check (public.current_app_role() = 'academics_admin');

drop policy if exists academic_pathways_academics_manage on public.academic_pathways;
create policy academic_pathways_academics_create on public.academic_pathways
for insert to authenticated
with check (
  public.current_app_role() = 'academics_admin'
  and created_by = (select auth.uid())
);

drop policy if exists academic_tracks_academics_manage on public.academic_tracks;
create policy academic_tracks_academics_create on public.academic_tracks
for insert to authenticated
with check (
  public.current_app_role() = 'academics_admin'
  and created_by = (select auth.uid())
);

drop policy if exists curriculum_subject_assignments_academics_manage on public.curriculum_subject_assignments;
create policy curriculum_subject_assignments_academics_create on public.curriculum_subject_assignments
for insert to authenticated
with check (
  public.current_app_role() = 'academics_admin'
  and created_by = (select auth.uid())
);

update public.grade_subject_offerings
set approval_status = case when is_active then 'approved' else 'inactive' end
where approval_status is distinct from case when is_active then 'approved' else 'inactive' end;

commit;
