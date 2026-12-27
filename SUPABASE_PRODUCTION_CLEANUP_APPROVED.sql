begin;

create temporary table approved_cleanup on commit drop as
select s.id student_id, s.profile_id student_profile_id
from public.students s;

create temporary table approved_teachers on commit drop as
select p.id profile_id
from public.profiles p
where p.full_name in ('Dolphine achieng', 'Doubting Thomas', 'Godfrey Agwagi')
  and p.role = 'teacher';

do $$
begin
  if exists (
    select 1
    from approved_cleanup c
    join public.profiles p on p.id = c.student_profile_id
    where c.student_profile_id is not null
      and p.role is distinct from 'student'
  ) then
    raise exception 'Protected or non-student profile detected';
  end if;

  if (select count(*) from approved_teachers) <> 3 then
    raise exception 'Expected exactly three approved test teachers';
  end if;

  if exists (
    select 1
    from approved_teachers t
    join public.profiles p on p.id = t.profile_id
    where p.role is distinct from 'teacher'
      or p.role in ('principal_admin', 'deputy_principal', 'director_of_studies', 'system_super_admin')
  ) then
    raise exception 'Protected administrator profile detected';
  end if;

  if exists (
    select 1
    from approved_cleanup c
    join public.student_guardians g on g.student_id = c.student_id
  ) or exists (
    select 1
    from approved_cleanup c
    join public.fee_accounts f on f.student_id = c.student_id
  ) then
    raise exception 'Guardian or fee dependency detected';
  end if;
end;
$$;

delete from public.assessment_mark_amendments a
using public.examination_marks m
where a.examination_mark_id = m.id
  and m.student_id in (select student_id from approved_cleanup);

delete from public.examination_marks m
using approved_cleanup c
where m.student_id = c.student_id;

delete from public.assessment_evidence e
using approved_cleanup c
where e.student_id = c.student_id;

delete from public.assessment_student_roster r
using approved_cleanup c
where r.student_id = c.student_id;

delete from public.learner_progress l
using approved_cleanup c
where l.student_id = c.student_id;

delete from public.incident_reports i
using approved_cleanup c
where i.student_id = c.student_id;

delete from public.attendance a
using approved_cleanup c
where a.student_id = c.student_id;

delete from public.assignment_submissions z
using approved_cleanup c
where z.student_id = c.student_id
  or z.student_profile_id = c.student_profile_id;

delete from public.student_enrollment_history h
using approved_cleanup c
where h.student_id = c.student_id;

delete from public.student_subject_selections x
using approved_cleanup c
where x.student_id = c.student_id;

delete from public.student_guardians g
using approved_cleanup c
where g.student_id = c.student_id;

delete from public.fee_accounts f
using approved_cleanup c
where f.student_id = c.student_id;

delete from public.admission_letter_records l
using approved_cleanup c
where l.student_id = c.student_id;

delete from public.admission_applications a
using approved_cleanup c
where a.student_id = c.student_id;

delete from public.grade_teacher_allocations g
using approved_teachers t
where g.teacher_profile_id = t.profile_id;

delete from public.teaching_assignments z
using approved_teachers t
where z.staff_profile_id = t.profile_id;

delete from public.learning_materials l
using approved_teachers t
where l.created_by = t.profile_id;

delete from public.public_learning_resources r
using approved_teachers t
where r.submitted_by = t.profile_id;

delete from public.notifications n
using approved_teachers t
where n.profile_id = t.profile_id;

delete from public.profile_login_aliases l
using approved_teachers t
where l.profile_id = t.profile_id;

delete from public.staff s
using approved_teachers t
where s.profile_id = t.profile_id;

delete from public.notifications n
using approved_cleanup c
where n.profile_id = c.student_profile_id;

delete from public.profile_login_aliases l
using approved_cleanup c
where l.profile_id = c.student_profile_id;

delete from public.students s
using approved_cleanup c
where s.id = c.student_id;

delete from public.profiles p
using approved_teachers t
where p.id = t.profile_id;

delete from public.profiles p
using approved_cleanup c
where p.id = c.student_profile_id;

delete from auth.users u
using approved_teachers t
where u.id = t.profile_id;

delete from auth.users u
using approved_cleanup c
where u.id = c.student_profile_id;

commit;
