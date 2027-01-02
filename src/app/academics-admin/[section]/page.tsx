import AcademicWorkspace from '@/components/academics/AcademicWorkspace';
import AcademicStudentManagement from '@/components/academics/AcademicStudentManagement';
import ProfileWorkspace from '@/components/profile/ProfileWorkspace';
import { requireSchoolRole } from '@/lib/supabase/auth';

export default async function AcademicsModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{
    student?: string | string[];
    new?: string | string[];
    grade?: string | string[];
    year?: string | string[];
    term?: string | string[];
    subject?: string | string[];
    teacher?: string | string[];
    status?: string | string[];
    q?: string | string[];
    assessment_id?: string | string[];
    exam_id?: string | string[];
    class_id?: string | string[];
    exam_type?: string | string[];
    run?: string | string[];
  }>;
}) {
  const { section } = await params;
  const search = await searchParams;
  const { profile } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const role: 'academics_admin' | 'system_super_admin' = profile.role === 'system_super_admin'
    ? 'system_super_admin'
    : 'academics_admin';
  if (section === 'profile') return <ProfileWorkspace />;
  if (section === 'students') return <AcademicStudentManagement role={role} searchParams={search} />;
  if (section === 'assessment-report' || section === 'results') return <AcademicWorkspace
    section={section}
    gradeLevel="Grade 10"
    role={role}
    reportSelection={{
      mode: section === 'results' ? 'analysis' : 'reports',
      year: Array.isArray(search.year) ? search.year[0] : search.year,
      term: Array.isArray(search.term) ? search.term[0] : search.term,
      grade: Array.isArray(search.grade) ? search.grade[0] : search.grade,
      examType: Array.isArray(search.exam_type) ? search.exam_type[0] : search.exam_type,
      subject: Array.isArray(search.subject) ? search.subject[0] : search.subject,
      student: Array.isArray(search.q) ? search.q[0] : search.q,
      run: Array.isArray(search.run) ? search.run[0] : search.run,
      action: section === 'results' ? '/academics-admin/results' : '/academics-admin/assessment-report',
    }}
  />;
  const grade = Array.isArray(search.grade) ? search.grade[0] : search.grade;
  const academicYearId = Array.isArray(search.year) ? search.year[0] : search.year;
  const assessmentId = Array.isArray(search.assessment_id) ? search.assessment_id[0] : search.assessment_id;
  const examId = Array.isArray(search.exam_id) ? search.exam_id[0] : search.exam_id;
  const classId = Array.isArray(search.class_id) ? search.class_id[0] : search.class_id;
  const assignmentFilters = {
    year: academicYearId,
    term: Array.isArray(search.term) ? search.term[0] : search.term,
    grade,
    subject: Array.isArray(search.subject) ? search.subject[0] : search.subject,
    teacher: Array.isArray(search.teacher) ? search.teacher[0] : search.teacher,
    status: Array.isArray(search.status) ? search.status[0] : search.status,
    q: Array.isArray(search.q) ? search.q[0] : search.q,
    classId,
    assessmentId,
  };
  return <AcademicWorkspace section={section} gradeLevel={grade || (section === 'grades' ? 'All grades' : 'Grade 10')} role={role} assessmentId={assessmentId} examId={examId} academicYearId={academicYearId} teacherProfileId={assignmentFilters.teacher} subjectId={assignmentFilters.subject} classId={classId} assignmentFilters={assignmentFilters} />;
}
