'use client';

import { useState, type FormEvent } from 'react';
import type { AdminDemoUser, AdminRole, AdminSettings } from '@/lib/admin-demo-service';

type Props = {
  settings: AdminSettings;
  users: AdminDemoUser[];
  onSaveSettings: (settings: AdminSettings) => boolean;
  onSaveRole: (userId: string, role: AdminRole) => boolean;
};

const roles: AdminRole[] = [
  'system_super_admin',
  'principal_admin',
  'academics_admin',
  'hod',
  'finance_admin',
  'admissions_admin',
  'deputy_principal',
  'ict_admin',
  'teacher',
  'student',
  'parent',
];
const roleLabels: Record<AdminRole, string> = {
  system_super_admin: 'System Super Admin',
  principal_admin: 'Principal / School Admin',
  academics_admin: 'Academics Admin',
  hod: 'Departments / HOD',
  finance_admin: 'Finance Admin',
  admissions_admin: 'Admissions Admin',
  deputy_principal: 'Deputy Principal',
  ict_admin: 'ICT Admin',
  teacher: 'Teacher',
  student: 'Student',
  parent: 'Parent / Guardian',
};
const inputClass = 'mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10';

const permissionSummary = [
  { role: 'System Super Admin', access: 'Technical platform administration only' },
  { role: 'Principal / School Admin', access: 'Overall school leadership and administration' },
  { role: 'Academics Admin', access: 'School-wide academic and CBE management' },
  { role: 'Departments / HOD', access: 'Assigned department oversight' },
  { role: 'Finance Admin', access: 'Authorised financial operations' },
  { role: 'Admissions Admin', access: 'Applications and student enrolment' },
  { role: 'Deputy Principal', access: 'Delegated daily operations' },
  { role: 'ICT Admin', access: 'Technical support and ICT assets' },
  { role: 'Teacher', access: 'Assigned classes, subjects, attendance and marks' },
  { role: 'Student', access: 'Own learning, attendance and results' },
  { role: 'Parent / Guardian', access: 'Linked children, attendance and fee information' },
];

export default function AdminSettingsModule({ settings, users, onSaveSettings, onSaveRole }: Props) {
  const [draft, setDraft] = useState(settings);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = {
      ...draft,
      schoolName: draft.schoolName.trim(),
      phone: draft.phone.trim(),
      email: draft.email.trim(),
      location: draft.location.trim(),
      academicYear: draft.academicYear.trim(),
      currentTerm: draft.currentTerm.trim(),
    };
    if (!cleaned.schoolName || !cleaned.academicYear || !cleaned.currentTerm) {
      setError('School name, academic year and current term are required.');
      setMessage('');
      return;
    }
    if (cleaned.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned.email)) {
      setError('Enter a valid demo email address or leave the field blank.');
      setMessage('');
      return;
    }
    const saved = onSaveSettings(cleaned);
    setError(saved ? '' : 'Settings could not be saved to this browser.');
    setMessage(saved ? 'Demo settings saved locally.' : '');
  }

  function changeRole(userId: string, role: AdminRole) {
    const saved = onSaveRole(userId, role);
    setMessage(saved ? 'Demo role assignment saved locally.' : '');
    setError(saved ? '' : 'Role assignment could not be saved.');
  }

  return (
    <div className="space-y-6">
      <div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Administration</p><h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">System settings</h1><p className="mt-2 text-sm text-slate-500">Maintain demo school details and role assignments.</p></div>
      <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><strong>Preview only:</strong> these settings and role assignments are stored in browser local storage. They do not update a website, create accounts or enforce permissions. Use fictional information only.</div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold text-slate-900">School profile & academic period</h2>
        <p className="mt-1 text-xs text-slate-500">Enter placeholder details only until school information is verified.</p>
        <form onSubmit={submit} className="mt-6 grid gap-5 sm:grid-cols-2">
          <label className="block text-sm font-semibold text-slate-700 sm:col-span-2">School name<input className={inputClass} value={draft.schoolName} maxLength={120} onChange={(event) => setDraft((current) => ({ ...current, schoolName: event.target.value }))} required /></label>
          <label className="block text-sm font-semibold text-slate-700">Demo phone<input className={inputClass} type="tel" value={draft.phone} maxLength={30} onChange={(event) => setDraft((current) => ({ ...current, phone: event.target.value }))} /></label>
          <label className="block text-sm font-semibold text-slate-700">Demo email<input className={inputClass} type="email" value={draft.email} maxLength={254} onChange={(event) => setDraft((current) => ({ ...current, email: event.target.value }))} /></label>
          <label className="block text-sm font-semibold text-slate-700 sm:col-span-2">Location placeholder<input className={inputClass} value={draft.location} maxLength={180} onChange={(event) => setDraft((current) => ({ ...current, location: event.target.value }))} /></label>
          <label className="block text-sm font-semibold text-slate-700">Academic year<input className={inputClass} value={draft.academicYear} maxLength={10} onChange={(event) => setDraft((current) => ({ ...current, academicYear: event.target.value }))} required /></label>
          <label className="block text-sm font-semibold text-slate-700">Current term<input className={inputClass} value={draft.currentTerm} maxLength={30} onChange={(event) => setDraft((current) => ({ ...current, currentTerm: event.target.value }))} required /></label>
          {error && <p role="alert" className="sm:col-span-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
          {message && <p role="status" className="sm:col-span-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
          <div className="sm:col-span-2"><button type="submit" className="rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white hover:bg-slate-800">Save demo settings</button></div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div><h2 className="text-lg font-bold text-slate-900">Demo user roles</h2><p className="mt-1 text-xs leading-5 text-slate-500">Role updates only change local sample data. They do not create or authorize user accounts.</p></div>
        <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[560px] text-left">
          <thead><tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-500"><th className="py-3 pr-4">Demo user</th><th className="py-3 pr-4">Demo email</th><th className="py-3">Assigned role</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{users.map((user) => <tr key={user.id}>
            <td className="py-3 pr-4 text-sm font-semibold text-slate-800">{user.displayName}</td>
            <td className="py-3 pr-4 text-sm text-slate-600">{user.demoEmail}</td>
            <td className="py-3"><label className="sr-only" htmlFor={`role-${user.id}`}>Role for {user.displayName}</label><select id={`role-${user.id}`} value={user.role} onChange={(event) => { const selected = roles.find((role) => role === event.target.value); if (selected) changeRole(user.id, selected); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-amber-700">{roles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}</select></td>
          </tr>)}</tbody>
        </table></div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold text-slate-900">Role access design reference</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">Planning reference only. These permissions are not enforced in this demo.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">{permissionSummary.map((item) => <article key={item.role} className="rounded-xl bg-slate-50 p-4"><h3 className="text-sm font-bold text-slate-800">{item.role}</h3><p className="mt-1 text-xs leading-5 text-slate-600">{item.access}</p></article>)}</div>
      </section>
    </div>
  );
}
