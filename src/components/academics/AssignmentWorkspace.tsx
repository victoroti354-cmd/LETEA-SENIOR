import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { createAssignment, gradeAssignmentSubmission, publishAssignment, submitAssignment } from '@/app/academics-admin/actions';

type AssignmentRole = 'teacher' | 'student' | 'parent';

export default async function AssignmentWorkspace({ role }: { role: AssignmentRole }) {
  const { user, supabase } = await requireSchoolRole([role]);
  let classIds: string[] = [];
  let pairs: Array<{ class_id: string; subject_id: string }> = [];
  let linkedStudentProfileIds: string[] = [];
  if (role === 'teacher') {
    const [teachingAssignments, classSubjects] = await Promise.all([
      supabase.from('teaching_assignments').select('class_id,subject_id').eq('staff_profile_id', user.id).limit(1000),
      supabase.from('class_subjects').select('class_id,subject_id').eq('teacher_profile_id', user.id).limit(1000),
    ]);
    if (teachingAssignments.error) throw new Error(`Could not load teacher assignments: ${teachingAssignments.error.message}`);
    if (classSubjects.error) throw new Error(`Could not load class subject allocation: ${classSubjects.error.message}`);
    const pairMap = new Map<string, { class_id: string; subject_id: string }>();
    for (const pair of [...(teachingAssignments.data ?? []), ...(classSubjects.data ?? [])]) pairMap.set(`${pair.class_id}:${pair.subject_id}`, pair);
    pairs = [...pairMap.values()];
    classIds = Array.from(new Set(pairs.map((pair) => pair.class_id)));
  } else if (role === 'student') {
    const { data: learner, error } = await supabase.from('students').select('class_id').eq('profile_id', user.id).maybeSingle();
    if (error) throw new Error(`Could not load student enrollment: ${error.message}`);
    if (learner?.class_id) classIds = [learner.class_id];
  } else {
    const { data: links, error } = await supabase.from('student_guardians').select('student_id').eq('guardian_profile_id', user.id);
    if (error) throw new Error(`Could not load guardian learner links: ${error.message}`);
    const studentIds = (links ?? []).map((link) => link.student_id);
    if (studentIds.length) {
      const { data: students, error: studentsError } = await supabase.from('students').select('class_id,profile_id').in('id', studentIds);
      if (studentsError) throw new Error(`Could not load linked learner classes: ${studentsError.message}`);
      classIds = Array.from(new Set((students ?? []).map((student) => student.class_id).filter((id): id is string => Boolean(id))));
      linkedStudentProfileIds = Array.from(new Set((students ?? []).map((student) => student.profile_id).filter((id): id is string => Boolean(id))));
    }
  }

  const classRowsResult = classIds.length
    ? await supabase.from('classes').select('id,name,stream,grade_level').in('id', classIds)
    : { data: [], error: null };
  if (classRowsResult.error) throw new Error(`Could not load assignment classes: ${classRowsResult.error.message}`);
  const classes = new Map((classRowsResult.data ?? []).map((row) => [row.id, row]));
  const subjectIds = Array.from(new Set(pairs.map((pair) => pair.subject_id)));
  const subjectsResult = subjectIds.length || role !== 'teacher'
    ? await supabase.from('subjects').select('id,name,code').order('name')
    : { data: [], error: null };
  if (subjectsResult.error) throw new Error(`Could not load subjects: ${subjectsResult.error.message}`);
  const subjects = new Map((subjectsResult.data ?? []).map((row) => [row.id, row.name]));
  const assignmentResult = classIds.length
    ? await supabase.from('assignment_records')
        .select('id,title,instructions,class_id,subject_id,created_by,due_at,issued_at,max_score,published_at,attachment_path')
        .in('class_id', classIds).order('due_at', { ascending: true }).limit(300)
    : { data: [], error: null };
  if (assignmentResult.error) throw new Error(`Could not load assignments: ${assignmentResult.error.message}`);
  const assignments = assignmentResult.data ?? [];
  const assignmentIds = assignments.map((assignment) => assignment.id);

  const submissionsResult = role === 'teacher' && assignmentIds.length
    ? await supabase.from('assignment_submissions')
    .select('id,assignment_id,student_profile_id,submission_text,storage_path,submitted_at,status,feedback,score,teacher_remarks')
        .in('assignment_id', assignmentIds).order('submitted_at', { ascending: true })
    : role === 'student' && assignmentIds.length
      ? await supabase.from('assignment_submissions')
          .select('id,assignment_id,student_profile_id,submission_text,storage_path,submitted_at,status,feedback,score,teacher_remarks')
          .eq('student_profile_id', user.id).in('assignment_id', assignmentIds)
      : role === 'parent' && assignmentIds.length && linkedStudentProfileIds.length
        ? await supabase.from('assignment_submissions')
            .select('id,assignment_id,student_profile_id,submission_text,storage_path,submitted_at,status,feedback,score,teacher_remarks')
            .in('student_profile_id', linkedStudentProfileIds).in('assignment_id', assignmentIds)
        : { data: [], error: null };
  if (submissionsResult.error) throw new Error(`Could not load assignment submissions: ${submissionsResult.error.message}`);
  const submissions = submissionsResult.data ?? [];
  const submissionByAssignment = new Map(submissions.map((submission) => [submission.assignment_id, submission]));

  let studentsByProfile = new Map<string, { first_name: string; last_name: string; admission_number: string }>();
  if (role === 'teacher' && submissions.length) {
    const profileIds = Array.from(new Set(submissions.map((submission) => submission.student_profile_id)));
    const { data: students, error } = await supabase.from('students').select('profile_id,first_name,last_name,admission_number').in('profile_id', profileIds);
    if (error) throw new Error(`Could not load submission learner details: ${error.message}`);
    studentsByProfile = new Map((students ?? []).filter((student): student is typeof student & { profile_id: string } => Boolean(student.profile_id))
      .map((student) => [student.profile_id, student]));
  }

  return (
    <div className="space-y-6">
      <header><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Assignment management</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900">{role === 'student' ? 'My assignments' : role === 'parent' ? 'Linked learners’ homework' : 'Assignments and submissions'}</h1><p className="mt-2 text-sm text-slate-600">Assignments and submissions are scoped to assigned classes and linked learner accounts.</p></header>

      {role === 'teacher' && <form action={createAssignment} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-3">
        <h2 className="font-bold sm:col-span-2 xl:col-span-3">Create assignment</h2>
        <label className="grid gap-1 text-sm font-semibold">Title<input name="title" required maxLength={150} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Class<select name="class_id" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select class</option>{classIds.map((id) => <option key={id} value={id}>{classes.get(id)?.grade_level} · {classes.get(id)?.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Subject<select name="subject_id" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select subject</option>{subjectIds.map((id) => <option key={id} value={id}>{subjects.get(id) ?? 'Subject'}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Deadline<input name="due_at" type="datetime-local" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Maximum marks (optional)<input name="max_score" type="number" min="0.01" max="10000" step="0.01" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Reference file (optional)<input name="attachment" type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2 xl:col-span-3">Instructions<textarea name="instructions" required rows={4} maxLength={10000} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2 xl:col-span-3"><input type="checkbox" name="publish_now" defaultChecked /> Publish assignment to learners now</label>
        <button type="submit" disabled={!pairs.length} className="rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2 xl:col-span-3">Save assignment</button>
      </form>}

      {!assignments.length ? <section className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">No assignments are available for this account.</section> : <div className="space-y-4">{assignments.map((assignment) => {
        const submission = submissionByAssignment.get(assignment.id);
        const assignmentSubmissions = role === 'teacher' ? submissions.filter((row) => row.assignment_id === assignment.id) : [];
        return <article key={assignment.id} className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{classes.get(assignment.class_id ?? '')?.grade_level} · {classes.get(assignment.class_id ?? '')?.name} · {subjects.get(assignment.subject_id) ?? 'Subject'}</p><h2 className="mt-1 text-lg font-bold text-slate-900">{assignment.title}</h2><p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{assignment.instructions}</p></div><div className="text-right text-xs text-slate-500"><p>{assignment.published_at ? 'Published' : 'Draft'}</p><p>{assignment.due_at ? `Due ${new Date(assignment.due_at).toLocaleString('en-KE')}` : 'No deadline'}</p>{assignment.max_score !== null && <p>Max marks: {assignment.max_score}</p>}</div></div>
          {assignment.attachment_path && <Link href={`/api/academic-assignments/${assignment.id}`} className="mt-3 inline-block text-xs font-bold text-navy underline">Download assignment file</Link>}
          {role === 'teacher' && !assignment.published_at && <form action={publishAssignment} className="mt-3"><input type="hidden" name="assignment_id" value={assignment.id} /><button className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">Publish assignment</button></form>}
          {role === 'student' && assignment.published_at && <div className="mt-4 border-t border-slate-100 pt-4">
            {submission ? <div className="rounded-lg bg-slate-50 p-3 text-sm"><p>Status: <strong className="capitalize">{submission.status}</strong>{submission.score !== null ? ` · ${submission.score}${assignment.max_score ? ` / ${assignment.max_score}` : ''}` : ''}</p>{submission.feedback && <p className="mt-1">Teacher feedback: {submission.feedback}</p>}{submission.storage_path && <Link href={`/api/assignment-submissions/${submission.id}`} className="mt-1 inline-block text-xs font-bold text-navy underline">Download my submitted file</Link>}{submission.status === 'returned' && <StudentSubmissionForm assignmentId={assignment.id} />}</div> : <StudentSubmissionForm assignmentId={assignment.id} />}
          </div>}
          {role === 'teacher' && <div className="mt-4 border-t border-slate-100 pt-4"><h3 className="font-semibold text-slate-800">Submissions ({assignmentSubmissions.length})</h3>{!assignmentSubmissions.length ? <p className="mt-2 text-sm text-slate-500">No learner submissions yet.</p> : <ul className="mt-3 divide-y divide-slate-100">{assignmentSubmissions.map((row) => {
            const student = studentsByProfile.get(row.student_profile_id);
            return <li key={row.id} className="py-3"><div className="flex flex-wrap justify-between gap-2 text-sm"><strong>{student ? `${student.first_name} ${student.last_name} · ${student.admission_number}` : 'Learner submission'}</strong><span className="capitalize text-slate-500">{row.status}{row.submitted_at ? ` · ${new Date(row.submitted_at).toLocaleString('en-KE')}` : ''}</span></div>{row.submission_text && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{row.submission_text}</p>}{row.storage_path && <Link href={`/api/assignment-submissions/${row.id}`} className="mt-1 inline-block text-xs font-bold text-navy underline">Download submitted work</Link>}{row.status === 'submitted' && <form action={gradeAssignmentSubmission} className="mt-3 grid gap-2 sm:grid-cols-[120px_1fr_auto_auto]"><input type="hidden" name="submission_id" value={row.id} /><input type="number" name="score" min="0" max={assignment.max_score ?? undefined} step="0.01" placeholder="Score" aria-label="Score" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" /><input name="feedback" maxLength={2000} placeholder="Feedback" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" /><select name="status" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"><option value="returned">Return for corrections</option><option value="accepted">Accept</option></select><button className="rounded-md bg-navy px-3 py-1.5 text-xs font-bold text-white">Save review</button></form>}</li>;
          })}</ul>}</div>}
          {role === 'parent' && <div className="mt-4 border-t border-slate-100 pt-3">
            <p className="text-xs font-semibold text-slate-600">Linked learner completion</p>
            {linkedStudentProfileIds.map((profileId) => {
              const status = submissions.find((row) => row.assignment_id === assignment.id && row.student_profile_id === profileId);
              return <p key={profileId} className="mt-1 text-xs text-slate-600">Learner: {status ? `${status.status}${status.score !== null ? ` · score ${status.score}` : ''}${status.feedback ? ` · ${status.feedback}` : ''}` : 'No submission recorded'}</p>;
            })}
          </div>}
        </article>;
      })}</div>}
    </div>
  );
}

function StudentSubmissionForm({ assignmentId }: { assignmentId: string }) {
  return <form action={submitAssignment} className="mt-3 space-y-2"><input type="hidden" name="assignment_id" value={assignmentId} /><label className="grid gap-1 text-sm font-semibold text-slate-700">Your response<textarea name="submission_text" maxLength={10000} rows={4} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label><label className="grid gap-1 text-sm font-semibold text-slate-700">Completed work (PDF, Word, JPEG or PNG)<input type="file" name="submission_file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label><button className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white">Submit assignment</button></form>;
}
