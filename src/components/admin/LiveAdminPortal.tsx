import Link from 'next/link';
import AdmissionsOverview from '@/components/admissions/AdmissionsOverview';
import { requireSchoolRole } from '@/lib/supabase/auth';
import SystemAdminSettingsHub from '@/components/admin/SystemAdminSettingsHub';

const sectionTitles: Record<string, string> = {
  students: 'Students',
  staff: 'Staff',
  classes: 'Classes',
  subjects: 'Subjects',
  terms: 'Years & terms',
  examinations: 'Examinations',
  marks: 'Marks',
  attendance: 'Attendance',
  'fee-structures': 'Fee structures',
  fees: 'Fees',
  admissions: 'Admissions',
  announcements: 'Announcements',
  events: 'Events',
  reports: 'Reports',
  settings: 'Settings',
};

export default async function LiveAdminPortal({ section = 'overview' }: { section?: string }) {
  const { supabase, profile } = await requireSchoolRole(['principal_admin', 'admin']);
  if (section === 'admissions') return <AdmissionsOverview role={profile.role === 'admin' ? 'admin' : 'principal_admin'} />;
  if (section === 'settings') return <SystemAdminSettingsHub role={profile.role} />;
  const isOverview = section === 'overview';
  const title = sectionTitles[section];

  if (!isOverview) {
    if (title) {
      return (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Principal oversight</p>
          <h1 className="mt-2 text-2xl font-extrabold text-slate-900">{title}</h1>
          {section === 'students' ? (
            <div className="mt-5"><Link href="/admin/students" className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-navy">Open live student oversight</Link></div>
          ) : (
            <p className="mt-3 text-sm text-slate-600">Use the matching specialist portal for operational changes. This principal workspace provides live oversight and approvals.</p>
          )}
        </section>
      );
    }
  }

  const [
    students,
    staff,
    classes,
    subjects,
    attendance,
    assessments,
    marks,
    admissionApplications,
    announcements,
  ] = await Promise.all([
    supabase.from('students').select('id', { count: 'exact', head: true }),
    supabase.from('staff').select('id', { count: 'exact', head: true }),
    supabase.from('classes').select('id', { count: 'exact', head: true }),
    supabase.from('subjects').select('id', { count: 'exact', head: true }),
    supabase.from('attendance').select('id', { count: 'exact', head: true }),
    supabase.from('assessments').select('id', { count: 'exact', head: true }),
    supabase.from('examination_marks').select('id', { count: 'exact', head: true }),
    supabase.from('admission_applications').select('id', { count: 'exact', head: true }).in('status', ['received', 'under_review']),
    supabase.from('announcements').select('id,title,published_at').order('published_at', { ascending: false }).limit(5),
  ]);

  const counts = [
    ['Total students', students.count],
    ['Total staff', staff.count],
    ['Classes', classes.count],
    ['Subjects', subjects.count],
    ['Student attendance records', attendance.count],
    ['Assessments', assessments.count],
    ['Recorded marks', marks.count],
    ['Pending admissions', admissionApplications.count],
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Principal workspace</p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">School at a glance</h1>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {counts.map(([label, value]) => (
          <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">{String(label)}</p>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{typeof value === 'number' ? String(value) : 'Restricted'}</p>
          </article>
        ))}
      </div>
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-slate-900">Recent announcements</h2>
        {announcements.error ? (
          <p className="mt-3 text-sm text-rose-700">{announcements.error.message}</p>
        ) : (announcements.data ?? []).length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No recent announcements.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {(announcements.data ?? []).map((item) => <li key={item.id} className="py-3 text-sm font-semibold text-slate-700">{item.title}</li>)}
          </ul>
        )}
      </section>
    </div>
  );
}
