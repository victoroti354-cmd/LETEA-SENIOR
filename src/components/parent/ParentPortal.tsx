'use client';

import Link from 'next/link';
import SignOutButton from '@/components/SignOutButton';
import SchoolLogo from '@/components/SchoolLogo';
import { useEffect, useMemo, useState } from 'react';
import { useBrowserPathname } from '@/lib/use-browser-pathname';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  Download,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Receipt,
  UsersRound,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AdminRecord } from '@/lib/admin-demo-service';
import { formatParentKes, loadParentSchoolView, type ParentChildView, type ParentSchoolView } from '@/lib/parent-demo-service';

const navigation = [
  { title: 'Overview', href: '/parent', icon: LayoutDashboard },
  { title: 'My children', href: '/parent/children', icon: UsersRound },
  { title: 'Academic results', href: '/parent/results', icon: BookOpen },
  { title: 'Attendance', href: '/parent/attendance', icon: CalendarCheck },
  { title: 'Fees & statements', href: '/parent/fees', icon: Receipt },
  { title: 'School calendar', href: '/parent/calendar', icon: CalendarDays },
  { title: 'Announcements', href: '/parent/announcements', icon: Bell },
  { title: 'Contact the school', href: '/parent/contact', icon: GraduationCap },
];

function sectionFromPath(pathname: string) {
  return pathname.split('/').filter(Boolean)[1] ?? 'overview';
}

function average(marks: AdminRecord[]) {
  return marks.length
    ? Math.round(marks.reduce((sum, mark) => sum + (mark.score ?? 0) / (mark.maxScore || 100) * 100, 0) / marks.length)
    : 0;
}

function escapeHtml(value: string) {
  const substitutions: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return value.replace(/[&<>"']/g, (character) => substitutions[character]);
}

function downloadChildReport(child: ParentChildView) {
  const rows = child.marks.map((mark) =>
    `<tr><td>${escapeHtml(mark.group.split(' · ').slice(-1)[0])}</td><td>${escapeHtml(mark.detail)}</td><td>${mark.score ?? 0} / ${mark.maxScore ?? 0}</td><td>${escapeHtml(mark.status)}</td></tr>`).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Demo learner report</title><style>body{font:15px Arial,sans-serif;color:#142b43;max-width:850px;margin:40px auto;padding:24px}.notice{border:1px solid #e8c976;background:#fff8e6;color:#805500;padding:12px}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{text-align:left;padding:12px;border-bottom:1px solid #dce3e9}</style></head><body><h1>LETEA SENIOR SCHOOL</h1><h2>Student progress report</h2><p><strong>${escapeHtml(child.profile.name)}</strong> · ${escapeHtml(child.profile.reference)} · ${escapeHtml(child.profile.group)}</p><p>Average percentage: ${average(child.marks)}%</p><p class="notice">DEMO ONLY — NOT AN OFFICIAL SCHOOL REPORT. Verify all records and grading rules.</p><table><thead><tr><th>Subject</th><th>Assessment</th><th>Score</th><th>Demo grade</th></tr></thead><tbody>${rows || '<tr><td colspan="4">No marks available</td></tr>'}</tbody></table><p>Generated ${new Date().toISOString()}</p></body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${child.profile.reference}-demo-progress-report.html`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadFeeStatement(child: ParentChildView) {
  const rows = child.feeAccounts.map((account) =>
    `<tr><td>${escapeHtml(account.group)}</td><td>${account.amountDue}</td><td>${account.amountPaid}</td><td>${account.balance}</td></tr>`).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Demo fee statement</title><style>body{font:15px Arial,sans-serif;color:#142b43;max-width:850px;margin:40px auto;padding:24px}.notice{border:1px solid #e8c976;background:#fff8e6;color:#805500;padding:12px}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{text-align:left;padding:12px;border-bottom:1px solid #dce3e9}</style></head><body><h1>LETEA SENIOR SCHOOL</h1><h2>Fee statement</h2><p>${escapeHtml(child.profile.name)} · ${escapeHtml(child.profile.reference)}</p><p class="notice">DEMO ONLY — NOT AN OFFICIAL FINANCIAL STATEMENT.</p><table><thead><tr><th>Account</th><th>Due (KES)</th><th>Paid (KES)</th><th>Balance (KES)</th></tr></thead><tbody>${rows || '<tr><td colspan="4">No fee accounts available</td></tr>'}</tbody></table><p>Generated ${new Date().toISOString()}</p></body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${child.profile.reference}-demo-fee-statement.html`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ParentPortal() {
  const pathname = useBrowserPathname();
  const section = sectionFromPath(pathname);
  const [view, setView] = useState<ParentSchoolView | null>(null);
  const [selectedReference, setSelectedReference] = useState('');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    try {
      const schoolView = loadParentSchoolView();
      // Local storage is read after hydration so server rendering stays browser-independent.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setView(schoolView);
      setSelectedReference(schoolView.children[0]?.profile.reference ?? '');
    } catch (loadFailure) {
      setError(loadFailure instanceof Error ? loadFailure.message : 'Parent demo data could not be loaded.');
    } finally {
      setReady(true);
    }
  }, []);

  const child = useMemo(
    () => view?.children.find((item) => item.profile.reference === selectedReference) ?? view?.children[0],
    [view, selectedReference],
  );
  const announcementCount = view?.announcements.length ?? 0;
  const totalBalance = child?.feeAccounts.reduce((sum, account) => sum + account.balance, 0) ?? 0;
  const active = (href: string) => href === '/parent' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  const menu = (close?: () => void) => <nav aria-label="Parent menu" className="space-y-1">
    {navigation.map(({ title, href, icon: Icon }) => <Link key={href} href={href} onClick={close} aria-current={active(href) ? 'page' : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${active(href) ? 'bg-[#EAF0F5] text-navy' : 'text-slate-600 hover:bg-slate-100'}`}><Icon size={17} /><span>{title}</span></Link>)}
  </nav>;

  return <div className="min-h-screen bg-[#F5F7F9] text-slate-800">
    <a href="#parent-main" className="skip-link">Skip to parent content</a>
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
      <Link href="/parent" className="flex items-center gap-3 border-b border-slate-100 px-5 py-5"><SchoolLogo height={48} /><span><span className="block text-sm font-extrabold text-navy">LETEA</span><span className="block text-[9px] font-bold tracking-[.19em] text-slate-500">PARENT PORTAL</span></span></Link>
      <div className="portal-sidebar-scroll min-h-0 flex-1 px-3 py-4"><p className="mb-3 px-3 text-[10px] font-extrabold uppercase tracking-[.18em] text-slate-400">Family</p>{menu()}</div>
      <div className="border-t border-slate-100 p-4"><Link href="/" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} /> View public website</Link></div>
    </aside>
    {menuOpen && <div className="fixed inset-0 z-50 bg-slate-950/40 lg:hidden" onMouseDown={(event) => { if (event.target === event.currentTarget) setMenuOpen(false); }}><aside className="portal-sidebar-scroll h-full w-[min(19rem,88vw)] bg-white p-4 shadow-2xl"><div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4"><Link href="/parent" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 text-sm font-extrabold text-navy"><SchoolLogo height={44} />LETEA PARENT</Link><button type="button" aria-label="Close parent menu" onClick={() => setMenuOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={19} /></button></div>{menu(() => setMenuOpen(false))}<Link href="/" onClick={() => setMenuOpen(false)} className="mt-4 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} /> View public website</Link><SignOutButton className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">Exit portal</SignOutButton></aside></div>}
    <div className="lg:pl-64">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur"><div className="flex h-[68px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8"><div className="flex min-w-0 items-center gap-3"><button type="button" onClick={() => setMenuOpen(true)} aria-label="Open parent menu" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-700 lg:hidden"><Menu size={19} /></button><div><p className="text-sm font-bold text-slate-800">Family workspace</p><p className="hidden text-[11px] text-slate-500 sm:block">Parent portal · Demo mode</p></div></div><div className="flex items-center gap-3"><Link href="/parent/announcements" aria-label={`${announcementCount} announcements`} title="View announcements" className="relative grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"><Bell size={18} />{announcementCount > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-amber-600 px-1 text-[9px] font-bold text-white">{announcementCount}</span>}</Link>{view && <div className="hidden items-center gap-2 sm:flex"><span className="grid h-9 w-9 place-items-center rounded-full bg-navy text-xs font-bold text-white">DP</span><div><p className="text-xs font-bold text-slate-800">{view.guardian.displayName}</p><p className="text-[10px] text-slate-500">{view.children.length} linked demo learners</p></div></div>}<SignOutButton className="hidden rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 sm:block">Exit demo</SignOutButton></div></div></header>
      <main id="parent-main" tabIndex={-1} className="mx-auto max-w-[1500px] p-4 sm:p-6 lg:p-8">
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-950"><strong>Parent demo:</strong> this read-only preview shows fictional linked learner records from this browser. Its links are fixed demo data, not authenticated ownership checks. Do not enter real family or student information.</div>
        {!ready ? <div className="grid min-h-64 place-items-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">Loading parent demo…</div>
          : error || !view || !child ? <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center"><h1 className="text-xl font-bold text-slate-900">Could not load parent demo</h1><p role="alert" className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600">{error || 'Linked learner records are unavailable.'}</p><button type="button" onClick={() => window.location.reload()} className="mt-5 rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white">Reload parent demo</button></section>
            : <div className="space-y-6"><div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Family dashboard</p><h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{section === 'overview' ? `Welcome, ${view.guardian.displayName.split(' ')[1]}` : pageTitle(section)}</h1><p className="mt-2 text-sm text-slate-500">Review learning progress and school information for linked learners.</p></div><label className="block w-full text-xs font-semibold text-slate-600 sm:w-64">Selected learner<select value={child.profile.reference} onChange={(event) => setSelectedReference(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800"><option value="">Select a learner</option>{view.children.map((item) => <option key={item.profile.reference} value={item.profile.reference}>{item.profile.name} · {item.profile.group}</option>)}</select></label></div>
              {section === 'overview' ? <Overview view={view} child={child} totalBalance={totalBalance} onDownload={() => downloadChildReport(child)} />
                : section === 'children' ? <ChildrenSection view={view} selected={child} onDownload={() => downloadChildReport(child)} />
                  : section === 'results' ? <ResultsSection child={child} onDownload={() => downloadChildReport(child)} />
                    : section === 'attendance' ? <AttendanceSection child={child} />
                      : section === 'fees' ? <FeesSection child={child} onDownload={() => downloadFeeStatement(child)} />
                        : section === 'calendar' ? <CalendarSection events={view.events} child={child} />
                          : section === 'announcements' ? <AnnouncementsSection announcements={view.announcements} events={view.events} />
                            : section === 'contact' ? <section className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="text-lg font-bold text-slate-900">Contact the school</h2><p className="mt-2 text-sm leading-6 text-slate-600">Use the public contact page for school contact details. If this is a safeguarding, attendance, academic or fee concern, contact the school using verified official channels.</p><Link href="/contact" className="mt-4 inline-flex rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white">Open contact page</Link></section>
                              : <section className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="font-bold text-slate-900">Parent portal page not found</h2><p className="mt-2 text-sm text-slate-600">Choose a section from the parent menu.</p><Link href="/parent" className="mt-4 inline-flex text-sm font-bold text-navy underline">Return to overview</Link></section>}
            </div>}
      </main>
    </div>
  </div>;
}

function pageTitle(section: string) {
  return ({ children: 'My children', results: 'Academic results', attendance: 'Attendance', fees: 'Fees & statements', calendar: 'School calendar', announcements: 'Announcements', contact: 'Contact the school' } as Record<string, string>)[section] ?? 'Parent portal';
}

function SummaryCard({ title, value, note, icon: Icon }: { title: string; value: string | number; note: string; icon: typeof UsersRound }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-start justify-between"><div><p className="text-sm text-slate-500">{title}</p><p className="mt-2 text-2xl font-extrabold text-slate-900">{value}</p></div><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-800"><Icon size={19} /></span></div><p className="mt-3 text-xs text-slate-500">{note}</p></article>;
}

function Overview({ view, child, totalBalance, onDownload }: { view: ParentSchoolView; child: ParentChildView; totalBalance: number; onDownload: () => void }) {
  const attended = child.attendance.filter((record) => ['Present', 'Late'].includes(record.status)).length;
  const rate = child.attendance.length ? Math.round(attended / child.attendance.length * 100) : 0;
  const subjectData = Array.from(new Set(child.marks.map((mark) => mark.group.split(' · ').slice(-1)[0]))).map((subject) => ({ subject, average: average(child.marks.filter((mark) => mark.group.split(' · ').slice(-1)[0] === subject)) }));
  return <div className="space-y-5"><div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-bold text-slate-900">{child.profile.name}</h2><p className="mt-1 text-sm text-slate-500">{child.profile.group} · {child.profile.reference} · fictional learner</p></div><button type="button" onClick={onDownload} className="inline-flex w-fit items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white"><Download size={16} /> Download demo report</button></div><div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4"><SummaryCard title="Linked learners" value={view.children.length} note="Fictional demo family" icon={UsersRound} /><SummaryCard title="Academic average" value={`${average(child.marks)}%`} note={`${child.marks.length} available sample marks`} icon={BookOpen} /><SummaryCard title="Attendance" value={`${rate}%`} note={`${attended} present or late entries`} icon={CalendarCheck} /><SummaryCard title="Fee balance" value={formatParentKes(totalBalance)} note="Illustrative ledger only" icon={Receipt} /></div><div className="grid gap-5 xl:grid-cols-2"><section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900">Academic progress</h2><p className="mt-1 text-xs text-slate-500">Based on available fictional assessment records.</p><div className="mt-4 h-64">{subjectData.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={subjectData}><CartesianGrid stroke="#E8EDF1" vertical={false} /><XAxis dataKey="subject" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis domain={[0, 100]} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip formatter={(value) => [`${value}%`, 'Average']} /><Bar dataKey="average" fill="#1D4563" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer> : <p className="grid h-full place-items-center text-sm text-slate-500">No assessment results available.</p>}</div></section><section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900">Linked children</h2><div className="mt-3 divide-y divide-slate-100">{view.children.map((item) => <div key={item.profile.reference} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-semibold text-slate-800">{item.profile.name}</p><p className="mt-1 text-xs text-slate-500">{item.profile.group} · {item.profile.reference}</p></div><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">{item.profile.status}</span></div>)}</div><p className="mt-3 text-xs text-slate-500">{view.announcements.length} parent-facing notices · {view.events.length} published events</p></section></div></div>;
}

function ChildrenSection({ view, selected, onDownload }: { view: ParentSchoolView; selected: ParentChildView; onDownload: () => void }) {
  return <div className="grid gap-4 md:grid-cols-2">{view.children.map((child) => <article key={child.profile.reference} className={`rounded-2xl border bg-white p-5 ${child.profile.reference === selected.profile.reference ? 'border-navy ring-1 ring-navy/10' : 'border-slate-200'}`}><div className="flex items-start justify-between"><div><h2 className="font-bold text-slate-900">{child.profile.name}</h2><p className="mt-1 text-sm text-slate-500">{child.profile.group}</p></div><GraduationCap className="text-navy" /></div><dl className="mt-5 space-y-3 text-sm"><div className="flex justify-between gap-4"><dt className="text-slate-500">Admission number</dt><dd className="font-medium">{child.profile.reference}</dd></div><div className="flex justify-between gap-4"><dt className="text-slate-500">Academic average</dt><dd className="font-medium">{average(child.marks)}%</dd></div><div className="flex justify-between gap-4"><dt className="text-slate-500">Fee balance</dt><dd className="font-medium">{formatParentKes(child.feeAccounts.reduce((sum, item) => sum + item.balance, 0))}</dd></div></dl><button type="button" onClick={onDownload} disabled={child.profile.reference !== selected.profile.reference} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"><Download size={15} /> Download selected report</button></article>)}</div>;
}

function ResultsSection({ child, onDownload }: { child: ParentChildView; onDownload: () => void }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="font-bold text-slate-900">{child.profile.name} · Results</h2><p className="mt-1 text-xs text-slate-500">Demo results only; school grading policy is not configured.</p></div><button type="button" onClick={onDownload} className="inline-flex w-fit items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white"><Download size={15} /> Download report</button></div><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-3">Subject</th><th className="px-3 py-3">Assessment</th><th className="px-3 py-3">Score</th><th className="px-3 py-3">Demo grade</th></tr></thead><tbody className="divide-y divide-slate-100">{child.marks.length ? child.marks.map((mark) => <tr key={mark.id}><td className="px-3 py-3">{mark.group.split(' · ').slice(-1)[0]}</td><td className="px-3 py-3">{mark.detail}</td><td className="px-3 py-3">{mark.score} / {mark.maxScore}</td><td className="px-3 py-3">{mark.status}</td></tr>) : <tr><td className="px-3 py-6 text-center text-slate-500" colSpan={4}>No results are available for this demo learner.</td></tr>}</tbody></table></div><p className="mt-4 text-sm text-slate-600">Average: <strong>{average(child.marks)}%</strong></p></section>;
}

function AttendanceSection({ child }: { child: ParentChildView }) {
  const present = child.attendance.filter((item) => ['Present', 'Late'].includes(item.status)).length;
  return <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900">{child.profile.name} · Attendance</h2><p className="mt-1 text-xs text-slate-500">{present} of {child.attendance.length} demo attendance entries were present or late.</p><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[460px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-3">Date</th><th className="px-3 py-3">Class</th><th className="px-3 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{child.attendance.length ? child.attendance.map((item) => <tr key={item.id}><td className="px-3 py-3">{item.detail}</td><td className="px-3 py-3">{item.group}</td><td className="px-3 py-3">{item.status}</td></tr>) : <tr><td className="px-3 py-6 text-center text-slate-500" colSpan={3}>No attendance entries found.</td></tr>}</tbody></table></div></section>;
}

function FeesSection({ child, onDownload }: { child: ParentChildView; onDownload: () => void }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="font-bold text-slate-900">{child.profile.name} · Fee accounts</h2><p className="mt-1 text-xs text-slate-500">Payment recording and M-Pesa are not available in this preview.</p></div><button type="button" onClick={onDownload} className="inline-flex w-fit items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white"><Download size={15} /> Download statement</button></div><div className="mt-4 space-y-4">{child.feeAccounts.length ? child.feeAccounts.map((account) => <article key={account.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold text-slate-800">{account.group}</h3><span className="text-xs font-semibold text-slate-600">{account.status}</span></div><div className="mt-3 grid gap-2 text-sm sm:grid-cols-3"><p>Due: <strong>{formatParentKes(account.amountDue)}</strong></p><p>Paid: <strong>{formatParentKes(account.amountPaid)}</strong></p><p>Balance: <strong>{formatParentKes(account.balance)}</strong></p></div><h4 className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">Demo payment history</h4>{account.paymentHistory.length ? <ul className="mt-2 divide-y divide-slate-100 text-sm">{account.paymentHistory.map((payment) => <li key={`${payment.receiptNumber}-${payment.paidAt}`} className="flex flex-wrap justify-between gap-2 py-2"><span>{payment.receiptNumber} · {payment.method}</span><span>{formatParentKes(payment.amount)} · {new Date(payment.paidAt).toLocaleDateString('en-KE')}</span></li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No payments listed.</p>}</article>) : <p className="text-sm text-slate-500">No demo fee accounts found.</p>}</div></section>;
}

function CalendarSection({ events, child }: { events: AdminRecord[]; child: ParentChildView }) {
  return <div className="grid gap-5 xl:grid-cols-2"><section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900">Published school events</h2><p className="mt-1 text-xs text-slate-500">Illustrative event details; confirm official dates with the school.</p><div className="mt-3 divide-y divide-slate-100">{events.length ? events.map((event) => <article key={event.id} className="py-3"><h3 className="text-sm font-semibold text-slate-800">{event.name}</h3><p className="mt-1 text-xs text-slate-500">{event.detail} · {event.group}</p></article>) : <p className="py-4 text-sm text-slate-500">No published events.</p>}</div></section><section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900">{child.profile.name} · Class timetable</h2><div className="mt-3 divide-y divide-slate-100">{child.timetable.length ? child.timetable.map((lesson) => <article key={lesson.id} className="flex justify-between gap-3 py-3 text-sm"><div><p className="font-semibold text-slate-800">{lesson.subjectName}</p><p className="mt-1 text-xs text-slate-500">{lesson.day} · {lesson.room}</p></div><span className="whitespace-nowrap text-xs text-slate-500">{lesson.start}–{lesson.end}</span></article>) : <p className="py-4 text-sm text-slate-500">No timetable entries found.</p>}</div></section></div>;
}

function AnnouncementsSection({ announcements, events }: { announcements: AdminRecord[]; events: AdminRecord[] }) {
  return <div className="grid gap-5 xl:grid-cols-2">{[[announcements, 'Parent announcements'], [events, 'School events']].map(([records, title]) => <section key={String(title)} className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900">{String(title)}</h2><div className="mt-3 divide-y divide-slate-100">{(records as AdminRecord[]).length ? (records as AdminRecord[]).map((item) => <article key={item.id} className="py-3"><h3 className="text-sm font-semibold text-slate-800">{item.name}</h3><p className="mt-1 text-sm leading-6 text-slate-600">{item.detail}</p><p className="mt-1 text-xs text-slate-500">{item.group}</p></article>) : <p className="py-4 text-sm text-slate-500">No published items.</p>}</div></section>)}</div>;
}
