begin;

create or replace function public.update_student_assessment_number(
  target_student_id uuid,
  target_assessment_number text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
declare
  actor_id uuid := (select auth.uid());
  actor_role text := public.current_app_role();
  student_row public.students%rowtype;
  requested_assessment_number text := upper(nullif(btrim(target_assessment_number), ''));
begin
  if actor_id is null or actor_role is null
    or actor_role not in ('academics_admin', 'system_super_admin') then
    raise exception using errcode = '42501', message = 'Only authorized academic administrators may change a student assessment number.';
  end if;
  if target_student_id is null
    or (requested_assessment_number is not null
      and requested_assessment_number !~ '^[A-Z0-9][A-Z0-9/_-]{1,39}$') then
    raise exception using errcode = '22023', message = 'Assessment numbers must contain 2 to 40 letters, numbers, slashes, underscores or hyphens.';
  end if;

  select student.*
  into student_row
  from public.students as student
  where student.id = target_student_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The student was not found.';
  end if;
  if student_row.knec_assessment_number is not distinct from requested_assessment_number then
    return;
  end if;

  if requested_assessment_number is not null then
    perform pg_advisory_xact_lock(hashtextextended(
      'student-assessment-number:' || requested_assessment_number,
      81927
    ));
    if exists (
      select 1
      from public.students as other_student
      where other_student.id <> student_row.id
        and upper(nullif(btrim(other_student.knec_assessment_number), '')) = requested_assessment_number
    ) then
      raise exception using errcode = '23505', message = 'This assessment number is already assigned to another learner.';
    end if;
  end if;

  update public.students as registered_student
  set knec_assessment_number = requested_assessment_number,
      updated_at = now()
  where registered_student.id = student_row.id;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    actor_id,
    'student_assessment_number_changed',
    'students',
    student_row.id,
    jsonb_build_object(
      'previous_number_recorded', student_row.knec_assessment_number is not null,
      'number_recorded', requested_assessment_number is not null
    )
  );
end;
$function$;

revoke all on function public.update_student_assessment_number(uuid, text) from public, anon;
grant execute on function public.update_student_assessment_number(uuid, text) to authenticated;

commit;
