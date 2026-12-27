import Link from 'next/link';
import { Activity, BellRing, BookOpenCheck, Building2, CalendarDays, GraduationCap, LockKeyhole, Settings2, Users } from 'lucide-react';
import { completeAdministratorRoles, type SchoolRole } from '@/lib/school-domain';

const settingLinks: {
  title: string;
  detail: string;
  href: string;
  icon: typeof Settings2;
  roles: readonly SchoolRole[];
}[] = [
  { title: 'Change password', detail: 'Update your sign-in password for this account.', href: '/change-password', icon: LockKeyhole, roles: ['admin', 'system_super_admin', 'principal_admin', 'academics_admin', 'hod', 'finance_admin', 'admissions_admin', 'deputy_principal', 'ict_admin', 'teacher', 'student', 'parent'] },
  { title: 'School notices', detail: 'Create drafts and publish updates to the public website.', href: '/system-admin/announcements', icon: BellRing, roles: completeAdministratorRoles },
  { title: 'Student oversight', detail: 'Review student records and school-wide student information.', href: '/admin/students', icon: GraduationCap, roles: ['principal_admin', 'admin'] },
  { title: 'Staff and HR', detail: 'Manage staff records and school staffing information.', href: '/admin/staff', icon: Users, roles: ['principal_admin', 'admin'] },
  { title: 'School structure', detail: 'Review classes, streams, and school structure.', href: '/admin/classes', icon: Building2, roles: ['principal_admin', 'admin'] },
  { title: 'Admissions', detail: 'Review school admissions and application settings.', href: '/admin/admissions', icon: BellRing, roles: ['principal_admin', 'admin'] },
  { title: 'School Administrators', detail: 'Manage Principal, Deputy Principal and Director of Studies accounts and access.', href: '/system-admin/school-administrators', icon: Users, roles: ['system_super_admin'] },
  { title: 'Account Settings', detail: 'Change the primary Super Admin email through verified Supabase Auth.', href: '/system-admin/account-email', icon: LockKeyhole, roles: ['system_super_admin'] },
  { title: 'User accounts', detail: 'Create accounts and manage teacher access.', href: '/system-admin/users', icon: Users, roles: ['system_super_admin'] },
  { title: 'Academic years and terms', detail: 'Configure the active school year and term schedule.', href: '/system-admin/academic-years', icon: CalendarDays, roles: [...completeAdministratorRoles, 'academics_admin'] },
  { title: 'Grades and streams', detail: 'Manage grade structure, classes, and stream allocation.', href: '/system-admin/grades', icon: GraduationCap, roles: [...completeAdministratorRoles, 'academics_admin'] },
  { title: 'Subjects and availability', detail: 'Maintain the subject catalogue and grade offerings.', href: '/system-admin/subjects', icon: BookOpenCheck, roles: [...completeAdministratorRoles, 'academics_admin'] },
  { title: 'School configuration', detail: 'Review school-wide configuration records.', href: '/system-admin/configuration', icon: Building2, roles: completeAdministratorRoles },
  { title: 'Security and audit', detail: 'Review privileged account activity and audit records.', href: '/system-admin/security', icon: LockKeyhole, roles: completeAdministratorRoles },
  { title: 'System health', detail: 'Check the platform’s operational diagnostics.', href: '/system-admin/health', icon: Activity, roles: completeAdministratorRoles },
];

export default function SystemAdminSettingsHub({ role }: { role: SchoolRole }) {
  const availableLinks = settingLinks.filter((item) => item.roles.includes(role));
  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Administration</p>
        <h1 className="mt-2 text-2xl font-extrabold text-navy sm:text-3xl">Portal settings</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Manage school configuration, academic setup, user access, security, and public website notices. Each area enforces its own role permissions.</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {availableLinks.map(({ title, detail, href, icon: Icon }) => <Link key={href} href={href} className="group rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300 hover:shadow-md">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-navy group-hover:bg-amber-50 group-hover:text-amber-800"><Icon size={19} /></span>
          <h2 className="mt-4 font-bold text-slate-900">{title}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{detail}</p>
        </Link>)}
      </div>
    </div>
  );
}
