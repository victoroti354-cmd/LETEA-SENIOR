import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';
import {
  activateAcademicYear,
  configureGradeSubjectOffering,
  closeAcademicYear,
  endGradeTeacherAllocation,
  saveAcademicSubject,
  saveAcademicTermDates,
  saveGradeTeacherAllocation,
  saveAcademicYearDates,
  setAcademicSubjectStatus,
} from '@/app/academics-admin/actions';
import CreateAcademicYearForm from '@/components/academics/CreateAcademicYearForm';
import RestoreGradeTeacherAllocationForm from '@/components/academics/RestoreGradeTeacherAllocationForm';

const grades = ['Grade 10', 'Grade 11', 'Grade 12'];

type ManagerProps = {
  gradeLevel?: string;
  academicYearId?: string;
  subjectId?: string;
  teacherProfileId?: string;
};

type AllocationStaffProfile = {
  id: string;
  full_name: string;
  role: string;
  is_active: boolean;
  account_status: string;
  employment_status: string | null;
};

export async function AcademicYearManager({ role = 'academics_admin' }: { role?: 'academics_admin' | 'system_super_admin' } = {}) {
  const { supabase } = await requireSchoolRole([role]);
  const [yearsResult, termsResult] = await Promise.all([
    supabase.from('academic_years').select('id,name,starts_on,ends_on,is_current').order('name', { ascending: false }),
    supabase.from('terms').select('id,academic_year_id,name,starts_on,ends_on').order('name'),
  ]);
  if (yearsResult.error) throw new Error(`Could not load academic years: ${yearsResult.error.message}`);
  if (termsResult.error) throw new Error(`Could not load academic terms: ${termsResult.error.message}`);
  const years = yearsResult.data ?? [];
  const termsByYear = new Map<string, typeof termsResult.data>();
  for (const term of termsResult.data ?? []) {
    const terms = termsByYear.get(term.academic_year_id) ?? [];
    terms.push(term);
    termsByYear.set(term.academic_year_id, terms);
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Academic calendar</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">Academic years and terms</h1>
        <p className="mt-2 text-sm text-slate-600">The active 2027 year and its three terms are ready for confirmed school dates. No dates have been assumed.</p>
      </header>
      <CreateAcademicYearForm />

      {!years.length ? <EmptyManager message="No academic years have been configured." /> : years.map((year) => (
        <section key={year.id} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Academic year</p>
              <h2 className="mt-1 text-xl font-bold text-slate-900">{year.name}{year.is_current ? ' · Active' : ''}</h2>
              <p className="mt-1 text-sm text-slate-600">{formatDate(year.starts_on)} – {formatDate(year.ends_on)}</p>
            </div>
            <div className="flex gap-2">{!year.is_current && <form action={activateAcademicYear}><input type="hidden" name="academic_year_id" value={year.id} /><button className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-navy">Activate year</button></form>}{year.is_current && <form action={closeAcademicYear}><input type="hidden" name="academic_year_id" value={year.id} /><button className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-bold text-rose-700">Close year</button></form>}</div>
          </div>
          <form action={saveAcademicYearDates} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <input type="hidden" name="academic_year_id" value={year.id} />
            <label className="grid gap-1 text-xs font-semibold text-slate-600">Start date<input name="starts_on" type="date" defaultValue={year.starts_on ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900" /></label>
            <label className="grid gap-1 text-xs font-semibold text-slate-600">End date<input name="ends_on" type="date" defaultValue={year.ends_on ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900" /></label>
            <button className="self-end rounded-lg bg-slate-800 px-4 py-2 text-sm font-bold text-white">Save dates</button>
          </form>
          <div className="grid gap-3 lg:grid-cols-3">
            {(termsByYear.get(year.id) ?? []).map((term) => (
              <form action={saveAcademicTermDates} key={term.id} className="grid gap-2 rounded-xl border border-slate-100 bg-slate-50 p-4">
                <input type="hidden" name="term_id" value={term.id} />
                <h3 className="font-bold text-slate-800">{term.name}</h3>
                <label className="grid gap-1 text-xs font-semibold text-slate-600">Start<input name="starts_on" type="date" defaultValue={term.starts_on ?? ''} className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm font-normal text-slate-900" /></label>
                <label className="grid gap-1 text-xs font-semibold text-slate-600">End<input name="ends_on" type="date" defaultValue={term.ends_on ?? ''} className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm font-normal text-slate-900" /></label>
                <button className="rounded-lg bg-navy px-3 py-2 text-xs font-bold text-white">Save term dates</button>
              </form>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export async function SubjectManagement({ role = 'academics_admin' }: { role?: 'academics_admin' | 'system_super_admin' } = {}) {
  const { supabase } = await requireSchoolRole([role]);
  const { data, error } = await supabase.from('subjects')
    .select('id,name,code,category,pathway_group,description,is_active')
    .order('pathway_group').order('name');
  if (error) throw new Error(`Could not load subjects: ${error.message}`);
  const subjects = data ?? [];

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Subject management</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">School subject catalogue</h1>
        <p className="mt-2 text-sm text-slate-600">Manage the shared subject catalogue and make subjects available to grades for an academic year.</p>
      </header>
      <form action={saveAcademicSubject} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-5">
        <h2 className="font-bold sm:col-span-2 xl:col-span-5">Add subject</h2>
        <label className="grid gap-1 text-sm font-semibold">Subject name<input name="name" required maxLength={100} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Subject code<input name="code" required maxLength={20} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold">Category<select name="category" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option>STEM</option><option>Social Sciences</option><option>Languages</option><option>Mathematics</option><option>Other</option></select></label>
        <label className="grid gap-1 text-sm font-semibold">Pathway / group<input name="pathway_group" required maxLength={100} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <button className="self-end rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white">Add subject</button>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2 xl:col-span-5">Description<textarea name="description" rows={2} maxLength={1000} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
      </form>
      {!subjects.length ? <EmptyManager message="No subjects are configured." /> : (
        <section className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {subjects.map((subject) => (
            <details key={subject.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{subject.name} <span className="font-mono text-xs text-slate-500">({subject.code})</span></span>
                <span className="flex items-center gap-2">
                  <span className="text-xs text-slate-600">{subject.category ?? 'Category not set'} · {subject.pathway_group ?? 'Pathway not set'}</span>
                  <span className={`rounded-full px-2 py-1 text-xs font-bold ${subject.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{subject.is_active ? 'Active' : 'Inactive'}</span>
                  <span className="text-xs font-bold text-navy underline">Edit</span>
                </span>
              </summary>
              <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 xl:grid-cols-[1fr_auto]">
                <form action={saveAcademicSubject} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <input type="hidden" name="subject_id" value={subject.id} />
                  <label className="grid gap-1 text-xs font-semibold text-slate-600">Name<input name="name" defaultValue={subject.name} required maxLength={100} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900" /></label>
                  <label className="grid gap-1 text-xs font-semibold text-slate-600">Code<input name="code" defaultValue={subject.code} required maxLength={20} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900" /></label>
                  <label className="grid gap-1 text-xs font-semibold text-slate-600">Category
                    <select name="category" defaultValue={subject.category ?? ''} required className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900">
                      {subject.category && !['Core', 'Elective'].includes(subject.category) && <option value={subject.category} disabled>{subject.category} (select Core or Elective)</option>}
                      <option value="Core">Core</option>
                      <option value="Elective">Elective</option>
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-slate-600">Pathway
                    <select name="pathway_group" defaultValue={subject.pathway_group ?? ''} required className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900">
                      {subject.pathway_group && !['STEM', 'SOCIAL SCIENCE', 'ARTS AND SPORTS'].includes(subject.pathway_group) && <option value={subject.pathway_group} disabled>{subject.pathway_group} (select a pathway)</option>}
                      <option value="STEM">STEM</option>
                      <option value="SOCIAL SCIENCE">SOCIAL SCIENCE</option>
                      <option value="ARTS AND SPORTS">ARTS AND SPORTS</option>
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-slate-600 sm:col-span-2 xl:col-span-4">Description<textarea name="description" defaultValue={subject.description ?? ''} rows={2} maxLength={1000} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900" /></label>
                  <button className="w-fit rounded-lg bg-slate-800 px-4 py-2 text-xs font-bold text-white">Save subject</button>
                </form>
                <form action={setAcademicSubjectStatus} className="flex items-start">
                  <input type="hidden" name="subject_id" value={subject.id} />
                  <input type="hidden" name="is_active" value={String(!subject.is_active)} />
                  <button className="text-xs font-bold text-navy underline">{subject.is_active ? 'Deactivate' : 'Activate'}</button>
                </form>
              </div>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}

export async function GradeSubjectOfferingManager({ gradeLevel, academicYearId, role = 'academics_admin' }: ManagerProps & { role?: 'academics_admin' | 'system_super_admin' }) {
  const { supabase } = await requireSchoolRole([role]);
  const [yearsResult, subjectsResult, offeringsResult] = await Promise.all([
    supabase.from('academic_years').select('id,name,is_current').order('name', { ascending: false }),
    supabase.from('subjects').select('id,name,code,is_active').order('name'),
    supabase.from('grade_subject_offerings').select('id,academic_year_id,grade_level,subject_id,is_active').order('grade_level'),
  ]);
  if (yearsResult.error) throw new Error(`Could not load academic years: ${yearsResult.error.message}`);
  if (subjectsResult.error) throw new Error(`Could not load active subjects: ${subjectsResult.error.message}`);
  if (offeringsResult.error) throw new Error(`Could not load grade subject offerings: ${offeringsResult.error.message}`);
  const years = yearsResult.data ?? [];
  const selectedYear = years.find((year) => year.id === academicYearId) ?? years.find((year) => year.is_current) ?? years[0];
  const grade = grades.includes(gradeLevel ?? '') ? gradeLevel! : 'Grade 10';
  const subjectNames = new Map((subjectsResult.data ?? []).map((subject) => [subject.id, `${subject.name} (${subject.code})`]));
  const filteredOfferings = (offeringsResult.data ?? []).filter((offering) =>
    offering.academic_year_id === selectedYear?.id && offering.grade_level === grade);

  return (
    <div className="space-y-6">
      <header><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Subject availability</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900">Make subjects available by grade</h1><p className="mt-2 text-sm text-slate-600">Active subjects are available to academic workflows immediately. No separate approval is required.</p></header>
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <label className="grid gap-1 text-xs font-semibold">Academic year<select name="year" defaultValue={selectedYear?.id ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">{years.map((year) => <option key={year.id} value={year.id}>{year.name}{year.is_current ? ' · Active' : ''}</option>)}</select></label>
        <label className="grid gap-1 text-xs font-semibold">Grade<select name="grade" defaultValue={grade} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">{grades.map((value) => <option key={value}>{value}</option>)}</select></label>
        <button className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-bold text-white">Show offerings</button>
      </form>
      {!selectedYear ? <EmptyManager message="Create an academic year before configuring subject offerings." /> : (
        <>
          <form action={configureGradeSubjectOffering} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-4">
            <input type="hidden" name="academic_year_id" value={selectedYear.id} />
            <input type="hidden" name="grade_level" value={grade} />
            <label className="grid gap-1 text-sm font-semibold">Subject<select name="subject_id" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select subject</option>{(subjectsResult.data ?? []).filter((subject) => subject.is_active).map((subject) => <option key={subject.id} value={subject.id}>{subject.name} · {subject.code}</option>)}</select></label>
            <label className="flex items-center gap-2 self-end rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold"><input name="is_active" type="checkbox" defaultChecked /> Offered in {grade}</label>
            <button className="self-end rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white">Make subject available</button>
          </form>
          <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 p-4"><h2 className="font-bold">{selectedYear.name} · {grade} offered subjects</h2></div>
            {!filteredOfferings.length ? <p className="p-5 text-sm text-slate-500">No subjects are offered in this grade for this academic year.</p> : (
              <table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr><th className="p-4">Subject</th><th className="p-4">Availability</th><th className="p-4">Update</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredOfferings.map((offering) => <tr key={offering.id}><td className="p-4 font-semibold">{subjectNames.get(offering.subject_id) ?? 'Subject'}</td><td className="p-4">{offering.is_active ? 'Available' : 'Unavailable'}</td><td className="p-4"><form action={configureGradeSubjectOffering} className="flex items-center gap-2"><input type="hidden" name="academic_year_id" value={offering.academic_year_id} /><input type="hidden" name="grade_level" value={offering.grade_level} /><input type="hidden" name="subject_id" value={offering.subject_id} /><input type="checkbox" name="is_active" defaultChecked={offering.is_active} aria-label={`Make ${subjectNames.get(offering.subject_id) ?? 'subject'} available in ${grade}`} /><button className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-bold">Save</button></form></td></tr>)}</tbody></table>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export async function GradeTeacherAllocationManager({
  gradeLevel,
  academicYearId,
  subjectId,
  teacherProfileId,
  role = 'academics_admin',
}: ManagerProps & { role?: 'academics_admin' | 'system_super_admin' }) {
  const { supabase } = await requireSchoolRole([role]);
  const [yearsResult, offeringsResult, allocationsResult, classesResult] = await Promise.all([
    supabase.from('academic_years').select('id,name,is_current').order('name', { ascending: false }),
    supabase.from('grade_subject_offerings').select('academic_year_id,grade_level,subject_id').eq('is_active', true),
    supabase.from('grade_teacher_allocations').select('id,academic_year_id,grade_level,subject_id,class_id,teacher_profile_id,status,starts_on,ends_on,created_at').order('created_at', { ascending: false }).limit(500),
    supabase.from('classes').select('id,name,stream,academic_year_id,grade_level').eq('is_active', true).order('name'),
  ]);
  if (yearsResult.error) throw new Error(`Could not load academic years: ${yearsResult.error.message}`);
  if (offeringsResult.error) throw new Error(`Could not load subject offerings: ${offeringsResult.error.message}`);
  if (allocationsResult.error) throw new Error(`Could not load teacher allocation history: ${allocationsResult.error.message}`);
  if (classesResult.error) throw new Error(`Could not load active grade streams: ${classesResult.error.message}`);
  const years = yearsResult.data ?? [];
  const selectedYear = years.find((year) => year.id === academicYearId) ?? years.find((year) => year.is_current) ?? years[0];
  const grade = grades.includes(gradeLevel ?? '') ? gradeLevel! : 'Grade 10';
  let staffProfiles: AllocationStaffProfile[];
  if (role === 'system_super_admin') {
    const accountsResult = await supabase.rpc('list_school_account_access');
    if (accountsResult.error) throw new Error(`Could not load eligible teaching accounts: ${accountsResult.error.message}`);
    const allocationProfileIds = new Set((allocationsResult.data ?? []).map((allocation) => allocation.teacher_profile_id));
    staffProfiles = (accountsResult.data ?? [])
      .filter((account) => ['teacher', 'principal_admin', 'deputy_principal'].includes(account.role)
        || allocationProfileIds.has(account.id))
      .map((account) => ({
        id: account.id,
        full_name: account.full_name,
        role: account.role,
        is_active: account.is_active,
        account_status: account.account_status,
        employment_status: null,
      }));
  } else {
    const staffResult = await supabase.rpc('list_teacher_allocation_staff');
    if (staffResult.error) throw new Error(`Could not load eligible teaching staff: ${staffResult.error.message}`);
    staffProfiles = staffResult.data ?? [];
  }
  const subjectsResult = await supabase.from('subjects').select('id,name,code,is_active').order('name');
  if (subjectsResult.error) throw new Error(`Could not load subjects: ${subjectsResult.error.message}`);
  const teacherById = new Map(staffProfiles.map((teacher) => [teacher.id, teacher.full_name]));
  const activeTeachers = staffProfiles.filter((teacher) =>
    teacher.is_active
    && teacher.account_status === 'active'
    && (teacher.employment_status === null || teacher.employment_status === 'active')
    && teacher.role === 'teacher');
  const subjectById = new Map((subjectsResult.data ?? []).map((subject) => [subject.id, `${subject.name} (${subject.code})`]));
  const offeringOptions = (offeringsResult.data ?? []).filter((offering) =>
    offering.academic_year_id === selectedYear?.id && offering.grade_level === grade);
  const classOptions = (classesResult.data ?? []).filter((classRow) =>
    classRow.academic_year_id === selectedYear?.id && classRow.grade_level === grade);
  const classNames = new Map(classOptions.map((classRow) => [
    classRow.id,
    `${classRow.name}${classRow.stream ? ` · ${classRow.stream}` : ''}`,
  ]));
  const allocations = (allocationsResult.data ?? []).filter((allocation) =>
    allocation.academic_year_id === selectedYear?.id && allocation.grade_level === grade);
  const filteredAllocations = allocations.filter((allocation) =>
    (!subjectId || allocation.subject_id === subjectId)
    && (!teacherProfileId || allocation.teacher_profile_id === teacherProfileId));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Teacher-subject allocation</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900">Allocate teachers by grade and stream</h1><p className="mt-2 text-sm text-slate-600">Choose a configured stream, active subject offering, and eligible staff account. Replacements preserve allocation history.</p></div>{role === 'system_super_admin' && <Link href="/system-admin/users" className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-navy hover:bg-white">Add teacher account</Link>}</header>
      {role === 'system_super_admin' && <p className="text-xs text-slate-600">Create a teacher account here first; its staff profile and login are linked automatically, then select that teacher below.</p>}
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <label className="grid gap-1 text-xs font-semibold">Academic year<select name="year" defaultValue={selectedYear?.id ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">{years.map((year) => <option key={year.id} value={year.id}>{year.name}{year.is_current ? ' · Active' : ''}</option>)}</select></label>
        <label className="grid gap-1 text-xs font-semibold">Grade<select name="grade" defaultValue={grade} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">{grades.map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="grid gap-1 text-xs font-semibold">Subject<select name="subject" defaultValue={subjectId ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="">All subjects</option>{(subjectsResult.data ?? []).map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
        <label className="grid gap-1 text-xs font-semibold">Teacher<select name="teacher" defaultValue={teacherProfileId ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="">All teachers</option>{staffProfiles.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.full_name}</option>)}</select></label>
        <button className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-bold text-white">Show allocations</button>
      </form>
      {!selectedYear ? <EmptyManager message="Create an academic year before allocating teachers." /> : (
        <>
          <form action={saveGradeTeacherAllocation} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-4">
            <input type="hidden" name="academic_year_id" value={selectedYear.id} />
            <input type="hidden" name="grade_level" value={grade} />
            <label className="grid gap-1 text-sm font-semibold">Stream / class<select name="class_id" required defaultValue="" className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select stream</option>{classOptions.map((classRow) => <option key={classRow.id} value={classRow.id}>{classNames.get(classRow.id)}</option>)}</select></label>
            <label className="grid gap-1 text-sm font-semibold">Offered subject<select name="subject_id" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select subject</option>{offeringOptions.map((offering) => <option key={offering.subject_id} value={offering.subject_id}>{subjectById.get(offering.subject_id) ?? 'Subject'}</option>)}</select></label>
            <label className="grid gap-1 text-sm font-semibold">Teacher<select name="teacher_profile_id" required className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select eligible staff</option>{activeTeachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.full_name}</option>)}</select></label>
            <button disabled={!classOptions.length || !offeringOptions.length || !activeTeachers.length} className="self-end rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Save allocation</button>
            {!classOptions.length && <p role="status" className="text-xs text-amber-900 sm:col-span-2 xl:col-span-4">Create an active class/stream for this grade and academic year before allocating a teacher.</p>}
          </form>
          <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 p-4"><h2 className="font-bold">{selectedYear.name} · {grade} allocation history</h2>{allocations.some((allocation) => allocation.status === 'ended') && <p className="mt-1 text-xs text-slate-600">Teacher portals show active allocations only. Restoring an ended row creates a new active record and keeps this history.</p>}</div>
            {!filteredAllocations.length ? <p className="p-5 text-sm text-slate-500">No teacher allocations match these filters.</p> : (
              <table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr><th className="p-4">Stream / class</th><th className="p-4">Subject</th><th className="p-4">Teacher</th><th className="p-4">Status</th><th className="p-4">Dates</th><th className="p-4">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredAllocations.map((allocation) => <tr key={allocation.id}><td className="p-4">{allocation.class_id ? classNames.get(allocation.class_id) ?? 'Former / inactive stream' : 'Grade-wide legacy allocation'}</td><td className="p-4 font-semibold">{subjectById.get(allocation.subject_id) ?? 'Subject'}</td><td className="p-4">{teacherById.get(allocation.teacher_profile_id) ?? 'Former / inactive teacher'}</td><td className="p-4 capitalize">{allocation.status}</td><td className="p-4">{allocation.starts_on}{allocation.ends_on ? ` – ${allocation.ends_on}` : ' – Present'}</td><td className="p-4">{allocation.status === 'active' ? <form action={endGradeTeacherAllocation}><input type="hidden" name="allocation_id" value={allocation.id} /><button className="rounded-md border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-700">End allocation</button></form> : allocation.status === 'ended' ? <RestoreGradeTeacherAllocationForm allocationId={allocation.id} /> : null}</td></tr>)}</tbody></table>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function formatDate(value: string | null) {
  return value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-KE') : 'Dates not configured';
}

function EmptyManager({ message }: { message: string }) {
  return <section className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">{message}</section>;
}
