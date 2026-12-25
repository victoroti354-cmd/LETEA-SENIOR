begin;

drop policy if exists curriculum_subject_assignments_academics_update
  on public.curriculum_subject_assignments;
create policy curriculum_subject_assignments_academics_update
  on public.curriculum_subject_assignments
  for update to authenticated
  using (public.current_app_role() in ('academics_admin', 'system_super_admin'))
  with check (public.current_app_role() in ('academics_admin', 'system_super_admin'));

drop policy if exists curriculum_subject_assignments_academics_delete
  on public.curriculum_subject_assignments;
create policy curriculum_subject_assignments_academics_delete
  on public.curriculum_subject_assignments
  for delete to authenticated
  using (public.current_app_role() in ('academics_admin', 'system_super_admin'));

commit;
