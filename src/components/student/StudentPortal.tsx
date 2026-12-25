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
  CheckCircle2,
  Clock3,
  Download,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Receipt,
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
import {
  formatStudentKes,
  loadStudentSchoolView,
  type StudentSchoolView,
  type StudentFeeAccount,
} from '@/lib/student-demo-service';
import type { TeacherMaterial, TeacherTimetableEntry } from '@/lib/teacher-demo-service';

const navigation = [
  { title: 'Overview', href: '/student', icon: LayoutDashboard },
  { title: 'My profile', href: '/student/profile', icon: GraduationCap },
  { title: 'My results', href: '/student/results', icon: BookOpen },
  { title: 'Attendance', href: '/student/attendance', icon: CalendarCheck },
  { title: 'Timetable', href: '/student/timetable', icon: CalendarDays },
  { title: 'Learning materials', href: '/student/materials', icon: FileText },
  { title: 'Announcements', href: '/student/announcements', icon: Bell },
  { title: 'My fees', href: '/student/fees', icon: Receipt },
];

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

function getSection(pathname: string) {
  return pathname.split('/').filter(Boolean)[1] ?? 'overview';
}

function StudentNavigation({ pathname, close }: { pathname: string; close?: () => void }) {
  return <nav aria-label="Student menu" className="space-y-1">
    {navigation.map(({ title, href, icon: Icon }) => {
      const active = href === '/student' ? pathname === '/student' : pathname === href || pathname.startsWith(`${href}/`);
      return <Link key={href} href={href} onClick={close} aria-current={active ? 'page' : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${active ? 'bg-[#EAF0F5] text-navy' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
        <Icon size={17} strokeWidth={active ? 2.4 : 1.8} /><span>{title}</span>
      </Link>;
    })}
  </nav>;
}

function markAverage(marks: AdminRecord[]) {
  if (!marks.length) return 0;
  return Math.round(marks.reduce((sum, mark) => sum + (mark.score ?? 0) / (mark.maxScore || 100) * 100, 0) / marks.length);
}

function gradeStyle(grade: string) {
  if (grade === 'A' || grade === 'B' || grade === 'Present') return 'bg-emerald-50 text-emerald-800';
  if (grade === 'Absent' || grade === 'Needs review') return 'bg-rose-50 text-rose-800';
  if (grade === 'Late' || grade === 'Excused') return 'bg-amber-50 text-amber-800';
  return 'bg-slate-100 text-slate-700';
}

function escapeHtml(value: string) {
  const substitutions: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return value.replace(/[&<>"']/g, (character) => substitutions[character]);
}

function downloadReportCard(view: StudentSchoolView) {
  const rows = view.marks.map((mark) => `<tr><td>${escapeHtml(mark.group.split(' · ').slice(-1)[0])}</td><td>${escapeHtml(mark.detail)}</td><td>${mark.score ?? 0} / ${mark.maxScore ?? 0}</td><td>${escapeHtml(mark.status)}</td></tr>`).join('');
  const report = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Demo student report card</title>
<style>body{font:15px Arial,sans-serif;color:#142b43;max-width:850px;margin:40px auto;padding:24px}h1{margin-bottom:4px}.notice{border:1px solid #e8c976;background:#fff8e6;color:#805500;padding:12px;margin:20px 0}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{text-align:left;padding:12px;border-bottom:1px solid #dce3e9}th{background:#f4f6f7}</style></head>
<body><h1>LETEA SENIOR SCHOOL</h1><h2>Student progress report</h2><p><strong>${escapeHtml(view.profile.name)}</strong> · ${escapeHtml(view.profile.reference)} · ${escapeHtml(view.profile.group)}</p><p>Average percentage: <strong>${markAverage(view.marks)}%</strong></p><p class="notice">DEMO ONLY — NOT AN OFFICIAL SCHOOL REPORT CARD. Records and grades are illustrative; confirm grading rules and school information before use.</p><table><thead><tr><th>Subject</th><th>Assessment</th><th>Score</th><th>Demo grade</th></tr></thead><tbody>${rows || '<tr><td colspan="4">No marks available</td></tr>'}</tbody></table><p>Generated ${new Date().toISOString()}</p></body></html>`;
  const url = URL.createObjectURL(new Blob([report], { type: 'text/html;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${view.profile.reference}-demo-report-card.html`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function StudentPortal() {
  const pathname = useBrowserPathname();
  const section = getSection(pathname);
  const [view, setView] = useState<StudentSchoolView | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    try {
      // Local storage is read after hydration so server rendering stays browser-independent.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setView(loadStudentSchoolView());
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Student demo data could not be loaded.');
    } finally {
      setReady(true);
    }
  }, []);

  const totalBalance = useMemo(() => view?.feeAccounts.reduce((sum, account) => sum + account.balance, 0) ?? 0, [view]);
  const publishedAnnouncements = view?.announcements.length ?? 0;
  const schedule = view?.timetable ?? [];

  return (
    <div className="min-h-screen bg-[#F5F7F9] text-slate-800">
      <a href="#student-main" className="skip-link">Skip to student content</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <Link href="/student" className="flex items-center gap-3 border-b border-slate-100 px-5 py-5"><SchoolLogo height={48} /><span><span className="block text-sm font-extrabold tracking-wide text-navy">LETEA</span><span className="block text-[9px] font-bold tracking-[.19em] text-slate-500">STUDENT PORTAL</span></span></Link>
        <div className="portal-sidebar-scroll min-h-0 flex-1 px-3 py-4"><p className="mb-3 px-3 text-[10px] font-extrabold uppercase tracking-[.18em] text-slate-400">My learning</p><StudentNavigation pathname={pathname} /></div>
        <div className="border-t border-slate-100 p-4"><Link href="/" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} /> View public website</Link></div>
      </aside>

      {mobileMenuOpen && <div className="fixed inset-0 z-50 bg-slate-950/40 lg:hidden" onMouseDown={(event) => { if (event.target === event.currentTarget) setMobileMenuOpen(false); }}>
        <aside className="portal-sidebar-scroll h-full w-[min(19rem,88vw)] bg-white p-4 shadow-2xl">
          <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4"><Link href="/student" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3"><SchoolLogo height={44} /><span className="text-sm font-extrabold text-navy">LETEA STUDENT</span></Link><button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close student menu" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={19} /></button></div>
          <StudentNavigation pathname={pathname} close={() => setMobileMenuOpen(false)} />
          <Link href="/" onClick={() => setMobileMenuOpen(false)} className="mt-4 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} /> View public website</Link>
          <SignOutButton className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">Exit portal</SignOutButton>
        </aside>
      </div>}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur"><div className="flex h-[68px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3"><button type="button" onClick={() => setMobileMenuOpen(true)} aria-label="Open student menu" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-700 lg:hidden"><Menu size={19} /></button><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">Student workspace</p><p className="hidden text-[11px] text-slate-500 sm:block">Student portal · Demo mode</p></div></div>
          <div className="flex items-center gap-3"><Link href="/student/announcements" aria-label={`${publishedAnnouncements} announcements`} title="View announcements" className="relative grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"><Bell size={18} />{publishedAnnouncements > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-amber-600 px-1 text-[9px] font-bold text-white">{publishedAnnouncements}</span>}</Link>{view && <div className="hidden items-center gap-2 sm:flex"><span className="grid h-9 w-9 place-items-center rounded-full bg-navy text-xs font-bold text-white">{view.profile.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><div><p className="text-xs font-bold text-slate-800">{view.profile.name}</p><p className="text-[10px] text-slate-500">Demo student · {view.profile.group}</p></div></div>}<SignOutButton className="hidden rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 sm:block">Exit demo</SignOutButton></div>
        </div></header>

        <main id="student-main" tabIndex={-1} className="mx-auto max-w-[1500px] p-4 sm:p-6 lg:p-8">
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-950"><strong>Student demo:</strong> this portal shows fictional sample data for one learner from this browser. Supabase can protect portal sign-in when configured, but the sample learner is not bound to the signed-in account. Do not enter real student information.</div>
          {!ready ? <div className="grid min-h-64 place-items-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">Loading student demo…</div>
            : loadError || !view ? <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center"><h1 className="text-xl font-bold text-slate-900">Could not load student demo</h1><p role="alert" className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600">{loadError || 'Student demo data is unavailable.'}</p><p className="mt-3 text-xs text-slate-500">Initialize or reset the fictional school demo records, then reload this page.</p><button type="button" onClick={() => window.location.reload()} className="mt-5 rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white">Reload student demo</button></section>
              : section === 'overview' ? <StudentOverview view={view} totalBalance={totalBalance} schedule={schedule} onDownloadReport={() => downloadReportCard(view)} />
                : section === 'profile' ? <StudentProfile view={view} />
                  : section === 'results' ? <StudentResults view={view} onDownloadReport={() => downloadReportCard(view)} />
                    : section === 'attendance' ? <StudentAttendance records={view.attendance} />
                      : section === 'timetable' ? <StudentTimetable entries={schedule} />
                        : section === 'materials' ? <StudentMaterials materials={view.materials} />
                          : section === 'announcements' ? <StudentAnnouncements announcements={view.announcements} events={view.events} />
                            : section === 'fees' ? <StudentFees accounts={view.feeAccounts} />
                              : <section className="rounded-2xl border border-slate-200 bg-white p-8"><h1 className="text-xl font-bold text-slate-900">Student page not found</h1><p className="mt-2 text-sm text-slate-600">Choose a section from your student menu.</p><Link href="/student" className="mt-4 inline-block text-sm font-bold text-navy underline">Return to overview</Link></section>}
        </main>
      </div>
    </div>
  );
}

function SummaryCard({ title, value, detail, icon: Icon }: { title: string; value: string | number; detail: string; icon: typeof BookOpen }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between"><div><p className="text-sm font-medium text-slate-500">{title}</p><p className="mt-2 text-2xl font-extrabold text-slate-900">{value}</p></div><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-800"><Icon size={19} /></span></div><p className="mt-3 text-xs text-slate-500">{detail}</p></article>;
}

function StudentOverview({ view, totalBalance, schedule, onDownloadReport }: { view: StudentSchoolView; totalBalance: number; schedule: TeacherTimetableEntry[]; onDownloadReport: () => void }) {
  const presentDays = view.attendance.filter((record) => record.status === 'Present' || record.status === 'Late').length;
  const attendanceRate = view.attendance.length ? Math.round(presentDays / view.attendance.length * 100) : 0;
  const chartData = Array.from(new Set(view.marks.map((mark) => mark.group.split(' · ').slice(-1)[0]))).map((subject) => {
    const records = view.marks.filter((mark) => mark.group.split(' · ').slice(-1)[0] === subject);
    return { subject, average: markAverage(records) };
  });
  const nextLesson = schedule[0];
  return <div className="space-y-6"><div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">My learning</p><h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Welcome, {view.profile.name.split(' ')[0]}</h1><p className="mt-2 text-sm text-slate-500">{view.profile.group} · {view.profile.reference} · Demo profile</p></div><button type="button" onClick={onDownloadReport} className="inline-flex w-fit items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800"><Download size={16} /> Download demo report card</button></div>
    <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4"><SummaryCard title="My average" value={`${markAverage(view.marks)}%`} detail={`${view.marks.length} demo marks available`} icon={BookOpen} /><SummaryCard title="Attendance" value={`${attendanceRate}%`} detail={`${presentDays} present or late entries`} icon={CalendarCheck} /><SummaryCard title="Learning materials" value={view.materials.length} detail="Assigned class resources" icon={FileText} /><SummaryCard title="Fee balance" value={formatStudentKes(totalBalance)} detail="Demo account summary" icon={Receipt} /></div>
    <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]"><section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="mb-5"><h2 className="font-bold text-slate-900">My subject progress</h2><p className="mt-1 text-xs text-slate-500">Averages calculated from available demo assessment marks.</p></div><div className="h-64">{chartData.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid stroke="#E8EDF1" vertical={false} /><XAxis dataKey="subject" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip formatter={(value) => [`${value}%`, 'Average']} /><Bar dataKey="average" name="Average" fill="#1D4563" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer> : <div className="grid h-full place-items-center text-sm text-slate-500">No results are available yet.</div>}</div></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-slate-900">Next on my timetable</h2><p className="mt-1 text-xs text-slate-500">Illustrative class schedule</p></div><Link href="/student/timetable" className="text-xs font-bold text-navy hover:underline">View timetable</Link></div>{nextLesson ? <LessonCard entry={nextLesson} /> : <p className="py-6 text-sm text-slate-500">No timetable entries are available.</p>}<div className="mt-5 border-t border-slate-100 pt-4"><Link href="/student/announcements" className="flex items-center justify-between gap-3 text-sm font-semibold text-slate-700 hover:text-navy"><span>{view.announcements.length} school announcements</span><span className="text-xs font-bold text-navy">View all →</span></Link><p className="mt-2 text-xs text-slate-500">{view.events.length} published events in the demo calendar</p></div></section></div>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-slate-900">Recent results</h2><p className="mt-1 text-xs text-slate-500">Only results belonging to this demo profile are shown.</p></div><Link href="/student/results" className="text-xs font-bold text-navy hover:underline">View all</Link></div><StudentMarksTable marks={view.marks.slice(0, 4)} /></section>
  </div>;
}

function StudentProfile({ view }: { view: StudentSchoolView }) {
  const profileFields = [
    ['Student name', view.profile.name],
    ['Admission number', view.profile.reference],
    ['Class / stream', view.profile.group],
    ['Student status', view.profile.status],
    ['Record note', view.profile.detail],
  ];
  return <div className="space-y-6"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">My details</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">My profile</h1><p className="mt-2 text-sm text-slate-500">A limited profile view for the fictional demo student.</p></div><section className="max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"><div className="flex items-center gap-4 border-b border-slate-100 pb-5"><span className="grid h-14 w-14 place-items-center rounded-2xl bg-navy text-lg font-bold text-white">{view.profile.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><div><h2 className="text-lg font-bold text-slate-900">{view.profile.name}</h2><p className="mt-1 text-sm text-slate-500">{view.profile.group} · Demo record</p></div></div><dl className="mt-2 divide-y divide-slate-100">{profileFields.map(([label, value]) => <div key={label} className="grid gap-1 py-4 sm:grid-cols-[200px_1fr] sm:gap-4"><dt className="text-xs font-semibold text-slate-500">{label}</dt><dd className="text-sm font-medium text-slate-800">{value}</dd></div>)}</dl><p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-950">This preview intentionally excludes sensitive personal details. Real profile access requires authenticated accounts and server-side authorization.</p></section></div>;
}

function StudentResults({ view, onDownloadReport }: { view: StudentSchoolView; onDownloadReport: () => void }) {
  const averages = Array.from(new Set(view.marks.map((mark) => mark.group.split(' · ').slice(-1)[0]))).map((subject) => ({ subject, average: markAverage(view.marks.filter((mark) => mark.group.split(' · ').slice(-1)[0] === subject)) }));
  return <div className="space-y-6"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Academic progress</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">My results</h1><p className="mt-2 text-sm text-slate-500">Assessment results for {view.profile.name} only.</p></div><button type="button" onClick={onDownloadReport} className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white"><Download size={16} /> Download demo report card</button></div><div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><strong>Demo results:</strong> scores and grades are fictional and use an illustrative scale, not official school grading.</div><section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900">Subject averages</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{averages.map(({ subject, average }) => <article key={subject} className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-semibold text-slate-500">{subject}</p><p className="mt-2 text-2xl font-extrabold text-slate-900">{average}%</p></article>)}{!averages.length && <p className="text-sm text-slate-500">No results available.</p>}</div></section><section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="border-b border-slate-100 p-5"><h2 className="font-bold text-slate-900">Assessment history</h2></div><StudentMarksTable marks={view.marks} /></section></div>;
}

function StudentMarksTable({ marks }: { marks: AdminRecord[] }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Assessment</th><th className="px-4 py-3">Score</th><th className="px-4 py-3">Demo grade</th></tr></thead><tbody className="divide-y divide-slate-100">{marks.map((mark) => <tr key={mark.id}><td className="px-4 py-3 text-sm font-semibold text-slate-800">{mark.group.split(' · ').slice(-1)[0]}</td><td className="px-4 py-3 text-sm text-slate-600">{mark.detail}</td><td className="px-4 py-3 text-sm font-semibold text-slate-800">{mark.score} / {mark.maxScore}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${gradeStyle(mark.status)}`}>{mark.status}</span></td></tr>)}{!marks.length && <tr><td colSpan={4} className="px-4 py-10 text-center text-sm text-slate-500">No marks are available for this demo student.</td></tr>}</tbody></table></div>;
}

function StudentAttendance({ records }: { records: AdminRecord[] }) {
  const present = records.filter((record) => record.status === 'Present' || record.status === 'Late').length;
  const rate = records.length ? Math.round(present / records.length * 100) : 0;
  return <div className="space-y-6"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">My school days</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">Attendance</h1><p className="mt-2 text-sm text-slate-500">Your recorded demo attendance only.</p></div><div className="grid gap-4 sm:grid-cols-3"><SummaryCard title="Attendance rate" value={`${rate}%`} detail={`${present} present or late records`} icon={CalendarCheck} /><SummaryCard title="Days recorded" value={records.length} detail="Demo attendance entries" icon={CalendarDays} /><SummaryCard title="Days absent" value={records.filter((record) => record.status === 'Absent').length} detail="Based on available records" icon={Clock3} /></div><section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="border-b border-slate-100 p-5"><h2 className="font-bold text-slate-900">Attendance history</h2><p className="mt-1 text-xs text-slate-500">Contact the school to discuss any attendance record.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3">Date</th><th className="px-5 py-3">Class</th><th className="px-5 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{records.map((record) => <tr key={record.id}><td className="px-5 py-3 text-sm text-slate-700">{record.detail}</td><td className="px-5 py-3 text-sm text-slate-600">{record.group}</td><td className="px-5 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${gradeStyle(record.status)}`}>{record.status}</span></td></tr>)}{!records.length && <tr><td colSpan={3} className="px-5 py-10 text-center text-sm text-slate-500">No attendance records are available.</td></tr>}</tbody></table></div></section></div>;
}

function StudentTimetable({ entries }: { entries: TeacherTimetableEntry[] }) {
  return <div className="space-y-6"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">My weekly schedule</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">Class timetable</h1><p className="mt-2 text-sm text-slate-500">Illustrative timetable entries matching your demo class. Verify the official schedule with the school.</p></div>{weekdays.map((day) => {
    const dayEntries = entries.filter((entry) => entry.day === day).sort((a, b) => a.start.localeCompare(b.start));
    return <section key={day} className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900">{day}</h2><div className="mt-3 divide-y divide-slate-100">{dayEntries.map((entry) => <LessonCard key={entry.id} entry={entry} />)}{!dayEntries.length && <p className="py-4 text-sm text-slate-500">No timetable entries in this demo.</p>}</div></section>;
  })}</div>;
}

function LessonCard({ entry }: { entry: TeacherTimetableEntry }) {
  return <article className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-800"><Clock3 size={18} /></span><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-800">{entry.subjectName} · {entry.className}</p><p className="mt-1 text-xs text-slate-500">{entry.room}</p></div><span className="text-xs font-bold text-slate-600">{entry.start}–{entry.end}</span></article>;
}

function StudentMaterials({ materials }: { materials: TeacherMaterial[] }) {
  function download(material: TeacherMaterial) {
    const anchor = document.createElement('a');
    anchor.href = material.dataUrl;
    anchor.download = material.fileName;
    anchor.click();
  }
  return <div className="space-y-6"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Study resources</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">Learning materials</h1><p className="mt-2 text-sm text-slate-500">Resources shared for your demo class.</p></div><div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><strong>Local demo:</strong> materials are stored only in this browser. These downloads are illustrative and may be removed when browser data is cleared.</div><section className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">{materials.map((material) => <article key={material.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-800"><FileText size={18} /></span><div className="min-w-0"><h2 className="truncate text-sm font-bold text-slate-800">{material.title}</h2><p className="mt-1 text-xs text-slate-500">{material.subjectName} · {material.fileName}</p></div></div><button type="button" onClick={() => download(material)} className="inline-flex w-fit items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"><Download size={14} /> Download PDF</button></article>)}{!materials.length && <p className="p-8 text-center text-sm text-slate-500">No learning materials are available for your class yet.</p>}</section></div>;
}

function StudentAnnouncements({ announcements, events }: { announcements: AdminRecord[]; events: AdminRecord[] }) {
  return <div className="space-y-6"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">School updates</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">Announcements & events</h1><p className="mt-2 text-sm text-slate-500">Published student-facing notices and events in the demo.</p></div><section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="mb-4 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-amber-800"><Bell size={19} /></span><div><h2 className="font-bold text-slate-900">Announcements</h2><p className="text-xs text-slate-500">Published for students or all users</p></div></div><div className="divide-y divide-slate-100">{announcements.map((item) => <article key={item.id} className="py-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-slate-800">{item.name}</h3><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-800">{item.group}</span></div><p className="mt-2 text-sm leading-6 text-slate-600">{item.detail}</p></article>)}{!announcements.length && <p className="py-7 text-center text-sm text-slate-500">No published student announcements.</p>}</div></section><section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="mb-4 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-800"><CalendarDays size={19} /></span><div><h2 className="font-bold text-slate-900">Published school events</h2><p className="text-xs text-slate-500">Confirm dates with the school.</p></div></div><div className="divide-y divide-slate-100">{events.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><h3 className="font-semibold text-slate-800">{item.name}</h3><p className="mt-1 text-xs text-slate-500">{item.group}</p></div><span className="text-xs font-semibold text-slate-600">{item.detail}</span></article>)}{!events.length && <p className="py-7 text-center text-sm text-slate-500">No published events.</p>}</div></section></div>;
}

function StudentFees({ accounts }: { accounts: StudentFeeAccount[] }) {
  const balance = accounts.reduce((sum, account) => sum + account.balance, 0);
  return <div className="space-y-6"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">My account preview</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">Fee information</h1><p className="mt-2 text-sm text-slate-500">Demo fee summary for your own fictional profile.</p></div><div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><strong>Not an official statement:</strong> balances and payments are illustrative mock data. No payments can be made from this portal. M-Pesa is not connected.</div><div className="grid gap-4 sm:grid-cols-3"><SummaryCard title="Total due" value={formatStudentKes(accounts.reduce((sum, account) => sum + account.amountDue, 0))} detail="Demo fee accounts" icon={Receipt} /><SummaryCard title="Total paid" value={formatStudentKes(accounts.reduce((sum, account) => sum + account.amountPaid, 0))} detail="Manual demo ledger" icon={CheckCircle2} /><SummaryCard title="Balance" value={formatStudentKes(balance)} detail="Please confirm with school" icon={Receipt} /></div>{accounts.map((account) => <FeeAccount key={account.id} account={account} />)}{!accounts.length && <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">No fee information is available for this demo profile.</section>}</div>;
}

function FeeAccount({ account }: { account: StudentFeeAccount }) {
  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="font-bold text-slate-900">{account.group}</h2><p className="mt-1 text-xs text-slate-500">Demo account · {account.status}</p></div><span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">Balance {formatStudentKes(account.balance)}</span></div><div className="grid gap-4 p-5 sm:grid-cols-3"><div><p className="text-xs text-slate-500">Amount due</p><p className="mt-1 font-bold text-slate-800">{formatStudentKes(account.amountDue)}</p></div><div><p className="text-xs text-slate-500">Amount paid</p><p className="mt-1 font-bold text-slate-800">{formatStudentKes(account.amountPaid)}</p></div><div><p className="text-xs text-slate-500">Balance</p><p className="mt-1 font-bold text-slate-800">{formatStudentKes(account.balance)}</p></div></div>{account.paymentHistory.length > 0 && <div className="border-t border-slate-100 px-5 py-4"><h3 className="text-xs font-bold text-slate-700">Demo payment history</h3><div className="mt-2 space-y-2">{account.paymentHistory.map((payment) => <div key={payment.receiptNumber} className="flex flex-wrap justify-between gap-2 text-xs"><span className="text-slate-600">{payment.receiptNumber} · {payment.method} · {payment.paidAt.slice(0, 10)}</span><span className="font-semibold text-slate-800">{formatStudentKes(payment.amount)}</span></div>)}</div></div>}</section>;
}
