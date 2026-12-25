'use client';

import Link from 'next/link';
import { Download, FileText } from 'lucide-react';
import type { AdminCollection, AdminDemoStore } from '@/lib/admin-demo-service';
import { formatKes } from './admin-config';

type ReportCollection = Extract<AdminCollection, 'students' | 'staff' | 'attendance' | 'marks' | 'fees' | 'admissions'>;

const reports: Array<{ collection: ReportCollection; title: string; description: string; href: string }> = [
  { collection: 'students', title: 'Student register', description: 'Admission numbers, classes and current demo status.', href: '/admin/students' },
  { collection: 'staff', title: 'Staff register', description: 'Staff numbers, roles and demo assignments.', href: '/admin/staff' },
  { collection: 'attendance', title: 'Attendance register', description: 'Recorded dates, classes and attendance statuses.', href: '/admin/attendance' },
  { collection: 'marks', title: 'Examination results', description: 'Assessment scores and calculated demo grades.', href: '/admin/marks' },
  { collection: 'fees', title: 'Fees ledger', description: 'Demo charges, recorded payments and balances.', href: '/admin/fees' },
  { collection: 'admissions', title: 'Admissions register', description: 'Demo applications and their review status.', href: '/admin/admissions' },
];

function csvEscape(value: string) {
  const safeValue = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

function exportReport(collection: ReportCollection, store: AdminDemoStore) {
  const data = store[collection];
  const headers = collection === 'fees'
    ? ['Reference', 'Name', 'Class / term', 'Amount due (KES)', 'Paid (KES)', 'Balance (KES)', 'Status']
    : collection === 'marks'
      ? ['Admission no.', 'Student', 'Class / subject', 'Assessment', 'Score', 'Maximum score', 'Grade']
      : ['Reference', 'Name', 'Group', 'Detail', 'Status'];
  const rows = data.map((record) => {
    if (collection === 'fees') return [record.reference, record.name, record.group, String(record.amountDue ?? 0), String(record.amountPaid ?? 0), String(Math.max(0, (record.amountDue ?? 0) - (record.amountPaid ?? 0))), record.status];
    if (collection === 'marks') return [record.reference, record.name, record.group, record.detail, String(record.score ?? 0), String(record.maxScore ?? 0), record.status];
    return [record.reference, record.name, record.group, record.detail, record.status];
  });
  const csv = [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `lettea-demo-${collection}-report.csv`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AdminReportsModule({ store }: { store: AdminDemoStore }) {
  const outstanding = store.fees.reduce((sum, account) => sum + Math.max(0, (account.amountDue ?? 0) - (account.amountPaid ?? 0)), 0);
  const attendancePresent = store.attendance.filter((entry) => entry.status === 'Present' || entry.status === 'Late').length;
  const attendanceRate = store.attendance.length ? Math.round(attendancePresent / store.attendance.length * 100) : 0;
  const averageMark = store.marks.length ? Math.round(store.marks.reduce((sum, mark) => sum + (mark.score ?? 0) / (mark.maxScore || 100) * 100, 0) / store.marks.length) : 0;

  return (
    <div className="space-y-6">
      <div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Insights & exports</p><h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Reports</h1><p className="mt-2 text-sm text-slate-500">Review summary figures and download CSV reports from the local demo records.</p></div>
      <div className="grid gap-4 sm:grid-cols-3">
        <article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-xs font-semibold text-slate-500">Attendance recorded</p><p className="mt-2 text-2xl font-extrabold text-slate-900">{attendanceRate}%</p><p className="mt-1 text-xs text-slate-500">{attendancePresent} of {store.attendance.length} demo entries present or late</p></article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-xs font-semibold text-slate-500">Average marks</p><p className="mt-2 text-2xl font-extrabold text-slate-900">{averageMark}%</p><p className="mt-1 text-xs text-slate-500">From {store.marks.length} demo assessment entries</p></article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-xs font-semibold text-slate-500">Outstanding ledger</p><p className="mt-2 text-2xl font-extrabold text-slate-900">{formatKes(outstanding)}</p><p className="mt-1 text-xs text-slate-500">Manual demo fee balances only</p></article>
      </div>
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><strong>Demo report notice:</strong> all data shown here is illustrative and stored in this browser. Downloaded files are not official school records and should not be used for decisions about learners.</div>
      <section className="grid gap-4 lg:grid-cols-2">
        {reports.map((report) => <article key={report.collection} className="flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div className="flex gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-navy"><FileText size={20} /></span><div><h2 className="font-bold text-slate-900">{report.title}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{report.description}</p><p className="mt-2 text-xs font-semibold text-slate-600">{store[report.collection].length} records</p></div></div>
          <div className="flex shrink-0 gap-2"><Link href={report.href} className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50">Open</Link><button type="button" onClick={() => exportReport(report.collection, store)} className="inline-flex items-center gap-2 rounded-xl bg-navy px-3 py-2.5 text-xs font-bold text-white hover:bg-slate-800"><Download size={14} /> CSV</button></div>
        </article>)}
      </section>
    </div>
  );
}
