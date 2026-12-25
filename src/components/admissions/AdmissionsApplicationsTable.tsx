'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import AdmissionsProvisioningButton, { type AdmissionClassOption } from '@/components/live/AdmissionsProvisioningButton';

type ApplicationRow = {
  id: string;
  application_number: string;
  applicant_name: string;
  guardian_name: string | null;
  guardian_email: string | null;
  guardian_phone: string | null;
  requested_class: string;
  academic_year: string | null;
  admission_number: string | null;
  status: string;
  account_provisioning_status: string;
  application_details: Record<string, unknown>;
  created_at: string;
};

const statuses = ['received', 'submitted', 'under_review', 'shortlisted', 'approved', 'rejected', 'waitlisted', 'withdrawn', 'admitted'];
const pageSize = 30;

export default function AdmissionsApplicationsTable({ applications, classOptions }: { applications: ApplicationRow[]; classOptions: AdmissionClassOption[] }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(0);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return applications.filter((application) => {
      if (status !== 'all' && application.status !== status) return false;
      if (!normalized) return true;
      return [
        application.application_number,
        application.applicant_name,
        application.guardian_name ?? '',
        application.guardian_email ?? '',
        application.guardian_phone ?? '',
      ].some((value) => value.toLocaleLowerCase().includes(normalized));
    });
  }, [applications, query, status]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);

  function updateQuery(value: string) {
    setQuery(value);
    setPage(0);
  }

  function updateStatus(value: string) {
    setStatus(value);
    setPage(0);
  }

  return (
    <div>
      <div className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-[1fr_14rem]">
        <label className="text-xs font-semibold text-slate-600">Search reference, learner or guardian
          <input value={query} onChange={(event) => updateQuery(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Search applications…" />
        </label>
        <label className="text-xs font-semibold text-slate-600">Filter by status
          <select value={status} onChange={(event) => updateStatus(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="all">All statuses</option>
            {statuses.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}
          </select>
        </label>
      </div>
      {!filtered.length ? <section className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">No applications match these filters.</section> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[1200px] text-left">
            <thead className="border-b border-slate-200 bg-slate-50"><tr>{['Application', 'Learner', 'Guardian', 'Requested placement', 'Admission', 'Status', 'Enrollment'].map((heading) => <th key={heading} className="px-4 py-3 text-xs font-bold uppercase text-slate-600">{heading}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((application) => {
                const grade = typeof application.application_details.requested_grade === 'string' ? application.application_details.requested_grade : application.requested_class;
                const matchingClasses = classOptions.filter((classOption) => classOption.grade_level === grade && classOption.academic_year === application.academic_year);
                return (
                  <tr key={application.id} className="align-top">
                    <td className="px-4 py-4"><Link className="block text-sm font-semibold text-navy underline" href={`/admissions-admin/applications/${application.id}`}>{application.application_number}</Link><span className="text-xs text-slate-500">{new Date(application.created_at).toLocaleDateString('en-KE')}</span></td>
                    <td className="px-4 py-4 text-sm text-slate-700">{application.applicant_name}</td>
                    <td className="px-4 py-4"><span className="block text-sm text-slate-700">{application.guardian_name ?? '—'}</span><span className="text-xs text-slate-500">{application.guardian_email ?? '—'}</span></td>
                    <td className="px-4 py-4 text-sm text-slate-700">{grade} · {application.academic_year ?? 'Year pending'}</td>
                    <td className="px-4 py-4 font-mono text-sm text-slate-700">{application.admission_number ?? 'Pending'}</td>
                    <td className="px-4 py-4"><span className="block text-sm font-semibold capitalize text-slate-700">{application.status.replaceAll('_', ' ')}</span><span className="text-xs capitalize text-slate-500">Account: {application.account_provisioning_status.replaceAll('_', ' ')}</span></td>
                    <td className="px-4 py-4"><AdmissionsProvisioningButton applicationId={application.id} applicationStatus={application.status} provisioningStatus={application.account_provisioning_status} classes={matchingClasses} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
        <p>Showing {filtered.length ? page * pageSize + 1 : 0}–{Math.min((page + 1) * pageSize, filtered.length)} of {filtered.length} filtered applications (up to {applications.length} most recent loaded).</p>
        <div className="flex items-center gap-2"><button type="button" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={page === 0} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40">Previous</button><span>Page {page + 1} of {pageCount}</span><button type="button" onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))} disabled={page >= pageCount - 1} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40">Next</button></div>
      </div>
    </div>
  );
}
