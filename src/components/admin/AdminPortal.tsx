'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useBrowserPathname } from '@/lib/use-browser-pathname';
import SignOutButton from '@/components/SignOutButton';
import SchoolLogo from '@/components/SchoolLogo';
import {
  Activity,
  ArrowLeft,
  Bell,
  BookOpenCheck,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Megaphone,
  School,
  Settings,
  Shapes,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';
import AdminDashboard from './AdminDashboard';
import AdminRecordsModule from './AdminRecordsModule';
import AdminReportsModule from './AdminReportsModule';
import AdminSettingsModule from './AdminSettingsModule';
import { moduleBySection } from './admin-config';
import {
  createAuditEntry,
  createSeedAdminStore,
  loadAdminDemoStore,
  saveAdminDemoStore,
  type AdminCollection,
  type AdminDemoStore,
  type AdminPayment,
  type AdminRecord,
  type AdminRole,
  type AdminSettings,
} from '@/lib/admin-demo-service';

const navigation = [
  { title: 'Overview', href: '/admin', icon: LayoutDashboard },
  { title: 'Students', href: '/admin/students', icon: GraduationCap },
  { title: 'Staff', href: '/admin/staff', icon: UsersRound },
  { title: 'Classes', href: '/admin/classes', icon: School },
  { title: 'Subjects', href: '/admin/subjects', icon: BookOpenCheck },
  { title: 'Years & terms', href: '/admin/terms', icon: CalendarDays },
  { title: 'Examinations', href: '/admin/examinations', icon: ClipboardList },
  { title: 'Marks', href: '/admin/marks', icon: Activity },
  { title: 'Attendance', href: '/admin/attendance', icon: CalendarCheck },
  { title: 'Fee structures', href: '/admin/fee-structures', icon: Wallet },
  { title: 'Fees', href: '/admin/fees', icon: Wallet },
  { title: 'Admissions', href: '/admin/admissions', icon: GraduationCap },
  { title: 'Announcements', href: '/admin/announcements', icon: Megaphone },
  { title: 'Events', href: '/admin/events', icon: CalendarDays },
  { title: 'Reports', href: '/admin/reports', icon: Shapes },
  { title: 'Settings', href: '/admin/settings', icon: Settings },
];

function getSection(pathname: string) {
  const parts = pathname.split('/').filter(Boolean);
  return parts[1] ?? 'overview';
}

function AdminNavigation({ pathname, close }: { pathname: string; close?: () => void }) {
  return <nav aria-label="Administrator menu" className="space-y-1">
    {navigation.map(({ title, href, icon: Icon }) => {
      const active = href === '/admin' ? pathname === '/admin' : pathname === href || pathname.startsWith(`${href}/`);
      return <Link key={href} href={href} onClick={close} aria-current={active ? 'page' : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${active ? 'bg-[#EAF0F5] text-navy' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
        <Icon size={17} strokeWidth={active ? 2.4 : 1.8} /><span>{title}</span>
      </Link>;
    })}
  </nav>;
}

export default function AdminPortal() {
  const pathname = useBrowserPathname();
  const section = getSection(pathname);
  const [store, setStore] = useState<AdminDemoStore>(() => createSeedAdminStore());
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    try {
      // Local storage is read after hydration so server rendering stays browser-independent.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStore(loadAdminDemoStore());
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Demo data could not be loaded.');
    } finally {
      setReady(true);
    }
  }, []);

  function persist(next: AdminDemoStore, action: string, entity: string, summary: string) {
    const updated: AdminDemoStore = {
      ...next,
      audit: [createAuditEntry(action, entity, summary), ...next.audit].slice(0, 100),
    };
    try {
      saveAdminDemoStore(updated);
      setStore(updated);
      setSaveError('');
      setNotice(summary);
      return true;
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'The demo change could not be saved.');
      setNotice('');
      return false;
    }
  }

  function saveRecord(collection: AdminCollection, record: AdminRecord, editing: boolean) {
    const current = store[collection];
    const updatedRecords = editing
      ? current.map((item) => item.id === record.id ? record : item)
      : [record, ...current];
    return persist({ ...store, [collection]: updatedRecords }, editing ? 'updated' : 'created', collection, `${editing ? 'Updated' : 'Added'} ${record.name} in ${collection}.`);
  }

  function deleteRecord(collection: AdminCollection, record: AdminRecord) {
    const updated: AdminDemoStore = {
      ...store,
      [collection]: store[collection].filter((item) => item.id !== record.id),
      ...(collection === 'fees' ? { payments: store.payments.filter((payment) => payment.feeRecordId !== record.id) } : {}),
    };
    return persist(updated, 'deleted', collection, `Deleted ${record.name} from ${collection}.`);
  }

  function recordPayment(record: AdminRecord, payment: Omit<AdminPayment, 'id' | 'feeRecordId' | 'receiptNumber' | 'paidAt'>) {
    const nextAmount = (record.amountPaid ?? 0) + payment.amount;
    const due = record.amountDue ?? 0;
    if (payment.amount <= 0 || nextAmount > due) {
      setSaveError('The payment amount must be positive and cannot exceed the remaining balance.');
      return false;
    }
    const largestReceiptNumber = store.payments.reduce((max, existing) => Math.max(max, Number(existing.receiptNumber.match(/\d+$/)?.[0] ?? 0)), 0);
    const receiptNumber = `DEMO-RCPT-${String(largestReceiptNumber + 1).padStart(3, '0')}`;
    const transaction: AdminPayment = {
      ...payment,
      id: crypto.randomUUID(),
      feeRecordId: record.id,
      receiptNumber,
      paidAt: new Date().toISOString(),
    };
    const updatedFee: AdminRecord = {
      ...record,
      amountPaid: nextAmount,
      status: nextAmount >= due ? 'Paid' : 'Part paid',
    };
    return persist({
      ...store,
      fees: store.fees.map((fee) => fee.id === record.id ? updatedFee : fee),
      payments: [transaction, ...store.payments],
    }, 'payment recorded', 'fees', `Recorded ${payment.amount.toLocaleString('en-KE')} KES for ${record.name} (${receiptNumber}).`);
  }

  function saveSettings(settings: AdminSettings) {
    return persist({ ...store, settings }, 'updated', 'settings', 'Updated demo school settings.');
  }

  function saveUserRole(userId: string, role: AdminRole) {
    const user = store.users.find((item) => item.id === userId);
    if (!user) {
      setSaveError('The demo user could not be found.');
      return false;
    }
    return persist({
      ...store,
      users: store.users.map((item) => item.id === userId ? { ...item, role } : item),
    }, 'role assigned', 'users', `Assigned ${role} role to ${user.displayName}.`);
  }

  function resetDemo() {
    if (!window.confirm('Reset all local administrator demo records to the original sample data?')) return;
    const seed = createSeedAdminStore();
    try {
      saveAdminDemoStore(seed);
      setStore(seed);
      setLoadError('');
      setSaveError('');
      setNotice('Administrator demo data reset.');
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Demo data could not be reset.');
    }
  }

  const pendingApplications = store.admissions.filter((application) => ['Received', 'Under review'].includes(application.status)).length;
  const collection = moduleBySection[section];
  const validSection = section === 'overview' || section === 'reports' || section === 'settings' || Boolean(collection);

  return (
    <div className="min-h-screen bg-[#F5F7F9] text-slate-800">
      <a href="#admin-main" className="skip-link">Skip to administrator content</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <Link href="/admin" className="flex items-center gap-3 border-b border-slate-100 px-5 py-5">
          <SchoolLogo height={44} />
          <span><span className="block text-sm font-extrabold tracking-wide text-navy">LETEA</span><span className="block text-[9px] font-bold tracking-[.19em] text-slate-500">ADMIN PORTAL</span></span>
        </Link>
        <div className="portal-sidebar-scroll min-h-0 flex-1 px-3 py-4">
          <p className="mb-3 px-3 text-[10px] font-extrabold uppercase tracking-[.18em] text-slate-400">School management</p>
          <AdminNavigation pathname={pathname} />
        </div>
        <div className="border-t border-slate-100 p-4">
          <Link href="/" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} /> View public website</Link>
        </div>
      </aside>

      {mobileMenuOpen && <div className="fixed inset-0 z-50 bg-slate-950/40 lg:hidden" onMouseDown={(event) => { if (event.target === event.currentTarget) setMobileMenuOpen(false); }}>
        <aside className="portal-sidebar-scroll h-full w-[min(19rem,88vw)] bg-white p-4 shadow-2xl">
          <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
            <Link href="/admin" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3"><SchoolLogo height={40} /><span className="text-sm font-extrabold text-navy">LETEA ADMIN</span></Link>
            <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close admin menu" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={19} /></button>
          </div>
          <AdminNavigation pathname={pathname} close={() => setMobileMenuOpen(false)} />
          <Link href="/" onClick={() => setMobileMenuOpen(false)} className="mt-4 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} /> View public website</Link>
          <SignOutButton className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">Exit portal</SignOutButton>
        </aside>
      </div>}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex h-[68px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button type="button" onClick={() => setMobileMenuOpen(true)} aria-label="Open admin menu" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-700 lg:hidden"><Menu size={19} /></button>
              <div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">School management</p><p className="hidden text-[11px] text-slate-500 sm:block">Administrator workspace · Demo mode</p></div>
            </div>
            <div className="flex items-center gap-3">
              <Link href="/admin/admissions" aria-label={`${pendingApplications} applications to review`} title="View applications" className="relative grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"><Bell size={18} />{pendingApplications > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white">{pendingApplications}</span>}</Link>
              <div className="hidden items-center gap-2 sm:flex"><span className="grid h-9 w-9 place-items-center rounded-full bg-navy text-xs font-bold text-white">DA</span><div><p className="text-xs font-bold text-slate-800">Demo Administrator</p><p className="text-[10px] text-slate-500">Local preview</p></div></div>
              <SignOutButton className="hidden rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 sm:block">Exit demo</SignOutButton>
            </div>
          </div>
        </header>

        <main id="admin-main" tabIndex={-1} className="mx-auto max-w-[1600px] p-4 sm:p-6 lg:p-8">
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-950"><strong>Administrator demo:</strong> records are fictional and saved only in this browser. Supabase can protect portal sign-in when configured, but these demo records are not database-backed or protected. Do not enter real student, staff or financial data.</div>
          {saveError && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"><span>{saveError}</span><button type="button" onClick={() => setSaveError('')} className="font-bold underline">Dismiss</button></div>}
          {notice && <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><span>{notice}</span><button type="button" onClick={() => setNotice('')} aria-label="Dismiss confirmation" className="rounded p-1 hover:bg-emerald-100"><X size={15} /></button></div>}

          {!ready ? <div className="grid min-h-64 place-items-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">Loading local demo workspace…</div>
            : loadError ? <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center"><h1 className="text-xl font-bold text-slate-900">Could not load demo data</h1><p role="alert" className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600">{loadError}</p><button type="button" onClick={resetDemo} className="mt-5 rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white">Reset demo data</button></section>
              : !validSection ? <section className="rounded-2xl border border-slate-200 bg-white p-8"><h1 className="text-xl font-bold text-slate-900">Administrator page not found</h1><p className="mt-2 text-sm text-slate-600">Choose a module from the navigation.</p><Link href="/admin" className="mt-4 inline-block text-sm font-bold text-navy underline">Return to overview</Link></section>
                : section === 'overview' ? <AdminDashboard store={store} />
                  : section === 'reports' ? <AdminReportsModule store={store} />
                    : section === 'settings' ? <AdminSettingsModule settings={store.settings} users={store.users} onSaveSettings={saveSettings} onSaveRole={saveUserRole} />
                      : collection ? <AdminRecordsModule collection={collection} store={store} onSave={(record, editing) => saveRecord(collection, record, editing)} onDelete={(record) => deleteRecord(collection, record)} onPayment={recordPayment} />
                        : null}
        </main>
      </div>
    </div>
  );
}
