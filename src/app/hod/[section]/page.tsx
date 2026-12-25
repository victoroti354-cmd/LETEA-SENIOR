import LivePortalShell from '@/components/live/LivePortalShell';
import LiveRecordsView, { type LiveTableName } from '@/components/live/LiveRecordsView';
import { ClipboardCheck, GraduationCap, Layers3, Users } from 'lucide-react';

export default async function HodModulePage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const tableMap: Record<string, LiveTableName> = {
    teachers: 'staff',
    subjects: 'subjects',
    coverage: 'curriculum_coverage',
    assessments: 'assessments',
  };
  const table = tableMap[section];
  if (table) return <LiveRecordsView role="hod" title={`Department · ${section.replaceAll('-', ' ')}`} table={table} backHref="/hod" />;
  return <LivePortalShell role="hod" title="Departments / HOD" subtitle={`Module: ${section.replaceAll('-', ' ')}`} navigation={[
    { title: 'Overview', href: '/hod' },
    { title: 'Department teachers', href: '/hod/teachers', icon: Users },
    { title: 'Learning areas', href: '/hod/subjects', icon: Layers3 },
    { title: 'Curriculum coverage', href: '/hod/coverage', icon: GraduationCap },
    { title: 'Assessment review', href: '/hod/assessments', icon: ClipboardCheck },
  ]} metrics={[{ label: 'Staff', table: 'staff' }, { label: 'Teaching assignments', table: 'teaching_assignments' }, { label: 'Assessments', table: 'assessments' }]} />;
}
