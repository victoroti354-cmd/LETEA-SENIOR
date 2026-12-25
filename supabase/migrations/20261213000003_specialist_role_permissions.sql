begin;

drop policy if exists academic_years_academics_manage on public.academic_years;
create policy academic_years_academics_manage
on public.academic_years
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'));

drop policy if exists terms_academics_manage on public.terms;
create policy terms_academics_manage
on public.terms
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'));

drop policy if exists classes_academics_manage on public.classes;
create policy classes_academics_manage
on public.classes
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'));

drop policy if exists subjects_academics_manage on public.subjects;
create policy subjects_academics_manage
on public.subjects
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'));

drop policy if exists class_subjects_academics_manage on public.class_subjects;
create policy class_subjects_academics_manage
on public.class_subjects
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'));

drop policy if exists teaching_assignments_academics_manage on public.teaching_assignments;
create policy teaching_assignments_academics_manage
on public.teaching_assignments
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'));

drop policy if exists assessments_academics_manage on public.assessments;
create policy assessments_academics_manage
on public.assessments
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'));

drop policy if exists timetable_academics_manage on public.timetable;
create policy timetable_academics_manage
on public.timetable
for all to authenticated
using (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'))
with check (public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin'));

drop policy if exists learning_materials_academics_read on public.learning_materials;
create policy learning_materials_academics_read
on public.learning_materials
for select to authenticated
using (
  public.current_app_role() in ('academics_admin','principal_admin','system_super_admin','admin')
);

drop policy if exists curriculum_learning_areas_hod_manage on public.curriculum_learning_areas;
create policy curriculum_learning_areas_hod_manage
on public.curriculum_learning_areas
for all to authenticated
using (
  public.current_app_role() in ('hod','academics_admin','principal_admin','system_super_admin','admin')
)
with check (
  public.current_app_role() in ('hod','academics_admin','principal_admin','system_super_admin','admin')
);

drop policy if exists curriculum_strands_hod_manage on public.curriculum_strands;
create policy curriculum_strands_hod_manage
on public.curriculum_strands
for all to authenticated
using (
  public.current_app_role() in ('hod','academics_admin','principal_admin','system_super_admin','admin')
)
with check (
  public.current_app_role() in ('hod','academics_admin','principal_admin','system_super_admin','admin')
);

drop policy if exists curriculum_sub_strands_hod_manage on public.curriculum_sub_strands;
create policy curriculum_sub_strands_hod_manage
on public.curriculum_sub_strands
for all to authenticated
using (
  public.current_app_role() in ('hod','academics_admin','principal_admin','system_super_admin','admin')
)
with check (
  public.current_app_role() in ('hod','academics_admin','principal_admin','system_super_admin','admin')
);

drop policy if exists curriculum_learning_outcomes_hod_manage on public.curriculum_learning_outcomes;
create policy curriculum_learning_outcomes_hod_manage
on public.curriculum_learning_outcomes
for all to authenticated
using (
  public.current_app_role() in ('hod','academics_admin','principal_admin','system_super_admin','admin')
)
with check (
  public.current_app_role() in ('hod','academics_admin','principal_admin','system_super_admin','admin')
);

drop policy if exists deputy_attendance_read on public.attendance;
create policy deputy_attendance_read
on public.attendance
for select to authenticated
using (
  public.current_app_role() in ('deputy_principal','principal_admin','system_super_admin','admin')
);

drop policy if exists deputy_students_read on public.students;
create policy deputy_students_read
on public.students
for select to authenticated
using (
  public.current_app_role() in ('deputy_principal','principal_admin','system_super_admin','admin')
);

drop policy if exists principal_staff_read on public.staff;
create policy principal_staff_read
on public.staff
for select to authenticated
using (
  public.current_app_role() in ('principal_admin','system_super_admin','admin')
);

drop policy if exists principal_staff_employment_manage on public.staff_employment_records;
create policy principal_staff_employment_manage
on public.staff_employment_records
for all to authenticated
using (
  public.current_app_role() in ('principal_admin','system_super_admin','admin')
)
with check (
  public.current_app_role() in ('principal_admin','system_super_admin','admin')
);

drop policy if exists principal_staff_appraisals_manage on public.staff_appraisals;
create policy principal_staff_appraisals_manage
on public.staff_appraisals
for all to authenticated
using (
  public.current_app_role() in ('principal_admin','system_super_admin','admin')
)
with check (
  public.current_app_role() in ('principal_admin','system_super_admin','admin')
);

drop policy if exists principal_staff_attendance_manage on public.staff_attendance;
create policy principal_staff_attendance_manage
on public.staff_attendance
for all to authenticated
using (
  public.current_app_role() in ('principal_admin','system_super_admin','admin')
)
with check (
  public.current_app_role() in ('principal_admin','system_super_admin','admin')
);

drop policy if exists principal_staff_leave_manage on public.staff_leave_requests;
create policy principal_staff_leave_manage
on public.staff_leave_requests
for all to authenticated
using (
  public.current_app_role() in ('principal_admin','system_super_admin','admin')
)
with check (
  public.current_app_role() in ('principal_admin','system_super_admin','admin')
);

commit;
