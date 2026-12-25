import { requireSchoolRole } from '@/lib/supabase/auth';

export default async function StudentSubjectsView() {
  const { user, supabase } = await requireSchoolRole(['student']);
  const { data: learner, error: learnerError } = await supabase.from('students')
    .select('id,admission_number,first_name,last_name,class_id').eq('profile_id', user.id).maybeSingle();
  if (learnerError) throw new Error(`Could not load student enrollment: ${learnerError.message}`);
  if (!learner?.class_id) return <p className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">No grade enrollment is linked to this student account.</p>;

  const [classResult, selectionResult] = await Promise.all([
    supabase.from('classes').select('name,stream,grade_level,academic_year_id').eq('id', learner.class_id).single(),
    supabase.from('student_subject_selections').select('subject_id,academic_year_id')
      .eq('student_id', learner.id).eq('status', 'current'),
  ]);
  if (classResult.error) throw new Error(`Could not load grade details: ${classResult.error.message}`);
  if (selectionResult.error) throw new Error(`Could not load selected subjects: ${selectionResult.error.message}`);
  const classRow = classResult.data;
  const selectedIds = (selectionResult.data ?? [])
    .filter((selection) => selection.academic_year_id === classRow.academic_year_id)
    .map((selection) => selection.subject_id);
  if (!selectedIds.length) return (
    <section className="rounded-xl border border-slate-200 bg-white p-6">
      <p className="text-xs font-bold uppercase tracking-wide text-amber-800">{classRow.grade_level ?? 'Grade not set'} · {classRow.name}</p>
      <h1 className="mt-2 text-xl font-bold">My subjects</h1>
      <p className="mt-2 text-sm text-slate-600">No subject selections are recorded for your current academic year yet.</p>
    </section>
  );
  const [subjectsResult, teachersResult, yearResult] = await Promise.all([
    supabase.from('subjects').select('id,name,code,category,pathway_group').in('id', selectedIds).order('name'),
    classRow.grade_level
      ? supabase.rpc('list_student_grade_teacher_allocations', {
          target_student_id: learner.id,
          target_academic_year_id: classRow.academic_year_id,
          target_grade_level: classRow.grade_level,
        })
      : Promise.resolve({ data: [], error: null }),
    supabase.from('academic_years').select('id,name').eq('id', classRow.academic_year_id).maybeSingle(),
  ]);
  if (subjectsResult.error) throw new Error(`Could not load selected subjects: ${subjectsResult.error.message}`);
  if (teachersResult.error) throw new Error(`Could not load assigned subject teachers: ${teachersResult.error.message}`);
  if (yearResult.error) throw new Error(`Could not load current academic year: ${yearResult.error.message}`);
  const teachersBySubject = new Map<string, string[]>();
  for (const allocation of teachersResult.data ?? []) {
    const names = teachersBySubject.get(allocation.subject_id) ?? [];
    names.push(allocation.teacher_name);
    teachersBySubject.set(allocation.subject_id, names);
  }

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-bold uppercase tracking-wide text-amber-800">{classRow.grade_level ?? 'Grade not set'} · {yearResult.data?.name ?? 'Academic year not set'}</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">My subjects</h1>
        <p className="mt-2 text-sm text-slate-600">These subjects are based on your enrollment for the current grade and academic year.</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(subjectsResult.data ?? []).map((subject) => (
          <article key={subject.id} className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{subject.category ?? subject.pathway_group ?? 'Subject'} · {subject.code}</p>
            <h2 className="mt-2 text-lg font-bold text-slate-900">{subject.name}</h2>
            <p className="mt-2 text-sm text-slate-600">Teacher: {(teachersBySubject.get(subject.id) ?? []).join(', ') || 'Not allocated yet'}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
