import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';
import {
  deleteGradeLearningMaterial,
  setLearningMaterialPublication,
  updateGradeLearningMaterial,
  uploadGradeLearningMaterial,
} from '@/app/academics-admin/actions';

type LearningRole = 'teacher' | 'student' | 'parent' | 'academics_admin' | 'system_super_admin';
type LearningFilters = { year?: string; grade?: string; subject?: string; status?: string; q?: string };
const grades = ['Grade 10', 'Grade 11', 'Grade 12'];
const categories = [
  ['class_notes', 'Class Notes'],
  ['topic_notes', 'Topic Notes'],
  ['holiday_assignment', 'Holiday Assignments'],
  ['revision_questions', 'Revision Questions'],
  ['revision_materials', 'Revision Materials'],
  ['past_paper', 'Past Papers'],
  ['study_guide', 'Study Guides'],
  ['practical_exercise', 'Practical Exercises'],
  ['presentation', 'Presentation'],
  ['other', 'Other Learning Materials'],
];

export default async function GradeLearningMaterialsWorkspace({
  role,
  filters = {},
}: {
  role: LearningRole;
  filters?: LearningFilters;
}) {
  const { user, supabase } = await requireSchoolRole([role]);
  const isAcademicAdmin = role === 'academics_admin' || role === 'system_super_admin';
  const [yearResult, subjectResult, materialsResult, allocationResult, offeringResult] = await Promise.all([
    supabase.from('academic_years').select('id,name,is_current').order('name', { ascending: false }),
    supabase.from('subjects').select('id,name,code,is_active').eq('is_active', true).order('name'),
    supabase.from('learning_materials')
      .select('id,title,description,topic,resource_type,mime_type,file_size_bytes,subject_id,class_id,academic_year_id,grade_level,visibility_scope,published_at,available_at,expires_at,created_at,created_by')
      .order('created_at', { ascending: false }).limit(500),
    role === 'teacher'
      ? supabase.from('grade_teacher_allocations')
          .select('academic_year_id,grade_level,subject_id').eq('teacher_profile_id', user.id).eq('status', 'active')
      : Promise.resolve({ data: [], error: null }),
    isAcademicAdmin
      ? supabase.from('grade_subject_offerings')
          .select('academic_year_id,grade_level,subject_id').eq('is_active', true)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (yearResult.error) throw new Error(`Could not load academic years: ${yearResult.error.message}`);
  if (subjectResult.error) throw new Error(`Could not load subjects: ${subjectResult.error.message}`);
  if (materialsResult.error) throw new Error(`Could not load learning resources: ${materialsResult.error.message}`);
  if (allocationResult.error) throw new Error(`Could not load teacher responsibilities: ${allocationResult.error.message}`);
  if (offeringResult.error) throw new Error(`Could not load offered subjects: ${offeringResult.error.message}`);
  const years = yearResult.data ?? [];
  const subjects = subjectResult.data ?? [];
  const subjectNames = new Map(subjects.map((subject) => [subject.id, subject.name]));
  const yearNames = new Map(years.map((year) => [year.id, year.name]));
  let studentGrade: string | null = null;
  let studentYearId: string | null = null;
  let studentSubjectIds: string[] = [];
  const parentScopes: Array<{ academic_year_id: string; grade_level: string; subject_id: string }> = [];
  if (role === 'student') {
    const { data: learner, error } = await supabase.from('students').select('id,class_id').eq('profile_id', user.id).maybeSingle();
    if (error) throw new Error(`Could not load student enrollment: ${error.message}`);
    if (learner?.class_id) {
      const [classResult, selectionResult] = await Promise.all([
        supabase.from('classes').select('grade_level,academic_year_id').eq('id', learner.class_id).maybeSingle(),
        supabase.from('student_subject_selections').select('subject_id,academic_year_id').eq('student_id', learner.id).eq('status', 'current'),
      ]);
      if (classResult.error) throw new Error(`Could not load student grade: ${classResult.error.message}`);
      if (selectionResult.error) throw new Error(`Could not load student subject selections: ${selectionResult.error.message}`);
      studentGrade = classResult.data?.grade_level ?? null;
      studentYearId = classResult.data?.academic_year_id ?? null;
      studentSubjectIds = (selectionResult.data ?? [])
        .filter((selection) => selection.academic_year_id === studentYearId)
        .map((selection) => selection.subject_id);
    }
  } else if (role === 'parent') {
    const { data: links, error } = await supabase.from('student_guardians')
      .select('student_id').eq('guardian_profile_id', user.id);
    if (error) throw new Error(`Could not load linked learners: ${error.message}`);
    const studentIds = (links ?? []).map((link) => link.student_id);
    if (studentIds.length) {
      const { data: learners, error: learnerError } = await supabase.from('students').select('id,class_id').in('id', studentIds);
      if (learnerError) throw new Error(`Could not load linked learner enrollments: ${learnerError.message}`);
      for (const learner of learners ?? []) {
        if (!learner.class_id) continue;
        const [classResult, selectionsResult] = await Promise.all([
          supabase.from('classes').select('grade_level,academic_year_id').eq('id', learner.class_id).maybeSingle(),
          supabase.from('student_subject_selections').select('subject_id,academic_year_id').eq('student_id', learner.id).eq('status', 'current'),
        ]);
        if (classResult.error) throw new Error(`Could not load linked learner grade: ${classResult.error.message}`);
        if (selectionsResult.error) throw new Error(`Could not load linked learner subject selections: ${selectionsResult.error.message}`);
        for (const selection of selectionsResult.data ?? []) {
          if (selection.academic_year_id === classResult.data?.academic_year_id && classResult.data?.grade_level) {
            parentScopes.push({
              academic_year_id: selection.academic_year_id,
              grade_level: classResult.data.grade_level,
              subject_id: selection.subject_id,
            });
          }
        }
      }
    }
  }

  const scopes = role === 'teacher'
    ? allocationResult.data ?? []
    : isAcademicAdmin
      ? offeringResult.data ?? []
      : role === 'parent'
        ? parentScopes
        : [];
  const allowedScopes = role === 'student'
    ? studentGrade && studentYearId
      ? [{ grade_level: studentGrade, academic_year_id: studentYearId, subject_id: '' }]
      : []
    : scopes;
  const availableYears = Array.from(new Set(allowedScopes.map((scope) => scope.academic_year_id)));
  const availableGrades = Array.from(new Set(allowedScopes.map((scope) => scope.grade_level))).filter((grade) => grades.includes(grade));
  const availableSubjects = role === 'student'
    ? subjects.filter((subject) => studentSubjectIds.includes(subject.id))
    : subjects.filter((subject) => allowedScopes.some((scope) => scope.subject_id === subject.id));
  let materials = materialsResult.data ?? [];
  if (role === 'student') {
    materials = materials.filter((material) =>
      material.academic_year_id === studentYearId
      && material.grade_level === studentGrade
      && studentSubjectIds.includes(material.subject_id)
      && Boolean(material.published_at));
  }
  if (role === 'parent') {
    materials = materials.filter((material) =>
      material.academic_year_id !== null
      && parentScopes.some((scope) =>
        scope.academic_year_id === material.academic_year_id
        && scope.grade_level === material.grade_level
        && scope.subject_id === material.subject_id
      )
      && Boolean(material.published_at));
  }
  if (filters.year) materials = materials.filter((material) => material.academic_year_id === filters.year);
  if (filters.grade) materials = materials.filter((material) => material.grade_level === filters.grade);
  if (filters.subject) materials = materials.filter((material) => material.subject_id === filters.subject);
  if (filters.q) {
    const query = filters.q.trim().toLowerCase();
    materials = materials.filter((material) =>
      [material.title, material.description, material.topic].some((value) => value?.toLowerCase().includes(query)));
  }
  if (isAcademicAdmin && filters.status === 'draft') {
    materials = materials.filter((material) => !material.published_at);
  } else if (isAcademicAdmin && filters.status === 'published') {
    materials = materials.filter((material) => Boolean(material.published_at));
  }
  const visibleMaterials = materials.filter((material) =>
    role !== 'teacher' || material.academic_year_id === null || scopes.some((scope) =>
      scope.academic_year_id === material.academic_year_id
      && scope.grade_level === material.grade_level
      && scope.subject_id === material.subject_id
    ) || material.created_by === user.id);
  const publishedCount = visibleMaterials.filter((material) => Boolean(material.published_at)).length;
  const draftCount = visibleMaterials.length - publishedCount;
  const pendingReviewCount = isAcademicAdmin
    ? (materialsResult.data ?? []).filter((material) => !material.published_at).length
    : 0;
  const reviewQueueHref = role === 'system_super_admin' ? '/system-admin/resources?status=draft' : '/academics-admin/resources?status=draft';
  const subjectOptions = availableSubjects;
  const canUpload = role === 'teacher' || isAcademicAdmin;
  const uploadOptions = canUpload ? scopes : [];
  const createdByIds = Array.from(new Set(visibleMaterials.map((material) => material.created_by)));
  const creatorResult = isAcademicAdmin && createdByIds.length
    ? await supabase.from('profiles').select('id,full_name').in('id', createdByIds)
    : { data: [], error: null };
  if (creatorResult.error) throw new Error(`Could not load resource uploader names: ${creatorResult.error.message}`);
  const creatorNames = new Map((creatorResult.data ?? []).map((profile) => [profile.id, profile.full_name]));
  const uploadedByLabel = (profileId: string) => profileId === user.id ? 'You' : creatorNames.get(profileId) ?? 'Teacher';

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Digital Learning Centre</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">{role === 'student' ? 'Learning materials' : role === 'parent' ? 'Linked learner resources' : 'Learning resources'}</h1>
        <p className="mt-2 text-sm text-slate-600">{role === 'student' ? 'Materials are limited to your enrolled grade and selected subjects.' : role === 'parent' ? 'Resources are limited to your linked learners’ current grades and subject enrollments.' : 'Upload and manage private learning resources by academic year, grade and subject.'}</p>
      </header>

      <section className="grid gap-3 sm:grid-cols-3">
        {[
          ['Resources', visibleMaterials.length],
          ['Published', publishedCount],
          ['Drafts', draftCount],
        ].map(([label, count]) => <article key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold text-slate-500">{String(label)}</p><p className="mt-1 text-2xl font-extrabold text-slate-900">{String(count)}</p></article>)}
      </section>

      {isAcademicAdmin && <section id="resource-review-queue" className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
        <div>
          <h2 className="font-bold text-amber-950">Teacher uploads awaiting review</h2>
          <p className="mt-1 text-sm text-amber-900">{pendingReviewCount} draft resource{pendingReviewCount === 1 ? '' : 's'} need review before students can access them.</p>
        </div>
        <Link href={reviewQueueHref} className="rounded-lg bg-amber-900 px-4 py-2 text-sm font-bold text-white hover:bg-amber-800">
          Review pending uploads
        </Link>
      </section>}

      <nav aria-label="Browse learning grades" className="flex flex-wrap gap-2">{grades.map((grade) => {
        const selected = role === 'student' ? grade === studentGrade : grade === filters.grade;
        const allowedForParent = role !== 'parent' || availableGrades.includes(grade);
        const className = `rounded-full border px-4 py-2 text-sm font-bold ${selected ? 'border-navy bg-navy text-white' : 'border-slate-200 bg-white text-slate-700'}`;
        if ((role === 'student' && !selected) || (role === 'parent' && !allowedForParent)) return <span key={grade} aria-disabled="true" className={`${className} cursor-not-allowed opacity-50`}>{grade}</span>;
        if (role === 'student') return <span key={grade} aria-current="page" className={className}>{grade}</span>;
        if (role === 'parent') return <Link key={grade} href={`/parent/materials?grade=${encodeURIComponent(grade)}`} aria-current={selected ? 'page' : undefined} className={className}>{grade}</Link>;
        const basePath = role === 'teacher' ? '/teacher/materials' : role === 'system_super_admin' ? '/system-admin/resources' : '/academics-admin/resources';
        return <Link key={grade} href={`${basePath}?grade=${encodeURIComponent(grade)}`} aria-current={selected ? 'page' : undefined} className={className}>{grade}</Link>;
      })}</nav>

      <form method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        {(role === 'teacher' || isAcademicAdmin || role === 'parent') && <label className="grid gap-1 text-xs font-semibold">Academic year<select name="year" defaultValue={filters.year ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="">All available years</option>{years.filter((year) => isAcademicAdmin || availableYears.includes(year.id)).map((year) => <option key={year.id} value={year.id}>{year.name}{year.is_current ? ' · Active' : ''}</option>)}</select></label>}
        {(role === 'teacher' || isAcademicAdmin || role === 'parent') && <label className="grid gap-1 text-xs font-semibold">Grade<select name="grade" defaultValue={filters.grade ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="">All available grades</option>{(isAcademicAdmin ? grades : availableGrades).map((grade) => <option key={grade}>{grade}</option>)}</select></label>}
        <label className="grid gap-1 text-xs font-semibold">Subject<select name="subject" defaultValue={filters.subject ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="">All available subjects</option>{subjectOptions.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
        {isAcademicAdmin && <label className="grid gap-1 text-xs font-semibold">Publication status<select name="status" defaultValue={filters.status ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="">All resources</option><option value="draft">Awaiting review</option><option value="published">Published</option></select></label>}
        <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Search title, topic or description<input name="q" defaultValue={filters.q ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" placeholder="Search resources" /></label>
        <button className="self-end rounded-lg bg-slate-800 px-4 py-2 text-sm font-bold text-white">Search</button>
      </form>

      {canUpload && <form action={uploadGradeLearningMaterial} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-3">
        <h2 className="font-bold text-slate-900 sm:col-span-2 xl:col-span-3">Upload learning material</h2>
        <label className="grid gap-1 text-sm font-semibold">Academic year<select name="academic_year_id" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select year</option>{years.filter((year) => uploadOptions.some((scope) => scope.academic_year_id === year.id)).map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Grade<select name="grade_level" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select grade</option>{availableGrades.map((grade) => <option key={grade}>{grade}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Subject<select name="subject_id" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select subject</option>{subjectOptions.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Resource category<select name="resource_type" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal">{categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Publication date<input name="publication_date" type="date" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2 xl:col-span-3">File (PDF, Word, PowerPoint or image; max 25 MB)<input name="file" type="file" required accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        {isAcademicAdmin
          ? <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2 xl:col-span-3"><input type="checkbox" name="publish_now" /> Publish resource immediately</label>
          : <p className="text-sm text-slate-600 sm:col-span-2 xl:col-span-3">New uploads are saved as drafts. A Super Admin reviews and publishes them from Super Admin → Learning materials.</p>}
        <button disabled={!uploadOptions.length} className="rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2 xl:col-span-3">Upload resource</button>
      </form>}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-4"><h2 className="font-bold text-slate-900">Learning resources</h2><p className="mt-1 text-xs text-slate-500">Most recent uploads are listed first. Download counts are not yet tracked.</p></div>
        {!visibleMaterials.length ? <p className="p-6 text-center text-sm text-slate-500">{role === 'student' && !studentSubjectIds.length ? 'No selected subjects are linked to your current enrollment.' : 'No learning resources match this account and its filters.'}</p> : (
          <ul className="divide-y divide-slate-100">{visibleMaterials.map((material, index) => {
            const canManage = isAcademicAdmin || (role === 'teacher' && material.created_by === user.id && material.academic_year_id !== null);
            const supportsPreview = material.mime_type === 'application/pdf' || material.mime_type === 'image/jpeg' || material.mime_type === 'image/png';
            const materialSubjectOptions = subjects.filter((subject) => scopes.some((scope) =>
              scope.academic_year_id === material.academic_year_id
              && scope.grade_level === material.grade_level
              && scope.subject_id === subject.id
            ));
            const currentSubjectAvailable = materialSubjectOptions.some((subject) => subject.id === material.subject_id);
            return <li key={material.id} className="space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  {index < 5 && <span className="mr-2 rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold uppercase text-amber-900">Recent</span>}
                  <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase ${material.published_at ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{material.published_at ? 'Published' : 'Draft'}</span>
                  <h3 className="mt-2 font-semibold text-slate-900">{subjectNames.get(material.subject_id) ?? 'Subject'}</h3>
                  <p className="mt-1 text-xs text-slate-500">{yearNames.get(material.academic_year_id ?? '') ?? 'Legacy year'} · {material.grade_level ?? 'Legacy class'} · {humanize(material.resource_type)} · {fileFormat(material.mime_type)} · {uploadedByLabel(material.created_by)} · uploaded {new Date(material.created_at).toLocaleDateString('en-KE')}{material.published_at ? ` · published ${new Date(material.published_at).toLocaleDateString('en-KE')}` : ''}</p>
                  {material.file_size_bytes && <p className="mt-1 text-xs text-slate-400">{formatBytes(material.file_size_bytes)}</p>}
                </div>
                {(role !== 'student' || material.published_at) && <div className="flex gap-2">{supportsPreview && <Link href={`/api/academic-materials/${material.id}`} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-navy hover:bg-slate-50">Preview</Link>}<Link href={`/api/academic-materials/${material.id}`} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-navy hover:bg-slate-50">Download</Link></div>}
              </div>
              {canManage && <div className="grid gap-3 border-t border-slate-100 pt-3 lg:grid-cols-[1fr_auto]">
                <form action={updateGradeLearningMaterial} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                  <input type="hidden" name="resource_id" value={material.id} />
                  <label className="grid gap-1 text-xs font-semibold">Subject<select name="subject_id" required defaultValue={material.subject_id} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal">
                    {!currentSubjectAvailable && <option value={material.subject_id}>{subjectNames.get(material.subject_id) ?? 'Current subject'} · not currently available</option>}
                    {materialSubjectOptions.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
                  </select></label>
                  <label className="grid gap-1 text-xs font-semibold">Category<select name="resource_type" defaultValue={material.resource_type} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal">{!categories.some(([value]) => value === material.resource_type) && <option value={material.resource_type}>{humanize(material.resource_type)} (existing)</option>}{categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                  <label className="grid gap-1 text-xs font-semibold">Replace file<input name="file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png" className="rounded-md border border-slate-300 px-2 py-1.5 text-xs font-normal" /></label>
                  <button className="w-fit rounded-md bg-slate-800 px-3 py-2 text-xs font-bold text-white">Save details</button>
                </form>
                <div className="flex flex-wrap items-start gap-2 lg:flex-col lg:items-end">
                  {isAcademicAdmin
                    ? <form action={setLearningMaterialPublication}><input type="hidden" name="resource_id" value={material.id} /><input type="hidden" name="is_published" value={String(!material.published_at)} /><button className="rounded-md border border-slate-300 px-3 py-2 text-xs font-bold">{material.published_at ? 'Unpublish' : 'Approve & publish'}</button></form>
                    : <span className="text-xs font-semibold text-slate-500">{material.published_at ? 'Published' : 'Awaiting academic review'}</span>}
                  <form action={deleteGradeLearningMaterial}><input type="hidden" name="resource_id" value={material.id} /><button className="rounded-md border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700">Delete</button></form>
                </div>
              </div>}
            </li>;
          })}</ul>
        )}
      </section>
    </div>
  );
}

function humanize(value: string) {
  return value.replaceAll('_', ' ');
}

function fileFormat(mimeType: string) {
  const names: Record<string, string> = {
    'application/pdf': 'PDF',
    'application/msword': 'DOC',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
    'application/vnd.ms-powerpoint': 'PPT',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PPTX',
    'image/jpeg': 'JPEG',
    'image/png': 'PNG',
  };
  return names[mimeType] ?? 'File';
}

function formatBytes(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
