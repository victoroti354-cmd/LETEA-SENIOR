'use client';

import { useActionState, useMemo, useRef, useState } from 'react';
import { strToU8, zipSync } from 'fflate';
import { readFirstExcelSheetRows } from '@/lib/excel-workbook';
import { capitalizeNameWords } from '@/lib/student-name-format';
import { checkStudentImportDuplicates, importStudentsFromSpreadsheet, type StudentImportState } from '@/app/admissions-admin/actions';

type ClassOption = { id: string; name: string; grade: string; year: string; yearId: string; stream: string | null };
type AcademicYearOption = { id: string; name: string; isCurrent: boolean };
type SubjectOption = { id: string; name: string; code?: string; grade: string; yearId: string };
type ImportRow = {
  admission_number: string;
  registration_id: string;
  class_id: string;
  academic_year_id: string;
  grade_level: string;
  subject_ids: string[];
  subject_labels: string;
  stream_label: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  gender: string;
  date_of_birth: string;
  nationality: string;
  birth_certificate_number: string;
  previous_school: string;
  boarding_status: string;
  source_row: number;
  validation_error: string;
};

const headers = [
  'Student Full Name', 'Admission Number (optional)', 'Academic Year', 'Grade',
  'Stream (optional)', 'Subjects (optional; separate with commas)', 'Gender', 'Date of Birth (YYYY-MM-DD)',
  'Nationality (optional)', 'Birth Certificate Number (optional)', 'Previous School (optional)', 'Boarding Status (optional)',
];

const aliases: Record<string, string> = {
  'student full name': 'full_name',
  'full name': 'full_name',
  'first name': 'first_name',
  first_name: 'first_name',
  'middle name': 'middle_name',
  middle_name: 'middle_name',
  surname: 'last_name',
  'last name': 'last_name',
  last_name: 'last_name',
  'admission number': 'admission_number',
  'admission number (optional)': 'admission_number',
  admission_number: 'admission_number',
  gender: 'gender',
  'date of birth': 'date_of_birth',
  'date of birth (yyyy-mm-dd)': 'date_of_birth',
  dob: 'date_of_birth',
  nationality: 'nationality',
  'nationality (optional)': 'nationality',
  'birth certificate number': 'birth_certificate_number',
  'birth certificate number (optional)': 'birth_certificate_number',
  'previous school': 'previous_school',
  'previous school (optional)': 'previous_school',
  'boarding status': 'boarding_status',
  'boarding status (optional)': 'boarding_status',
  'academic year': 'academic_year',
  academic_year: 'academic_year',
  academic_year_id: 'academic_year',
  year: 'academic_year',
  grade: 'grade_level',
  grade_level: 'grade_level',
  stream: 'stream',
  'stream (optional)': 'stream',
  subjects: 'subjects',
  'subjects (optional; separate with commas)': 'subjects',
  class: 'class_id',
  'class (optional)': 'class_id',
  class_id: 'class_id',
};

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object' && 'text' in value && typeof value.text === 'string') return value.text.trim();
  if (typeof value === 'object' && 'result' in value) return cellText(value.result);
  return String(value).trim();
}

function classLabel(option: ClassOption) {
  return [option.year, option.grade, option.name, option.stream].filter(Boolean).join(' · ');
}

async function parseWorkbook(buffer: ArrayBuffer, isXlsx: boolean): Promise<string[][]> {
  const rows = await readFirstExcelSheetRows(buffer, isXlsx ? 'xlsx' : 'xls');
  return rows.map((row) => row.map(cellText));
}

function makeTemplate() {
  const columnName = (index: number) => {
    let value = index + 1;
    let name = '';
    while (value > 0) {
      const remainder = (value - 1) % 26;
      name = String.fromCharCode(65 + remainder) + name;
      value = Math.floor((value - 1) / 26);
    }
    return name;
  };
  const cells = headers.map((header, index) =>
    `<c r="${columnName(index)}1" t="inlineStr"><is><t>${header}</t></is></c>`).join('');
  const worksheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1">${cells}</row></sheetData></worksheet>`;
  const files = {
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Student Import" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml': strToU8(worksheet),
  };
  return zipSync(files);
}

function normalizeGender(value: string) {
  const gender = value.trim().toLowerCase();
  if (['f', 'female'].includes(gender)) return 'female';
  if (['m', 'male'].includes(gender)) return 'male';
  if (['prefer_not_to_say', 'prefer not to say'].includes(gender)) return 'prefer_not_to_say';
  return gender;
}

function validateRow(
  row: ImportRow,
  classes: ClassOption[],
  subjects: SubjectOption[],
  academicYears: AcademicYearOption[],
) {
  const errors: string[] = [];
  if (!row.first_name || !row.last_name) errors.push('Student first and last names are required.');
  if (row.first_name.length > 100 || row.middle_name.length > 100 || row.last_name.length > 100) errors.push('Student name fields cannot exceed 100 characters.');
  if (row.admission_number && !/^[A-Za-z0-9][A-Za-z0-9/_-]{1,39}$/.test(row.admission_number)) errors.push('Admission number must use 2–40 letters, numbers, slashes, underscores or hyphens.');
  if (!['female', 'male', 'prefer_not_to_say'].includes(row.gender)) errors.push('Gender is missing or invalid.');
  const parsedDateOfBirth = new Date(`${row.date_of_birth}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date_of_birth)
    || Number.isNaN(parsedDateOfBirth.getTime())
    || parsedDateOfBirth.toISOString().slice(0, 10) !== row.date_of_birth
    || parsedDateOfBirth.getTime() > Date.now()) errors.push('Date of birth must be a valid past date in YYYY-MM-DD format.');
  if (!academicYears.some((year) => year.id === row.academic_year_id)) errors.push('Academic year is missing or not configured.');
  if (!['Grade 10', 'Grade 11', 'Grade 12'].includes(row.grade_level)) errors.push('Grade must be Grade 10, Grade 11 or Grade 12.');
  if (!row.nationality || row.nationality.length > 80) errors.push('Nationality is required and cannot exceed 80 characters.');
  if (row.birth_certificate_number.length > 50 || row.previous_school.length > 150) errors.push('Birth certificate number or previous school exceeds its allowed length.');
  if (!['day_scholar', 'boarder'].includes(row.boarding_status)) errors.push('Boarding status must be day_scholar or boarder.');
  if (row.class_id) {
    const selectedClass = classes.find((option) => option.id === row.class_id);
    if (!selectedClass || selectedClass.yearId !== row.academic_year_id || selectedClass.grade !== row.grade_level) {
      errors.push('Selected stream does not match the row academic year and grade.');
    }
  } else if (row.stream_label) {
    const streamMatches = classes.filter((option) =>
      option.yearId === row.academic_year_id && option.grade === row.grade_level
      && [option.id, option.name, option.stream ?? '', classLabel(option)]
        .some((value) => value.toLowerCase() === row.stream_label.toLowerCase()));
    if (streamMatches.length !== 1) errors.push('The supplied stream could not be matched. Choose a stream or leave placement pending.');
  }
  const validSubjects = subjects.filter((subject) =>
    subject.yearId === row.academic_year_id && subject.grade === row.grade_level);
  const subjectTokens = row.subject_labels.split(/[;,]/).map((token) => token.trim()).filter(Boolean);
  if (subjectTokens.length !== row.subject_ids.length
    || row.subject_ids.some((id) => !validSubjects.some((subject) => subject.id === id))) {
    errors.push('One or more selected subjects are not offered for this grade and academic year.');
  }
  return errors.join(' ');
}

export default function StudentExcelImportForm({
  classes,
  academicYears,
  subjects,
}: {
  classes: ClassOption[];
  academicYears: AcademicYearOption[];
  subjects: SubjectOption[];
}) {
  const [state, formAction, pending] = useActionState<StudentImportState, FormData>(importStudentsFromSpreadsheet, {});
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [fileError, setFileError] = useState('');
  const [duplicateCheckError, setDuplicateCheckError] = useState('');
  const [databaseDuplicateRows, setDatabaseDuplicateRows] = useState<Set<number>>(new Set());
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const duplicateCheckSequence = useRef(0);
  const duplicateRows = useMemo(() => {
    const seen = new Map<string, number>();
    const duplicates = new Set<number>();
    rows.forEach((row, index) => {
      const keys = [
        row.first_name && row.last_name && row.date_of_birth
          ? `person:${row.first_name.toLowerCase()}|${row.middle_name.toLowerCase()}|${row.last_name.toLowerCase()}|${row.date_of_birth}`
          : '',
        row.birth_certificate_number ? `certificate:${row.birth_certificate_number.trim().toLowerCase()}` : '',
        row.admission_number ? `admission:${row.admission_number.trim().toUpperCase()}` : '',
      ].filter(Boolean);
      for (const key of keys) {
        const previousIndex = seen.get(key);
        if (previousIndex !== undefined) {
          duplicates.add(index);
          duplicates.add(previousIndex);
        } else {
          seen.set(key, index);
        }
      }
    });
    return duplicates;
  }, [rows]);

  async function handleFile(file?: File) {
    const requestId = ++duplicateCheckSequence.current;
    setRows([]);
    setFileError('');
    setDuplicateCheckError('');
    setDatabaseDuplicateRows(new Set());
    setCheckingDuplicates(false);
    if (!file) return;
    const extension = file.name.toLowerCase().split('.').pop();
    if (extension !== 'xlsx' && extension !== 'xls') {
      setFileError('Upload an Excel workbook in .xlsx or .xls format.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFileError('The workbook must be 10 MB or smaller.');
      return;
    }
    try {
      const sheetRows = await parseWorkbook(await file.arrayBuffer(), extension === 'xlsx');
      if (sheetRows.length < 2) throw new Error('The first worksheet must contain a header row and at least one student.');
      if (sheetRows.length > 501) throw new Error('Import at most 500 student rows at a time.');
      const headerMap = new Map<string, number>();
      sheetRows[0].forEach((heading, index) => {
        const key = heading.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (key) headerMap.set(key, index);
      });
      const missingHeaders = ['gender', 'academic year', 'grade']
        .filter((header) => !headerMap.has(header));
      const hasFullName = headerMap.has('student full name') || headerMap.has('full name');
      const hasSplitName = headerMap.has('first name') && (headerMap.has('surname') || headerMap.has('last name'));
      if (!hasFullName && !hasSplitName) missingHeaders.push('student full name (or first name and surname)');
      if (!headerMap.has('date of birth') && !headerMap.has('date of birth (yyyy-mm-dd)') && !headerMap.has('dob')) missingHeaders.push('date of birth');
      if (missingHeaders.length) throw new Error(`Missing required columns: ${[...new Set(missingHeaders)].join(', ')}.`);

      const importedRows: ImportRow[] = [];
      for (let rowNumber = 2; rowNumber <= sheetRows.length; rowNumber += 1) {
        const sheetRow = sheetRows[rowNumber - 1];
        const raw: Record<string, string> = {};
        for (const [heading, column] of headerMap) {
          const field = aliases[heading];
          if (!field) continue;
          raw[field] = sheetRow[column] ?? '';
        }
        if (!Object.values(raw).some((value) => typeof value === 'string' && value.trim())) continue;
        const fullName = raw.full_name?.trim().split(/\s+/).filter(Boolean) ?? [];
        const academicYearValue = (raw.academic_year ?? '').trim().toLowerCase();
        const matchingYears = academicYears.filter((year) =>
          year.id.toLowerCase() === academicYearValue || year.name.toLowerCase() === academicYearValue);
        const academicYearId = matchingYears.length === 1 ? matchingYears[0].id : '';
        const gradeValue = (raw.grade_level ?? '').trim().toLowerCase().replace(/^grade\s*/, '');
        const gradeLevel = ['10', '11', '12'].includes(gradeValue) ? `Grade ${gradeValue}` : raw.grade_level ?? '';
        const suppliedStream = (raw.stream ?? raw.class_id ?? '').trim();
        const streamLabel = /^(no class yet|pending placement|allocate later)/i.test(suppliedStream)
          ? ''
          : suppliedStream;
        const streamMatches = classes.filter((option) =>
          (!academicYearId || option.yearId === academicYearId)
          && (!gradeLevel || option.grade === gradeLevel)
          && [option.id, option.name, option.stream ?? '', classLabel(option)]
            .some((value) => value.toLowerCase() === streamLabel.toLowerCase()));
        const importedSubjects = (raw.subjects ?? '').split(/[;,]/).map((token) => token.trim()).filter(Boolean);
        const subjectMatches = importedSubjects.map((token) => subjects.find((subject) =>
          (!academicYearId || subject.yearId === academicYearId)
          && (!gradeLevel || subject.grade === gradeLevel)
          && [subject.id, subject.name, subject.code ?? '']
            .some((value) => value.toLowerCase() === token.toLowerCase())));
        const nameParts = fullName;
        const row: ImportRow = {
          registration_id: crypto.randomUUID(),
          admission_number: raw.admission_number ?? '',
          class_id: streamMatches.length === 1 ? streamMatches[0].id : '',
          academic_year_id: academicYearId,
          grade_level: gradeLevel,
          subject_ids: subjectMatches.filter((subject): subject is SubjectOption => !!subject).map((subject) => subject.id),
          subject_labels: raw.subjects ?? '',
          stream_label: streamLabel,
          first_name: capitalizeNameWords(raw.first_name ?? nameParts[0] ?? ''),
          middle_name: capitalizeNameWords(raw.middle_name ?? (nameParts.length > 2 ? nameParts.slice(1, -1).join(' ') : '')),
          last_name: capitalizeNameWords(raw.last_name ?? (nameParts.length > 1 ? nameParts[nameParts.length - 1] : '')),
          gender: normalizeGender(raw.gender ?? ''),
          date_of_birth: raw.date_of_birth ?? '',
          nationality: raw.nationality ?? 'Kenyan',
          birth_certificate_number: raw.birth_certificate_number ?? '',
          previous_school: raw.previous_school ?? '',
          boarding_status: (raw.boarding_status || 'day_scholar').toLowerCase().replaceAll(' ', '_'),
          source_row: rowNumber,
          validation_error: '',
        };
        row.validation_error = validateRow(row, classes, subjects, academicYears);
        importedRows.push(row);
      }
      if (!importedRows.length) throw new Error('No student rows were found below the header.');
      setRows(importedRows);
      setCheckingDuplicates(true);
      const previewRows = importedRows.map(({ validation_error, ...row }) => {
        void validation_error;
        return row;
      });
      const duplicateCheck = await checkStudentImportDuplicates(JSON.stringify(previewRows));
      if (requestId !== duplicateCheckSequence.current) return;
      setDatabaseDuplicateRows(new Set(duplicateCheck.duplicateRows));
      setDuplicateCheckError(duplicateCheck.error ?? '');
    } catch (error) {
      if (requestId === duplicateCheckSequence.current) {
        setFileError(error instanceof Error ? error.message : 'The workbook could not be read.');
      }
    } finally {
      if (requestId === duplicateCheckSequence.current) setCheckingDuplicates(false);
    }
  }

  async function downloadTemplate() {
    const data = makeTemplate();
    const url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'lettea-student-import-template.xlsx';
    link.click();
    URL.revokeObjectURL(url);
  }

  function updateRow(rowIndex: number, changes: Partial<ImportRow>) {
    setRows((current) => current.map((row, index) => {
      if (index !== rowIndex) return row;
      const placementChanged = changes.academic_year_id !== undefined || changes.grade_level !== undefined;
      const updated = {
        ...row,
        ...changes,
        ...(placementChanged ? { class_id: '', stream_label: '', subject_ids: [], subject_labels: '' } : {}),
      };
      return { ...updated, validation_error: validateRow(updated, classes, subjects, academicYears) };
    }));
  }

  function updateSubjects(rowIndex: number, subjectId: string, checked: boolean) {
    const row = rows[rowIndex];
    if (!row) return;
    const nextIds = checked
      ? [...row.subject_ids, subjectId]
      : row.subject_ids.filter((id) => id !== subjectId);
    updateRow(rowIndex, { subject_ids: nextIds, subject_labels: nextIds.join(',') });
  }

  function removeRow(rowIndex: number) {
    setRows((current) => current.filter((_, index) => index !== rowIndex));
  }

  const invalidRows = rows.filter((row) => row.validation_error).length;
  const databaseDuplicateCount = rows.filter((row) => databaseDuplicateRows.has(row.source_row)).length;
  const canImport = rows.length > 0 && invalidRows === 0 && duplicateRows.size === 0
    && databaseDuplicateCount === 0 && !checkingDuplicates && !duplicateCheckError;

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <header><h2 className="font-bold text-slate-900">Import students from Excel</h2><p className="mt-1 text-sm text-slate-600">Download the template, fill in student, academic year, grade, optional stream and subject selections, then review and confirm. Stream placement is optional and can be completed later.</p></header>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={downloadTemplate} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-navy">Download Excel template</button>
        <label className="grid gap-1 text-xs font-semibold">Upload workbook<input type="file" accept=".xlsx,.xls" onChange={(event) => void handleFile(event.target.files?.[0])} className="max-w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
      </div>
      {fileError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{fileError}</p>}
      {checkingDuplicates && <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">Checking existing student records for duplicates…</p>}
      {duplicateCheckError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{duplicateCheckError} Import is disabled until duplicate checking succeeds.</p>}
      {!classes.length && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No active classes are available. You can still import students and allocate classes later.</p>}
      {rows.length > 0 && <form action={formAction} className="space-y-3">
        <input type="hidden" name="records_json" value={JSON.stringify(rows.map((row) => {
          const { validation_error, ...payload } = row;
          void validation_error;
          return payload;
        }))} />
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-bold">{rows.length} row(s) · {invalidRows} invalid · {duplicateRows.size} possible in-file duplicate row(s) · {databaseDuplicateCount} existing duplicate row(s)</p><button disabled={pending || !canImport} className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{pending ? 'Importing rows…' : 'Confirm and import valid students'}</button></div>
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[1600px] text-left text-xs">
            <thead className="bg-slate-50 uppercase text-slate-600"><tr>{['Row','Student details','Admission number','Academic year','Grade','Stream placement','Subject selections','Validation',''].map((heading) => <th key={heading} className="px-3 py-2">{heading}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{rows.map((row, index) => <tr key={row.registration_id} className={row.validation_error || duplicateRows.has(index) || databaseDuplicateRows.has(row.source_row) ? 'bg-rose-50/60' : ''}>
              <td className="px-3 py-2">{row.source_row}</td>
              <td className="space-y-1 px-3 py-2">
                <input aria-label={`Row ${row.source_row} first name`} value={row.first_name} onChange={(event) => updateRow(index, { first_name: capitalizeNameWords(event.target.value, false) })} placeholder="First name" className="w-32 rounded border border-slate-300 px-2 py-1 capitalize" />
                <input aria-label={`Row ${row.source_row} middle name`} value={row.middle_name} onChange={(event) => updateRow(index, { middle_name: capitalizeNameWords(event.target.value, false) })} placeholder="Middle name" className="w-32 rounded border border-slate-300 px-2 py-1 capitalize" />
                <input aria-label={`Row ${row.source_row} surname`} value={row.last_name} onChange={(event) => updateRow(index, { last_name: capitalizeNameWords(event.target.value, false) })} placeholder="Surname" className="w-32 rounded border border-slate-300 px-2 py-1 capitalize" />
                <select aria-label={`Row ${row.source_row} gender`} value={row.gender} onChange={(event) => updateRow(index, { gender: event.target.value })} className="rounded border border-slate-300 px-2 py-1"><option value="">Select gender</option><option value="female">Female</option><option value="male">Male</option><option value="prefer_not_to_say">Prefer not to say</option></select>
                <input aria-label={`Row ${row.source_row} date of birth`} type="date" value={row.date_of_birth} onChange={(event) => updateRow(index, { date_of_birth: event.target.value })} className="rounded border border-slate-300 px-2 py-1" />
                <input aria-label={`Row ${row.source_row} nationality`} value={row.nationality} onChange={(event) => updateRow(index, { nationality: event.target.value })} placeholder="Nationality" className="w-32 rounded border border-slate-300 px-2 py-1" />
                <input aria-label={`Row ${row.source_row} birth certificate`} value={row.birth_certificate_number} onChange={(event) => updateRow(index, { birth_certificate_number: event.target.value })} placeholder="Birth certificate" className="w-32 rounded border border-slate-300 px-2 py-1" />
                <input aria-label={`Row ${row.source_row} previous school`} value={row.previous_school} onChange={(event) => updateRow(index, { previous_school: event.target.value })} placeholder="Previous school" className="w-32 rounded border border-slate-300 px-2 py-1" />
              </td>
              <td className="px-3 py-2"><input aria-label={`Row ${row.source_row} admission number`} value={row.admission_number} onChange={(event) => updateRow(index, { admission_number: event.target.value.toUpperCase() })} placeholder="Generated" className="w-40 rounded border border-slate-300 px-2 py-1 font-mono" /></td>
              <td className="px-3 py-2"><select value={row.academic_year_id} onChange={(event) => updateRow(index, { academic_year_id: event.target.value })} className="max-w-40 rounded border border-slate-300 px-2 py-1"><option value="">Select year</option>{academicYears.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</select></td>
              <td className="px-3 py-2"><select value={row.grade_level} onChange={(event) => updateRow(index, { grade_level: event.target.value })} className="rounded border border-slate-300 px-2 py-1"><option value="">Select grade</option>{['Grade 10', 'Grade 11', 'Grade 12'].map((grade) => <option key={grade}>{grade}</option>)}</select></td>
              <td className="px-3 py-2"><select value={row.class_id} onChange={(event) => updateRow(index, { class_id: event.target.value, stream_label: '' })} className="max-w-56 rounded border border-slate-300 px-2 py-1"><option value="">Pending placement</option>{classes.filter((option) => option.yearId === row.academic_year_id && option.grade === row.grade_level).map((option) => <option key={option.id} value={option.id}>{classLabel(option)}</option>)}</select></td>
              <td className="px-3 py-2"><div className="grid max-h-24 min-w-48 gap-1 overflow-y-auto">{subjects.filter((subject) => subject.yearId === row.academic_year_id && subject.grade === row.grade_level).map((subject) => <label key={subject.id} className="flex items-center gap-1"><input type="checkbox" checked={row.subject_ids.includes(subject.id)} onChange={(event) => updateSubjects(index, subject.id, event.target.checked)} />{subject.name}</label>)}</div>{!subjects.some((subject) => subject.yearId === row.academic_year_id && subject.grade === row.grade_level) && <span className="text-slate-500">None configured</span>}</td>
              <td className="px-3 py-2 text-rose-800">{row.validation_error || (databaseDuplicateRows.has(row.source_row) ? 'A matching student already exists in the school database.' : duplicateRows.has(index) ? 'Possible duplicate within this workbook.' : 'Ready')}</td>
              <td className="px-3 py-2"><button type="button" onClick={() => removeRow(index)} className="font-semibold text-rose-700 underline">Remove</button></td>
            </tr>)}</tbody>
          </table>
        </div>
      </form>}
      {state.error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{state.error}</p>}
      {state.summary && <section role="status" className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
        <p className="font-bold">Import results: {state.summary.total} rows · {state.summary.imported} imported · {state.summary.duplicates} skipped duplicates · {state.summary.failed} failed.</p>
        {!!state.results?.length && <ul className="max-h-60 space-y-1 overflow-y-auto">{state.results.map((result) => <li key={`${result.row}:${result.status}`} className={result.status === 'failed' ? 'text-rose-800' : ''}>Row {result.row}: {result.status}{result.admissionNumber ? ` · ${result.admissionNumber}` : ''}{result.initialStudentPassword ? ' · initial password matches admission number; change at first sign-in' : ''}{result.message ? ` · ${result.message}` : ''}</li>)}</ul>}
      </section>}
    </section>
  );
}
