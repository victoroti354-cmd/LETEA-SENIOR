begin;

-- The server service role bypasses RLS, but still needs explicit SQL privileges.
grant select, update on public.profiles to service_role;
grant select, insert, update on public.staff to service_role;
grant select, update on public.students to service_role;
grant select, insert, update on public.guardians to service_role;
grant select, insert, update on public.student_guardians to service_role;
grant select on public.admission_applications to service_role;
grant insert on public.audit_logs to service_role;
grant select, insert on public.profile_login_aliases to service_role;

commit;
