import type { Metadata } from 'next';
import {
  createAssessmentReportFingerprintDigest,
  getAssessmentReportVerificationCode,
  verifyAssessmentReportToken,
} from '@/lib/assessment-report-verification';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export const metadata: Metadata = {
  title: 'Verify an assessment report',
  description: 'Check the authenticity signature on a LETEA Senior School assessment report.',
  robots: { index: false, follow: false, nocache: true },
};

export const runtime = 'nodejs';

export default async function VerifyReportPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token: tokenParam } = await searchParams;
  const token = Array.isArray(tokenParam) ? tokenParam[0] : tokenParam;
  const claims = token ? verifyAssessmentReportToken(token) : null;
  let verified = false;
  if (claims) {
    const supabase = createSupabaseAdminClient();
    const marksResult = await supabase.from('examination_marks')
      .select('id,assessment_id,student_id,score,published_at,grade_label,grade_points')
      .eq('student_id', claims.studentId)
      .eq('workflow_status', 'published');
    if (marksResult.error) throw new Error(`Could not verify the report's published marks: ${marksResult.error.message}`);
    const markRows = marksResult.data ?? [];
    const assessmentIds = Array.from(new Set(markRows.map((mark) => mark.assessment_id)));
    const assessmentsResult = assessmentIds.length
      ? await supabase.from('assessments').select('id,subject_id,max_score,class_id').in('id', assessmentIds)
      : { data: [], error: null };
    if (assessmentsResult.error) throw new Error(`Could not verify the report's assessment details: ${assessmentsResult.error.message}`);

    let allowedClassIds: Set<string> | null = null;
    if (claims.gradeLevel) {
      const classesResult = await supabase.from('classes').select('id').eq('grade_level', claims.gradeLevel);
      if (classesResult.error) throw new Error(`Could not verify ${claims.gradeLevel} report records: ${classesResult.error.message}`);
      allowedClassIds = new Set((classesResult.data ?? []).map((classRow) => classRow.id));
    }

    const assessments = (assessmentsResult.data ?? []).filter((assessment) =>
      !allowedClassIds || allowedClassIds.has(assessment.class_id),
    );
    const assessmentById = new Map(assessments.map((assessment) => [assessment.id, assessment]));
    const currentMarks = markRows.filter((mark) => assessmentById.has(mark.assessment_id));
    const fingerprint = {
      studentId: claims.studentId,
      marks: currentMarks.map((mark) => {
        const assessment = assessmentById.get(mark.assessment_id);
        return {
          markId: mark.id,
          assessmentId: mark.assessment_id,
          subjectId: assessment?.subject_id ?? '',
          maxScore: assessment?.max_score ?? null,
          score: mark.score,
          grade: mark.grade_label,
          points: mark.grade_points,
          publishedAt: mark.published_at,
        };
      }).sort((first, second) => first.markId.localeCompare(second.markId)),
    };
    verified = currentMarks.length > 0 && createAssessmentReportFingerprintDigest(fingerprint) === claims.digest;
  }
  const verificationCode = verified && token ? getAssessmentReportVerificationCode(token) : null;

  return (
    <main className="min-h-screen bg-mist px-4 py-12">
      <section className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">LETEA SENIOR SCHOOL</p>
        <h1 className="mt-3 text-2xl font-extrabold text-navy">Assessment report verification</h1>
        {verified ? (
          <>
            <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 font-semibold text-emerald-900">
              This QR code has a valid LETEA Senior School signature.
            </p>
            <p className="mt-4 text-sm text-slate-600">Compare this code with the one printed beside the QR code on the report.</p>
            <p className="mt-2 font-mono text-lg font-bold tracking-wider text-navy">{verificationCode}</p>
          </>
        ) : (
          <p role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            This report code is missing, invalid, or could not be verified. Contact the school before relying on this report.
          </p>
        )}
      </section>
    </main>
  );
}
