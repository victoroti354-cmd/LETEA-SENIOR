'use client';

import Link from 'next/link';
import { Activity, ArrowRight, BookOpenCheck, CalendarCheck, CircleDollarSign, GraduationCap, UsersRound } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AdminDemoStore } from '@/lib/admin-demo-service';
import { formatKes } from './admin-config';

const chartColors = ['#1D4563', '#CF9F42', '#67A58B', '#D9786E'];

export default function AdminDashboard({ store }: { store: AdminDemoStore }) {
  const activeStudents = store.students.filter((student) => student.status === 'Active').length;
  const teachers = store.staff.filter((person) => person.group.toLowerCase().includes('teacher')).length;
  const nonTeaching = store.staff.length - teachers;
  const present = store.attendance.filter((entry) => entry.status === 'Present' || entry.status === 'Late').length;
  const attendanceRate = store.attendance.length ? Math.round((present / store.attendance.length) * 100) : 0;
  const outstanding = store.fees.reduce((sum, account) => sum + Math.max(0, (account.amountDue ?? 0) - (account.amountPaid ?? 0)), 0);

  const studentsPerClass = store.classes.map((schoolClass) => ({
    name: schoolClass.name.replace('Form ', 'F'),
    students: store.students.filter((student) => student.group.replace(' · ', ' ') === schoolClass.name).length,
  }));
  const attendanceSummary = ['Present', 'Absent', 'Late', 'Excused'].map((status) => ({
    name: status,
    count: store.attendance.filter((entry) => entry.status === status).length,
  })).filter((item) => item.count > 0);
  const performanceByClass = Array.from(new Set(store.marks.map((mark) => mark.group.split(' · ')[0]))).map((className) => {
    const marks = store.marks.filter((mark) => mark.group.startsWith(`${className} ·`));
    const average = marks.length ? Math.round(marks.reduce((sum, mark) => sum + (mark.score ?? 0) / (mark.maxScore || 100) * 100, 0) / marks.length) : 0;
    return { name: className, average };
  });
  const pendingAdmissions = store.admissions.filter((application) => ['Received', 'Under review'].includes(application.status)).length;

  const cards = [
    { label: 'Total students', value: store.students.length, detail: `${activeStudents} active demo records`, icon: GraduationCap, tone: 'bg-blue-50 text-blue-800' },
    { label: 'Teachers', value: teachers, detail: 'Teaching staff demo records', icon: UsersRound, tone: 'bg-emerald-50 text-emerald-800' },
    { label: 'Non-teaching staff', value: nonTeaching, detail: 'Support staff demo records', icon: UsersRound, tone: 'bg-indigo-50 text-indigo-800' },
    { label: 'Active classes', value: store.classes.filter((item) => item.status === 'Active').length, detail: `${store.subjects.length} demo subjects`, icon: BookOpenCheck, tone: 'bg-amber-50 text-amber-800' },
    { label: 'Attendance overview', value: `${attendanceRate}%`, detail: `${present} present or late in demo records`, icon: CalendarCheck, tone: 'bg-violet-50 text-violet-800' },
    { label: 'Outstanding fees', value: formatKes(outstanding), detail: 'Manual demo ledger', icon: CircleDollarSign, tone: 'bg-rose-50 text-rose-800' },
    { label: 'Applications to review', value: pendingAdmissions, detail: `${store.admissions.length} demo applications`, icon: Activity, tone: 'bg-cyan-50 text-cyan-800' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Administrator overview</p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">School at a glance</h1>
        <p className="mt-2 text-sm text-slate-500">A snapshot of the current local demo data.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        {cards.map(({ label, value, detail, icon: Icon, tone }) => (
          <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3"><div><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">{value}</p></div><span className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}><Icon size={20} /></span></div>
            <p className="mt-3 text-xs text-slate-500">{detail}</p>
          </article>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="mb-5"><h2 className="font-bold text-slate-900">Learners by class</h2><p className="mt-1 text-xs text-slate-500">Calculated from the demo student and class records.</p></div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={studentsPerClass} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid stroke="#E8EDF1" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="students" name="Students" fill="#1D4563" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="mb-5"><h2 className="font-bold text-slate-900">Attendance summary</h2><p className="mt-1 text-xs text-slate-500">Recorded statuses for the demo attendance register.</p></div>
          <div className="h-64">
            {attendanceSummary.length ? <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={attendanceSummary} dataKey="count" nameKey="name" cx="50%" cy="47%" innerRadius={58} outerRadius={88} paddingAngle={3}>
                  {attendanceSummary.map((entry, index) => <Cell key={entry.name} fill={chartColors[index % chartColors.length]} />)}
                </Pie>
                <Tooltip />
                <Legend verticalAlign="bottom" height={28} iconType="circle" />
              </PieChart>
            </ResponsiveContainer> : <div className="grid h-full place-items-center text-sm text-slate-500">No attendance records yet.</div>}
          </div>
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div><h2 className="font-bold text-slate-900">Assessment performance</h2><p className="mt-1 text-xs text-slate-500">Average percentage derived from entered demo marks.</p></div>
            <Link href="/admin/marks" className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-bold text-navy hover:underline">Manage marks <ArrowRight size={14} /></Link>
          </div>
          <div className="h-60">
            {performanceByClass.length ? <ResponsiveContainer width="100%" height="100%">
              <BarChart data={performanceByClass} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#E8EDF1" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(value) => [`${value}%`, 'Average']} />
                <Bar dataKey="average" name="Average" fill="#CF9F42" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer> : <div className="grid h-full place-items-center text-sm text-slate-500">No marks entered yet.</div>}
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-slate-900">Recent admissions</h2><p className="mt-1 text-xs text-slate-500">Fictional demo applications.</p></div><Link href="/admin/admissions" className="text-xs font-bold text-navy hover:underline">View all</Link></div>
          <div className="divide-y divide-slate-100">
            {store.admissions.slice(0, 4).map((application) => <div key={application.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{application.name}</p><p className="mt-1 text-xs text-slate-500">{application.reference} · {application.group}</p></div>
              <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-800">{application.status}</span>
            </div>)}
            {!store.admissions.length && <p className="py-6 text-sm text-slate-500">No applications in the demo data.</p>}
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-slate-900">Recent activity</h2><p className="mt-1 text-xs text-slate-500">Local demo audit history for administrator actions.</p></div><Link href="/admin/settings" className="text-xs font-bold text-navy hover:underline">System settings</Link></div>
        <div className="space-y-3">
          {store.audit.slice(0, 5).map((item) => <div key={item.id} className="flex items-start gap-3 text-sm">
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold" />
            <div className="min-w-0 flex-1"><p className="font-medium text-slate-800">{item.summary}</p><p className="mt-1 text-xs text-slate-500">{item.action} · {item.entity} · {item.createdAt.slice(0, 16).replace('T', ' ')} UTC</p></div>
          </div>)}
          {!store.audit.length && <p className="text-sm text-slate-500">No administrator actions have been recorded.</p>}
        </div>
      </section>
    </div>
  );
}
