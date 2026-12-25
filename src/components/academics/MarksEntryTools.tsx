'use client';

import { useEffect, useState } from 'react';
import { readFirstExcelSheetRows } from '@/lib/excel-workbook';

type DraftRecord = Record<string, string>;
type UploadPreviewRow = {
  admissionNumber: string;
  studentName: string;
  score: string;
  error: string;
  studentId: string;
};

export default function MarksEntryTools({
  assessmentId,
  maximum,
  subjectName,
  examinationName,
}: {
  assessmentId: string;
  maximum: number;
  subjectName: string;
  examinationName: string;
}) {
  const [message, setMessage] = useState('');
  const [uploadPreview, setUploadPreview] = useState<UploadPreviewRow[]>([]);
  const storageKey = `lettea:marks-draft:${assessmentId}`;
  const queueKey = `${storageKey}:queued`;

  useEffect(() => {
    const form = document.querySelector<HTMLFormElement>(`form[data-assessment-id="${assessmentId}"]`);
    if (!form) return;
    const restore = () => {
      try {
        const draft = JSON.parse(localStorage.getItem(storageKey) || '{}') as DraftRecord;
        form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-student-field]').forEach((input) => {
          const field = `${input.dataset.studentId}:${input.dataset.studentField}`;
          if (Object.prototype.hasOwnProperty.call(draft, field)) input.value = draft[field];
        });
      } catch {
        setMessage('Local draft storage is unavailable in this browser.');
      }
    };
    const persist = () => {
      const draft: DraftRecord = {};
      form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-student-field]').forEach((input) => {
        draft[`${input.dataset.studentId}:${input.dataset.studentField}`] = input.value;
      });
      try {
        localStorage.setItem(storageKey, JSON.stringify(draft));
        if (!navigator.onLine) localStorage.setItem(queueKey, 'true');
      } catch {
        setMessage('Could not save an offline draft in this browser.');
      }
    };
    const submitWhenOnline = () => {
      if (!navigator.onLine) return;
      try {
        if (localStorage.getItem(queueKey) !== 'true') return;
        localStorage.removeItem(queueKey);
      } catch {
        setMessage('Could not access this browser’s offline sync queue.');
        return;
      }
      setMessage('Connection restored. Syncing saved marks...');
      form.requestSubmit();
    };
    const guardOfflineSubmit = (event: SubmitEvent) => {
      if (navigator.onLine) {
        try {
          localStorage.removeItem(queueKey);
        } catch {
          setMessage('Could not clear the local sync queue; the server save will still continue.');
        }
        return;
      }
      event.preventDefault();
      persist();
      setMessage('Marks are saved on this device and will sync when your connection returns.');
    };
    const handleCellNavigation = (event: KeyboardEvent) => {
      if (!(event.target instanceof HTMLInputElement) || !event.target.matches('[data-student-field]')) return;
      if (!['Enter', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
      const inputs = Array.from(form.querySelectorAll<HTMLInputElement>('[data-student-field]:not(:disabled)'));
      const current = event.target;
      const students = Array.from(new Set(inputs.map((input) => input.dataset.studentId).filter(Boolean)));
      const studentIndex = students.indexOf(current.dataset.studentId);
      if (studentIndex < 0) return;
      const currentField = current.dataset.studentField;
      const direction = event.key === 'ArrowUp' || (event.key === 'Enter' && event.shiftKey) ? -1 : 1;
      const nextStudent = students[studentIndex + direction];
      if (!nextStudent) return;
      const next = inputs.find((input) => input.dataset.studentId === nextStudent && input.dataset.studentField === currentField);
      if (next) {
        event.preventDefault();
        next.focus();
        next.select();
      }
    };
    const handleSpreadsheetPaste = (event: ClipboardEvent) => {
      const target = event.target;
      const clipboardText = event.clipboardData?.getData('text/plain') ?? '';
      if (!(target instanceof HTMLInputElement)
        || !target.matches('[data-student-field]')
        || (!clipboardText.includes('\t') && !clipboardText.includes('\n'))) return;
      event.preventDefault();

      const fields = ['score', 'competency', 'remarks'];
      const startField = fields.indexOf(target.dataset.studentField ?? '');
      const scoreInputs = Array.from(form.querySelectorAll<HTMLInputElement>('input[data-student-field="score"]'));
      const startingRow = scoreInputs.findIndex((input) => input.dataset.studentId === target.dataset.studentId);
      if (startField < 0 || startingRow < 0) return;

      const rows = clipboardText.replace(/\r/g, '').split('\n').filter((row, index, all) => row.length > 0 || index < all.length - 1);
      let imported = 0;
      let skipped = 0;
      rows.forEach((row, rowOffset) => {
        const cells = row.split('\t');
        cells.forEach((value, columnOffset) => {
          const field = fields[startField + columnOffset];
          const scoreInput = scoreInputs[startingRow + rowOffset];
          const studentId = scoreInput?.dataset.studentId;
          if (!field || !studentId) {
            skipped += 1;
            return;
          }
          const input = form.querySelector<HTMLInputElement>(`[data-student-id="${studentId}"][data-student-field="${field}"]`);
          if (!input || input.disabled) {
            skipped += 1;
            return;
          }
          const cellValue = value.trim();
          if (field === 'score' && cellValue) {
            const score = Number(cellValue);
            if (!Number.isFinite(score) || score < 0 || score > maximum) {
              skipped += 1;
              return;
            }
          }
          input.value = cellValue;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          imported += 1;
        });
      });
      setMessage(`Pasted ${imported} cells; ${skipped} cells were skipped. Review and save the draft.`);
    };
    restore();
    form.addEventListener('input', persist);
    form.addEventListener('change', persist);
    form.addEventListener('submit', guardOfflineSubmit);
    form.addEventListener('keydown', handleCellNavigation);
    form.addEventListener('paste', handleSpreadsheetPaste);
    window.addEventListener('online', submitWhenOnline);
    queueMicrotask(submitWhenOnline);
    return () => {
      form.removeEventListener('input', persist);
      form.removeEventListener('change', persist);
      form.removeEventListener('submit', guardOfflineSubmit);
      form.removeEventListener('keydown', handleCellNavigation);
      form.removeEventListener('paste', handleSpreadsheetPaste);
      window.removeEventListener('online', submitWhenOnline);
    };
  }, [assessmentId, maximum, queueKey, storageKey]);

  async function importCsv(event: React.ChangeEvent<HTMLInputElement>) {
    const fileInput = event.currentTarget;
    const file = fileInput.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setMessage('CSV imports must be 2 MB or smaller.');
      return;
    }
    const form = document.querySelector<HTMLFormElement>(`form[data-assessment-id="${assessmentId}"]`);
    if (!form) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((line) => line.trim());
    if (lines.length < 2) {
      setMessage('The CSV must include a header row and at least one learner row.');
      return;
    }
    const headers = parseCsvLine(lines[0]).map((header) => header.trim().toLowerCase());
    const admissionIndex = headers.indexOf('admission_number');
    const scoreIndex = headers.indexOf('score');
    const competencyIndex = headers.indexOf('competency_level');
    const remarksIndex = headers.indexOf('teacher_remarks');
    if (admissionIndex < 0 || scoreIndex < 0) {
      setMessage('CSV headers must include admission_number and score.');
      return;
    }
    const scoreInputs = Array.from(form.querySelectorAll<HTMLInputElement>('input[data-admission-number]'));
    let imported = 0;
    let invalid = 0;
    for (const line of lines.slice(1)) {
      const row = parseCsvLine(line);
      const admission = row[admissionIndex]?.trim();
      const scoreText = row[scoreIndex]?.trim();
      const input = scoreInputs.find((candidate) => candidate.dataset.admissionNumber === admission);
      const score = Number(scoreText);
      if (!input || !scoreText || !Number.isFinite(score) || score < 0 || score > maximum || input.disabled) {
        invalid += 1;
        continue;
      }
      input.value = scoreText;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const studentId = input.dataset.studentId;
      if (studentId && competencyIndex >= 0) {
        const competency = form.querySelector<HTMLInputElement>(`[data-student-id="${studentId}"][data-student-field="competency"]`);
        if (competency) {
          competency.value = row[competencyIndex] ?? '';
          competency.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
      if (studentId && remarksIndex >= 0) {
        const remarks = form.querySelector<HTMLInputElement>(`[data-student-id="${studentId}"][data-student-field="remarks"]`);
        if (remarks) {
          remarks.value = row[remarksIndex] ?? '';
          remarks.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
      imported += 1;
    }
    setMessage(`Imported ${imported} rows; ${invalid} rows were skipped. Review before saving.`);
    fileInput.value = '';
  }

  async function importExcel(event: React.ChangeEvent<HTMLInputElement>) {
    const fileInput = event.currentTarget;
    const file = fileInput.files?.[0];
    if (!file) return;
    setUploadPreview([]);
    if (file.size > 10 * 1024 * 1024) {
      setMessage('Excel imports must be 10 MB or smaller.');
      return;
    }
    const extension = file.name.toLowerCase().split('.').pop();
    if (extension !== 'xls' && extension !== 'xlsx') {
      setMessage('Upload an .xlsx or .xls workbook.');
      return;
    }
    try {
      const rawRows = await readFirstExcelSheetRows(await file.arrayBuffer(), extension);
      if (rawRows.length < 2) throw new Error('The first worksheet must contain headers and at least one mark row.');
      if (rawRows.length > 501) throw new Error('Import at most 500 mark rows at a time.');
      const normalize = (value: unknown) => String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
      const headers = new Map(rawRows[0].map((value, index) => [normalize(value).replace(/[_-]+/g, ' '), index]));
      const column = (...names: string[]) => names.map((name) => headers.get(name)).find((index) => index !== undefined);
      const admissionColumn = column('student admission number', 'admission number', 'admission no');
      const nameColumn = column('student name', 'learner name');
      const subjectColumn = column('subject');
      const examColumn = column('examination', 'exam');
      const maximumColumn = column('maximum score', 'max score');
      const scoreColumn = column('student mark', 'mark', 'score');
      if (admissionColumn === undefined || nameColumn === undefined || subjectColumn === undefined
        || examColumn === undefined || maximumColumn === undefined || scoreColumn === undefined) {
        throw new Error('Excel headers must include Student Admission Number, Student Name, Subject, Examination, Maximum Score and Student Mark.');
      }

      const form = document.querySelector<HTMLFormElement>(`form[data-assessment-id="${assessmentId}"]`);
      if (!form) throw new Error('The marksheet is not available.');
      const scoreInputs = Array.from(form.querySelectorAll<HTMLInputElement>('input[data-student-field="score"]'));
      const inputByAdmission = new Map(scoreInputs.map((input) => [normalize(input.dataset.admissionNumber).toUpperCase(), input]));
      const dataRows = rawRows.slice(1).filter((row) => row.some((value) => String(value ?? '').trim()));
      const admissionCounts = new Map<string, number>();
      dataRows.forEach((row) => {
        const admission = normalize(row[admissionColumn]).toUpperCase();
        if (admission) admissionCounts.set(admission, (admissionCounts.get(admission) ?? 0) + 1);
      });
      const preview = dataRows.map((row): UploadPreviewRow => {
        const admissionNumber = String(row[admissionColumn] ?? '').trim();
        const studentName = String(row[nameColumn] ?? '').trim();
        const scoreText = String(row[scoreColumn] ?? '').trim();
        const admissionKey = normalize(admissionNumber).toUpperCase();
        const input = inputByAdmission.get(admissionKey);
        const score = Number(scoreText);
        const uploadedMaximum = Number(row[maximumColumn]);
        const errors: string[] = [];
        if (!input) errors.push('Admission number is not on this subject roster.');
        else if (normalize(studentName) !== normalize(input.dataset.studentName)) errors.push('Student name does not match the admission number.');
        if (normalize(row[subjectColumn]) !== normalize(subjectName)) errors.push('Subject does not match this marksheet.');
        if (normalize(row[examColumn]) !== normalize(examinationName)) errors.push('Examination does not match this marksheet.');
        if (!Number.isFinite(uploadedMaximum) || uploadedMaximum !== maximum) errors.push(`Maximum score must be ${maximum}.`);
        if (!scoreText || !Number.isFinite(score) || score < 0 || score > maximum) errors.push(`Mark must be between 0 and ${maximum}.`);
        if (admissionCounts.get(admissionKey) !== 1) errors.push('Duplicate admission number in the workbook.');
        if (input?.disabled) errors.push('This learner’s mark is not editable.');
        return {
          admissionNumber,
          studentName,
          score: scoreText,
          error: errors.join(' '),
          studentId: input?.dataset.studentId ?? '',
        };
      });
      if (!preview.length) throw new Error('No mark rows were found below the header.');
      setUploadPreview(preview);
      setMessage(`${preview.filter((row) => !row.error).length} valid mark row(s); ${preview.filter((row) => row.error).length} row(s) need correction.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The Excel workbook could not be read.');
    } finally {
      fileInput.value = '';
    }
  }

  function applyExcelPreview() {
    const form = document.querySelector<HTMLFormElement>(`form[data-assessment-id="${assessmentId}"]`);
    if (!form) {
      setMessage('The marksheet is not available.');
      return;
    }
    let imported = 0;
    for (const row of uploadPreview) {
      if (row.error) continue;
      const input = form.querySelector<HTMLInputElement>(`[data-student-id="${row.studentId}"][data-student-field="score"]`);
      if (!input || input.disabled) continue;
      input.value = row.score;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      imported += 1;
    }
    setMessage(`Applied ${imported} valid mark row(s). Review the marksheet and save draft marks.`);
    setUploadPreview([]);
  }

  async function downloadTemplate() {
    const XLSX = await import('@e965/xlsx');
    const form = document.querySelector<HTMLFormElement>(`form[data-assessment-id="${assessmentId}"]`);
    const scoreInputs = form
      ? Array.from(form.querySelectorAll<HTMLInputElement>('input[data-student-field="score"]'))
      : [];
    const rows: unknown[][] = [
      ['Student Admission Number', 'Student Name', 'Subject', 'Examination', 'Maximum Score', 'Student Mark'],
      ...scoreInputs.map((input) => [
        input.dataset.admissionNumber ?? '',
        input.dataset.studentName ?? '',
        subjectName,
        examinationName,
        maximum,
        '',
      ]),
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Subject Marks');
    const data = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'subject-marks-template.xlsx';
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportMarks() {
    const form = document.querySelector<HTMLFormElement>(`form[data-assessment-id="${assessmentId}"]`);
    if (!form) {
      setMessage('The marksheet is not available for export.');
      return;
    }
    const scoreInputs = Array.from(form.querySelectorAll<HTMLInputElement>('input[data-student-field="score"]'));
    const rows = [
      ['admission_number', 'score', 'competency_level', 'teacher_remarks'],
      ...scoreInputs.map((scoreInput) => {
        const studentId = scoreInput.dataset.studentId ?? '';
        const competency = form.querySelector<HTMLInputElement>(`[data-student-id="${studentId}"][data-student-field="competency"]`);
        const remarks = form.querySelector<HTMLInputElement>(`[data-student-id="${studentId}"][data-student-field="remarks"]`);
        return [scoreInput.dataset.admissionNumber ?? '', scoreInput.value, competency?.value ?? '', remarks?.value ?? ''];
      }),
    ];
    const csv = rows.map((row) => row.map(csvEscape).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'assessment-marks.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  return <div className="border-b border-slate-200 bg-slate-50 p-3 print:hidden">
    <div className="flex flex-wrap items-center gap-3">
    <span className="text-xs text-slate-600">Paste Excel cells into the grid. Enter/arrow keys move between learners.</span>
    <label className="text-xs font-semibold text-slate-700">Import Excel<input type="file" accept=".xlsx,.xls" onChange={(event) => void importExcel(event)} className="ml-2 max-w-56 text-xs" /></label>
    <label className="text-xs font-semibold text-slate-700">Import CSV<input type="file" accept=".csv,text/csv" onChange={importCsv} className="ml-2 max-w-56 text-xs" /></label>
    <button type="button" onClick={() => void downloadTemplate()} className="text-xs font-bold text-navy underline">Download Excel template</button>
    <button type="button" onClick={exportMarks} className="text-xs font-bold text-navy underline">Export marks to CSV</button>
    <button type="button" onClick={() => window.print()} className="text-xs font-bold text-navy underline">Print marksheet</button>
    {message && <span role="status" className="text-xs text-slate-600">{message}</span>}
    </div>
    {!!uploadPreview.length && <section className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-bold">{uploadPreview.length} upload row(s) · {uploadPreview.filter((row) => !row.error).length} valid · {uploadPreview.filter((row) => !!row.error).length} invalid</p><button type="button" onClick={applyExcelPreview} disabled={!uploadPreview.some((row) => !row.error)} className="rounded bg-navy px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">Apply valid marks</button></div>
      <div className="max-h-48 overflow-auto">
        <table className="w-full min-w-[640px] text-left text-xs"><thead className="sticky top-0 bg-slate-50"><tr><th className="p-2">Admission no.</th><th className="p-2">Student</th><th className="p-2">Mark</th><th className="p-2">Validation</th></tr></thead><tbody className="divide-y divide-slate-100">{uploadPreview.map((row, index) => <tr key={`${row.admissionNumber}:${index}`} className={row.error ? 'text-rose-800' : 'text-emerald-800'}><td className="p-2 font-mono">{row.admissionNumber || '—'}</td><td className="p-2">{row.studentName || '—'}</td><td className="p-2">{row.score || '—'}</td><td className="p-2">{row.error || 'Ready'}</td></tr>)}</tbody></table>
      </div>
    </section>}
  </div>;
}

function csvEscape(value: string) {
  return `"${value.replaceAll('"', '""')}"`;
}

function parseCsvLine(line: string) {
  const fields: string[] = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && quoted && line[index + 1] === '"') {
      value += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === ',' && !quoted) {
      fields.push(value);
      value = '';
    } else {
      value += character;
    }
  }
  fields.push(value);
  return fields;
}
