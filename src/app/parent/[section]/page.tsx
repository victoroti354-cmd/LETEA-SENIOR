import type { Metadata } from 'next';
import ParentPortal from '@/components/parent/ParentPortal';
import PortalGate from '@/components/PortalGate';
import LiveRecordsView, { type LiveTableName } from '@/components/live/LiveRecordsView';
import PublishedResultsView from '@/components/academics/PublishedResultsView';
import GradeAssignmentWorkspace from '@/components/academics/GradeAssignmentWorkspace';
import GradeLearningMaterialsWorkspace from '@/components/academics/GradeLearningMaterialsWorkspace';
import ProfileWorkspace from '@/components/profile/ProfileWorkspace';
import { supabaseConfigured } from '@/lib/supabase/config';

export const metadata: Metadata = {
  title: 'Parent portal',
  robots: { index: false, follow: false },
};

export default async function ParentSectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ year?: string | string[]; grade?: string | string[]; term?: string | string[]; subject?: string | string[]; q?: string | string[] }>;
}) {
  const { section } = await params;
  const search = await searchParams;
  const filters = {
    year: Array.isArray(search.year) ? search.year[0] : search.year,
    grade: Array.isArray(search.grade) ? search.grade[0] : search.grade,
    term: Array.isArray(search.term) ? search.term[0] : search.term,
    subject: Array.isArray(search.subject) ? search.subject[0] : search.subject,
    q: Array.isArray(search.q) ? search.q[0] : search.q,
  };
  if (section === 'profile') return <ProfileWorkspace />;
  if (section === 'results' || section === 'progress') return <PublishedResultsView audience="parent" />;
  if (section === 'materials' || section === 'notes') return <GradeLearningMaterialsWorkspace role="parent" filters={filters} />;
  if (section === 'assignments') return <GradeAssignmentWorkspace role="parent" filters={filters} />;
  if (supabaseConfigured) {
    const tableMap: Record<string, LiveTableName> = {
      children: 'students',
      attendance: 'attendance',
      timetable: 'timetable',
      progress: 'learner_progress',
      fees: 'fee_accounts',
      payments: 'fee_payments',
      announcements: 'announcements',
      events: 'events',
    };
    const table = tableMap[section];
    if (table) return <LiveRecordsView role="parent" title={`Parent · ${section.replaceAll('-', ' ')}`} table={table} backHref="/parent" />;
  }
  return <PortalGate role="parent" title="Parent"><ParentPortal /></PortalGate>;
}
