'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Download, FileText, Pencil, Plus, Receipt, Search, Trash2, X } from 'lucide-react';
import type { AdminCollection, AdminDemoStore, AdminPayment, AdminRecord } from '@/lib/admin-demo-service';
import { formatKes, getAdminRecordValue, moduleConfig, type AdminField, type AdminFieldKey } from './admin-config';

type Props = {
  collection: AdminCollection;
  store: AdminDemoStore;
  onSave: (record: AdminRecord, editing: boolean) => boolean;
  onDelete: (record: AdminRecord) => boolean;
  onPayment: (record: AdminRecord, payment: Omit<AdminPayment, 'id' | 'feeRecordId' | 'receiptNumber' | 'paidAt'>) => boolean;
};

const pageSize = 5;
const paymentMethods: AdminPayment['method'][] = ['Cash', 'Bank transfer', 'Cheque', 'Other'];

function statusStyle(status: string) {
  if (['Active', 'Present', 'Paid', 'Accepted', 'Published', 'Completed', 'Current', 'A', 'B'].includes(status)) return 'bg-emerald-50 text-emerald-800';
  if (['Absent', 'Declined', 'Inactive', 'Overdue'].includes(status)) return 'bg-rose-50 text-rose-800';
  if (['Late', 'Under review', 'Received', 'Part paid', 'Scheduled', 'Draft', 'C'].includes(status)) return 'bg-amber-50 text-amber-800';
  return 'bg-slate-100 text-slate-700';
}

function csvEscape(value: string) {
  const safeValue = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

function nextReference(collection: AdminCollection, records: AdminRecord[]) {
  if (collection === 'students') {
    const largest = records.reduce((max, record) => Math.max(max, Number(record.reference.match(/\d+$/)?.[0] ?? 1000)), 1000);
    return `DEMO-${largest + 1}`;
  }
  if (collection === 'staff') {
    const largest = records.reduce((max, record) => Math.max(max, Number(record.reference.match(/\d+$/)?.[0] ?? 0)), 0);
    return `DEMO-ST${String(largest + 1).padStart(2, '0')}`;
  }
  if (collection === 'admissions') {
    const largest = records.reduce((max, record) => Math.max(max, Number(record.reference.match(/\d+$/)?.[0] ?? 0)), 0);
    return `APP-DEMO-${String(largest + 1).padStart(3, '0')}`;
  }
  return `DEMO-${collection.toUpperCase()}-${Date.now().toString().slice(-6)}`;
}

function initialDraft(fields: AdminField[], record?: AdminRecord): Record<string, string> {
  return Object.fromEntries(fields.map((field) => {
    const value = record?.[field.key];
    if (value !== undefined) return [field.key, String(value)];
    if (field.key === 'status') return [field.key, field.options?.[0] ?? 'Active'];
    if (field.kind === 'date' && field.key === 'detail') return [field.key, new Date().toISOString().slice(0, 10)];
    if (field.key === 'amountPaid' || field.key === 'score') return [field.key, '0'];
    if (field.key === 'maxScore') return [field.key, '100'];
    return [field.key, ''];
  }));
}

function displayDate(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString('en-KE');
}

function escapeHtml(value: string) {
  const escapedCharacters: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return value.replace(/[&<>"']/g, (character) => escapedCharacters[character]);
}

export default function AdminRecordsModule({ collection, store, onSave, onDelete, onPayment }: Props) {
  const config = moduleConfig[collection];
  const records = store[collection];
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [classFilter, setClassFilter] = useState('All classes');
  const [dateFilter, setDateFilter] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<AdminRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [paymentTarget, setPaymentTarget] = useState<AdminRecord | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<AdminPayment['method']>('Cash');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentError, setPaymentError] = useState('');

  const statuses = useMemo(() => Array.from(new Set(records.map((record) => record.status))).sort(), [records]);
  const classes = useMemo(() => Array.from(new Set(records.map((record) => record.group))).sort(), [records]);
  const filtered = useMemo(() => records.filter((record) => {
    const matchesStatus = statusFilter === 'All statuses' || record.status === statusFilter;
    const matchesClass = collection !== 'attendance' || classFilter === 'All classes' || record.group === classFilter;
    const matchesDate = collection !== 'attendance' || !dateFilter || record.detail.slice(0, 10) === dateFilter;
    const searchText = [record.reference, record.name, record.group, record.detail, record.status].join(' ').toLowerCase();
    return matchesStatus && matchesClass && matchesDate && searchText.includes(query.trim().toLowerCase());
  }), [records, query, statusFilter, classFilter, dateFilter, collection]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => {
    // Keep the current page valid when a search or filter reduces the result count.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPage((current) => Math.min(current, pageCount));
  }, [pageCount]);

  function openCreate() {
    setEditing(null);
    setDraft(initialDraft(config.fields));
    setFormError('');
    setFormOpen(true);
  }

  function openEdit(record: AdminRecord) {
    setEditing(record);
    setDraft(initialDraft(config.fields, record));
    setFormError('');
    setFormOpen(true);
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const requiredFields = config.fields.filter((field) => field.required !== false);
    const missing = requiredFields.find((field) => !String(draft[field.key] ?? '').trim());
    if (missing) {
      setFormError(`${missing.label} is required.`);
      return;
    }

    const numericKeys: AdminFieldKey[] = ['amountDue', 'amountPaid', 'score', 'maxScore'];
    const numericValues: { amountDue?: number; amountPaid?: number; score?: number; maxScore?: number } = {};
    for (const field of config.fields) {
      if (numericKeys.includes(field.key)) {
        const value = Number(draft[field.key]);
        if (!Number.isFinite(value) || value < (field.min ?? 0)) {
          setFormError(`${field.label} must be a valid number${field.min !== undefined ? ` of at least ${field.min}` : ''}.`);
          return;
        }
        if (field.key === 'amountDue') numericValues.amountDue = value;
        if (field.key === 'amountPaid') numericValues.amountPaid = value;
        if (field.key === 'score') numericValues.score = value;
        if (field.key === 'maxScore') numericValues.maxScore = value;
      }
    }
    const paidAmount = numericValues.amountPaid ?? editing?.amountPaid ?? 0;
    if (collection === 'fees' && paidAmount > (numericValues.amountDue ?? editing?.amountDue ?? 0)) {
      setFormError('Amount paid cannot be greater than the amount due.');
      return;
    }
    if (collection === 'marks' && (numericValues.score ?? 0) > (numericValues.maxScore ?? 0)) {
      setFormError('Score cannot be greater than the maximum score.');
      return;
    }

    const value = (key: AdminFieldKey) => String(draft[key] ?? '').trim();
    const record: AdminRecord = {
      id: editing?.id ?? crypto.randomUUID(),
      reference: value('reference') || (editing?.reference ?? nextReference(collection, records)),
      name: value('name'),
      group: value('group'),
      detail: value('detail'),
      status: value('status') || editing?.status || 'Active',
      ...numericValues,
      ...(collection === 'fees' ? { amountPaid: paidAmount } : {}),
    };
    const uniqueReferenceCollections: AdminCollection[] = ['students', 'staff', 'classes', 'subjects', 'exams', 'feeStructures', 'admissions', 'announcements', 'events'];
    if (uniqueReferenceCollections.includes(collection) && records.some((item) => item.reference.toLowerCase() === record.reference.toLowerCase() && item.id !== record.id)) {
      setFormError('This reference code is already in use in the demo data.');
      return;
    }
    const duplicateEntry = records.some((item) => {
      if (item.id === record.id) return false;
      if (collection === 'attendance') return item.reference === record.reference && item.group === record.group && item.detail === record.detail;
      if (collection === 'marks') return item.reference === record.reference && item.group === record.group && item.detail === record.detail;
      if (collection === 'fees') return item.reference === record.reference && item.group === record.group;
      return false;
    });
    if (duplicateEntry) {
      setFormError(collection === 'attendance'
        ? 'An attendance record already exists for this student, class and date.'
        : collection === 'marks'
          ? 'A mark already exists for this student, subject and assessment.'
          : 'A fee account already exists for this student and term.');
      return;
    }
    if (collection === 'fees') {
      record.status = record.amountDue === 0 ? 'No charge' : (record.amountPaid ?? 0) >= (record.amountDue ?? 0) ? 'Paid' : (record.amountPaid ?? 0) > 0 ? 'Part paid' : 'Outstanding';
    }
    if (collection === 'marks') {
      const percentage = (record.score ?? 0) / (record.maxScore ?? 1) * 100;
      record.status = percentage >= 80 ? 'A' : percentage >= 65 ? 'B' : percentage >= 50 ? 'C' : 'Needs review';
    }

    if (onSave(record, Boolean(editing))) {
      setFormOpen(false);
      setFormError('');
      setPage(1);
    } else {
      setFormError('The record could not be saved. Check the demo data and try again.');
    }
  }

  function removeRecord(record: AdminRecord) {
    if (!window.confirm(`Delete ${config.singular} "${record.name}" from this local demo? This cannot be undone.`)) return;
    onDelete(record);
  }

  function exportRows() {
    const headings = config.columns.map((column) => column.label);
    const rows = filtered.map((record) => config.columns.map((column) => getAdminRecordValue(record, column.key)));
    const content = [headings, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `lettea-demo-${collection}.csv`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadReceipt(record: AdminRecord) {
    const payments = store.payments.filter((payment) => payment.feeRecordId === record.id);
    if (!payments.length) return;
    const receiptText = [
      'DEMO ONLY — NOT AN OFFICIAL SCHOOL RECEIPT',
      store.settings.schoolName,
      `Student: ${record.name} (${record.reference})`,
      `Class / term: ${record.group}`,
      ...payments.map((payment) => `${payment.receiptNumber} | ${formatKes(payment.amount)} | ${payment.method} | ${payment.reference || 'No reference'} | ${displayDate(payment.paidAt)}`),
      `Amount due: ${formatKes(record.amountDue ?? 0)}`,
      `Total paid: ${formatKes(record.amountPaid ?? 0)}`,
      `Balance: ${formatKes(Math.max(0, (record.amountDue ?? 0) - (record.amountPaid ?? 0)))}`,
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([receiptText], { type: 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${record.reference}-demo-receipt.txt`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadReportCard(record: AdminRecord) {
    const marks = store.marks.filter((mark) => mark.reference === record.reference);
    if (!marks.length) return;
    const average = marks.reduce((sum, mark) => sum + (mark.score ?? 0) / (mark.maxScore || 100) * 100, 0) / marks.length;
    const rows = marks.map((mark) => `<tr><td>${escapeHtml(mark.group)}</td><td>${escapeHtml(mark.detail)}</td><td>${mark.score ?? 0} / ${mark.maxScore ?? 0}</td><td>${escapeHtml(mark.status)}</td></tr>`).join('');
    const report = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Demo report card</title>
  <style>
    body{font:15px Arial,sans-serif;color:#142b43;max-width:850px;margin:40px auto;padding:24px}
    h1{margin-bottom:4px}
    small,.notice{color:#8a5d00}
    .notice{border:1px solid #e8c976;background:#fff8e6;padding:12px;margin:20px 0}
    table{width:100%;border-collapse:collapse;margin-top:24px}
    th,td{text-align:left;padding:12px;border-bottom:1px solid #dce3e9}
    th{background:#f4f6f7}
  </style>
</head>
<body>
  <h1>${escapeHtml(store.settings.schoolName)}</h1>
  <h2>Student progress report</h2>
  <p><strong>${escapeHtml(record.name)}</strong> · ${escapeHtml(record.reference)} · ${escapeHtml(record.group)}</p>
  <p>Average percentage: <strong>${Math.round(average)}%</strong></p>
  <p class="notice">DEMO ONLY — NOT AN OFFICIAL SCHOOL REPORT CARD. Grades and records are illustrative; confirm grading rules and school information before use.</p>
  <table><thead><tr><th>Class / subject</th><th>Assessment</th><th>Score</th><th>Demo grade</th></tr></thead><tbody>${rows}</tbody></table>
  <small>Generated ${new Date().toISOString()}</small>
</body>
</html>`;
    const url = URL.createObjectURL(new Blob([report], { type: 'text/html;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${record.reference.replace(/[^a-zA-Z0-9_-]/g, '-')}-demo-report-card.html`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentTarget) return;
    const amount = Number(paymentAmount);
    const balance = Math.max(0, (paymentTarget.amountDue ?? 0) - (paymentTarget.amountPaid ?? 0));
    if (!Number.isFinite(amount) || amount <= 0 || amount > balance) {
      setPaymentError(`Enter an amount greater than zero and no more than the remaining balance (${formatKes(balance)}).`);
      return;
    }
    const saved = onPayment(paymentTarget, { amount, method: paymentMethod, reference: paymentReference.trim() });
    if (saved) {
      setPaymentTarget(null);
      setPaymentAmount('');
      setPaymentReference('');
      setPaymentError('');
    } else {
      setPaymentError('The payment could not be recorded. Please try again.');
    }
  }

  const titleId = `${collection}-form-title`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Management</p><h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{config.title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{config.description}</p></div>
        <div className="flex shrink-0 gap-2"><button type="button" onClick={exportRows} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"><Download size={16} /> Export CSV</button><button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800"><Plus size={17} /> Add {config.singular}</button></div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="relative block w-full sm:max-w-sm"><span className="sr-only">Search {config.title.toLowerCase()}</span><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder={`Search ${config.title.toLowerCase()}...`} className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-amber-700" /></label>
          <div className="flex flex-wrap items-center gap-2">
            {collection === 'attendance' && <>
              <label className="sr-only" htmlFor="attendance-class-filter">Filter attendance by class</label><select id="attendance-class-filter" value={classFilter} onChange={(event) => { setClassFilter(event.target.value); setPage(1); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-amber-700"><option>All classes</option>{classes.map((schoolClass) => <option key={schoolClass}>{schoolClass}</option>)}</select>
              <label className="sr-only" htmlFor="attendance-date-filter">Filter attendance by date</label><input id="attendance-date-filter" type="date" value={dateFilter} onChange={(event) => { setDateFilter(event.target.value); setPage(1); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-amber-700" />
            </>}
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">Status <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-amber-700"><option>All statuses</option>{statuses.map((status) => <option key={status}>{status}</option>)}</select></label>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[790px] border-collapse text-left">
            <thead className="bg-slate-50"><tr>{config.columns.map((column) => <th key={column.key} scope="col" className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">{column.label}</th>)}<th scope="col" className="px-4 py-3 text-right text-[11px] font-bold uppercase tracking-wider text-slate-500">Actions</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((record) => <tr key={record.id} className="transition hover:bg-slate-50/80">
                {config.columns.map((column) => <td key={column.key} className="max-w-56 px-4 py-3.5 text-sm text-slate-700">
                  {column.key === 'status' || column.key === 'grade' ? <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${statusStyle(getAdminRecordValue(record, column.key))}`}>{getAdminRecordValue(record, column.key)}</span> : <span className={column.key === 'name' ? 'font-semibold text-slate-900' : 'truncate'} title={getAdminRecordValue(record, column.key)}>{getAdminRecordValue(record, column.key)}</span>}
                </td>)}
                <td className="px-4 py-3.5"><div className="flex justify-end gap-1">
                  {collection === 'fees' && <>
                    <button type="button" disabled={(record.amountDue ?? 0) <= (record.amountPaid ?? 0)} onClick={() => { setPaymentTarget(record); setPaymentAmount(''); setPaymentReference(''); setPaymentError(''); }} aria-label={`Record manual payment for ${record.name}`} title="Record manual payment" className="rounded-lg p-2 text-emerald-800 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-30"><Plus size={16} /></button>
                    <button type="button" disabled={!store.payments.some((payment) => payment.feeRecordId === record.id)} onClick={() => downloadReceipt(record)} aria-label={`Download receipt for ${record.name}`} title="Download demo receipt" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30"><Receipt size={16} /></button>
                  </>}
                  {collection === 'marks' && <button type="button" disabled={!store.marks.some((mark) => mark.reference === record.reference)} onClick={() => downloadReportCard(record)} aria-label={`Generate demo report card for ${record.name}`} title="Download demo report card" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30"><FileText size={16} /></button>}
                  <button type="button" onClick={() => openEdit(record)} aria-label={`Edit ${record.name}`} title="Edit" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><Pencil size={16} /></button>
                  <button type="button" onClick={() => removeRecord(record)} aria-label={`Delete ${record.name}`} title="Delete" className="rounded-lg p-2 text-rose-700 hover:bg-rose-50"><Trash2 size={16} /></button>
                </div></td>
              </tr>)}
              {!visible.length && <tr><td colSpan={config.columns.length + 1} className="px-4 py-12 text-center text-sm text-slate-500">No matching records. Adjust the search or add a new {config.singular}.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>Showing {filtered.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, filtered.length)} of {filtered.length} demo records</p>
          <div className="flex items-center gap-2"><button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Previous</button><span>Page {page} of {pageCount}</span><button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount} className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Next</button></div>
        </div>
      </section>

      {formOpen && <div className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-slate-950/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby={titleId} className="my-auto max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
          <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5"><div><h2 id={titleId} className="text-lg font-bold text-slate-900">{editing ? 'Edit' : 'Add'} {config.singular}</h2><p className="mt-1 text-xs text-slate-500">Demo data is saved locally in this browser.</p></div><button type="button" onClick={() => setFormOpen(false)} aria-label="Close form" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button></div>
          <form onSubmit={handleSave} className="space-y-5 p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              {config.fields.map((field) => <RecordField key={field.key} field={field} value={draft[field.key] ?? ''} maxScore={draft.maxScore} onChange={(value) => setDraft((current) => ({ ...current, [field.key]: value }))} />)}
            </div>
            {collection === 'marks' && <p className="rounded-lg bg-blue-50 p-3 text-xs leading-5 text-blue-900">Grade is calculated from the score percentage (A: 80%+, B: 65%+, C: 50%+, otherwise Needs review). Confirm the grading scale with school leadership before production.</p>}
            {collection === 'fees' && <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-950">Amounts are demo Kenyan shillings. This local ledger is not connected to a bank, M-Pesa or official account statement.</p>}
            {formError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{formError}</p>}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50">Cancel</button><button type="submit" className="rounded-xl bg-navy px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800">Save {config.singular}</button></div>
          </form>
        </section>
      </div>}

      {paymentTarget && <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setPaymentTarget(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="payment-title" className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
          <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5"><div><h2 id="payment-title" className="font-bold text-slate-900">Record manual payment</h2><p className="mt-1 text-xs text-slate-500">{paymentTarget.name} · Balance {formatKes(Math.max(0, (paymentTarget.amountDue ?? 0) - (paymentTarget.amountPaid ?? 0)))}</p></div><button type="button" onClick={() => setPaymentTarget(null)} aria-label="Close payment form" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button></div>
          <form onSubmit={submitPayment} className="space-y-4 p-6">
            <label className="block text-sm font-semibold text-slate-700">Amount (KES)<input autoFocus type="number" min="1" step="0.01" required value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-amber-700" /></label>
            <label className="block text-sm font-semibold text-slate-700">Payment method<select value={paymentMethod} onChange={(event) => { const selected = paymentMethods.find((method) => method === event.target.value); if (selected) setPaymentMethod(selected); }} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none focus:border-amber-700">{paymentMethods.map((method) => <option key={method}>{method}</option>)}</select></label>
            <label className="block text-sm font-semibold text-slate-700">External reference (optional)<input maxLength={60} value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-amber-700" /></label>
            <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-950">Manual demo entry only. No M-Pesa or bank verification is performed.</p>
            {paymentError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{paymentError}</p>}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={() => setPaymentTarget(null)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700">Cancel</button><button type="submit" className="rounded-xl bg-navy px-5 py-2.5 text-sm font-bold text-white">Save payment</button></div>
          </form>
        </section>
      </div>}
    </div>
  );
}

function RecordField({ field, value, maxScore, onChange }: { field: AdminField; value: string; maxScore?: string; onChange: (value: string) => void }) {
  const id = `record-field-${field.key}`;
  const sharedClass = 'mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10';
  return (
    <label htmlFor={id} className="block text-sm font-semibold text-slate-700">
      {field.label}
      {field.kind === 'select' ? <select id={id} required={field.required !== false} value={value} onChange={(event) => onChange(event.target.value)} className={sharedClass}><option value="" disabled>Select an option</option>{field.options?.map((option) => <option key={option}>{option}</option>)}</select>
        : <input id={id} type={field.kind ?? 'text'} required={field.required !== false} min={field.kind === 'number' ? field.min ?? 0 : undefined} max={field.key === 'score' && maxScore ? Number(maxScore) : undefined} step={field.kind === 'number' ? field.key === 'reference' ? '1' : 'any' : undefined} maxLength={!field.kind || field.kind === 'text' ? field.key === 'detail' ? 2000 : 160 : undefined} value={value} onChange={(event) => onChange(event.target.value)} placeholder={field.placeholder} className={sharedClass} />}
    </label>
  );
}
