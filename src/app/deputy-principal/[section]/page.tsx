import LivePortalShell from '@/components/live/LivePortalShell';
import LiveRecordsView, { type LiveTableName } from '@/components/live/LiveRecordsView';
import TeacherAcademicDashboard from '@/components/academics/TeacherAcademicDashboard';
import AssessmentManager from '@/components/academics/AssessmentManager';
import { CalendarCheck, ClipboardList, HeartHandshake, ShieldAlert } from 'lucide-react';

export default async function DeputyModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ grade?: string | string[]; assessment_id?: string | string[]; exam_id?: string | string[]; class_id?: string | string[]; year?: string | string[]; term?: string | string[]; subject?: string | string[] }>;
}) {
  const { section } = await params;
  const search = await searchParams;
  const grade = Array.isArray(search.grade) ? search.grade[0] : search.grade;
  const assessmentId = Array.isArray(search.assessment_id) ? search.assessment_id[0] : search.assessment_id;
  const examId = Array.isArray(search.exam_id) ? search.exam_id[0] : search.exam_id;
  const classId = Array.isArray(search.class_id) ? search.class_id[0] : search.class_id;
  const year = Array.isArray(search.year) ? search.year[0] : search.year;
  const term = Array.isArray(search.term) ? search.term[0] : search.term;
  const subject = Array.isArray(search.subject) ? search.subject[0] : search.subject;
  if (section === 'teaching') {
    return <TeacherAcademicDashboard gradeLevel={grade || 'Grade 10'} role="deputy_principal" />;
  }
  if (['marks', 'assessments'].includes(section)) {
    return <AssessmentManager role="deputy_principal" gradeLevel={grade || 'Grade 10'} assessmentId={assessmentId} examId={examId} filters={{ classId, year, term, subject }} />;
  }
  const tableMap: Record<string, LiveTableName> = {
    attendance: 'attendance',
    discipline: 'incident_reports',
    welfare: 'incident_reports',
    operations: 'approval_requests',
  };
  const table = tableMap[section];
  if (table) return <LiveRecordsView role="deputy_principal" title={`Operations · ${section.replaceAll('-', ' ')}`} table={table} backHref="/deputy-principal" />;
  return <LivePortalShell role="deputy_principal" title="Deputy Principal" subtitle={`Module: ${section.replaceAll('-', ' ')}`} navigation={[
    { title: 'Overview', href: '/deputy-principal' },
    { title: 'Attendance', href: '/deputy-principal/attendance', icon: CalendarCheck },
    { title: 'Discipline', href: '/deputy-principal/discipline', icon: ShieldAlert },
    { title: 'Welfare', href: '/deputy-principal/welfare', icon: HeartHandshake },
    { title: 'Operations', href: '/deputy-principal/operations', icon: ClipboardList },
  ]} metrics={[{ label: 'Attendance records', table: 'attendance' }, { label: 'Students', table: 'students' }, { label: 'Events', table: 'events' }]} />;
}
