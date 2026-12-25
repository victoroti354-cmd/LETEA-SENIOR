begin;

create or replace function public.prevent_duplicate_active_enrollment()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if new.status = 'current' then
    perform pg_advisory_xact_lock(
      hashtextextended(new.student_id::text || ':' || new.academic_year_id::text, 81024)
    );

    if exists (
      select 1
      from public.student_enrollment_history as existing
      where existing.student_id = new.student_id
        and existing.academic_year_id = new.academic_year_id
        and existing.status = 'current'
        and existing.id is distinct from new.id
    ) then
      if exists (
        select 1
        from public.student_enrollment_history as existing
        where existing.student_id = new.student_id
          and existing.academic_year_id = new.academic_year_id
          and existing.status = 'current'
          and existing.id is distinct from new.id
          and existing.application_id = new.application_id
          and existing.class_id = new.class_id
      ) then
        new.status := 'completed';
      else
        raise exception using
          errcode = '23505',
          message = 'The student already has a current class enrollment for this academic year.';
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_duplicate_active_enrollment()
  from public, anon, authenticated;

commit;
