begin;

update public.assessments as assessment
set workflow_status = 'published'
where assessment.workflow_status is distinct from 'published'
  and exists (
    select 1
    from public.examination_marks as mark
    where mark.assessment_id = assessment.id
      and mark.workflow_status = 'published'
  );

create or replace function public.require_assessment_publication_workflow()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.workflow_status = 'published'
    and current_setting('app.apply_mark_amendment', true) is distinct from 'on' then
    if tg_op = 'INSERT' then
      raise exception using errcode = '42501', message = 'Publish assessment results through the audited publication workflow.';
    elsif old.workflow_status is distinct from 'published' then
      raise exception using errcode = '42501', message = 'Publish assessment results through the audited publication workflow.';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.require_assessment_publication_workflow() from public, anon, authenticated;

drop trigger if exists examination_marks_require_audited_publication on public.examination_marks;
create trigger examination_marks_require_audited_publication
before insert or update on public.examination_marks
for each row execute function public.require_assessment_publication_workflow();

commit;
