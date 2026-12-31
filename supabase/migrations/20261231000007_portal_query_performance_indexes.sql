begin;

create index if not exists notifications_profile_unread_idx
  on public.notifications (profile_id, read_at)
  where read_at is null;

create index if not exists profiles_account_status_role_idx
  on public.profiles (account_status, role, is_active);

create index if not exists audit_logs_action_created_idx
  on public.audit_logs (action, created_at desc);

create index if not exists students_status_class_idx
  on public.students (status, class_id);

create index if not exists examination_marks_assessment_workflow_idx
  on public.examination_marks (assessment_id, workflow_status);

notify pgrst, 'reload schema';

commit;
