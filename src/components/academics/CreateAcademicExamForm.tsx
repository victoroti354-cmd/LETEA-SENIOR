'use client';

import { useActionState, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  createGradeAcademicExam,
  type CreateGradeAcademicExamState,
} from '@/app/academics-admin/actions';

type YearOption = { id: string; name: string; is_current: boolean };
type TermOption = { id: string; name: string; academic_year_id: string };

const examinationTypes = [
  ['opener', 'Opener assessment'],
  ['mid_term', 'Mid-term examination'],
  ['end_term', 'End-term examination'],
  ['continuous', 'Continuous School-Based Assessment (SBA)'],
  ['mock', 'Mock examination'],
  ['other', 'Other school-configured examination'],
];
const gradeOptions = ['Grade 10', 'Grade 11', 'Grade 12'];

export default function CreateAcademicExamForm({
  years,
  terms,
  initialGrade,
}: {
  years: YearOption[];
  terms: TermOption[];
  initialGrade: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<CreateGradeAcademicExamState, FormData>(
    createGradeAcademicExam,
    {},
  );
  const [yearId, setYearId] = useState(years.find((year) => year.is_current)?.id ?? '');
  const [grade, setGrade] = useState(gradeOptions.includes(initialGrade) ? initialGrade : 'Grade 10');
  const [termId, setTermId] = useState(
    terms.find((term) => term.academic_year_id === (years.find((year) => year.is_current)?.id ?? ''))?.id ?? '',
  );
  const availableTerms = terms.filter((term) => term.academic_year_id === yearId);
  const field = 'rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal';

  useEffect(() => {
    if (state.destination) router.push(state.destination);
  }, [router, state.destination]);

  return (
    <form action={formAction} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-4">
      <label className="grid gap-1 text-sm font-semibold text-slate-700">
        Examination type
        <select name="examination_kind" required defaultValue="" className={field}>
          <option value="" disabled>Select examination type</option>
          {examinationTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold text-slate-700">
        Grade
        <select name="grade_level" required value={grade} onChange={(event) => setGrade(event.target.value)} className={field}>
          {gradeOptions.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold text-slate-700">
        Academic year
        <select name="academic_year_id" required value={yearId} onChange={(event) => {
          const nextYearId = event.target.value;
          setYearId(nextYearId);
          setTermId(terms.find((term) => term.academic_year_id === nextYearId)?.id ?? '');
        }} className={field}>
          <option value="">Select academic year</option>
          {years.map((year) => <option key={year.id} value={year.id}>{year.name}{year.is_current ? ' · Active' : ''}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold text-slate-700">
        Term
        <select name="term_id" required value={termId} onChange={(event) => setTermId(event.target.value)} className={field}>
          <option value="">Select term</option>
          {availableTerms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
        </select>
      </label>
      <div className="sm:col-span-2 xl:col-span-4">
        <button type="submit" disabled={pending || !years.length || !availableTerms.length} className="rounded-lg bg-navy px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
          {pending ? 'Creating examination…' : 'Create grade examination'}
        </button>
        <p className="mt-2 text-xs text-slate-500">The examination includes all configured active streams for this grade. Active grade subjects are added automatically; each class and subject gets its own marksheet.</p>
        {!availableTerms.length && <p role="status" className="mt-2 text-xs text-amber-900">No terms are configured for this academic year.</p>}
      </div>
      {state.error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 sm:col-span-2 xl:col-span-4">{state.error}</p>}
      {state.success && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 sm:col-span-2 xl:col-span-4">{state.success}</p>}
    </form>
  );
}
