import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PortalConfigurationNotice from '@/components/PortalConfigurationNotice';
import LiveRecordsView, { type LiveTableName } from '@/components/live/LiveRecordsView';
import PublishedResultsView from '@/components/academics/PublishedResultsView';
import GradeAssignmentWorkspace from '@/components/academics/GradeAssignmentWorkspace';
import GradeLearningMaterialsWorkspace from '@/components/academics/GradeLearningMaterialsWorkspace';
import StudentSubjectsView from '@/components/academics/StudentSubjectsView';
import AcademicPerformanceAnalysisView from '@/components/academics/AcademicPerformanceAnalysisView';
import ProfileWorkspace from '@/components/profile/ProfileWorkspace';
import { supabaseConfigured } from '@/lib/supabase/config';

export const metadata: Metadata = {
  title: 'Student Portal',
  robots: { index: false, follow: false },
};

export default async function StudentModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ year?: string | string[]; grade?: string | string[]; term?: string | string[]; exam_type?: string | string[]; subject?: string | string[]; assessment_id?: string | string[]; q?: string | string[] }>;
}) {
  const { section } = await params;
  if (!supabaseConfigured) return <PortalConfigurationNotice portal="Student" />;
  const search = await searchParams;
  const filters = {
    year: Array.isArray(search.year) ? search.year[0] : search.year,
    grade: Array.isArray(search.grade) ? search.grade[0] : search.grade,
    term: Array.isArray(search.term) ? search.term[0] : search.term,
    subject: Array.isArray(search.subject) ? search.subject[0] : search.subject,
    assessmentId: Array.isArray(search.assessment_id) ? search.assessment_id[0] : search.assessment_id,
    q: Array.isArray(search.q) ? search.q[0] : search.q,
  };
  if (section === 'profile') return <ProfileWorkspace />;
  if (section === 'results' || section === 'progress') return <PublishedResultsView
    audience="student"
    progressSelection={{
      year: Array.isArray(search.year) ? search.year[0] : search.year,
      term: Array.isArray(search.term) ? search.term[0] : search.term,
      examType: Array.isArray(search.exam_type) ? search.exam_type[0] : search.exam_type,
    }}
  />;
  if (section === 'performance') return <AcademicPerformanceAnalysisView role="student" filters={filters} />;
  if (section === 'materials' || section === 'notes') return <GradeLearningMaterialsWorkspace role="student" filters={filters} />;
  if (section === 'assignments' || section === 'submissions') return <GradeAssignmentWorkspace role="student" filters={filters} />;
  if (section === 'subjects') return <StudentSubjectsView />;
  const tableMap: Record<string, LiveTableName> = {
    profile: 'students',
    timetable: 'timetable',
    attendance: 'attendance',
    assignments: 'assignment_records',
    submissions: 'assignment_submissions',
    materials: 'learning_materials',
    fees: 'fee_accounts',
    announcements: 'announcements',
    events: 'events',
  };
  const table = tableMap[section];
  if (table) return <LiveRecordsView role="student" title={`Student · ${section.replaceAll('-', ' ')}`} table={table} backHref="/student" />;
  notFound();
}
