import { requireSchoolRole } from '@/lib/supabase/auth';

function csvCell(value: unknown) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function csvResponse(headers: string[], rows: unknown[][], filename: string) {
  const content = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  return new Response(`\uFEFF${content}`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store, private',
    },
  });
}

export async function GET(request: Request) {
  const { supabase } = await requireSchoolRole(['admissions_admin']);
  const url = new URL(request.url);
  const report = url.searchParams.get('type') ?? 'applications';
  const status = url.searchParams.get('status') ?? '';
  if (!['applications', 'students'].includes(report)) {
    return Response.json({ error: 'Select a supported report.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  if (report === 'students') {
    const { data, error } = await supabase.from('students').select('admission_number,first_name,last_name,class_id,status,admission_status,created_at').order('created_at', { ascending: false }).limit(5000);
    if (error) {
      console.error('[admission-report]', { operation: 'student-register', code: error.code });
      return Response.json({ error: 'The student register could not be generated.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
    }
    const classIds = Array.from(new Set((data ?? []).flatMap((student) => student.class_id ? [student.class_id] : [])));
    const classResult = classIds.length ? await supabase.from('classes').select('id,name,grade_level,academic_year_id').in('id', classIds) : { data: [], error: null };
    if (classResult.error) {
      console.error('[admission-report]', { operation: 'load-classes', code: classResult.error.code });
      return Response.json({ error: 'The student register could not be generated.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
    }
    const yearsResult = await supabase.from('academic_years').select('id,name');
    if (yearsResult.error) {
      console.error('[admission-report]', { operation: 'load-academic-years', code: yearsResult.error.code });
      return Response.json({ error: 'The student register could not be generated.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
    }
    const years = new Map((yearsResult.data ?? []).map((year) => [year.id, year.name]));
    const classes = new Map((classResult.data ?? []).map((classRow) => [classRow.id, `${classRow.grade_level ?? ''} ${classRow.name} (${years.get(classRow.academic_year_id) ?? ''})`]));
    return csvResponse(
      ['Admission number', 'First name', 'Last name', 'Placement', 'Status', 'Admission status', 'Created at'],
      (data ?? []).map((student) => [student.admission_number, student.first_name, student.last_name, student.class_id ? classes.get(student.class_id) : '', student.status, student.admission_status, student.created_at]),
      'admission-register.csv',
    );
  }

  const allowedStatuses = ['received', 'submitted', 'under_review', 'shortlisted', 'approved', 'rejected', 'waitlisted', 'withdrawn', 'admitted'];
  if (status && !allowedStatuses.includes(status)) return Response.json({ error: 'Select a valid application status.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  let query = supabase.from('admission_applications').select('application_number,applicant_name,requested_class,academic_year,guardian_name,guardian_email,guardian_phone,status,admission_number,created_at').order('created_at', { ascending: false }).limit(5000);
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) {
    console.error('[admission-report]', { operation: 'application-register', code: error.code });
    return Response.json({ error: 'The application register could not be generated.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
  return csvResponse(
    ['Application reference', 'Learner', 'Requested grade', 'Academic year', 'Guardian', 'Guardian email', 'Guardian phone', 'Status', 'Admission number', 'Submitted at'],
    (data ?? []).map((application) => [application.application_number, application.applicant_name, application.requested_class, application.academic_year, application.guardian_name, application.guardian_email, application.guardian_phone, application.status, application.admission_number, application.created_at]),
    status ? `applications-${status}.csv` : 'application-register.csv',
  );
}
