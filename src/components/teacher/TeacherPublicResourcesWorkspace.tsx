import { saveTeacherPublicResource } from '@/app/teacher/public-resource-actions';
import { requireSchoolRole } from '@/lib/supabase/auth';

const resourceTypes = [
  ['notes', 'Learning notes'],
  ['revision', 'Revision materials'],
  ['questions', 'Revision questions'],
  ['exam_preparation', 'Examination preparation'],
  ['assignment', 'Public learning assignment'],
  ['guide', 'Educational guide'],
  ['other', 'Other'],
];

export default async function TeacherPublicResourcesWorkspace({ notice }: { notice?: string }) {
  const { profile, supabase } = await requireSchoolRole(['teacher']);
  const [teachingResult, classSubjectResult, materialsResult, academicYearsResult] = await Promise.all([
    supabase.from('teaching_assignments').select('class_id,subject_id').eq('staff_profile_id', profile.id).limit(1000),
    supabase.from('class_subjects').select('class_id,subject_id').eq('teacher_profile_id', profile.id).limit(1000),
    supabase.from('public_learning_resources')
      .select('id,title,description,resource_type,grade_level,class_id,subject_id,topic,keywords,file_name,file_size_bytes,status,rejection_reason,created_at')
      .eq('submitted_by', profile.id)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('academic_years').select('id,name').order('name', { ascending: false }),
  ]);
  if (teachingResult.error) throw new Error(`Could not load your class teaching assignments: ${teachingResult.error.message}`);
  if (classSubjectResult.error) throw new Error(`Could not load your subject allocations: ${classSubjectResult.error.message}`);
  if (materialsResult.error) throw new Error(`Could not load your public resource submissions: ${materialsResult.error.message}`);
  if (academicYearsResult.error) throw new Error(`Could not load academic years: ${academicYearsResult.error.message}`);

  const assignmentPairs = new Map<string, { class_id: string; subject_id: string }>();
  for (const pair of [...(teachingResult.data ?? []), ...(classSubjectResult.data ?? [])]) {
    assignmentPairs.set(`${pair.class_id}:${pair.subject_id}`, pair);
  }
  const assignedClassIds = Array.from(new Set([...assignmentPairs.values()].map((pair) => pair.class_id)));
  const assignedSubjectIds = Array.from(new Set([...assignmentPairs.values()].map((pair) => pair.subject_id)));
  const [classesResult, subjectsResult] = await Promise.all([
    assignedClassIds.length ? supabase.from('classes').select('id,name,stream,grade_level,academic_year_id').in('id', assignedClassIds) : Promise.resolve({ data: [], error: null }),
    assignedSubjectIds.length ? supabase.from('subjects').select('id,name').in('id', assignedSubjectIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (classesResult.error) throw new Error(`Could not load your assigned classes: ${classesResult.error.message}`);
  if (subjectsResult.error) throw new Error(`Could not load your assigned subjects: ${subjectsResult.error.message}`);
  const classes = new Map((classesResult.data ?? []).map((row) => [row.id, row]));
  const subjects = new Map((subjectsResult.data ?? []).map((row) => [row.id, row.name]));
  const academicYears = academicYearsResult.data ?? [];
  const resources = materialsResult.data ?? [];

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Teacher submissions · Super Admin review</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">Submit to Public Learning Resources</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">These resources are separate from private student materials. Nothing appears on the public website until a Super Admin approves and publishes it.</p>
      </header>

      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}

      <form action={saveTeacherPublicResource} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-3">
        <h2 className="font-bold text-slate-900 sm:col-span-2 xl:col-span-3">New public resource submission</h2>
        <label className="grid gap-1 text-sm font-semibold">Title<input name="title" required minLength={3} maxLength={180} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Assigned class<select name="class_id" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select an assigned class</option>{Array.from(classes.values()).map((classRow) => <option key={classRow.id} value={classRow.id}>{classRow.grade_level} · {classRow.name}{classRow.stream ? ` · ${classRow.stream}` : ''}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Assigned subject<select name="subject_id" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select an assigned subject</option>{Array.from(subjects.entries()).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Resource type<select name="resource_type" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal">{resourceTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Topic<input name="topic" maxLength={150} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Academic year (optional)<select name="academic_year_display" disabled className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-normal"><option>Set from the selected class</option>{academicYears.map((year) => <option key={year.id}>{year.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2 xl:col-span-3">Description<textarea name="description" rows={3} maxLength={2000} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2 xl:col-span-3">Keywords (comma-separated)<input name="keywords" maxLength={500} placeholder="revision, algebra, term 1" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2 xl:col-span-3">File (PDF, Word, PowerPoint or TXT; up to 20 MB)<input name="file" type="file" required accept=".pdf,.doc,.docx,.ppt,.pptx,.txt" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <div className="flex flex-wrap gap-3 sm:col-span-2 xl:col-span-3">
          <button name="intent" value="draft" className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-bold text-navy">Save draft</button>
          <button name="intent" value="submit" className="rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50" disabled={!assignmentPairs.size}>Submit for approval</button>
        </div>
        {!assignmentPairs.size && <p className="text-sm text-amber-900 sm:col-span-2 xl:col-span-3">No teaching assignments are available for this account, so public-resource submissions are disabled.</p>}
      </form>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-4"><h2 className="font-bold">My submissions</h2></div>
        {!resources.length ? <p className="p-5 text-sm text-slate-500">You have not submitted any public learning resources.</p> : (
          <ul className="divide-y divide-slate-100">
            {resources.map((resource) => {
              const editable = resource.status === 'draft' || resource.status === 'rejected';
              return (
                <li key={resource.id} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div><h3 className="font-bold text-slate-900">{resource.title}</h3><p className="mt-1 text-xs text-slate-500">{subjects.get(resource.subject_id) ?? 'Subject'} · {resource.grade_level} · {resource.topic || resource.resource_type} · {resource.file_name}</p></div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold capitalize text-slate-700">{resource.status.replaceAll('_', ' ')}</span>
                  </div>
                  {resource.rejection_reason && <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800"><strong>Review note:</strong> {resource.rejection_reason}</p>}
                  {editable && <form action={saveTeacherPublicResource} className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                    <input type="hidden" name="resource_id" value={resource.id} />
                    <label className="grid gap-1 text-xs font-semibold">Title<input name="title" defaultValue={resource.title} required minLength={3} maxLength={180} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                    <label className="grid gap-1 text-xs font-semibold">Class<select name="class_id" defaultValue={resource.class_id} required className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">{Array.from(classes.values()).map((classRow) => <option key={classRow.id} value={classRow.id}>{classRow.grade_level} · {classRow.name}</option>)}</select></label>
                    <label className="grid gap-1 text-xs font-semibold">Subject<select name="subject_id" defaultValue={resource.subject_id} required className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">{Array.from(subjects.entries()).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
                    <label className="grid gap-1 text-xs font-semibold">Resource type<select name="resource_type" defaultValue={resource.resource_type} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">{resourceTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                    <label className="grid gap-1 text-xs font-semibold">Topic<input name="topic" defaultValue={resource.topic ?? ''} maxLength={150} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                    <label className="grid gap-1 text-xs font-semibold">Keywords<input name="keywords" defaultValue={resource.keywords.join(', ')} maxLength={500} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                    <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Description<textarea name="description" defaultValue={resource.description} rows={2} maxLength={2000} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                    <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Replace file (optional)<input name="file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.txt" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                    <div className="flex gap-2 sm:col-span-2"><button name="intent" value="draft" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold">Save draft</button><button name="intent" value="submit" className="rounded-lg bg-navy px-3 py-2 text-xs font-bold text-white">Resubmit for approval</button></div>
                  </form>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
