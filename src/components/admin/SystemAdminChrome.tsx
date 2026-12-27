'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useBrowserPathname } from '@/lib/use-browser-pathname';
import {
  Activity, BookOpenCheck, Building2, ChevronDown, ChevronRight,
  ClipboardList, FileCog, FileText, GraduationCap, Image, LayoutDashboard, LockKeyhole,
  Menu, Megaphone, PanelLeftClose, PanelLeftOpen, Search, Settings, ShieldCheck, Users, Globe2, X, type LucideIcon,
} from 'lucide-react';
import SignOutButton from '@/components/SignOutButton';
import SchoolLogo from '@/components/SchoolLogo';
import NotificationBell from '@/components/layouts/NotificationBell';
import { adminPortalRoles, completeAdministratorRoles, type SchoolRole } from '@/lib/school-domain';

export type SystemAdminNavigationItem = { label: string; href: string; icon: LucideIcon; roles: readonly SchoolRole[] };
export type SystemAdminNavigationGroup = { label: string; items: SystemAdminNavigationItem[] };

const superAdmins: readonly SchoolRole[] = [...completeAdministratorRoles];
const academicAdmins: readonly SchoolRole[] = ['admin', ...completeAdministratorRoles, 'academics_admin', 'hod'];
const studentAdmins: readonly SchoolRole[] = [...academicAdmins, 'admissions_admin'];

export const systemAdminNavigation: SystemAdminNavigationGroup[] = [
  { label: 'Dashboard', items: [
    { label: 'Overview', href: '/system-admin', icon: LayoutDashboard, roles: adminPortalRoles },
    { label: 'Academic analytics', href: '/system-admin/analytics', icon: Activity, roles: academicAdmins },
  ] },
  { label: 'Student and academic management', items: [
    { label: 'Students', href: '/system-admin/students', icon: GraduationCap, roles: studentAdmins },
    { label: 'Grades and streams', href: '/system-admin/grades', icon: Building2, roles: academicAdmins },
    { label: 'Subject catalogue', href: '/system-admin/subjects', icon: BookOpenCheck, roles: academicAdmins },
    { label: 'Subject availability', href: '/system-admin/offerings', icon: BookOpenCheck, roles: academicAdmins },
    { label: 'Teacher allocations', href: '/system-admin/teacher-allocations', icon: Users, roles: academicAdmins },
    { label: 'Examinations', href: '/system-admin/assessments', icon: ClipboardList, roles: academicAdmins },
    { label: 'Marksheets', href: '/system-admin/marks', icon: ClipboardList, roles: academicAdmins },
    { label: 'Assessment report', href: '/system-admin/assessment-report', icon: FileText, roles: academicAdmins },
    { label: 'Published results', href: '/system-admin/results', icon: GraduationCap, roles: academicAdmins },
    { label: 'Performance reports', href: '/system-admin/reports', icon: Activity, roles: academicAdmins },
    { label: 'Learning materials', href: '/system-admin/resources', icon: BookOpenCheck, roles: academicAdmins },
    { label: 'Assignments', href: '/system-admin/assignments', icon: ClipboardList, roles: academicAdmins },
  ] },
  { label: 'School administration', items: [
    { label: 'Academic years', href: '/system-admin/academic-years', icon: Building2, roles: academicAdmins },
    { label: 'Pathways', href: '/system-admin/pathways', icon: BookOpenCheck, roles: academicAdmins },
    { label: 'Grading scale', href: '/system-admin/grading', icon: Activity, roles: academicAdmins },
    { label: 'System health', href: '/system-admin/health', icon: ShieldCheck, roles: superAdmins },
    { label: 'System configuration', href: '/system-admin/configuration', icon: FileCog, roles: superAdmins },
  ] },
  { label: 'Website management', items: [
    { label: 'Website overview', href: '/system-admin/website', icon: Globe2, roles: superAdmins },
    { label: 'Homepage', href: '/system-admin/website-home', icon: LayoutDashboard, roles: superAdmins },
    { label: 'About', href: '/system-admin/website-about', icon: Building2, roles: superAdmins },
    { label: 'Academics', href: '/system-admin/website-academics', icon: BookOpenCheck, roles: superAdmins },
    { label: 'Student life', href: '/system-admin/website-student-life', icon: GraduationCap, roles: superAdmins },
    { label: 'Facilities', href: '/system-admin/website-facilities', icon: Building2, roles: superAdmins },
    { label: 'Admissions information', href: '/system-admin/website-admissions', icon: ClipboardList, roles: superAdmins },
    { label: 'News & events', href: '/system-admin/website-news', icon: Megaphone, roles: superAdmins },
    { label: 'Gallery', href: '/system-admin/website-gallery', icon: Image, roles: superAdmins },
    { label: 'Contact information', href: '/system-admin/website-contact', icon: Building2, roles: superAdmins },
    { label: 'Public learning resources', href: '/system-admin/website-resources', icon: BookOpenCheck, roles: superAdmins },
    { label: 'Media library', href: '/system-admin/website-media', icon: Image, roles: superAdmins },
    { label: 'Website settings', href: '/system-admin/website-settings', icon: Settings, roles: superAdmins },
  ] },
  { label: 'Website and settings', items: [
    { label: 'School notices', href: '/system-admin/announcements', icon: Megaphone, roles: superAdmins },
    { label: 'Settings', href: '/system-admin/settings', icon: Settings, roles: adminPortalRoles },
  ] },
  { label: 'Accounts and security', items: [
    { label: 'School Administrators', href: '/system-admin/school-administrators', icon: Users, roles: ['system_super_admin'] },
    { label: 'Account Settings', href: '/system-admin/account-email', icon: LockKeyhole, roles: ['system_super_admin'] },
    { label: 'User accounts', href: '/system-admin/users', icon: Users, roles: ['system_super_admin'] },
    { label: 'Staff accounts', href: '/system-admin/staff', icon: Users, roles: superAdmins },
    { label: 'My profile', href: '/profile', icon: Users, roles: adminPortalRoles },
    { label: 'Security and audit', href: '/system-admin/security', icon: LockKeyhole, roles: superAdmins },
    { label: 'Activity logs', href: '/system-admin/activity', icon: Activity, roles: superAdmins },
  ] },
];

function isCurrentPath(pathname: string, href: string) {
  return href === '/system-admin' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export default function SystemAdminChrome({
  children,
  fullName,
  unreadCount,
  systemStatus,
  role,
}: {
  children: React.ReactNode;
  fullName: string;
  unreadCount: number | null;
  systemStatus: 'connected' | 'unavailable';
  role: SchoolRole;
}) {
  const pathname = useBrowserPathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ Dashboard: true, 'Academic management': true, 'School management': true, 'User management': true });
  const currentItem = systemAdminNavigation.flatMap((group) => group.items).find((item) => isCurrentPath(pathname, item.href));
  const filteredGroups = systemAdminNavigation.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.roles.includes(role) && item.label.toLowerCase().includes(search.trim().toLowerCase())),
  })).filter((group) => group.items.length > 0);
  const breadcrumb = pathname.split('/').filter(Boolean).slice(1).map((part) => part.replaceAll('-', ' '));

  function navContent(closeMobile = false) {
    return (
      <nav aria-label="System administration" className="portal-sidebar-scroll h-full space-y-5 px-3 py-4">
        {filteredGroups.map((group) => {
          const isOpen = search.length > 0 || openGroups[group.label] !== false;
          return (
            <section key={group.label}>
              {!collapsed && <button type="button" onClick={() => setOpenGroups((current) => ({ ...current, [group.label]: !isOpen }))} aria-expanded={isOpen} className="mb-1 flex w-full items-center justify-between px-3 text-left text-[10px] font-bold uppercase text-gold">
                {group.label}<ChevronDown size={13} className={isOpen ? '' : '-rotate-90'} />
              </button>}
              {isOpen && <ul className="space-y-1">{group.items.map(({ label, href, icon: Icon }) => {
                const active = isCurrentPath(pathname, href);
                return <li key={`${label}:${href}`}>
                  <Link href={href} onClick={() => { if (closeMobile) setMobileOpen(false); }} aria-current={active ? 'page' : undefined} title={collapsed ? label : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${active ? 'bg-gold text-navy shadow-sm' : 'text-white/80 hover:bg-[#243F58] hover:text-white'}`}>
                    <Icon size={17} className="shrink-0" /><span className={collapsed ? 'sr-only' : 'truncate'}>{label}</span>
                  </Link>
                </li>;
              })}</ul>}
            </section>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F4EB] text-slate-800">
      <a href="#system-admin-main" className="skip-link">Skip to system administration content</a>
      <aside className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-gold bg-navy transition-[width] lg:flex ${collapsed ? 'w-[76px]' : 'w-[286px]'}`}>
        <Link href="/system-admin" className={`flex h-[76px] items-center gap-3 border-b border-gold ${collapsed ? 'justify-center px-2' : 'px-5'}`}>
          <SchoolLogo height={48} />
          {!collapsed && <span><span className="block text-sm font-extrabold tracking-wide text-white">LETEA</span><span className="block text-[9px] font-bold tracking-[.18em] text-gold">SUPER ADMIN CONTROL CENTRE</span></span>}
        </Link>
        {!collapsed && <div className="px-3 pt-3"><label htmlFor="admin-nav-search" className="sr-only">Search modules</label><div className="flex items-center gap-2 rounded-lg border border-[#647A8D] bg-[#1D3852] px-3"><Search size={15} className="text-gold" /><input id="admin-nav-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search modules" className="h-9 w-full bg-transparent text-xs text-white outline-none placeholder:text-white/60" /></div></div>}
        <div className="min-h-0 flex-1">{navContent()}</div>
        <div className={`border-t border-gold py-3 ${collapsed ? 'px-2' : 'px-4'}`}><Link href="/" className="text-xs font-semibold text-gold hover:text-white">{collapsed ? 'Website' : 'View public website'}</Link></div>
      </aside>

      {mobileOpen && <div className="fixed inset-0 z-40 lg:hidden">
        <button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-slate-950/30" />
        <aside className="relative flex h-full w-[min(88vw,340px)] flex-col bg-navy shadow-xl">
          <div className="flex h-[76px] items-center justify-between border-b border-gold px-5"><Link href="/system-admin" className="flex items-center gap-3" onClick={() => setMobileOpen(false)}><SchoolLogo height={48} /><span><span className="block text-sm font-extrabold text-white">LETEA</span><span className="block text-[9px] font-bold tracking-[.18em] text-gold">SUPER ADMIN CONTROL CENTRE</span></span></Link><button type="button" onClick={() => setMobileOpen(false)} aria-label="Close menu" className="grid h-9 w-9 place-items-center rounded-lg text-white hover:bg-[#243F58]"><X size={18} /></button></div>
          <div className="px-3 pt-3"><div className="flex items-center gap-2 rounded-lg border border-[#647A8D] bg-[#1D3852] px-3"><Search size={15} className="text-gold" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search modules" className="h-9 w-full bg-transparent text-xs text-white outline-none placeholder:text-white/60" /></div></div>
          <div className="min-h-0 flex-1">{navContent(true)}</div>
        </aside>
      </div>}

      <div className={collapsed ? 'lg:pl-[76px]' : 'lg:pl-[286px]'}>
        <header className="sticky top-0 z-20 border-b-2 border-gold bg-navy">
          <div className="flex h-[68px] items-center gap-3 px-4 sm:px-6">
            <button type="button" aria-label="Open navigation" onClick={() => setMobileOpen(true)} className="grid h-9 w-9 place-items-center rounded-lg border border-[#647A8D] text-white hover:bg-[#243F58] lg:hidden"><Menu size={17} /></button>
            <button type="button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed((value) => !value)} className="hidden h-9 w-9 place-items-center rounded-lg border border-[#647A8D] text-white hover:bg-[#243F58] lg:grid">{collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}</button>
            <div className="min-w-0 flex-1">
              <div className="hidden items-center gap-2 text-[10px] capitalize text-white/60 sm:flex"><Link href="/system-admin" className="text-gold hover:text-white">Control centre</Link>{breadcrumb.map((part, index) => <span key={`${part}-${index}`} className="flex items-center gap-2"><ChevronRight size={12} /><span>{part}</span></span>)}</div>
              <h1 className="truncate text-sm font-bold text-white">{currentItem?.label ?? 'System control centre'}</h1>
            </div>
            <div className="hidden items-center gap-2 rounded-lg border border-[#647A8D] bg-[#1D3852] px-3 xl:flex"><Search size={14} className="text-gold" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search modules" className="h-9 w-40 bg-transparent text-xs text-white outline-none placeholder:text-white/60" /></div>
            <span className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold sm:flex ${systemStatus === 'connected' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}><span className={`h-1.5 w-1.5 rounded-full ${systemStatus === 'connected' ? 'bg-emerald-600' : 'bg-amber-600'}`} />{systemStatus === 'connected' ? 'Database connected' : 'Database unavailable'}</span>
            <NotificationBell unreadCount={unreadCount} />
            <details className="relative">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[#243F58]"><span className="grid h-8 w-8 place-items-center rounded-full bg-gold text-xs font-bold text-navy">{fullName.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'SA'}</span><span className="hidden max-w-32 truncate text-xs font-semibold text-white md:block">{fullName}</span></summary>
              <div className="absolute right-0 top-11 z-30 w-56 rounded-xl border border-gold bg-white p-2 shadow-lg"><p className="truncate px-3 py-2 text-xs font-semibold text-slate-600">{fullName}</p><Link href="/profile" className="block rounded-lg px-3 py-2 text-xs hover:bg-[#F8F4EB]">My profile</Link><Link href="/change-password" className="block rounded-lg px-3 py-2 text-xs hover:bg-[#F8F4EB]">Change password</Link><SignOutButton className="w-full rounded-lg px-3 py-2 text-left text-xs text-red-700 hover:bg-red-50">Sign out</SignOutButton></div>
            </details>
          </div>
        </header>
        <main id="system-admin-main" className="mx-auto min-h-[calc(100vh-68px)] max-w-[1680px] p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
