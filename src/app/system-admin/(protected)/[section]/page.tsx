import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import AccountAccessManager from '@/components/admin/AccountAccessManager';
import SystemAdminActivityView from '@/components/admin/SystemAdminActivityView';
import SystemAdminDiagnostics from '@/components/admin/SystemAdminDiagnostics';
import SystemAdminOverview from '@/components/admin/SystemAdminOverview';
import SystemAcademicOverview from '@/components/admin/SystemAcademicOverview';
import AdmissionsOverview from '@/components/admissions/AdmissionsOverview';
import LiveRecordsView, { type LiveTableName } from '@/components/live/LiveRecordsView';
import { adminPortalRoles, completeAdministratorRoles } from '@/lib/school-domain';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { AcademicYearManager, SubjectManagement } from '@/components/academics/GradeBasedAcademicManagers';
import GradingScaleManager from '@/components/academics/GradingScaleManager';
import { GradeSubjectOfferingManager } from '@/components/academics/GradeBasedAcademicManagers';
import AcademicStudentManagement from '@/components/academics/AcademicStudentManagement';
import AcademicWorkspace from '@/components/academics/AcademicWorkspace';
import PublishedResultsView from '@/components/academics/PublishedResultsView';
import SystemAdminSettingsHub from '@/components/admin/SystemAdminSettingsHub';
import AnnouncementsManager, { type AnnouncementRecord } from '@/components/admin/AnnouncementsManager';
import WebsiteManagementWorkspace from '@/components/admin/WebsiteManagementWorkspace';
import ProfileWorkspace from '@/components/profile/ProfileWorkspace';
import SchoolAdministratorsManager from '@/components/admin/SchoolAdministratorsManager';
import PrimaryEmailSettings from '@/components/admin/PrimaryEmailSettings';
import SystemAdminConfiguration from '@/components/admin/SystemAdminConfiguration';

type AcademicAdminRole = 'academics_admin' | 'system_super_admin';

const tableMap: Record<string, LiveTableName> = {
  departments: 'departments',
  'academic-years': 'academic_years',
  terms: 'terms',
  classes: 'classes',
  subjects: 'subjects',
  notifications: 'notifications',
};

export default async function SystemAdminModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{
    grade?: string | string[];
    year?: string | string[];
    term?: string | string[];
    subject?: string | string[];
    assessment_id?: string | string[];
    exam_id?: string | string[];
    class_id?: string | string[];
    student?: string | string[];
    exam_type?: string | string[];
    q?: string | string[];
    run?: string | string[];
    teacher?: string | string[];
    status?: string | string[];
    new?: string | string[];
    notice?: string | string[];
    return_to?: string | string[];
  }>;
}) {
  const { section } = await params;
  const search = await searchParams;
  const { profile } = await requireSchoolRole([...adminPortalRoles], '/access/super-admin/login');
  const notice = Array.isArray(search.notice) ? search.notice[0] : search.notice;
  const returnToConfiguration = (Array.isArray(search.return_to) ? search.return_to[0] : search.return_to) === 'configuration';
  if (section === 'school-administrators') {
    const { profile: owner } = await requireSchoolRole(['system_super_admin'], '/access/super-admin/login', true);
    return <SchoolAdministratorsManager currentProfileId={owner.id} />;
  }
  if (section === 'account-email') {
    const { user, profile } = await requireSchoolRole(['system_super_admin'], '/access/super-admin/login', true);
    if (profile.role !== 'system_super_admin') redirect('/system-admin');
    return <PrimaryEmailSettings currentEmail={user.email ?? null} />;
  }
  if (section === 'profile') return <ProfileWorkspace />;
  if (completeAdministratorRoles.includes(profile.role) && section === 'website') {
    return <WebsiteManagementWorkspace section="overview" notice={notice} />;
  }
  if (completeAdministratorRoles.includes(profile.role) && section.startsWith('website-')) {
    const websiteSection = section.slice('website-'.length);
    const websiteSectionMap: Record<string, 'settings' | 'media' | 'resources' | 'home' | 'about' | 'academics' | 'student-life' | 'facilities' | 'admissions' | 'news' | 'events' | 'gallery' | 'contact'> = {
      settings: 'settings',
      media: 'media',
      resources: 'resources',
      home: 'home',
      about: 'about',
      academics: 'academics',
      'student-life': 'student-life',
      facilities: 'facilities',
      admissions: 'admissions',
      news: 'news',
      events: 'events',
      gallery: 'gallery',
      contact: 'contact',
    };
    const mapped = websiteSectionMap[websiteSection];
    if (mapped) return withConfigurationBack(<WebsiteManagementWorkspace section={mapped} notice={notice} />, returnToConfiguration);
  }
  if (section === 'settings') return <SystemAdminSettingsHub role={profile.role} />;
  if (section === 'configuration') return <SystemAdminConfiguration />;
  if (section === 'announcements') {
    const { supabase } = await requireSchoolRole([...completeAdministratorRoles], '/access/super-admin/login');
    const { data, error } = await supabase.from('announcements')
      .select('id,title,body,audience,published_at,created_at')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw new Error(`Could not load school announcements: ${error.message}`);
    return withConfigurationBack(<AnnouncementsManager initialAnnouncements={(data ?? []) as AnnouncementRecord[]} />, returnToConfiguration);
  }
  const academicRole: AcademicAdminRole | null = completeAdministratorRoles.includes(profile.role)
    ? 'system_super_admin'
    : profile.role === 'academics_admin'
      ? 'academics_admin'
      : null;
  if (section === 'admissions') {
    if (completeAdministratorRoles.includes(profile.role) || profile.role === 'admissions_admin' || profile.role === 'admin') {
      return <AdmissionsOverview role={completeAdministratorRoles.includes(profile.role) ? 'system_super_admin' : profile.role === 'admin' ? 'admin' : 'admissions_admin'} />;
    }
    redirect('/system-admin');
  }
  if (section === 'students') {
    if (completeAdministratorRoles.includes(profile.role) || profile.role === 'academics_admin' || profile.role === 'admissions_admin') {
      return <AcademicStudentManagement role={completeAdministratorRoles.includes(profile.role) ? 'system_super_admin' : profile.role === 'academics_admin' ? 'academics_admin' : 'admissions_admin'} searchParams={search} />;
    }
    redirect('/system-admin');
  }
  if (section === 'results' || section === 'assessment-report') {
    const role = requireAcademicRole(academicRole);
    return <PublishedResultsView audience={role} reportSelection={{
      mode: section === 'results' ? 'analysis' : 'reports',
      year: Array.isArray(search.year) ? search.year[0] : search.year,
      term: Array.isArray(search.term) ? search.term[0] : search.term,
      grade: Array.isArray(search.grade) ? search.grade[0] : search.grade,
      examType: Array.isArray(search.exam_type) ? search.exam_type[0] : search.exam_type,
      subject: Array.isArray(search.subject) ? search.subject[0] : search.subject,
      student: Array.isArray(search.q) ? search.q[0] : search.q,
      run: Array.isArray(search.run) ? search.run[0] : search.run,
      action: section === 'results' ? '/system-admin/results' : '/system-admin/assessment-report',
    }} />;
  }
  if (section === 'assessments' || section === 'marks') {
    const role = requireAcademicRole(academicRole);
    const grade = Array.isArray(search.grade) ? search.grade[0] : search.grade;
    const assessmentId = Array.isArray(search.assessment_id) ? search.assessment_id[0] : search.assessment_id;
    const examId = Array.isArray(search.exam_id) ? search.exam_id[0] : search.exam_id;
    return <AcademicWorkspace section={section} gradeLevel={grade || 'Grade 10'} role={role} assessmentId={assessmentId} examId={examId} />;
  }
  if (section === 'reports') {
    const role = requireAcademicRole(academicRole);
    const grade = Array.isArray(search.grade) ? search.grade[0] : search.grade;
    const assignmentFilters = {
      year: Array.isArray(search.year) ? search.year[0] : search.year,
      term: Array.isArray(search.term) ? search.term[0] : search.term,
      subject: Array.isArray(search.subject) ? search.subject[0] : search.subject,
      status: Array.isArray(search.status) ? search.status[0] : search.status,
      assessmentId: Array.isArray(search.assessment_id) ? search.assessment_id[0] : search.assessment_id,
      classId: Array.isArray(search.class_id) ? search.class_id[0] : search.class_id,
      grade,
    };
    return <AcademicWorkspace section="reports" gradeLevel={grade || 'Grade 10'} role={role} assignmentFilters={assignmentFilters} />;
  }
  if (section === 'academics') {
    const role = requireAcademicRole(academicRole);
    const grade = Array.isArray(search.grade) ? search.grade[0] : search.grade;
    return <SystemAcademicOverview gradeLevel={grade || 'Grade 10'} role={role} />;
  }
  if (section === 'users') {
    const { profile: superAdminProfile } = await requireSchoolRole(['system_super_admin'], '/access/super-admin/login', true);
    const provisioningConfigured = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
    return <AccountAccessManager provisioningConfigured={provisioningConfigured} currentProfileId={superAdminProfile.id} />;
  }
  if (section === 'activity' || section === 'security') {
    await requireSchoolRole([...completeAdministratorRoles], '/access/super-admin/login');
    return withConfigurationBack(<SystemAdminActivityView />, returnToConfiguration);
  }
  if (section === 'academic-years') return withConfigurationBack(<AcademicYearManager role={requireAcademicRole(academicRole)} />, returnToConfiguration);
  if (section === 'offerings') {
    const role = requireAcademicRole(academicRole);
    const grade = Array.isArray(search.grade) ? search.grade[0] : search.grade;
    const year = Array.isArray(search.year) ? search.year[0] : search.year;
    return withConfigurationBack(<GradeSubjectOfferingManager gradeLevel={grade} academicYearId={year} role={role} />, returnToConfiguration);
  }
  if (section === 'subjects') return withConfigurationBack(<SubjectManagement role={requireAcademicRole(academicRole)} />, returnToConfiguration);
  if (section === 'pathways' || section === 'grades' || section === 'teacher-allocations' || section === 'resources' || section === 'assignments') {
    const role = requireAcademicRole(academicRole);
    const grade = Array.isArray(search.grade) ? search.grade[0] : search.grade;
    const year = Array.isArray(search.year) ? search.year[0] : search.year;
    const subject = Array.isArray(search.subject) ? search.subject[0] : search.subject;
    const teacher = Array.isArray(search.teacher) ? search.teacher[0] : search.teacher;
    const status = Array.isArray(search.status) ? search.status[0] : search.status;
    const workspaceSection = section;
    return withConfigurationBack(<AcademicWorkspace
      section={workspaceSection}
      gradeLevel={grade || (section === 'grades' ? 'All grades' : 'Grade 10')}
      role={role}
      academicYearId={year}
      teacherProfileId={teacher}
      subjectId={subject}
      classId={Array.isArray(search.class_id) ? search.class_id[0] : search.class_id}
      assignmentFilters={{
        year,
        grade,
        subject,
        status,
        q: Array.isArray(search.q) ? search.q[0] : search.q,
      }}
    />, returnToConfiguration);
  }
  if (section === 'grading') return withConfigurationBack(<GradingScaleManager role={requireAcademicRole(academicRole)} />, returnToConfiguration);
  if (section === 'analytics') {
    if (completeAdministratorRoles.includes(profile.role)) return <SystemAdminOverview />;
    return <AcademicWorkspace section="performance" gradeLevel="Grade 10" role={requireAcademicRole(academicRole)} />;
  }
  const table = tableMap[section];
  if (table) {
    await requireSchoolRole([...completeAdministratorRoles], '/access/super-admin/login');
    return <LiveRecordsView role="system_super_admin" title={section.replaceAll('-', ' ')} table={table} backHref="/system-admin" />;
  }
  await requireSchoolRole([...completeAdministratorRoles], '/access/super-admin/login');
  return withConfigurationBack(<SystemAdminDiagnostics section={section} />, returnToConfiguration);
}

function withConfigurationBack(content: ReactNode, showBack: boolean) {
  if (!showBack) return content;
  return (
    <div className="space-y-4">
      <Link href="/system-admin/configuration" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-navy transition hover:border-amber-400">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to system configuration
      </Link>
      {content}
    </div>
  );
}

function requireAcademicRole(role: AcademicAdminRole | null): AcademicAdminRole {
  if (!role) redirect('/system-admin');
  return role;
}
