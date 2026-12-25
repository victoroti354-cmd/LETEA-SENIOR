begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(8);

select extensions.has_column('public','classes','is_active','classes support active status');
select extensions.has_column('public','classes','grade_level','classes support senior-school grades');
select extensions.has_table('public','assessment_grading_scale_levels','CBE bands use the existing grading table');
select extensions.has_column('public','examination_marks','grade_label','published marks retain the grade code');
select extensions.has_column('public','examination_marks','grade_points','published marks retain CBE points');

select extensions.ok(
  (select count(*) >= 8
   from public.assessment_grading_scale_levels
   where label in ('EE1','EE2','ME1','ME2','AE1','AE2','BE1','BE2')),
  'all eight positive CBE codes are available'
);

select extensions.ok(
  exists(select 1 from pg_proc where oid='public.create_academic_class(text,text,uuid,text)'::regprocedure),
  'secure class creation RPC exists'
);

select extensions.ok(
  exists(select 1 from pg_proc where oid='public.prevent_duplicate_active_enrollment()'::regprocedure),
  'duplicate active enrollment protection exists'
);

select * from extensions.finish();
rollback;
