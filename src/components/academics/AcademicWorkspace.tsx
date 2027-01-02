import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';
import type { LiveTableName } from '@/components/live/LiveRecordsView';
import LiveRecordsView from '@/components/live/LiveRecordsView';
import AssessmentManager from './AssessmentManager';
import AcademicDashboard from './AcademicDashboard';
import PublishedResultsView from './PublishedResultsView';
import AcademicReportsView from './AcademicReportsView';
import GradingScaleManager from './GradingScaleManager';
import GradeAssignmentWorkspace from './GradeAssignmentWorkspace';
import GradeLearningMaterialsWorkspace from './GradeLearningMaterialsWorkspace';
import {
  AcademicYearManager,
  GradeSubjectOfferingManager,
  GradeTeacherAllocationManager,
  SubjectManagement,
} from './GradeBasedAcademicManagers';
import { assignCurriculumSubject, createAcademicPathway, createAcademicTrack, updateAcademicClass } from '@/app/academics-admin/actions';
import CreateAcademicClassForm from './CreateAcademicClassForm';
import SubjectMultiSelect from './SubjectMultiSelect';
import PathwayTrackFields from './PathwayTrackFields';
import CurriculumSubjectAssignmentEditor from './CurriculumSubjectAssignmentEditor';
import ClassSupervisorForm from './ClassSupervisorForm';
import AcademicClassStatusForm from './AcademicClassStatusForm';
import PrintClassListButton from './PrintClassListButton';

const grades = ['Grade 10', 'Grade 11', 'Grade 12'];
type AcademicAdminRole = 'academics_admin' | 'system_super_admin';

export default async function AcademicWorkspace({
  section,
  gradeLevel,
  role = 'academics_admin',
  assessmentId,
  examId,
  academicYearId,
  assignmentFilters,
  reportSelection,
  teacherProfileId,
  subjectId,
  classId,
}: {
  section: string;
  gradeLevel: string;
  role?: AcademicAdminRole;
  assessmentId?: string;
  examId?: string;
  academicYearId?: string;
  teacherProfileId?: string;
  subjectId?: string;
  classId?: string;
  assignmentFilters?: { year?: string; term?: string; grade?: string; subject?: string; teacher?: string; status?: string; q?: string; classId?: string; assessmentId?: string };
  reportSelection?: { mode?: 'analysis' | 'reports'; year?: string; term?: string; grade?: string; examType?: string; subject?: string; student?: string; run?: string; action?: string };
}) {
  const grade = grades.includes(gradeLevel) ? gradeLevel : 'Grade 10';
  if (section === 'assessments') return <AssessmentManager role={role} gradeLevel={grade} filters={assignmentFilters} showCreationForm />;
  if (section === 'marks') return <AssessmentManager role={role} gradeLevel={grade} assessmentId={assessmentId} examId={examId} filters={assignmentFilters} />;
  if (section === 'grading') return <GradingScaleManager role={role} />;
  if (section === 'results') return <PublishedResultsView audience={role} reportSelection={reportSelection} />;
  if (section === 'assessment-report') return <PublishedResultsView audience={role} reportSelection={reportSelection} />;
  if (section === 'reports') return <AcademicReportsView filters={assignmentFilters ?? {}} role={role} />;
  if (section === 'resources') return <GradeLearningMaterialsWorkspace role={role} filters={assignmentFilters} />;
  if (section === 'assignments') return <GradeAssignmentWorkspace role={role} filters={assignmentFilters} />;
  if (section === 'academic-years') return <AcademicYearManager role={role} />;
  if (section === 'subjects') return <SubjectManagement role={role} />;
  if (section === 'performance' || section === 'assessment-progress' || section === 'subjects-performance') return <AcademicDashboard gradeLevel={grade} role={role} />;
  if (section === 'grades' || section === 'classes') return <GradeClassManager
    gradeLevel={section === 'grades' ? gradeLevel : grade}
    role={role}
    academicYearId={academicYearId}
    selectedClassId={classId}
  />;
  if (section === 'pathways') return <PathwayManager gradeLevel={grade} role={role} />;
  if (section === 'subject-allocations') return <GradeSubjectOfferingManager gradeLevel={grade} academicYearId={academicYearId} role={role} />;
  if (section === 'teacher-allocations') return <GradeTeacherAllocationManager gradeLevel={grade} academicYearId={academicYearId} teacherProfileId={teacherProfileId} subjectId={subjectId} role={role} />;

  const tables: Record<string, LiveTableName> = {
    'academic-years': 'academic_years',
    subjects: 'subjects',
    'teacher-allocations': 'teaching_assignments',
    outcomes: 'curriculum_learning_outcomes',
    competencies: 'learner_progress',
    coverage: 'curriculum_coverage',
    resources: 'learning_materials',
    assignments: 'assignment_records',
    submissions: 'assignment_submissions',
    calendar: 'events',
    'exam-timetable': 'timetable',
    approvals: 'approval_requests',
    announcements: 'announcements',
    settings: 'assessment_rubrics',
  };
  const table = tables[section];
  if (!table) notFound();
  return <LiveRecordsView role={role} title={`Academics · ${section.replaceAll('-', ' ')}`} table={table} backHref="/system-admin" gradeLevel={grade} />;
}

async function GradeClassManager({
  gradeLevel,
  role,
  academicYearId,
  selectedClassId,
}: {
  gradeLevel: string;
  role: AcademicAdminRole;
  academicYearId?: string;
  selectedClassId?: string;
}) {
  const { supabase } = await requireSchoolRole([role]);
  const [classResult, yearsResult] = await Promise.all([
    supabase.from('classes')
      .select('id,name,stream,grade_level,academic_year_id,class_teacher_profile_id,is_active')
      .order('name'),
    supabase.from('academic_years').select('id,name,is_current').order('name', { ascending: false }),
  ]);
  if (classResult.error) {
    if (classResult.error.code !== '42703' || !classResult.error.message.includes('is_active')) {
      throw new Error(`Could not load classes: ${classResult.error.message}`);
    }
  }
  if (yearsResult.error) throw new Error(`Could not load academic years: ${yearsResult.error.message}`);

  const schemaPending = !!classResult.error;
  const classRows = schemaPending
    ? (await supabase.from('classes')
      .select('id,name,stream,grade_level,academic_year_id,class_teacher_profile_id')
      .order('name'))
    : null;
  if (classRows?.error) throw new Error(`Could not load classes using the previous schema: ${classRows.error.message}`);
  const classes = schemaPending
    ? (classRows?.data ?? []).map((classRow) => ({ ...classRow, is_active: true }))
    : classResult.data ?? [];
  const yearRows = yearsResult.data ?? [];
  const selectedYearId = academicYearId === 'all'
    ? ''
    : yearRows.some((year) => year.id === academicYearId)
      ? academicYearId!
      : yearRows.find((year) => year.is_current)?.id ?? yearRows[0]?.id ?? '';
  const selectedGrade = grades.includes(gradeLevel) ? gradeLevel : 'All grades';
  const portalBase = role === 'system_super_admin' ? '/system-admin' : '/academics-admin';
  const visibleClasses = classes.filter((classRow) =>
    (!selectedYearId || classRow.academic_year_id === selectedYearId)
      && (selectedGrade === 'All grades' || classRow.grade_level === selectedGrade),
  );
  const supervisorsResult = await supabase.rpc('list_teacher_allocation_staff');
  if (supervisorsResult.error) throw new Error(`Could not load eligible class supervisors: ${supervisorsResult.error.message}`);
  const supervisors = (supervisorsResult.data ?? [])
    .filter((supervisor) =>
      ['teacher', 'principal_admin', 'deputy_principal'].includes(supervisor.role)
      && supervisor.is_active
      && supervisor.account_status === 'active'
      && (!('employment_status' in supervisor) || supervisor.employment_status === 'active'),
    )
    .map((supervisor) => ({ id: supervisor.id, full_name: supervisor.full_name, role: supervisor.role }));

  type ActiveStudent = {
    id: string;
    admission_number: string;
    first_name: string;
    middle_name: string | null;
    last_name: string;
    gender: string | null;
    class_id: string | null;
  };
  const activeStudents: ActiveStudent[] = [];
  let offset = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await supabase.from('students')
      .select('id,admission_number,first_name,middle_name,last_name,gender,class_id')
      .eq('status', 'active')
      .order('last_name')
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error(`Could not load active student population: ${error.message}`);
    const page = data ?? [];
    activeStudents.push(...page);
    if (page.length < pageSize) break;
    offset += pageSize;
  }

  const studentCounts = new Map<string, { boys: number; girls: number; total: number }>();
  const schoolTotals = { boys: 0, girls: 0, other: 0, total: activeStudents.length };
  for (const student of activeStudents) {
    const normalizedGender = student.gender?.trim().toLowerCase();
    if (normalizedGender === 'male') schoolTotals.boys += 1;
    else if (normalizedGender === 'female') schoolTotals.girls += 1;
    else schoolTotals.other += 1;
    if (!student.class_id) continue;
    const classCount = studentCounts.get(student.class_id) ?? { boys: 0, girls: 0, total: 0 };
    classCount.total += 1;
    if (normalizedGender === 'male') classCount.boys += 1;
    if (normalizedGender === 'female') classCount.girls += 1;
    studentCounts.set(student.class_id, classCount);
  }
  const selectedClass = visibleClasses.find((classRow) => classRow.id === selectedClassId);
  const selectedClassStudents = selectedClass
    ? activeStudents.filter((student) => student.class_id === selectedClass.id)
    : [];
  const activeClassTotals = visibleClasses.filter((classRow) => classRow.is_active).reduce((totals, classRow) => {
    const count = studentCounts.get(classRow.id);
    totals.boys += count?.boys ?? 0;
    totals.girls += count?.girls ?? 0;
    totals.total += count?.total ?? 0;
    return totals;
  }, { boys: 0, girls: 0, total: 0 });
  const visibleGradeLabel = selectedGrade === 'All grades' ? 'All grades' : selectedGrade;
  const selectedYearLabel = yearRows.find((year) => year.id === selectedYearId)?.name ?? 'All years';
  const createGrade = grades.includes(selectedGrade) ? selectedGrade : 'Grade 10';

  return (
    <div className="space-y-6">
      <header><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Grade management</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900">Grades and streams</h1><p className="mt-2 text-sm text-slate-600">Manage school classes, supervisors and current student lists. Archived classes and historic student records are preserved.</p></header>
      <section aria-label="Current student population" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total student population', value: schoolTotals.total },
          { label: 'Boys', value: schoolTotals.boys },
          { label: 'Girls', value: schoolTotals.girls },
          ...(schoolTotals.other ? [{ label: 'Other / unspecified', value: schoolTotals.other }] : []),
        ].map((metric) => <article key={metric.label} className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{metric.label}</p>
          <p className="mt-2 text-2xl font-extrabold text-navy">{metric.value.toLocaleString()}</p>
        </article>)}
      </section>
      {schemaPending && <section role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">The app cannot yet read class activation status. The production database has this field; refresh the page after the Supabase API schema cache is refreshed. Class creation and edits remain disabled until the request succeeds.</section>}
      <form method="get" action={`${portalBase}/grades`} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <label className="grid gap-1 text-xs font-semibold text-slate-600">Grade
          <select name="grade" defaultValue={selectedGrade} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900">
            <option>All grades</option>
            {grades.map((gradeOption) => <option key={gradeOption}>{gradeOption}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-600">Academic year
          <select name="year" defaultValue={academicYearId === 'all' ? 'all' : selectedYearId} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900">
            <option value="all">All years</option>
            {yearRows.map((year) => <option key={year.id} value={year.id}>{year.name}{year.is_current ? ' · Current' : ''}</option>)}
          </select>
        </label>
        <button className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white">Filter classes</button>
      </form>
      <CreateAcademicClassForm gradeLevel={createGrade} years={yearRows} disabled={schemaPending} />
      {!visibleClasses.some((classRow) => classRow.is_active) && <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">No active classes are configured for {visibleGradeLabel} in {selectedYearLabel}. Create a class above.</section>}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[1180px] border-collapse text-left text-sm">
          <thead className="border-b border-slate-300 bg-slate-50 text-xs uppercase text-slate-600"><tr><th className="p-4">Class / stream</th><th className="p-4">Boys</th><th className="p-4">Girls</th><th className="p-4">Students</th><th className="p-4">Class supervisor</th><th className="p-4">Status</th><th className="p-4">Remove</th><th className="p-4">Manage</th><th className="p-4">Class list</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {visibleClasses.map((classRow) => {
              const count = studentCounts.get(classRow.id) ?? { boys: 0, girls: 0, total: 0 };
              const classListHref = `${portalBase}/grades?grade=${encodeURIComponent(selectedGrade)}&year=${encodeURIComponent(academicYearId === 'all' ? 'all' : selectedYearId)}&class_id=${encodeURIComponent(classRow.id)}#class-list`;
              return <tr key={classRow.id} className={classRow.is_active ? 'even:bg-slate-50' : 'bg-slate-100 text-slate-600'}>
                <td className="p-4 font-semibold">{classRow.grade_level ?? 'Grade not set'} · {classRow.name}{classRow.stream ? ` · ${classRow.stream}` : ''}<span className="mt-1 block text-xs font-normal text-slate-500">{yearRows.find((year) => year.id === classRow.academic_year_id)?.name ?? 'Year unavailable'}</span></td>
                <td className="p-4">{count.boys}</td>
                <td className="p-4">{count.girls}</td>
                <td className="p-4 font-semibold">{count.total}</td>
                <td className="p-4"><ClassSupervisorForm classId={classRow.id} supervisorProfileId={classRow.class_teacher_profile_id} supervisors={supervisors} disabled={schemaPending || !classRow.is_active} /></td>
                <td className="p-4">{classRow.is_active ? 'Active' : 'Archived'}</td>
                <td className="p-4"><AcademicClassStatusForm classId={classRow.id} isActive={classRow.is_active} disabled={schemaPending} /></td>
                <td className="p-4">
                  <details className="relative min-w-[110px]">
                    <summary className="cursor-pointer list-none rounded-lg bg-navy px-3 py-2 text-center text-xs font-bold text-white">Manage</summary>
                    <div className="absolute right-0 z-10 mt-2 w-[min(34rem,85vw)] rounded-xl border border-slate-200 bg-white p-4 shadow-xl">
                      <p className="mb-3 text-sm font-bold text-slate-900">Manage class details</p>
                      <form action={updateAcademicClass} className="grid gap-2 sm:grid-cols-2">
                        <input type="hidden" name="class_id" value={classRow.id} />
                        <input type="hidden" name="is_active" value={String(classRow.is_active)} />
                        <label className="grid gap-1 text-xs font-semibold">Class name<input name="name" defaultValue={classRow.name} required minLength={2} maxLength={100} disabled={schemaPending} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal disabled:bg-slate-100" /></label>
                        <label className="grid gap-1 text-xs font-semibold">Stream / section<input name="stream" defaultValue={classRow.stream ?? ''} maxLength={100} disabled={schemaPending} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal disabled:bg-slate-100" /></label>
                        <label className="grid gap-1 text-xs font-semibold">Grade<select name="grade_level" defaultValue={classRow.grade_level || 'Grade 10'} disabled={schemaPending} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal disabled:bg-slate-100">{grades.map((gradeOption) => <option key={gradeOption}>{gradeOption}</option>)}</select></label>
                        <label className="grid gap-1 text-xs font-semibold">Academic year<select name="academic_year_id" defaultValue={classRow.academic_year_id} disabled={schemaPending} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal disabled:bg-slate-100">{yearRows.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</select></label>
                        <button disabled={schemaPending} className="rounded-md bg-navy px-3 py-2 text-xs font-bold text-white disabled:opacity-50 sm:col-span-2">Save class changes</button>
                      </form>
                    </div>
                  </details>
                </td>
                <td className="p-4"><Link href={classListHref} className="inline-flex whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800">Class list · {count.total}</Link></td>
              </tr>;
            })}
            {!visibleClasses.length && <tr><td colSpan={9} className="p-6 text-center text-slate-500">No class records match these grade and year filters. Create a class above or adjust the filters.</td></tr>}
          </tbody>
          {!!visibleClasses.length && <tfoot className="border-t border-slate-300 bg-slate-50 font-bold"><tr><td className="p-4">Active class totals</td><td className="p-4">{activeClassTotals.boys}</td><td className="p-4">{activeClassTotals.girls}</td><td className="p-4">{activeClassTotals.total}</td><td colSpan={5} className="p-4 text-xs font-normal text-slate-500">Totals include only active classes in the current filters. School population above counts all active students.</td></tr></tfoot>}
        </table>
      </div>
      {selectedClass && <section id="class-list" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <style>{`@media print { @page { size: A4 portrait; margin: 12mm; } body * { visibility: hidden !important; } #academic-class-list, #academic-class-list * { visibility: visible !important; } #academic-class-list { position: absolute; inset: 0 auto auto 0; width: 100%; margin: 0; padding: 18px; border: 0 !important; box-shadow: none !important; } #academic-class-list [data-print-hide] { display: none !important; } }`}</style>
        <div id="academic-class-list">
          <header className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-300 pb-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Student register · {selectedYearLabel}</p>
              <h2 className="mt-1 text-xl font-extrabold text-navy">{selectedClass.grade_level ?? 'Grade not set'} · {selectedClass.name}{selectedClass.stream ? ` · ${selectedClass.stream}` : ''}</h2>
              <p className="mt-1 text-sm text-slate-600">{selectedClassStudents.length} active students</p>
            </div>
            <div data-print-hide className="flex gap-2">
              <PrintClassListButton />
              <Link href={`${portalBase}/grades?grade=${encodeURIComponent(selectedGrade)}&year=${encodeURIComponent(academicYearId === 'all' ? 'all' : selectedYearId)}`} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-navy">Close list</Link>
            </div>
          </header>
          <div className="mt-4 overflow-x-auto rounded-lg border border-slate-300">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead className="bg-slate-50"><tr>{['No.', 'Admission number', 'Student name', 'Gender'].map((heading) => <th key={heading} className="border border-slate-300 px-3 py-2">{heading}</th>)}</tr></thead>
              <tbody>
                {selectedClassStudents.map((student, index) => <tr key={student.id}>
                  <td className="border border-slate-300 px-3 py-2">{index + 1}</td>
                  <td className="border border-slate-300 px-3 py-2 font-mono">{student.admission_number}</td>
                  <td className="border border-slate-300 px-3 py-2">{[student.first_name, student.middle_name, student.last_name].filter(Boolean).join(' ')}</td>
                  <td className="border border-slate-300 px-3 py-2 capitalize">{student.gender?.replaceAll('_', ' ') ?? 'Not recorded'}</td>
                </tr>)}
                {!selectedClassStudents.length && <tr><td colSpan={4} className="border border-slate-300 p-5 text-center text-slate-500">There are no active students currently listed in this class.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>}
      <p className="text-xs leading-5 text-slate-500">Archiving removes a class from active academic placement without deleting student records, marks or history. Classes with current enrolments must be cleared through the student placement workflow before archiving.</p>
    </div>
  );
}

export async function PathwayManager({ gradeLevel, role = 'academics_admin' }: { gradeLevel: string; role?: 'academics_admin' | 'system_super_admin' }) {
  const { supabase } = await requireSchoolRole([role]);
  const [pathwayResult, trackResult, subjectResult, assignmentResult, areaResult] = await Promise.all([
    supabase.from('academic_pathways').select('id,name,code,is_active').eq('is_active', true).order('name'),
    supabase.from('academic_tracks').select('id,name,code,pathway_id,grade_level').eq('grade_level', gradeLevel).eq('is_active', true).order('name'),
    supabase.from('subjects').select('id,name,code').order('name'),
    supabase.from('curriculum_subject_assignments').select('id,grade_level,subject_id,pathway_id,track_id,learning_area_id').eq('grade_level', gradeLevel),
    supabase.from('curriculum_learning_areas').select('id,name,grade_level').eq('grade_level', gradeLevel).order('name'),
  ]);
  if (pathwayResult.error) throw new Error(`Could not load pathways: ${pathwayResult.error.message}`);
  if (trackResult.error) throw new Error(`Could not load tracks: ${trackResult.error.message}`);
  if (subjectResult.error) throw new Error(`Could not load subjects: ${subjectResult.error.message}`);
  if (assignmentResult.error) throw new Error(`Could not load curriculum assignments: ${assignmentResult.error.message}`);
  if (areaResult.error) throw new Error(`Could not load learning areas: ${areaResult.error.message}`);
  const pathways = pathwayResult.data ?? [];
  const tracks = trackResult.data ?? [];
  const subjects = subjectResult.data ?? [];
  const assignments = assignmentResult.data ?? [];
  const areas = areaResult.data ?? [];
  const subjectById = new Map(subjects.map((subject) => [subject.id, subject.name]));
  const assignmentsBySubject = new Map<string, typeof assignments>();
  for (const assignment of assignments) {
    const subjectAssignments = assignmentsBySubject.get(assignment.subject_id) ?? [];
    subjectAssignments.push(assignment);
    assignmentsBySubject.set(assignment.subject_id, subjectAssignments);
  }
  const configuredSubjects = Array.from(assignmentsBySubject.entries())
    .sort(([firstSubjectId], [secondSubjectId]) =>
      (subjectById.get(firstSubjectId) ?? '').localeCompare(subjectById.get(secondSubjectId) ?? ''),
    );

  return (
    <div className="space-y-6">
      <header><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Academic pathways</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900">{gradeLevel} pathways and subject selection</h1><p className="mt-2 text-sm text-slate-600">Manage pathways, tracks and subject combinations for each learner cohort. The registry does not assume every learner studies every subject.</p></header>
      <div className="grid gap-5 xl:grid-cols-2">
        <form action={createAcademicPathway} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
          <h2 className="font-bold text-slate-900 sm:col-span-2">Add pathway</h2><input name="name" required maxLength={100} placeholder="Pathway name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><input name="code" required maxLength={20} placeholder="Unique code" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><button className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white sm:col-span-2">Save pathway</button>
        </form>
        <form action={createAcademicTrack} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
          <h2 className="font-bold text-slate-900 sm:col-span-2">Add grade track</h2><select name="pathway_id" required className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="">Select pathway</option>{pathways.map((pathway) => <option key={pathway.id} value={pathway.id}>{pathway.name}</option>)}</select><select name="grade_level" defaultValue={gradeLevel} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">{grades.map((gradeOption) => <option key={gradeOption}>{gradeOption}</option>)}</select><input name="name" required maxLength={100} placeholder="Track name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><input name="code" required maxLength={20} placeholder="Track code" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><button disabled={!pathways.length} className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">Save track</button>
        </form>
      </div>
      <form action={assignCurriculumSubject} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-4">
        <h2 className="font-bold text-slate-900 sm:col-span-2 xl:col-span-4">Map subjects to grade and pathway</h2>
        <select name="grade_level" defaultValue={gradeLevel} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">{grades.map((gradeOption) => <option key={gradeOption}>{gradeOption}</option>)}</select>
        <div className="grid gap-1"><span className="text-xs font-semibold text-slate-700">Subjects</span><SubjectMultiSelect name="subject_ids" subjects={subjects} /></div>
        <PathwayTrackFields pathways={pathways} tracks={tracks} />
        <select name="learning_area_id" aria-label="Learning area (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="">No learning area (optional)</option>{areas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</select>
        <p className="text-xs text-slate-500 sm:col-span-2 xl:col-span-4">Learning area is optional. Tracks are grouped by pathway; choose a pathway to narrow the list, or choose a track to set its pathway automatically. Leave both blank to make the subject available across the whole grade.</p>
        <button disabled={!subjects.length} className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2 xl:col-span-4">Assign selected subjects</button>
      </form>
      <section className="space-y-3">
        <div className="border-b border-slate-200 p-4"><h2 className="font-bold">Configured subjects · {gradeLevel}</h2></div>
        {!configuredSubjects.length ? <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">No pathway, track or learning-area subject assignments exist for this grade.</p> : (
          <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {configuredSubjects.map(([subjectId, subjectAssignments]) => (
              <details key={subjectId} className="rounded-xl border border-slate-200 bg-white p-4">
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{subjectById.get(subjectId) ?? 'Subject'}</span>
                  <span className="flex items-center gap-2 text-xs">
                    <span className="text-slate-600">{subjectAssignments.length} {subjectAssignments.length === 1 ? 'mapping' : 'mappings'}</span>
                    <span className="font-bold text-navy underline">Edit</span>
                  </span>
                </summary>
                <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
                  {subjectAssignments.map((assignment) => (
                    <CurriculumSubjectAssignmentEditor
                      key={assignment.id}
                      assignment={assignment}
                      pathways={pathways}
                      tracks={tracks}
                      learningAreas={areas}
                    />
                  ))}
                </div>
              </details>
            ))}
          </div>
        )}
      </section>
      <p className="text-xs leading-5 text-slate-500">Each subject is listed once; its separate mapping controls preserve every pathway, track or learning-area assignment. Edit a mapping to change its scope, or remove it explicitly. Grades and learning areas are read from the school database.</p>
    </div>
  );
}

