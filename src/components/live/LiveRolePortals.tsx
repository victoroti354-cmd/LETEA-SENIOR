import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';

export async function LiveTeacherPortal() {
  const { profile, supabase } = await requireSchoolRole(['teacher']);
  const [assignments, timetable, attendance, marks, materials] = await Promise.all([
    supabase.from('teaching_assignments').select('id,class_id,subject_id').eq('staff_profile_id', profile.id),
    supabase.from('timetable').select('id,weekday,starts_at,ends_at,room,class_id,subject_id').eq('teacher_profile_id', profile.id),
    supabase.from('attendance').select('id,student_id,attendance_date,status,note').limit(100),
    supabase.from('examination_marks').select('id,assessment_id,student_id,score').limit(100),
    supabase.from('learning_materials').select('id,title,published_at,storage_path').eq('created_by', profile.id).limit(100),
  ]);

  const failed = [assignments, timetable, attendance, marks, materials].find((result) => result.error);

  return (
    <>
      <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Teaching workspace</p>
      <h1 className="mt-2 text-3xl font-extrabold text-navy">My assigned school work</h1>
      {failed ? (
        <p role="alert" className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{failed.error?.message}</p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[
            ['Teaching assignments', assignments.count ?? assignments.data?.length ?? 0],
            ['Timetable entries', timetable.count ?? timetable.data?.length ?? 0],
            ['Attendance records', attendance.count ?? attendance.data?.length ?? 0],
            ['Marks visible', marks.count ?? marks.data?.length ?? 0],
            ['Learning materials', materials.count ?? materials.data?.length ?? 0],
          ].map(([label, value]) => (
            <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-sm text-slate-500">{label}</p>
              <p className="mt-2 text-2xl font-extrabold text-navy">{String(value)}</p>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

export async function LiveStudentPortal() {
  const { user, supabase } = await requireSchoolRole(['student']);
  const studentResult = await supabase.from('students')
    .select('id,admission_number,first_name,last_name,class_id,status')
    .eq('profile_id', user.id).maybeSingle();
  if (studentResult.error) {
    return <p role="alert" className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Could not load student profile: {studentResult.error.message}</p>;
  }
  const student = studentResult.data;
  if (!student) {
    return (
      <>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Learner workspace</p>
        <h1 className="mt-2 text-3xl font-extrabold text-navy">My school information</h1>
        <p className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">No learner profile is linked to this account yet. Ask the school administrator to verify your admission-number account.</p>
      </>
    );
  }

  const [classResult, attendanceResult, marksResult, selectionsResult, materialsResult, assignmentsResult] = await Promise.all([
    student.class_id
      ? supabase.from('classes').select('id,name,stream,grade_level,academic_year_id').eq('id', student.class_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase.from('attendance').select('id,attendance_date,status')
      .eq('student_id', student.id).order('attendance_date', { ascending: false }).limit(100),
    supabase.from('examination_marks').select('id,assessment_id,score,published_at')
      .eq('student_id', student.id).eq('workflow_status', 'published')
      .order('published_at', { ascending: false }).limit(100),
    supabase.from('student_subject_selections').select('subject_id,academic_year_id')
      .eq('student_id', student.id).eq('status', 'current'),
    supabase.from('learning_materials').select('id,title,subject_id')
      .not('published_at', 'is', null).limit(100),
    supabase.from('assignment_records').select('id,title,subject_id,due_at')
      .not('published_at', 'is', null).order('due_at', { ascending: true }).limit(100),
  ]);
  const failed = [classResult, attendanceResult, marksResult, selectionsResult, materialsResult, assignmentsResult]
    .find((result) => result.error);
  if (failed) {
    return <p role="alert" className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Could not load student academic information: {failed.error?.message}</p>;
  }

  const classRow = classResult.data;
  const subjectIds = Array.from(new Set((selectionsResult.data ?? [])
    .filter((selection) => !classRow || selection.academic_year_id === classRow.academic_year_id)
    .map((selection) => selection.subject_id)));
  const subjectsResult = subjectIds.length
    ? await supabase.from('subjects').select('id,name,code').in('id', subjectIds).order('name')
    : { data: [], error: null };
  if (subjectsResult.error) {
    return <p role="alert" className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Could not load enrolled subjects: {subjectsResult.error.message}</p>;
  }

  return (
    <>
      <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Learner workspace</p>
      <h1 className="mt-2 text-3xl font-extrabold text-navy">Welcome, {student.first_name}</h1>
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">My learner profile</p>
        <p className="mt-2 text-xl font-bold text-navy">{student.first_name} {student.last_name}</p>
        <p className="mt-1 text-sm text-slate-600">Admission number: {student.admission_number}</p>
        <p className="mt-1 text-sm text-slate-600">{classRow ? `${classRow.grade_level ?? 'Grade pending'} · ${classRow.name}${classRow.stream ? ` · ${classRow.stream}` : ''}` : 'Stream placement pending'}</p>
      </section>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ['Enrolled subjects', subjectsResult.data?.length ?? 0],
          ['Published results', marksResult.data?.length ?? 0],
          ['Learning materials', materialsResult.data?.length ?? 0],
          ['Available assignments', assignmentsResult.data?.length ?? 0],
          ['Attendance records', attendanceResult.data?.length ?? 0],
        ].map(([label, value]) => (
          <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-2 text-2xl font-extrabold text-navy">{String(value)}</p>
          </article>
        ))}
      </div>
      <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-bold text-slate-900">My subjects</h2><p className="mt-1 text-sm text-slate-500">Current selections from your academic enrollment.</p></div>
          <Link href="/student/subjects" className="text-sm font-bold text-navy underline">View subjects</Link>
        </div>
        {!subjectsResult.data?.length
          ? <p className="mt-4 text-sm text-slate-500">No current subject selections are recorded.</p>
          : <ul className="mt-4 flex flex-wrap gap-2">{subjectsResult.data.map((subject) => <li key={subject.id} className="rounded-full bg-slate-100 px-3 py-1.5 text-sm">{subject.name}</li>)}</ul>}
      </section>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <Link href="/student/results" className="rounded-xl border border-slate-200 bg-white p-4 text-sm font-bold text-navy hover:bg-slate-50">View published results</Link>
        <Link href="/student/performance" className="rounded-xl border border-slate-200 bg-white p-4 text-sm font-bold text-navy hover:bg-slate-50">Analyze my academic progress</Link>
        <Link href="/student/materials" className="rounded-xl border border-slate-200 bg-white p-4 text-sm font-bold text-navy hover:bg-slate-50">Browse learning materials</Link>
        <Link href="/student/assignments" className="rounded-xl border border-slate-200 bg-white p-4 text-sm font-bold text-navy hover:bg-slate-50">Open assignments</Link>
      </div>
    </>
  );
}

export async function LiveParentPortal() {
  const { profile, supabase } = await requireSchoolRole(['parent']);
  const linkResult = await supabase
    .from('student_guardians')
    .select('student_id,relationship')
    .eq('guardian_profile_id', profile.id);

  if (linkResult.error) {
    return (
      <>
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{linkResult.error.message}</p>
      </>
    );
  }

  const studentIds = (linkResult.data ?? []).map((link) => link.student_id);
  const [studentResult, feeResult, attendanceResult, marksResult] = studentIds.length
    ? await Promise.all([
        supabase.from('students').select('id,admission_number,first_name,last_name,class_id,status').in('id', studentIds),
        supabase.from('fee_accounts').select('id,student_id,amount_due_kes').in('student_id', studentIds),
        supabase.from('attendance').select('id,student_id,attendance_date,status,note').in('student_id', studentIds).limit(100),
        supabase.from('examination_marks').select('id,student_id,assessment_id,score').in('student_id', studentIds).limit(100),
      ])
    : [null, null, null, null];

  return (
    <>
      <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Family workspace</p>
      <h1 className="mt-2 text-3xl font-extrabold text-navy">My linked learners</h1>
      {studentIds.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">No learners are linked to this guardian account.</p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Linked learners', studentResult?.data?.length ?? 0],
            ['Fee accounts', feeResult?.data?.length ?? 0],
            ['Attendance entries', attendanceResult?.data?.length ?? 0],
            ['Assessment marks', marksResult?.data?.length ?? 0],
          ].map(([label, value]) => (
            <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-sm text-slate-500">{label}</p>
              <p className="mt-2 text-2xl font-extrabold text-navy">{String(value)}</p>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
