begin;

create or replace function public.validate_assessment_grading_scale_level()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  target_scale_id uuid;
begin
  if tg_op = 'DELETE' then
    target_scale_id := old.grading_scale_id;
  else
    target_scale_id := new.grading_scale_id;
  end if;

  if tg_op <> 'DELETE' and exists (
    select 1
    from public.assessment_grading_scale_levels as existing
    where existing.grading_scale_id = target_scale_id
      and existing.id is distinct from new.id
      and numrange(existing.min_percent, existing.max_percent, '[]')
        && numrange(new.min_percent, new.max_percent, '[]')
  ) then
    raise exception using errcode = '23514', message = 'Grading level score ranges cannot overlap.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
revoke all on function public.validate_assessment_grading_scale_level() from public, anon, authenticated;

create or replace function public.delete_draft_assessment_grading_scale(target_scale_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  target_scale public.assessment_grading_scales%rowtype;
begin
  if public.current_app_role() is distinct from 'system_super_admin' then
    raise exception using errcode = '42501', message = 'Only Super Admin may delete a grading-scale draft.';
  end if;

  select scale.*
  into target_scale
  from public.assessment_grading_scales as scale
  where scale.id = target_scale_id
    and scale.status = 'draft'
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The grading-scale draft was not found.';
  end if;

  if exists (
    select 1
    from public.assessments as assessment
    where assessment.grading_scale_id = target_scale_id
  ) then
    raise exception using errcode = '23503', message = 'A grading scale assigned to an exam cannot be deleted.';
  end if;

  delete from public.assessment_grading_scale_levels as level
  where level.grading_scale_id = target_scale_id;
  delete from public.assessment_grading_scales as scale
  where scale.id = target_scale_id;

  insert into public.audit_logs (actor_profile_id, action, entity, entity_id, details)
  values (
    auth.uid(),
    'academic_grading_scale_draft_deleted',
    'assessment_grading_scales',
    target_scale.id,
    jsonb_build_object(
      'academic_year_id', target_scale.academic_year_id,
      'grade_level', target_scale.grade_level,
      'name', target_scale.name,
      'version', target_scale.version
    )
  );
end;
$$;
revoke all on function public.delete_draft_assessment_grading_scale(uuid) from public, anon;
grant execute on function public.delete_draft_assessment_grading_scale(uuid) to authenticated;

commit;
