import type { Metadata } from 'next';
import LivePortalShell from '@/components/live/LivePortalShell';
import { ClipboardCheck, GraduationCap, Layers3, Users } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Departments / HOD',
  robots: { index: false, follow: false },
};

export default function HodPage() {
  return (
    <LivePortalShell
      role="hod"
      title="Departments / HOD"
      subtitle="Department-scoped oversight of teachers, learning areas, coverage and assessment evidence."
      navigation={[
        { title: 'Overview', href: '/hod' },
        { title: 'Department teachers', href: '/hod/teachers', icon: Users },
        { title: 'Learning areas', href: '/hod/subjects', icon: Layers3 },
        { title: 'Curriculum coverage', href: '/hod/coverage', icon: GraduationCap },
        { title: 'Assessment review', href: '/hod/assessments', icon: ClipboardCheck },
      ]}
      metrics={[
        { label: 'Staff', table: 'staff' },
        { label: 'Teaching assignments', table: 'teaching_assignments' },
        { label: 'Assessments', table: 'assessments' },
      ]}
    />
  );
}
