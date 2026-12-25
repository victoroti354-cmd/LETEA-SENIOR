'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { registerManualStudent, type ManualStudentRegistrationState } from '@/app/admissions-admin/actions';
import { capitalizeNameWords } from '@/lib/student-name-format';

type ClassOption = { id: string; name: string; grade: string; year: string; yearId: string; stream: string | null };
type AcademicYearOption = { id: string; name: string; isCurrent: boolean };
type SubjectOption = { id: string; name: string; grade: string; yearId: string };

export default function ManualStudentRegistrationForm({
  classes,
  academicYears,
  subjects,
  cancelHref = '/admissions-admin',
}: {
  classes: ClassOption[];
  academicYears: AcademicYearOption[];
  subjects: SubjectOption[];
  cancelHref?: string;
}) {
  const initialState: ManualStudentRegistrationState = {};
  const [state, formAction, pending] = useActionState(registerManualStudent, initialState);
  const registrationId = useRef<string | null>(null);
  const completedRegistrationId = useRef<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const [selectedYearId, setSelectedYearId] = useState(
    academicYears.find((year) => year.isCurrent)?.id ?? '',
  );
  const [selectedGrade, setSelectedGrade] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');

  useEffect(() => {
    if (!state.ok) return;
    if (registrationId.current) completedRegistrationId.current = registrationId.current;
    if (state.resetForm) {
      form.current?.reset();
      registrationId.current = null;
      completedRegistrationId.current = null;
    }
  }, [state.ok, state.resetForm, state.admissionNumber]);

  const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-navy focus:ring-2 focus:ring-navy/10';
  const label = 'grid gap-1.5 text-sm font-semibold text-slate-700';
  const grades = ['Grade 10', 'Grade 11', 'Grade 12'];
  const availableClasses = classes.filter((classOption) =>
    (!selectedYearId || classOption.yearId === selectedYearId)
    && (!selectedGrade || classOption.grade === selectedGrade));
  const availableSubjects = subjects.filter((subject) =>
    subject.yearId === selectedYearId && subject.grade === selectedGrade);

  return (
    <form ref={form} action={formAction} onReset={() => setSelectedClassId('')} onChange={() => {
      if (completedRegistrationId.current) {
        registrationId.current = null;
        completedRegistrationId.current = null;
      }
    }} onSubmit={(event) => {
      if (registrationId.current && completedRegistrationId.current === registrationId.current) {
        event.preventDefault();
        return;
      }
      if (!registrationId.current) registrationId.current = crypto.randomUUID();
      const input = event.currentTarget.elements.namedItem('registration_id');
      if (input instanceof HTMLInputElement) input.value = registrationId.current;
    }} className="space-y-5">
      <input type="hidden" name="registration_id" defaultValue="" />
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-bold text-slate-900">Student personal information</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className={label}>First name<input name="first_name" required maxLength={100} onBlur={(event) => { event.currentTarget.value = capitalizeNameWords(event.currentTarget.value); }} className={`${field} capitalize`} /></label>
          <label className={label}>Middle name (optional)<input name="middle_name" maxLength={100} onBlur={(event) => { event.currentTarget.value = capitalizeNameWords(event.currentTarget.value); }} className={`${field} capitalize`} /></label>
          <label className={label}>Surname<input name="last_name" required maxLength={100} onBlur={(event) => { event.currentTarget.value = capitalizeNameWords(event.currentTarget.value); }} className={`${field} capitalize`} /></label>
          <label className={label}>Admission number (optional)<input name="admission_number" maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9/_-]{1,39}" className={field} /><span className="text-xs font-normal text-slate-500">Leave blank to use the secure database generator.</span></label>
          <label className={label}>Gender<select name="gender" required defaultValue="" className={field}><option value="" disabled>Select gender</option><option value="female">Female</option><option value="male">Male</option><option value="prefer_not_to_say">Prefer not to say</option></select></label>
          <label className={label}>Date of birth<input name="date_of_birth" type="date" required max={new Date().toISOString().slice(0, 10)} className={field} /></label>
          <label className={label}>Nationality<input name="nationality" required maxLength={80} defaultValue="Kenyan" className={field} /></label>
          <label className={label}>Birth certificate number (optional)<input name="birth_certificate_number" maxLength={50} className={field} /></label>
          <label className={label}>Previous school (optional)<input name="previous_school" maxLength={150} className={field} /></label>
          <label className={label}>Boarding status<select name="boarding_status" required defaultValue="day_scholar" className={field}><option value="day_scholar">Day scholar</option><option value="boarder">Boarder</option></select></label>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-bold text-slate-900">Academic placement</h2>
        <p className="mt-1 text-sm text-slate-600">Choose an academic year and grade. Stream placement is optional and can be completed later.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className={label}>Academic year<select name="academic_year_id" required value={selectedYearId} onChange={(event) => {
            setSelectedYearId(event.target.value);
            setSelectedClassId('');
          }} className={field}><option value="">Select academic year</option>{academicYears.map((year) => <option key={year.id} value={year.id}>{year.name}{year.isCurrent ? ' · Current' : ''}</option>)}</select></label>
          <label className={label}>Grade<select name="grade_level" required value={selectedGrade} onChange={(event) => {
            setSelectedGrade(event.target.value);
            setSelectedClassId('');
          }} className={field}><option value="">Select grade</option>{grades.map((grade) => <option key={grade} value={grade}>{grade}</option>)}</select></label>
          <label className={label}>Class<select name="class_id" value={selectedClassId} onChange={(event) => setSelectedClassId(event.target.value)} className={field}><option value="">No class yet — allocate later</option>{availableClasses.map((classOption) => <option key={classOption.id} value={classOption.id}>{classOption.name}{classOption.stream ? ` · ${classOption.stream}` : ''}</option>)}</select></label>
        </div>
        {selectedClassId && <p className="mt-3 text-xs text-slate-500">Placement: {availableClasses.find((classOption) => classOption.id === selectedClassId)?.year} · {selectedGrade} · {availableClasses.find((classOption) => classOption.id === selectedClassId)?.name}</p>}
        {!availableClasses.length && <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No active class is configured for this grade and year. Registration can continue with placement pending.</p>}
        <fieldset className="mt-5 border-t border-slate-100 pt-4">
          <legend className="font-bold text-slate-900">Subject selections (optional)</legend>
          {!selectedGrade || !selectedYearId
            ? <p className="mt-2 text-sm text-slate-500">Choose an academic year and grade to see offered subjects.</p>
            : !availableSubjects.length
              ? <p className="mt-2 text-sm text-slate-500">No subjects are configured for this grade and year yet. You can register the student and select subjects later.</p>
              : <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{availableSubjects.map((subject) => <label key={subject.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm"><input type="checkbox" name="subject_ids" value={subject.id} className="h-4 w-4 accent-amber-700" />{subject.name}</label>)}</div>}
        </fieldset>
      </section>

      {state.ok && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
        <p className="font-bold">Student registered. Admission number: {state.admissionNumber}</p>
        {state.placementPending && <p className="mt-1">Academic placement is pending. The student is listed in Student Management and can be assigned a class later.</p>}
        {state.studentCredentialsAvailable && <p className="mt-1">Student username and one-time initial password are both the admission number: <span className="font-bold">{state.admissionNumber}</span>. The student must choose a private password at first sign-in.</p>}
        {state.warning && <p className="mt-2 text-amber-900">{state.warning}</p>}
      </div>}
      {state.error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{state.error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-lg bg-navy px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{pending ? 'Saving student…' : 'Save Student'}</button>
        <button type="submit" name="register_another" value="true" disabled={pending} className="rounded-lg border border-navy px-5 py-2.5 text-sm font-bold text-navy disabled:opacity-50">Save and Register Another</button>
        <Link href={cancelHref} className="px-3 py-2 text-sm font-semibold text-slate-600 underline">Cancel</Link>
      </div>
    </form>
  );
}
