'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { useBrowserPathname, useBrowserSearch } from '@/lib/use-browser-pathname';
import {
  Activity, Bell, BookOpenCheck, CalendarDays, ChevronRight, GraduationCap,
  LayoutDashboard, Menu, PanelLeftClose, PanelLeftOpen, School, Search,
  Settings, ShieldCheck, UserRound, UsersRound, WalletCards, X,
  type LucideIcon,
} from 'lucide-react';
import SignOutButton from '@/components/SignOutButton';
import SchoolLogo from '@/components/SchoolLogo';
import NotificationBell from '@/components/layouts/NotificationBell';
import type { ModuleIcon, ModuleRegistryEntry } from '@/lib/module-registry';

const iconMap: Record<ModuleIcon, LucideIcon> = {
  overview: LayoutDashboard,
  users: UsersRound,
  graduation: GraduationCap,
  school: School,
  calendar: CalendarDays,
  attendance: Activity,
  reports: BookOpenCheck,
  settings: Settings,
  finance: WalletCards,
  admissions: UserRound,
  exam: BookOpenCheck,
  departments: School,
  announcements: Bell,
  approval: ShieldCheck,
  profile: UserRound,
  shield: ShieldCheck,
};

function isActive(pathname: string, href: string) {
  return href.endsWith('/') || href === '/admin'
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}

export default function PortalLayout({
  children,
  title,
  fullName,
  unreadCount,
  modules,
  gradeFiltering = false,
  systemAdminHref,
}: {
  children: ReactNode;
  title: string;
  fullName: string;
  unreadCount: number | null;
  modules: ModuleRegistryEntry[];
  gradeFiltering?: boolean;
  systemAdminHref?: string;
}) {
  const pathname = useBrowserPathname();
  const browserSearch = useBrowserSearch();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const filtered = modules.filter((module) =>
    module.name.toLowerCase().includes(navSearch.trim().toLowerCase()),
  );
  const query = new URLSearchParams(browserSearch);
  const selectedGrade = query.get('grade') || 'Grade 10';
  const withGrade = (href: string) => {
    if (!gradeFiltering) return href;
    const params = new URLSearchParams();
    params.set('grade', selectedGrade);
    return `${href}?${params.toString()}`;
  };
  const gradeOptions = ['Grade 10', 'Grade 11', 'Grade 12'];
  const gradeSelectorHref = (grade: string) => {
    const params = new URLSearchParams(browserSearch);
    params.set('grade', grade);
    return `${pathname || modules[0]?.route || '/academics-admin'}?${params.toString()}`;
  };

  function navigation(closeMobile = false) {
    return (
      <nav aria-label={`${title} menu`} className="portal-sidebar-scroll h-full space-y-1 px-3 py-4">
        {filtered.map((module) => {
          const Icon = iconMap[module.icon];
          const active = isActive(pathname, module.route);
          return (
            <Link
              key={module.id}
              href={withGrade(module.route)}
              onClick={() => closeMobile && setMobileOpen(false)}
              aria-current={active ? 'page' : undefined}
              title={collapsed ? module.name : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                active ? 'bg-gold text-navy shadow-sm' : 'text-white/80 hover:bg-[#243F58] hover:text-white'
              }`}
            >
              <Icon size={17} className="shrink-0" />
              <span className={collapsed ? 'sr-only' : 'truncate'}>{module.name}</span>
            </Link>
          );
        })}
      </nav>
    );
  }

  const root = modules[0]?.route ?? '/';
  const crumbs = pathname.split('/').filter(Boolean).slice(1).map((part) => part.replaceAll('-', ' '));
  const current = modules.find((module) => isActive(pathname, module.route));

  return (
    <div className="min-h-screen bg-[#F8F4EB] text-slate-800">
      <a href="#portal-main" className="skip-link">Skip to portal content</a>
      <aside className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-gold bg-navy transition-[width] lg:flex ${collapsed ? 'w-[76px]' : 'w-64'}`}>
        <Link href={withGrade(root)} className={`flex h-[76px] items-center gap-3 border-b border-gold ${collapsed ? 'justify-center px-2' : 'px-5'}`}>
          <SchoolLogo height={48} />
          {!collapsed && (
            <span>
              <span className="block text-sm font-extrabold tracking-wide text-white">LETEA</span>
              <span className="block text-[9px] font-bold tracking-[.18em] text-gold">{title.toUpperCase()}</span>
            </span>
          )}
        </Link>
        {!collapsed && (
          <div className="px-3 pt-3">
            <label htmlFor="portal-nav-search" className="sr-only">Search modules</label>
            <div className="flex items-center gap-2 rounded-lg border border-[#647A8D] bg-[#1D3852] px-3">
              <Search size={15} className="text-gold" />
              <input id="portal-nav-search" value={navSearch} onChange={(event) => setNavSearch(event.target.value)} placeholder="Search modules" className="h-9 w-full bg-transparent text-xs text-white outline-none placeholder:text-white/60" />
            </div>
          </div>
        )}
        <div className="min-h-0 flex-1">{navigation()}</div>
        <div className="border-t border-gold p-4"><Link href="/" className="text-xs font-semibold text-gold hover:text-white">{collapsed ? 'Site' : 'View public website'}</Link></div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-slate-950/30" />
          <aside className="relative flex h-full w-[min(88vw,340px)] flex-col bg-navy shadow-xl">
            <div className="flex h-[76px] items-center justify-between border-b border-gold px-5">
              <Link href={withGrade(root)} className="flex items-center gap-3" onClick={() => setMobileOpen(false)}>
                <SchoolLogo height={48} />
                <span><span className="block text-sm font-extrabold text-white">LETEA</span><span className="block text-[9px] font-bold tracking-[.18em] text-gold">{title.toUpperCase()}</span></span>
              </Link>
              <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close menu" className="grid h-9 w-9 place-items-center rounded-lg text-white hover:bg-[#243F58]"><X size={18} /></button>
            </div>
            <div className="min-h-0 flex-1">{navigation(true)}</div>
          </aside>
        </div>
      )}

      <div className={collapsed ? 'lg:pl-[76px]' : 'lg:pl-64'}>
        <header className="sticky top-0 z-20 border-b-2 border-gold bg-navy">
          <div className="flex h-[68px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button type="button" aria-label="Open navigation" onClick={() => setMobileOpen(true)} className="grid h-9 w-9 place-items-center rounded-lg border border-[#647A8D] text-white hover:bg-[#243F58] lg:hidden"><Menu size={17} /></button>
            <button type="button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed((value) => !value)} className="hidden h-9 w-9 place-items-center rounded-lg border border-[#647A8D] text-white hover:bg-[#243F58] lg:grid">{collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}</button>
            <div className="min-w-0 flex-1">
              <div className="hidden items-center gap-2 text-[10px] capitalize text-white/60 sm:flex">
                <Link href={withGrade(root)} className="text-gold hover:text-white">{title}</Link>
                {crumbs.map((part, index) => <span key={`${part}-${index}`} className="flex items-center gap-2"><ChevronRight size={12} /><span>{part}</span></span>)}
              </div>
              <h1 className="truncate text-sm font-bold text-white">{current?.name ?? title}</h1>
            </div>
            <NotificationBell unreadCount={unreadCount} />
            {systemAdminHref && <Link href={systemAdminHref} className="hidden rounded-lg border border-gold px-3 py-2 text-xs font-semibold text-gold hover:bg-[#243F58] lg:inline-flex">System controls</Link>}
            <details className="relative">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[#243F58]">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-gold text-xs font-bold text-navy">{fullName.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span>
                <span className="hidden max-w-32 truncate text-xs font-semibold text-white md:block">{fullName}</span>
              </summary>
              <div className="absolute right-0 top-11 z-30 w-56 rounded-xl border border-gold bg-white p-2 shadow-lg">
                <p className="truncate px-3 py-2 text-xs font-semibold text-slate-600">{fullName}</p>
                <Link href="/profile" className="block rounded-lg px-3 py-2 text-xs hover:bg-slate-50">My profile</Link>
                <Link href="/change-password" className="block rounded-lg px-3 py-2 text-xs hover:bg-slate-50">Change password</Link>
                <SignOutButton className="w-full rounded-lg px-3 py-2 text-left text-xs text-red-700 hover:bg-red-50">Sign out</SignOutButton>
              </div>
            </details>
          </div>
        </header>
        <main id="portal-main" tabIndex={-1} className="mx-auto min-h-[calc(100vh-68px)] max-w-[1600px] p-4 sm:p-6 lg:p-8">
          {gradeFiltering && (
            <nav aria-label="Grade filter" className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-gold bg-white p-3">
              <span className="mr-2 text-xs font-bold uppercase tracking-wide text-slate-500">Selected grade</span>
              {gradeOptions.map((grade) => (
                <Link key={grade} href={gradeSelectorHref(grade)} aria-current={selectedGrade === grade ? 'page' : undefined} className={`rounded-lg px-4 py-2 text-sm font-bold ${selectedGrade === grade ? 'bg-gold text-navy' : 'border border-slate-200 text-slate-700 hover:bg-[#F8F4EB]'}`}>
                  {grade}
                </Link>
              ))}
            </nav>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
