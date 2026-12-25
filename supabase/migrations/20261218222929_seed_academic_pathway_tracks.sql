begin;

update public.academic_pathways as pathway
set name = 'Social Science'
where pathway.code = 'social_sciences'
  and pathway.name <> 'Social Science';

with configured_tracks(pathway_code, code, name) as (
  values
    ('stem', 'PURE_SCIENCE', 'Pure Science'),
    ('stem', 'APPLIED_SCIENCE', 'Applied Science'),
    ('stem', 'TECHNICAL_STUDIES', 'Technical Studies'),
    ('social_sciences', 'HUMANITIES', 'Humanities'),
    ('social_sciences', 'LANGUAGE_LITERATURE', 'Language/Literature'),
    ('arts_sports_science', 'VISUAL_ARTS', 'Visual Arts'),
    ('arts_sports_science', 'PERFORMING_ARTS', 'Performing Arts'),
    ('arts_sports_science', 'SPORTS_SCIENCE', 'Sports Science')
),
configured_grades(grade_level) as (
  values ('Grade 10'), ('Grade 11'), ('Grade 12')
)
insert into public.academic_tracks (pathway_id, grade_level, code, name, is_active)
select pathway.id, grade.grade_level, track.code, track.name, true
from configured_tracks as track
join public.academic_pathways as pathway
  on pathway.code = track.pathway_code
cross join configured_grades as grade
on conflict (pathway_id, grade_level, code)
do update set
  name = excluded.name,
  is_active = true,
  updated_at = now();

commit;
