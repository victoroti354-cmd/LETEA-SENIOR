import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';
import {
  createGradeAssignment,
  editGradeAssignment,
  gradeAssignmentSubmission,
  publishAssignment,
  submitGradeAssignment,
} from '@/app/academics-admin/actions';

type AssignmentRole = 'teacher' | 'student' | 'parent' | 'academics_admin' | 'system_super_admin';
type AssignmentFilters = {
  year?: string;
  term?: string;
  grade?: string;
  subject?: string;
  teacher?: string;
  status?: string;
  q?: string;
};

const grades = ['Grade 10', 'Grade 11', 'Grade 12'];
const assignmentTypes = [
  ['written', 'Written assignment'],
  ['homework', 'Homework'],
  ['research_project', 'Research project'],
  ['practical', 'Practical activity'],
  ['revision', 'Revision exercise'],
  ['worksheet', 'Worksheet'],
  ['group_project', 'Group project'],
  ['other', 'Other'],
];

export default async function GradeAssignmentWorkspace({
  role,
  filters = {},
}: {
  role: AssignmentRole;
  filters?: AssignmentFilters;
}) {
  const { user, supabase } = await requireSchoolRole([role]);
  const isAcademicAdmin = role === 'academics_admin' || role === 'system_super_admin';
  const [assignmentResult, yearResult, termResult, subjectResult, teacherResult, allocationResult] = await Promise.all([
    supabase.from('assignment_records')
      .select('id,class_id,academic_year_id,grade_level,term_id,subject_id,created_by,title,topic,assignment_type,submission_type,instructions,due_at,issued_at,max_score,attachment_path,published_at')
      .order('issued_at', { ascending: false }).limit(500),
    supabase.from('academic_years').select('id,name,is_current').order('name', { ascending: false }),
    supabase.from('terms').select('id,academic_year_id,name,starts_on,ends_on').order('name'),
    supabase.from('subjects').select('id,name,code').order('name'),
    isAcademicAdmin
      ? supabase.from('profiles').select('id,full_name').eq('role', 'teacher').order('full_name')
      : Promise.resolve({ data: [], error: null }),
    role === 'teacher'
      ? supabase.from('grade_teacher_allocations')
          .select('academic_year_id,grade_level,subject_id').eq('teacher_profile_id', user.id).eq('status', 'active')
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (assignmentResult.error) throw new Error(`Could not load assignments: ${assignmentResult.error.message}`);
  if (yearResult.error) throw new Error(`Could not load academic years: ${yearResult.error.message}`);
  if (termResult.error) throw new Error(`Could not load academic terms: ${termResult.error.message}`);
  if (subjectResult.error) throw new Error(`Could not load subjects: ${subjectResult.error.message}`);
  if (teacherResult.error) throw new Error(`Could not load teacher details: ${teacherResult.error.message}`);
  if (allocationResult.error) throw new Error(`Could not load teacher responsibilities: ${allocationResult.error.message}`);

  const years = yearResult.data ?? [];
  const terms = termResult.data ?? [];
  const subjects = subjectResult.data ?? [];
  const teachers = teacherResult.data ?? [];
  const yearNames = new Map(years.map((year) => [year.id, year.name]));
  const termNames = new Map(terms.map((term) => [term.id, term.name]));
  const subjectNames = new Map(subjects.map((subject) => [subject.id, subject.name]));
  const teacherNames = new Map(teachers.map((teacher) => [teacher.id, teacher.full_name]));
  const classIds = Array.from(new Set((assignmentResult.data ?? []).map((assignment) => assignment.class_id).filter((id): id is string => Boolean(id))));
  const classResult = classIds.length
    ? await supabase.from('classes').select('id,name,grade_level,academic_year_id').in('id', classIds)
    : { data: [], error: null };
  if (classResult.error) throw new Error(`Could not load legacy class labels: ${classResult.error.message}`);
  const classes = new Map((classResult.data ?? []).map((classRow) => [classRow.id, classRow]));

  let studentProfileIds: string[] = [];
  let ownEnrollment: { grade: string | null; yearId: string | null; subjectIds: string[] } | null = null;
  if (role === 'student') {
    const { data: learner, error } = await supabase.from('students').select('id,class_id').eq('profile_id', user.id).maybeSingle();
    if (error) throw new Error(`Could not load student enrollment: ${error.message}`);
    if (learner) {
      const [learnerClass, selections] = await Promise.all([
        learner.class_id
          ? supabase.from('classes').select('grade_level,academic_year_id').eq('id', learner.class_id).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        supabase.from('student_subject_selections').select('subject_id,academic_year_id').eq('student_id', learner.id).eq('status', 'current'),
      ]);
      if (learnerClass.error) throw new Error(`Could not load student grade: ${learnerClass.error.message}`);
      if (selections.error) throw new Error(`Could not load student subject enrollment: ${selections.error.message}`);
      ownEnrollment = {
        grade: learnerClass.data?.grade_level ?? null,
        yearId: learnerClass.data?.academic_year_id ?? null,
        subjectIds: (selections.data ?? []).filter((selection) => selection.academic_year_id === learnerClass.data?.academic_year_id).map((selection) => selection.subject_id),
      };
    }
    studentProfileIds = [user.id];
  } else if (role === 'parent') {
    const { data: links, error } = await supabase.from('student_guardians').select('student_id').eq('guardian_profile_id', user.id);
    if (error) throw new Error(`Could not load linked learners: ${error.message}`);
    const linkedIds = (links ?? []).map((link) => link.student_id);
    if (linkedIds.length) {
      const { data, error: studentsError } = await supabase.from('students').select('profile_id').in('id', linkedIds);
      if (studentsError) throw new Error(`Could not load linked student accounts: ${studentsError.message}`);
      studentProfileIds = (data ?? []).map((student) => student.profile_id).filter((id): id is string => Boolean(id));
    }
  }

  let visibleAssignments = assignmentResult.data ?? [];
  if (role === 'student' && ownEnrollment) {
    visibleAssignments = visibleAssignments.filter((assignment) => {
      if (assignment.academic_year_id) {
        return assignment.academic_year_id === ownEnrollment?.yearId
          && assignment.grade_level === ownEnrollment.grade
          && ownEnrollment.subjectIds.includes(assignment.subject_id);
      }
      const legacyClass = assignment.class_id ? classes.get(assignment.class_id) : null;
      return assignment.published_at !== null && legacyClass?.grade_level === ownEnrollment?.grade;
    });
  }
  if (filters.year) visibleAssignments = visibleAssignments.filter((assignment) => assignment.academic_year_id === filters.year || (!assignment.academic_year_id && assignment.class_id && classes.get(assignment.class_id)?.academic_year_id === filters.year));
  if (filters.grade) visibleAssignments = visibleAssignments.filter((assignment) => assignment.grade_level === filters.grade || (!assignment.grade_level && assignment.class_id && classes.get(assignment.class_id)?.grade_level === filters.grade));
  if (filters.term) visibleAssignments = visibleAssignments.filter((assignment) => assignment.term_id === filters.term);
  if (filters.subject) visibleAssignments = visibleAssignments.filter((assignment) => assignment.subject_id === filters.subject);
  if (filters.teacher) visibleAssignments = visibleAssignments.filter((assignment) => assignment.created_by === filters.teacher);
  if (filters.status === 'published') visibleAssignments = visibleAssignments.filter((assignment) => Boolean(assignment.published_at));
  if (filters.status === 'draft') visibleAssignments = visibleAssignments.filter((assignment) => !assignment.published_at);
  if (filters.q) {
    const search = filters.q.trim().toLowerCase();
    visibleAssignments = visibleAssignments.filter((assignment) =>
      [assignment.title, assignment.topic, assignment.instructions].some((value) => value?.toLowerCase().includes(search)));
  }

  const assignmentIds = visibleAssignments.map((assignment) => assignment.id);
  const submissionsResult = assignmentIds.length && (role === 'teacher' || isAcademicAdmin)
    ? await supabase.from('assignment_submissions')
        .select('id,assignment_id,student_id,student_profile_id,submission_text,storage_path,submitted_at,status,feedback,score,teacher_remarks,is_late')
        .in('assignment_id', assignmentIds).order('submitted_at', { ascending: true })
    : assignmentIds.length && role === 'student'
      ? await supabase.from('assignment_submissions')
          .select('id,assignment_id,student_id,student_profile_id,submission_text,storage_path,submitted_at,status,feedback,score,teacher_remarks,is_late')
          .eq('student_profile_id', user.id).in('assignment_id', assignmentIds)
      : assignmentIds.length && role === 'parent' && studentProfileIds.length
        ? await supabase.from('assignment_submissions')
            .select('id,assignment_id,student_id,student_profile_id,submission_text,storage_path,submitted_at,status,feedback,score,teacher_remarks,is_late')
            .in('student_profile_id', studentProfileIds).in('assignment_id', assignmentIds)
        : { data: [], error: null };
  if (submissionsResult.error) throw new Error(`Could not load assignment submissions: ${submissionsResult.error.message}`);
  const submissions = submissionsResult.data ?? [];
  const submissionsByAssignment = new Map<string, typeof submissions>();
  for (const submission of submissions) {
    const rows = submissionsByAssignment.get(submission.assignment_id) ?? [];
    rows.push(submission);
    submissionsByAssignment.set(submission.assignment_id, rows);
  }

  const [studentsResult, allocatedSubjectResult] = await Promise.all([
    (role === 'teacher' || isAcademicAdmin) && assignmentIds.length
      ? supabase.rpc('list_assignment_submission_learners', { target_assignment_ids: assignmentIds })
      : Promise.resolve({ data: [], error: null }),
    role === 'teacher' && (allocationResult.data ?? []).length
      ? supabase.from('subjects').select('id,name,code').in('id', Array.from(new Set((allocationResult.data ?? []).map((row) => row.subject_id))))
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (studentsResult.error) throw new Error(`Could not load submission learner details: ${studentsResult.error.message}`);
  if (allocatedSubjectResult.error) throw new Error(`Could not load allocated subject names: ${allocatedSubjectResult.error.message}`);
  const studentNames = new Map((studentsResult.data ?? []).map((student) =>
    [student.student_profile_id, `${student.first_name} ${student.last_name} · ${student.admission_number}`]));

  const availableYears = role === 'teacher' ? new Set((allocationResult.data ?? []).map((allocation) => allocation.academic_year_id)) : null;
  const teacherAllocations = allocationResult.data ?? [];
  const activeAssignments = visibleAssignments.filter((assignment) => !assignment.published_at).length;
  const publishedAssignments = visibleAssignments.filter((assignment) => Boolean(assignment.published_at)).length;
  const pendingSubmissions = submissions.filter((submission) => submission.status === 'submitted').length;
  const lateSubmissions = submissions.filter((submission) => submission.is_late).length;
  const markedSubmissions = submissions.filter((submission) => submission.score !== null || submission.status === 'accepted').length;
  const isTeacher = role === 'teacher';
  const isLearner = role === 'student';

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Grade-based assignments</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">{isLearner ? 'My assignments' : role === 'parent' ? 'Linked learners’ assignments' : 'Assignments and submissions'}</h1>
        <p className="mt-2 text-sm text-slate-600">Assignments are associated with an academic year, grade and subject. Learner access follows their current grade and subject enrollment.</p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {[
          ['Total', visibleAssignments.length],
          ['Published', publishedAssignments],
          ['Drafts', activeAssignments],
          ['Pending marking', pendingSubmissions],
          ['Late', lateSubmissions],
          ['Marked', markedSubmissions],
        ].map(([label, count]) => <article key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold text-slate-500">{String(label)}</p><p className="mt-1 text-2xl font-extrabold text-slate-900">{String(count)}</p></article>)}
      </section>

      <form method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid gap-1 text-xs font-semibold">Academic year<select name="year" defaultValue={filters.year ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="">All years</option>{years.filter((year) => !availableYears || availableYears.has(year.id)).map((year) => <option key={year.id} value={year.id}>{year.name}{year.is_current ? ' · Active' : ''}</option>)}</select></label>
        <label className="grid gap-1 text-xs font-semibold">Grade<select name="grade" defaultValue={filters.grade ?? (isLearner ? ownEnrollment?.grade ?? '' : '')} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="">All grades</option>{grades.map((grade) => <option key={grade}>{grade}</option>)}</select></label>
        <label className="grid gap-1 text-xs font-semibold">Subject<select name="subject" defaultValue={filters.subject ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="">All subjects</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
        <label className="grid gap-1 text-xs font-semibold">Term<select name="term" defaultValue={filters.term ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="">All terms</option>{terms.map((term) => <option key={term.id} value={term.id}>{yearNames.get(term.academic_year_id)} · {term.name}</option>)}</select></label>
        {isAcademicAdmin && <label className="grid gap-1 text-xs font-semibold">Teacher<select name="teacher" defaultValue={filters.teacher ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="">All teachers</option>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.full_name}</option>)}</select></label>}
        {!isLearner && <label className="grid gap-1 text-xs font-semibold">Publication<select name="status" defaultValue={filters.status ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option></select></label>}
        <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Search<input name="q" defaultValue={filters.q ?? ''} placeholder="Title, topic or instructions" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
        <button className="self-end rounded-lg bg-slate-800 px-4 py-2 text-sm font-bold text-white">Apply filters</button>
      </form>

      {isTeacher && <form action={createGradeAssignment} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-3">
        <h2 className="font-bold text-slate-900 sm:col-span-2 xl:col-span-3">Create assignment</h2>
        <label className="grid gap-1 text-sm font-semibold">Academic year<select name="academic_year_id" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select year</option>{years.filter((year) => availableYears?.has(year.id)).map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Grade<select name="grade_level" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select grade</option>{Array.from(new Set(teacherAllocations.map((allocation) => allocation.grade_level))).map((grade) => <option key={grade}>{grade}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Subject<select name="subject_id" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select subject</option>{(allocatedSubjectResult.data ?? []).map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Term<select name="term_id" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select term</option>{terms.map((term) => <option key={term.id} value={term.id}>{yearNames.get(term.academic_year_id)} · {term.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Assignment type<select name="assignment_type" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal">{assignmentTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Submission type<select name="submission_type" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="file_or_text">File or written response</option><option value="file">File upload required</option><option value="text">Written response required</option></select></label>
        <label className="grid gap-1 text-sm font-semibold">Topic<input name="topic" maxLength={150} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Title<input name="title" required maxLength={150} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Issue date<input name="issued_at" type="datetime-local" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Submission deadline<input name="due_at" type="datetime-local" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Maximum marks<input name="max_score" type="number" min="0.01" max="10000" step="0.01" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Attachment<input name="attachment" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2 xl:col-span-3">Instructions<textarea name="instructions" required rows={4} maxLength={10000} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2 xl:col-span-3"><input type="checkbox" name="publish_now" /> Publish assignment to learners now</label>
        <button disabled={!teacherAllocations.length} className="rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2 xl:col-span-3">Save assignment</button>
      </form>}

      {!visibleAssignments.length ? <section className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">No assignments match this account and its filters.</section> : (
        <div className="space-y-4">{visibleAssignments.map((assignment) => {
          const submissionRows = submissionsByAssignment.get(assignment.id) ?? [];
          const ownSubmission = submissionRows.find((row) => row.student_profile_id === user.id);
          const grade = assignment.grade_level ?? (assignment.class_id ? classes.get(assignment.class_id)?.grade_level : null);
          const yearId = assignment.academic_year_id ?? (assignment.class_id ? classes.get(assignment.class_id)?.academic_year_id : null);
          return <article key={assignment.id} className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{yearNames.get(yearId ?? '') ?? 'Academic year not set'} · {grade ?? 'Grade not set'} · {subjectNames.get(assignment.subject_id) ?? 'Subject'}{assignment.term_id ? ` · ${termNames.get(assignment.term_id) ?? 'Term'}` : ''}</p>
                <h2 className="mt-1 text-lg font-bold text-slate-900">{assignment.title}</h2>
                {assignment.topic && <p className="mt-1 text-xs font-semibold text-slate-500">Topic: {assignment.topic}</p>}
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{assignment.instructions}</p>
              </div>
              <div className="text-right text-xs text-slate-500"><p>{assignment.published_at ? 'Published' : 'Draft'}</p><p>{assignment.due_at ? `Due ${new Date(assignment.due_at).toLocaleString('en-KE')}` : 'No deadline'}</p><p>{assignment.max_score !== null ? `Max marks: ${assignment.max_score}` : 'Marks not specified'}</p><p>Teacher: {teacherNames.get(assignment.created_by) ?? 'Staff'}</p></div>
            </div>
            {assignment.attachment_path && <Link href={`/api/academic-assignments/${assignment.id}`} className="mt-3 inline-block text-xs font-bold text-navy underline">Download assignment file</Link>}
            {isTeacher && assignment.created_by === user.id && !assignment.published_at && assignment.academic_year_id && <details className="mt-3 rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer text-xs font-bold text-navy">Edit draft</summary><form action={editGradeAssignment} className="mt-3 grid gap-3 sm:grid-cols-2"><input type="hidden" name="assignment_id" value={assignment.id} /><label className="grid gap-1 text-xs font-semibold">Title<input name="title" required maxLength={150} defaultValue={assignment.title} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal" /></label><label className="grid gap-1 text-xs font-semibold">Topic<input name="topic" maxLength={150} defaultValue={assignment.topic ?? ''} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal" /></label><label className="grid gap-1 text-xs font-semibold">Term<select name="term_id" required defaultValue={assignment.term_id ?? ''} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal">{terms.filter((term) => term.academic_year_id === assignment.academic_year_id).map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}</select></label><label className="grid gap-1 text-xs font-semibold">Assignment type<select name="assignment_type" defaultValue={assignment.assignment_type} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal">{assignmentTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="grid gap-1 text-xs font-semibold">Submission type<select name="submission_type" defaultValue={assignment.submission_type} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal"><option value="file_or_text">File or written response</option><option value="file">File upload required</option><option value="text">Written response required</option></select></label><label className="grid gap-1 text-xs font-semibold">Deadline<input name="due_at" type="datetime-local" defaultValue={assignment.due_at ? new Date(assignment.due_at).toISOString().slice(0, 16) : ''} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal" /></label><label className="grid gap-1 text-xs font-semibold">Maximum marks<input name="max_score" type="number" min="0.01" max="10000" step="0.01" defaultValue={assignment.max_score ?? ''} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal" /></label><label className="grid gap-1 text-xs font-semibold sm:col-span-2">Instructions<textarea name="instructions" required maxLength={10000} rows={3} defaultValue={assignment.instructions ?? ''} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal" /></label><button className="w-fit rounded-md bg-slate-800 px-3 py-2 text-xs font-bold text-white">Save draft</button></form></details>}
            {isTeacher && !assignment.published_at && <form action={publishAssignment} className="mt-3"><input type="hidden" name="assignment_id" value={assignment.id} /><button className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">Publish assignment</button></form>}
            {isLearner && assignment.published_at && <div className="mt-4 border-t border-slate-100 pt-4">
              {ownSubmission ? <div className="rounded-lg bg-slate-50 p-3 text-sm"><p>Status: <strong className="capitalize">{ownSubmission.status}</strong>{ownSubmission.is_late ? ' · Late' : ''}{ownSubmission.score !== null ? ` · ${ownSubmission.score}${assignment.max_score ? ` / ${assignment.max_score}` : ''}` : ''}</p>{ownSubmission.feedback && <p className="mt-1">Teacher feedback: {ownSubmission.feedback}</p>}{ownSubmission.storage_path && <Link href={`/api/assignment-submissions/${ownSubmission.id}`} className="mt-1 inline-block text-xs font-bold text-navy underline">Download my submitted file</Link>}{ownSubmission.status === 'returned' && <StudentSubmissionForm assignmentId={assignment.id} />}</div> : <StudentSubmissionForm assignmentId={assignment.id} />}
            </div>}
            {(isTeacher || isAcademicAdmin) && <div className="mt-4 border-t border-slate-100 pt-4"><h3 className="font-semibold text-slate-800">Submissions ({submissionRows.length})</h3>{!submissionRows.length ? <p className="mt-2 text-sm text-slate-500">No learner submissions yet.</p> : <ul className="mt-3 divide-y divide-slate-100">{submissionRows.map((row) => <li key={row.id} className="py-3"><div className="flex flex-wrap justify-between gap-2 text-sm"><strong>{studentNames.get(row.student_profile_id) ?? 'Learner submission'}</strong><span className="capitalize text-slate-500">{row.status}{row.is_late ? ' · Late' : ''}{row.submitted_at ? ` · ${new Date(row.submitted_at).toLocaleString('en-KE')}` : ''}</span></div>{row.submission_text && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{row.submission_text}</p>}{row.storage_path && <Link href={`/api/assignment-submissions/${row.id}`} className="mt-1 inline-block text-xs font-bold text-navy underline">Download submitted work</Link>}{isTeacher && row.status === 'submitted' && <form action={gradeAssignmentSubmission} className="mt-3 grid gap-2 sm:grid-cols-[120px_1fr_auto_auto]"><input type="hidden" name="submission_id" value={row.id} /><input type="number" name="score" min="0" max={assignment.max_score ?? undefined} step="0.01" placeholder="Score" aria-label="Score" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" /><input name="feedback" maxLength={2000} placeholder="Feedback" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" /><select name="status" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"><option value="returned">Return for corrections</option><option value="accepted">Accept</option></select><button className="rounded-md bg-navy px-3 py-1.5 text-xs font-bold text-white">Save review</button></form>}</li>)}</ul>}</div>}
            {role === 'parent' && <div className="mt-4 border-t border-slate-100 pt-3"><p className="text-xs font-semibold text-slate-600">Linked learner completion</p>{studentProfileIds.map((profileId) => { const status = submissionRows.find((row) => row.student_profile_id === profileId); return <p key={profileId} className="mt-1 text-xs text-slate-600">Learner: {status ? `${status.status}${status.is_late ? ' · late' : ''}${status.score !== null ? ` · score ${status.score}` : ''}${status.feedback ? ` · ${status.feedback}` : ''}` : 'No submission recorded'}</p>; })}</div>}
          </article>;
        })}</div>
      )}
    </div>
  );
}

function StudentSubmissionForm({ assignmentId }: { assignmentId: string }) {
  return <form action={submitGradeAssignment} className="mt-3 space-y-2"><input type="hidden" name="assignment_id" value={assignmentId} /><label className="grid gap-1 text-sm font-semibold text-slate-700">Your response<textarea name="submission_text" maxLength={10000} rows={4} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label><label className="grid gap-1 text-sm font-semibold text-slate-700">Completed work (PDF, Word, PowerPoint or image)<input type="file" name="submission_file" accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label><button className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white">Submit assignment</button></form>;
}
