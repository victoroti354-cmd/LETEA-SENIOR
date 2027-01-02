import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PortalConfigurationNotice from '@/components/PortalConfigurationNotice';
import LiveRecordsView, { type LiveTableName } from '@/components/live/LiveRecordsView';
import AssessmentManager from '@/components/academics/AssessmentManager';
import PublishedResultsView from '@/components/academics/PublishedResultsView';
import AcademicPerformanceAnalysisView from '@/components/academics/AcademicPerformanceAnalysisView';
import GradeAssignmentWorkspace from '@/components/academics/GradeAssignmentWorkspace';
import GradeLearningMaterialsWorkspace from '@/components/academics/GradeLearningMaterialsWorkspace';
import TeacherPublicResourcesWorkspace from '@/components/teacher/TeacherPublicResourcesWorkspace';
import ProfileWorkspace from '@/components/profile/ProfileWorkspace';
import { supabaseConfigured } from '@/lib/supabase/config';

export const metadata: Metadata = {
  title: 'Teacher Portal',
  robots: { index: false, follow: false },
};

export default async function TeacherModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ grade?: string | string[]; year?: string | string[]; term?: string | string[]; exam_type?: string | string[]; subject?: string | string[]; class_id?: string | string[]; status?: string | string[]; q?: string | string[]; student_id?: string | string[]; assessment_id?: string | string[]; exam_id?: string | string[]; notice?: string | string[] }>;
}) {
  const { section } = await params;
  if (!supabaseConfigured) return <PortalConfigurationNotice portal="Teacher" />;
  const search = await searchParams;
  const notice = Array.isArray(search.notice) ? search.notice[0] : search.notice;
  const gradeParam = Array.isArray(search.grade) ? search.grade[0] : search.grade;
  const grade = ['Grade 10', 'Grade 11', 'Grade 12'].includes(gradeParam || '') ? gradeParam! : 'Grade 10';
  const assessmentId = Array.isArray(search.assessment_id) ? search.assessment_id[0] : search.assessment_id;
  const examId = Array.isArray(search.exam_id) ? search.exam_id[0] : search.exam_id;
  const filters = {
    year: Array.isArray(search.year) ? search.year[0] : search.year,
    term: Array.isArray(search.term) ? search.term[0] : search.term,
    grade,
    subject: Array.isArray(search.subject) ? search.subject[0] : search.subject,
    status: Array.isArray(search.status) ? search.status[0] : search.status,
    q: Array.isArray(search.q) ? search.q[0] : search.q,
    classId: Array.isArray(search.class_id) ? search.class_id[0] : search.class_id,
    studentId: Array.isArray(search.student_id) ? search.student_id[0] : search.student_id,
    assessmentId: Array.isArray(search.assessment_id) ? search.assessment_id[0] : search.assessment_id,
  };
  if (section === 'marks' || section === 'assessments') return <AssessmentManager role="teacher" gradeLevel={grade} assessmentId={assessmentId} examId={examId} filters={filters} />;
  if (section === 'progress') return <PublishedResultsView
    audience="teacher"
    gradeLevel={grade}
    progressSelection={{
      year: Array.isArray(search.year) ? search.year[0] : search.year,
      term: Array.isArray(search.term) ? search.term[0] : search.term,
      examType: Array.isArray(search.exam_type) ? search.exam_type[0] : search.exam_type,
      student: Array.isArray(search.q) ? search.q[0] : search.q,
    }}
  />;
  if (section === 'reports') return <AcademicPerformanceAnalysisView role="teacher" filters={filters} />;
  if (section === 'profile') return <ProfileWorkspace />;
  if (section === 'materials') return <GradeLearningMaterialsWorkspace role="teacher" filters={filters} />;
  if (section === 'public-resources') return <TeacherPublicResourcesWorkspace notice={notice} />;
  if (section === 'assignments' || section === 'submissions') return <GradeAssignmentWorkspace role="teacher" filters={filters} />;
  const tableMap: Record<string, LiveTableName> = {
    classes: 'classes',
    subjects: 'subjects',
    timetable: 'timetable',
    attendance: 'attendance',
    materials: 'learning_materials',
    assignments: 'assignment_records',
    submissions: 'assignment_submissions',
    announcements: 'announcements',
  };
  const table = tableMap[section];
  if (table) return <LiveRecordsView role="teacher" title={`Teacher · ${section.replaceAll('-', ' ')}`} table={table} backHref="/teacher" />;
  notFound();
}
