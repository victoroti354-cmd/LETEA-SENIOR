import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { uploadLearningMaterial } from '@/app/academics-admin/actions';

type LearningRole = 'teacher' | 'student' | 'academics_admin';

export default async function LearningMaterialsWorkspace({ role }: { role: LearningRole }) {
  const { user, supabase } = await requireSchoolRole([role]);
  let allowedClassIds: string[] = [];
  let teacherPairs: Array<{ class_id: string; subject_id: string }> = [];
  let selectedLearners: Array<{ id: string; admission_number: string; first_name: string; last_name: string; class_id: string | null }> = [];

  if (role === 'teacher') {
    const [assignmentsResult, classSubjectsResult] = await Promise.all([
      supabase.from('teaching_assignments').select('class_id,subject_id').eq('staff_profile_id', user.id).limit(1000),
      supabase.from('class_subjects').select('class_id,subject_id').eq('teacher_profile_id', user.id).limit(1000),
    ]);
    if (assignmentsResult.error) throw new Error(`Could not load teacher assignments: ${assignmentsResult.error.message}`);
    if (classSubjectsResult.error) throw new Error(`Could not load teacher subject allocations: ${classSubjectsResult.error.message}`);
    const pairs = new Map<string, { class_id: string; subject_id: string }>();
    for (const pair of [...(assignmentsResult.data ?? []), ...(classSubjectsResult.data ?? [])]) pairs.set(`${pair.class_id}:${pair.subject_id}`, pair);
    teacherPairs = [...pairs.values()];
    allowedClassIds = Array.from(new Set(teacherPairs.map((pair) => pair.class_id)));
    if (allowedClassIds.length) {
      const { data, error } = await supabase.from('students').select('id,admission_number,first_name,last_name,class_id')
        .in('class_id', allowedClassIds).order('last_name').limit(1000);
      if (error) throw new Error(`Could not load class learners: ${error.message}`);
      selectedLearners = data ?? [];
    }
  } else if (role === 'student') {
    const { data: learner, error } = await supabase.from('students').select('id,class_id').eq('profile_id', user.id).maybeSingle();
    if (error) throw new Error(`Could not load student enrollment: ${error.message}`);
    if (!learner?.class_id) return <EmptyMaterials />;
  }

  const [materialsResult, subjectsResult, classesResult] = await Promise.all([
    supabase.from('learning_materials')
      .select('id,title,description,topic,resource_type,mime_type,subject_id,class_id,visibility_scope,published_at,available_at,expires_at,created_at')
      .order('created_at', { ascending: false }).limit(200),
    supabase.from('subjects').select('id,name,code').order('name'),
    role === 'teacher' && allowedClassIds.length
      ? supabase.from('classes').select('id,name,stream,grade_level').in('id', allowedClassIds)
      : supabase.from('classes').select('id,name,stream,grade_level').limit(500),
  ]);
  if (materialsResult.error) throw new Error(`Could not load learning materials: ${materialsResult.error.message}`);
  if (subjectsResult.error) throw new Error(`Could not load subjects: ${subjectsResult.error.message}`);
  if (classesResult.error) throw new Error(`Could not load classes: ${classesResult.error.message}`);
  const materials = materialsResult.data ?? [];
  const subjects = new Map((subjectsResult.data ?? []).map((subject) => [subject.id, subject.name]));
  const classes = new Map((classesResult.data ?? []).map((classRow) => [classRow.id, classRow]));

  return (
    <div className="space-y-6">
      <header><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Digital Learning Centre</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900">{role === 'student' ? 'Learning materials' : 'Learning resources'}</h1><p className="mt-2 text-sm text-slate-600">{role === 'student' ? 'Only resources available to your student account are listed.' : 'Private school resources with class, grade, stream or learner-level visibility.'}</p></header>

      {role === 'teacher' && <form action={uploadLearningMaterial} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-3">
        <h2 className="font-bold text-slate-900 sm:col-span-2 xl:col-span-3">Upload a learning resource</h2>
        <label className="grid gap-1 text-sm font-semibold">Title<input name="title" required maxLength={150} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Class<select name="class_id" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select class</option>{allowedClassIds.map((id) => { const classRow = classes.get(id); return classRow ? <option key={id} value={id}>{classRow.grade_level} · {classRow.name}{classRow.stream ? ` · ${classRow.stream}` : ''}</option> : null; })}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Subject<select name="subject_id" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select subject</option>{Array.from(new Set(teacherPairs.map((pair) => pair.subject_id))).map((id) => <option key={id} value={id}>{subjects.get(id) ?? 'Subject'}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Topic<input name="topic" maxLength={150} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Resource type<select name="resource_type" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="note">Class/topic notes</option><option value="learning_guide">Learning guide</option><option value="worksheet">Worksheet</option><option value="assignment">Assignment resource</option><option value="practical_guide">Practical guide</option><option value="presentation">Presentation</option><option value="other">Other</option></select></label>
        <label className="grid gap-1 text-sm font-semibold">Visibility<select name="visibility_scope" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="class">Assigned class</option><option value="grade">Entire grade</option><option value="stream">Class stream</option><option value="selected">Selected learners</option></select></label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2 xl:col-span-3">Selected learners (only for selected visibility)<select multiple name="selected_student_ids" className="min-h-24 rounded-lg border border-slate-300 px-3 py-2 font-normal">{selectedLearners.map((learner) => <option key={learner.id} value={learner.id}>{learner.admission_number} · {learner.first_name} {learner.last_name} · {classes.get(learner.class_id ?? '')?.name ?? 'Class'}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2 xl:col-span-3">Description<textarea name="description" rows={3} maxLength={2000} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Available from<input name="available_at" type="datetime-local" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Expires at (optional)<input name="expires_at" type="datetime-local" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">File (PDF, Word, PowerPoint, JPEG or PNG)<input name="file" type="file" required accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2 xl:col-span-3"><input type="checkbox" name="publish_now" /> Publish now (otherwise save as a draft)</label>
        <button type="submit" disabled={!teacherPairs.length} className="rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2 xl:col-span-3">Upload resource</button>
      </form>}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-4"><h2 className="font-bold text-slate-900">Available resources</h2></div>
        {!materials.length ? <EmptyMaterials /> : <ul className="divide-y divide-slate-100">{materials.map((material) => <li key={material.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold text-slate-900">{material.title}</p><p className="mt-1 text-xs text-slate-500">{subjects.get(material.subject_id) ?? 'Subject'} · {material.topic || material.resource_type} · {classes.get(material.class_id ?? '')?.grade_level ?? 'Grade not set'} · {material.visibility_scope}{material.published_at ? '' : ' · Draft'}</p>{material.description && <p className="mt-1 max-w-3xl text-sm text-slate-600">{material.description}</p>}</div>{(role !== 'student' || material.published_at) && <Link href={`/api/academic-materials/${material.id}`} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-navy hover:bg-slate-50">Download</Link>}</li>)}</ul>}
      </section>
    </div>
  );
}

function EmptyMaterials() {
  return <section className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">No learning resources are available for this account yet.</section>;
}
