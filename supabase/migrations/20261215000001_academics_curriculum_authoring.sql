begin;

drop policy if exists departments_academics_read on public.departments;
create policy departments_academics_read
on public.departments
for select to authenticated
using (public.current_app_role() = 'academics_admin');

commit;
