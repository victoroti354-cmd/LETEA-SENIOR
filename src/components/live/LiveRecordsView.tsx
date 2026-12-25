import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireSchoolRole } from '@/lib/supabase/auth';
import type { SchoolRole } from '@/lib/school-domain';

export type LiveTableName =
  | 'profiles'
  | 'academic_years'
  | 'terms'
  | 'classes'
  | 'subjects'
  | 'students'
  | 'guardians'
  | 'student_guardians'
  | 'staff'
  | 'teaching_assignments'
  | 'attendance'
  | 'assessments'
  | 'examination_marks'
  | 'fee_structures'
  | 'fee_accounts'
  | 'fee_payments'
  | 'admission_applications'
  | 'announcements'
  | 'events'
  | 'learning_materials'
  | 'notifications'
  | 'timetable'
  | 'audit_logs'
  | 'departments'
  | 'staff_employment_records'
  | 'staff_leave_requests'
  | 'staff_attendance'
  | 'staff_appraisals'
  | 'curriculum_learning_areas'
  | 'curriculum_strands'
  | 'curriculum_sub_strands'
  | 'curriculum_learning_outcomes'
  | 'assessment_evidence'
  | 'assessment_rubrics'
  | 'rubric_criteria'
  | 'learner_progress'
  | 'lesson_plans'
  | 'curriculum_coverage'
  | 'assignment_records'
  | 'assignment_submissions'
  | 'approval_requests'
  | 'school_documents'
  | 'incident_reports'
  | 'ict_assets'
  | 'ict_support_tickets'
  | 'ict_maintenance_records';

const hiddenColumns = new Set(['created_at', 'updated_at', 'id']);

function formatValue(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  if (typeof value === 'number') return new Intl.NumberFormat('en-KE').format(value);
  return String(value);
}

export default async function LiveRecordsView({
  role,
  title,
  table,
  backHref,
  beforeTable,
  gradeLevel,
}: {
  role: SchoolRole;
  title: string;
  table: LiveTableName;
  backHref: string;
  beforeTable?: ReactNode;
  gradeLevel?: string;
}) {
  const { supabase } = await requireSchoolRole([role]);
  const gradeResult = gradeLevel
    ? await loadGradeRows(supabase, table, gradeLevel)
    : null;
  const result = gradeResult ?? await supabase.from(table).select('*').limit(100);

  if (result.error) {
    return (
      <section role="alert" className="mx-auto max-w-4xl rounded-2xl border border-rose-200 bg-white p-6">
          <h1 className="text-xl font-bold text-navy">{title}</h1>
          <p className="mt-3 text-sm leading-6 text-rose-800">{result.error.message}</p>
          <Link href={backHref} className="mt-5 inline-block text-sm font-bold text-navy underline">Return to portal overview</Link>
      </section>
    );
  }

  const rows = (result.data ?? []) as Array<Record<string, unknown>>;
  const columns = Array.from(
    new Set(rows.flatMap((row) => Object.keys(row).filter((key) => !hiddenColumns.has(key)))),
  ).slice(0, 8);

  return (
    <div>
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Live records</p>
            <h1 className="mt-2 text-2xl font-extrabold text-navy">{title}</h1>
          </div>
        </div>

        {beforeTable}

        {rows.length === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <p className="font-bold text-navy">No records are available.</p>
            <p className="mt-2 text-sm text-slate-500">This account has no visible records, or no data has been entered.</p>
          </section>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full min-w-[720px] text-left">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr>
                  {columns.map((column) => (
                    <th key={column} className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-600">
                      {column.replaceAll('_', ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, rowIndex) => (
                  <tr key={String(row.id ?? rowIndex)} className="hover:bg-slate-50">
                    {columns.map((column) => (
                      <td key={column} className="px-4 py-3 text-sm text-slate-700">
                        {formatValue(row[column])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  );
}

async function loadGradeRows(
  supabase: Awaited<ReturnType<typeof requireSchoolRole>>['supabase'],
  table: LiveTableName,
  gradeLevel: string,
) {
  const { data: classes, error: classError } = await supabase.from('classes').select('id').eq('grade_level', gradeLevel);
  if (classError) return { data: null, error: classError };
  const classIds = (classes ?? []).map((classRow) => classRow.id);
  if (table === 'classes') return supabase.from('classes').select('*').eq('grade_level', gradeLevel).limit(100);
  if (table === 'curriculum_learning_areas') return supabase.from('curriculum_learning_areas').select('*').eq('grade_level', gradeLevel).limit(100);
  if (!classIds.length) return { data: [], error: null };
  if (table === 'students') return supabase.from('students').select('*').in('class_id', classIds).limit(100);
  if (table === 'assessments') return supabase.from('assessments').select('*').in('class_id', classIds).limit(100);
  if (table === 'timetable' || table === 'teaching_assignments' || table === 'curriculum_coverage' || table === 'lesson_plans' || table === 'assignment_records' || table === 'learning_materials') {
    return supabase.from(table).select('*').in('class_id', classIds).limit(100);
  }
  if (table === 'examination_marks') {
    const { data: assessments, error } = await supabase.from('assessments').select('id').in('class_id', classIds);
    if (error) return { data: null, error };
    const ids = (assessments ?? []).map((assessment) => assessment.id);
    return ids.length ? supabase.from('examination_marks').select('*').in('assessment_id', ids).limit(100) : { data: [], error: null };
  }
  if (table === 'assignment_submissions') {
    const { data: assignments, error } = await supabase.from('assignment_records').select('id').in('class_id', classIds);
    if (error) return { data: null, error };
    const ids = (assignments ?? []).map((assignment) => assignment.id);
    return ids.length ? supabase.from('assignment_submissions').select('*').in('assignment_id', ids).limit(100) : { data: [], error: null };
  }
  if (table === 'learner_progress') {
    const { data: students, error } = await supabase.from('students').select('id').in('class_id', classIds);
    if (error) return { data: null, error };
    const ids = (students ?? []).map((student) => student.id);
    return ids.length ? supabase.from('learner_progress').select('*').in('student_id', ids).limit(100) : { data: [], error: null };
  }
  return supabase.from(table).select('*').limit(100);
}
