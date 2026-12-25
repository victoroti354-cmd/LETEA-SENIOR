begin;

-- Server-only reads are filtered to account/security events in the application.
grant select on public.audit_logs to service_role;
grant select on public.classes, public.subjects, public.academic_years, public.terms to service_role;

commit;
