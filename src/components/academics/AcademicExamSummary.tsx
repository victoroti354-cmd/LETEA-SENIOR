import { requireSchoolRole } from '@/lib/supabase/auth';
import { calculateMeritListMetrics, groupRowsBy } from '@/lib/academic-performance';
import AcademicExamSummaryActions from './AcademicExamSummaryActions';
import SchoolReportMasthead from './SchoolReportMasthead';

function abbreviatedSubjectName(name: string, code: string): string {
  const subjectWords = name.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const isMathematics = subjectWords.some((word) => ['math', 'maths', 'mathematics'].includes(word));
  if (isMathematics && subjectWords.some((word) => word === 'core')) return 'Core Maths';
  if (isMathematics && subjectWords.some((word) => word === 'essential')) return 'ESS Math';

  const shortCode = code.replace(/[^a-z0-9]/gi, '').toUpperCase();
  if (shortCode) return shortCode.slice(0, 6);
  const words = name.match(/[a-z0-9]+/gi) ?? [];
  return words.length > 1
    ? words.map((word) => word[0]).join('').slice(0, 6).toUpperCase()
    : (words[0] ?? 'SUB').slice(0, 3).toUpperCase();
}

export default async function AcademicExamSummary({ examId }: { examId: string }) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const { data: exam, error: examError } = await supabase.from('academic_exams')
    .select('id,name,class_id,grade_level,examination_kind,workflow_status').eq('id', examId).single();
  if (examError) throw new Error(`Could not load the exam summary: ${examError.message}`);
  if (exam.workflow_status !== 'published') return null;

  const { data: assessments, error: assessmentsError } = await supabase.from('assessments')
    .select('id,subject_id,max_score,class_id,term_id').eq('exam_id', exam.id).order('subject_id');
  if (assessmentsError) throw new Error(`Could not load exam subjects: ${assessmentsError.message}`);
  const assessmentRows = assessments ?? [];
  if (!assessmentRows.length) return null;
  const assessmentIds = assessmentRows.map((assessment) => assessment.id);
  const subjectIds = Array.from(new Set(assessmentRows.map((assessment) => assessment.subject_id)));
  const classIds = Array.from(new Set(assessmentRows.map((assessment) => assessment.class_id)));
  const termIds = Array.from(new Set(assessmentRows.map((assessment) => assessment.term_id)));
  const [subjectsResult, rosterResult, marksResult, classesResult, termsResult] = await Promise.all([
    supabase.from('subjects').select('id,name,code').in('id', subjectIds),
    supabase.from('assessment_student_roster').select('assessment_id,student_id').in('assessment_id', assessmentIds),
    supabase.from('examination_marks')
      .select('assessment_id,student_id,score,grade_label,grade_points', { count: 'exact' })
      .in('assessment_id', assessmentIds).eq('workflow_status', 'published').order('id').limit(5000),
    supabase.from('classes').select('id,name,stream,grade_level,academic_year_id').in('id', classIds),
    supabase.from('terms').select('id,name,academic_year_id').in('id', termIds),
  ]);
  if (subjectsResult.error) throw new Error(`Could not load exam subject names: ${subjectsResult.error.message}`);
  if (rosterResult.error) throw new Error(`Could not load subject learner enrollment: ${rosterResult.error.message}`);
  if (classesResult.error) throw new Error(`Could not load exam class details: ${classesResult.error.message}`);
  if (termsResult.error) throw new Error(`Could not load exam term details: ${termsResult.error.message}`);
  const academicYearIds = Array.from(new Set((termsResult.data ?? []).map((term) => term.academic_year_id)));
  const academicYearsResult = await supabase.from('academic_years').select('id,name').in('id', academicYearIds);
  if (academicYearsResult.error) throw new Error(`Could not load exam academic year details: ${academicYearsResult.error.message}`);
  const rosterRows = rosterResult.data ?? [];
  const studentIds = Array.from(new Set(rosterRows.map((row) => row.student_id)));
  const studentsResult = studentIds.length
    ? await supabase.from('students').select('id,admission_number,first_name,last_name,class_id')
        .in('id', studentIds).order('admission_number').limit(2000)
    : { data: [], error: null };
  if (studentsResult.error) throw new Error(`Could not load exam learners: ${studentsResult.error.message}`);
  if (marksResult.error) throw new Error(`Could not load published exam marks: ${marksResult.error.message}`);
  if (studentIds.length > 2000 || (marksResult.count ?? 0) > 5000) {
    return (
      <section role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        The combined exam report exceeds the current display limit of 2,000 learners or 5,000 published marks. No partial results are shown; use the subject marksheets to review results.
      </section>
    );
  }

  const subjects = new Map((subjectsResult.data ?? []).map((subject) => [subject.id, subject]));
  const classContext = Array.from(new Set((classesResult.data ?? []).map((classRow) =>
    classRow.stream ? `${classRow.grade_level ?? classRow.name} · ${classRow.stream}` : classRow.name))).join(', ') || 'Not recorded';
  const termContext = Array.from(new Set((termsResult.data ?? []).map((term) => term.name))).join(', ') || 'Not recorded';
  const academicYearContext = Array.from(new Set((academicYearsResult.data ?? []).map((year) => year.name))).join(', ') || 'Not recorded';
  const examinationKind = exam.examination_kind.replaceAll('_', ' ');
  const examinationLabel = `${exam.grade_level} ${examinationKind.charAt(0).toUpperCase()}${examinationKind.slice(1)} examination`;
  const students = studentsResult.data ?? [];
  const enrolledInSubject = new Set(rosterRows.map((row) => `${row.assessment_id}:${row.student_id}`));
  const publishedMarks = (marksResult.data ?? []).filter((mark) =>
    enrolledInSubject.has(`${mark.assessment_id}:${mark.student_id}`));
  const publishedMarksByAssessment = groupRowsBy(publishedMarks, (mark) => mark.assessment_id);
  const assessmentsWithPublishedMarks = new Set(publishedMarksByAssessment.keys());
  const meritAssessmentRows = assessmentRows.filter((assessment) =>
    assessmentsWithPublishedMarks.has(assessment.id));
  const marksByKey = new Map(publishedMarks.map((mark) => [`${mark.student_id}:${mark.assessment_id}`, mark]));
  const assessmentById = new Map(assessmentRows.map((assessment) => [assessment.id, assessment]));
  const classesByStudent = new Map<string, Set<string>>();
  for (const rosterRow of rosterRows) {
    const classId = assessmentById.get(rosterRow.assessment_id)?.class_id ?? exam.class_id;
    if (!classId) continue;
    const classIds = classesByStudent.get(rosterRow.student_id) ?? new Set<string>();
    classIds.add(classId);
    classesByStudent.set(rosterRow.student_id, classIds);
  }
  const streamByStudent = new Map(students.map((student) => {
    const classIds = classesByStudent.get(student.id);
    const streamId = classIds?.size === 1
      ? [...classIds][0]
      : classIds?.size
        ? null
        : exam.class_id ?? student.class_id;
    return [student.id, streamId];
  }));
  const meritMetrics = calculateMeritListMetrics(
    students.map((student) => ({
      studentId: student.id,
      streamId: streamByStudent.get(student.id) ?? null,
    })),
    publishedMarks.flatMap((mark) => {
      const assessment = assessmentById.get(mark.assessment_id);
      return assessment
        ? [{
            studentId: mark.student_id,
            subjectId: assessment.subject_id,
            score: mark.score,
            maximum: assessment.max_score,
            points: mark.grade_points,
          }]
        : [];
    }),
  );
  const meritStudents = [...students].sort((first, second) => {
    const firstStream = streamByStudent.get(first.id) ?? '';
    const secondStream = streamByStudent.get(second.id) ?? '';
    if (firstStream !== secondStream) return firstStream.localeCompare(secondStream);
    const firstMetrics = meritMetrics.get(first.id);
    const secondMetrics = meritMetrics.get(second.id);
    const firstPosition = firstMetrics?.streamPosition ?? null;
    const secondPosition = secondMetrics?.streamPosition ?? null;
    if (firstPosition !== null && secondPosition !== null) {
      const positionDifference = firstPosition - secondPosition;
      if (positionDifference !== 0) return positionDifference;
    } else if (firstPosition !== null) {
      return -1;
    } else if (secondPosition !== null) {
      return 1;
    }
    return first.admission_number.localeCompare(second.admission_number);
  });
  const subjectAverages = new Map<string, number>();
  for (const assessment of meritAssessmentRows) {
    const subjectMarks = publishedMarksByAssessment.get(assessment.id) ?? [];
    const average = subjectMarks.length
      ? subjectMarks.reduce((sum, mark) => sum + (mark.score / assessment.max_score) * 100, 0) / subjectMarks.length
      : null;
    if (average !== null) subjectAverages.set(assessment.id, average);
  }

  return (
    <section id={`academic-merit-list-${exam.id}`} className="academic-exam-summary scroll-mt-6 space-y-3 rounded-2xl border border-emerald-200 bg-white p-5">
      <style>{`.academic-exam-summary__table { table-layout: fixed; border: 1px solid #000; }
        .academic-exam-summary__table th,
        .academic-exam-summary__table td { border: 1px solid #000; }
        .academic-exam-summary__table tbody td { white-space: nowrap; }
        .academic-exam-summary__learner { width: 160px; }
        .academic-exam-summary__admission { width: 120px; }
        @media print {
        @page { size: A4 landscape; margin: 5mm; }
        body * { visibility: hidden !important; }
        .academic-exam-summary, .academic-exam-summary * { visibility: visible !important; }
        .academic-exam-summary {
          position: absolute !important;
          top: 0 !important;
          left: 0 !important;
          width: 100% !important;
          margin: 0 !important;
          padding: 0 !important;
          border: 0 !important;
          border-radius: 0 !important;
          background: #fff !important;
          box-shadow: none !important;
        }
        .academic-exam-summary__masthead img { width: 15mm !important; height: 15mm !important; }
        .academic-exam-summary__masthead h1 { margin-top: 1mm !important; font-size: 8pt !important; line-height: 1.15 !important; }
        .academic-exam-summary__masthead p { margin: 0 !important; font-size: 6pt !important; line-height: 1.15 !important; }
        .academic-exam-summary__masthead h2 { margin-top: 1mm !important; font-size: 8pt !important; line-height: 1.15 !important; }
        .academic-exam-summary__details { margin: 2mm 0 !important; grid-template-columns: repeat(4, minmax(0, 1fr)) !important; font-size: 12px !important; }
        .academic-exam-summary__details > div { padding: 1mm !important; }
        .academic-exam-summary__viewport { overflow: visible !important; }
        .academic-exam-summary__table {
          width: 100% !important;
          min-width: 0 !important;
          table-layout: fixed !important;
          font-size: 12px !important;
          line-height: 1.1 !important;
        }
        .academic-exam-summary__table th,
        .academic-exam-summary__table td {
          border: 1px solid #000 !important;
          overflow-wrap: anywhere !important;
          word-break: break-word;
          padding: 0.8mm 0.5mm !important;
          vertical-align: top;
        }
        .academic-exam-summary__learner { width: 32mm !important; }
        .academic-exam-summary__admission { width: 18mm !important; }
        .academic-exam-summary__table thead { display: table-header-group; }
        .academic-exam-summary__table tr { break-inside: avoid; page-break-inside: avoid; }
        .academic-exam-summary__actions { display: none !important; }
      }`}</style>
      <div className="academic-exam-summary__masthead border-b border-slate-300 pb-3">
        <SchoolReportMasthead title="Merit List" />
        <dl className="academic-exam-summary__details my-4 grid grid-cols-1 gap-0 overflow-hidden border border-slate-800 text-sm sm:grid-cols-2">
          <div className="border-b border-r border-slate-800 p-3"><dt className="text-slate-500">Examination</dt><dd className="font-semibold">{examinationLabel}</dd></div>
          <div className="border-b border-slate-800 p-3"><dt className="text-slate-500">Grade / class / stream</dt><dd className="font-semibold">{classContext}</dd></div>
          <div className="border-b border-r border-slate-800 p-3"><dt className="text-slate-500">Term</dt><dd className="font-semibold">{termContext}</dd></div>
          <div className="border-b border-slate-800 p-3"><dt className="text-slate-500">Academic year</dt><dd className="font-semibold">{academicYearContext}</dd></div>
        </dl>
      </div>
      <header>
        <p className="text-xs text-slate-600">Position is ranked within each class/stream by mean configured grade points among learners with published points; learners with equal mean points share a position. Only published marks are counted, and missing marks are excluded rather than treated as zero.</p>
      </header>
      <div className="academic-exam-summary__viewport overflow-x-auto">
        <table
          id={`academic-exam-summary-table-${exam.id}`}
          className="academic-exam-summary__table w-full min-w-[760px] border-collapse border border-slate-400 text-left text-sm"
          style={{ minWidth: `${Math.max(760, (meritAssessmentRows.length + 6) * 72 + 280)}px` }}
        >
          <thead>
            <tr className="bg-slate-50 text-xs uppercase text-slate-600">
              <th className="academic-exam-summary__learner border border-slate-400 p-3">Learner</th>
              <th className="academic-exam-summary__admission border border-slate-400 p-3">Adm. No.</th>
              {meritAssessmentRows.map((assessment) => {
                const subject = subjects.get(assessment.subject_id);
                const subjectName = subject?.name ?? 'Subject';
                return <th key={assessment.id} scope="col" aria-label={subjectName} className="border border-slate-400 p-3">
                  {abbreviatedSubjectName(subjectName, subject?.code ?? '')}
                </th>;
              })}
              <th className="border border-slate-400 p-3">Subjects done</th>
              <th className="border border-slate-400 p-3">Total marks</th>
              <th className="border border-slate-400 p-3">Total points</th>
              <th className="border border-slate-400 p-3">Mean marks</th>
              <th className="border border-slate-400 p-3">Mean points</th>
              <th className="border border-slate-400 p-3">Stream position</th>
            </tr>
          </thead>
          <tbody>
            {meritStudents.map((student) => {
              const metrics = meritMetrics.get(student.id);
              const pointsDetail = metrics && metrics.pointsCount < metrics.subjectsDone
                ? ` (${metrics.pointsCount}/${metrics.subjectsDone} graded)`
                : '';
              return <tr key={student.id}>
                <td className="academic-exam-summary__learner border border-slate-300 p-3 font-semibold">{student.first_name} {student.last_name}</td>
                <td className="academic-exam-summary__admission border border-slate-300 p-3">{student.admission_number}</td>
                {meritAssessmentRows.map((assessment) => {
                  const mark = marksByKey.get(`${student.id}:${assessment.id}`);
                  const percentage = mark ? Math.round((mark.score / assessment.max_score) * 100) : null;
                  return <td key={assessment.id} className="border border-slate-300 p-3">
                    {!enrolledInSubject.has(`${assessment.id}:${student.id}`)
                      ? ''
                      : mark
                      ? <>{percentage} · {mark.grade_label ?? 'Not graded'}</>
                      : <span className="text-amber-800">Missing</span>}
                  </td>;
                })}
                <td className="border border-slate-300 p-3">{metrics?.subjectsDone ?? 0}</td>
                <td className="border border-slate-300 p-3">{metrics?.subjectsDone
                  ? Math.round(metrics.totalMarks)
                  : '—'}</td>
                <td className="border border-slate-300 p-3">{metrics?.totalPoints === null || metrics?.totalPoints === undefined
                  ? '—'
                  : `${metrics.totalPoints.toFixed(2)}${pointsDetail}`}</td>
                <td className="border border-slate-300 p-3">{metrics?.meanMarks === null || metrics?.meanMarks === undefined
                  ? '—'
                  : Math.round(metrics.meanMarks)}</td>
                <td className="border border-slate-300 p-3">{metrics?.meanPoints === null || metrics?.meanPoints === undefined
                  ? '—'
                  : `${metrics.meanPoints.toFixed(4)}${pointsDetail}`}</td>
                <td className="border border-slate-300 p-3">{metrics?.streamPosition
                  ? metrics.streamPosition
                  : '—'}</td>
              </tr>;
            })}
            <tr className="bg-emerald-50 font-semibold">
              <td colSpan={2} className="border border-slate-400 p-3">Subject average</td>
              {meritAssessmentRows.map((assessment) => {
                const average = subjectAverages.get(assessment.id);
                return <td key={assessment.id} className="border border-slate-400 p-3">
                  {average === undefined ? 'No published marks' : Math.round(average)}
                </td>;
              })}
              <td colSpan={6} className="border border-slate-400 p-3" />
            </tr>
          </tbody>
        </table>
      </div>
      <AcademicExamSummaryActions
        tableId={`academic-exam-summary-table-${exam.id}`}
        fileName={`Merit List ${exam.name}`}
      />
    </section>
  );
}
