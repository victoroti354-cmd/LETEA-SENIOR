import type { Metadata } from 'next';
import AdminPortal from '@/components/admin/AdminPortal';
import LiveAdminPortal from '@/components/admin/LiveAdminPortal';
import PortalGate from '@/components/PortalGate';
import { supabaseConfigured } from '@/lib/supabase/config';
import TeacherAcademicDashboard from '@/components/academics/TeacherAcademicDashboard';
import AssessmentManager from '@/components/academics/AssessmentManager';
import ProfileWorkspace from '@/components/profile/ProfileWorkspace';

export const metadata: Metadata = {
  title: 'Administrator Portal',
  robots: { index: false, follow: false },
};

export default async function AdminModulePage({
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
  if (section === 'profile') return <ProfileWorkspace />;
  if (supabaseConfigured && section === 'teaching') {
    return <TeacherAcademicDashboard gradeLevel={grade || 'Grade 10'} role="principal_admin" />;
  }
  if (supabaseConfigured && ['marks', 'assessments'].includes(section)) {
    return <AssessmentManager role="principal_admin" gradeLevel={grade || 'Grade 10'} assessmentId={assessmentId} examId={examId} filters={{ classId, year, term, subject }} />;
  }
  if (supabaseConfigured) return <LiveAdminPortal section={section} />;
  return <PortalGate role="principal_admin" title="Principal / School Admin"><AdminPortal /></PortalGate>;
}
