import Link from 'next/link';
import ManualStudentRegistrationForm from '@/components/admissions/ManualStudentRegistrationForm';
import StudentExcelImportForm from '@/components/admissions/StudentExcelImportForm';
import StudentPlacementForm from '@/components/admissions/StudentPlacementForm';
import StudentPathwayForm from '@/components/academics/StudentPathwayForm';
import StudentManagementActions from '@/components/academics/StudentManagementActions';
import StudentStatusForm from '@/components/academics/StudentStatusForm';
import AccountPasswordResetButton from '@/components/auth/AccountPasswordResetButton';
import StudentAccountProvisioningButton from '@/components/admissions/StudentAccountProvisioningButton';
import { requireSchoolRole } from '@/lib/supabase/auth';

type AcademicRole = 'admissions_admin' | 'academics_admin' | 'system_super_admin';
type Query = {
  student?: string | string[];
  new?: string | string[];
  q?: string | string[];
  grade?: string | string[];
  year?: string | string[];
  placement?: string | string[];
};

function queryValue(query: Query, key: keyof Query) {
  const value = query[key];
  return typeof value === 'string' ? value : '';
}

export default async function AcademicStudentManagement({
  role,
  searchParams,
}: {
  role: AcademicRole;
  searchParams: Query;
}) {
  const { supabase } = await requireSchoolRole([role]);
  const baseHref = '/system-admin/students';
  const [studentsResult, classesResult, yearsResult, pathwaysResult, subjectsResult, offeringsResult, manualRegistrationsResult] = await Promise.all([
    supabase.from('students').select('id,profile_id,admission_number,knec_assessment_number,first_name,middle_name,last_name,gender,class_id,status,boarding_status,created_at').order('created_at', { ascending: false }).limit(2000),
    supabase.from('classes').select('id,name,stream,grade_level,academic_year_id,is_active').order('name'),
    supabase.from('academic_years').select('id,name,is_current').order('starts_on', { ascending: false }),
    supabase.from('academic_pathways').select('id,name,is_active').eq('is_active', true).order('name'),
    supabase.from('subjects').select('id,name,is_active').eq('is_active', true).order('name'),
    supabase.from('grade_subject_offerings').select('subject_id,academic_year_id,grade_level').eq('is_active', true),
    supabase.from('admission_applications').select('id,student_id,assigned_class_id,application_details,status,account_provisioning_status,created_at')
      .eq('application_details->>manual_registration', 'true').not('student_id', 'is', null)
      .order('created_at', { ascending: false }).limit(2000),
  ]);
  if (studentsResult.error) throw new Error(`Could not load student records: ${studentsResult.error.message}`);
  if (classesResult.error) throw new Error(`Could not load classes: ${classesResult.error.message}`);
  if (yearsResult.error) throw new Error(`Could not load academic years: ${yearsResult.error.message}`);
  if (pathwaysResult.error) throw new Error(`Could not load academic pathways: ${pathwaysResult.error.message}`);
  if (subjectsResult.error) throw new Error(`Could not load subjects: ${subjectsResult.error.message}`);
  if (offeringsResult.error) throw new Error(`Could not load grade subject offerings: ${offeringsResult.error.message}`);
  if (manualRegistrationsResult.error) throw new Error(`Could not load pending student placements: ${manualRegistrationsResult.error.message}`);

  const classes = new Map((classesResult.data ?? []).map((classRow) => [classRow.id, classRow]));
  const years = new Map((yearsResult.data ?? []).map((year) => [year.id, year.name]));
  const pendingPlacementByStudent = new Map<string, { gradeLevel: string | null; academicYearId: string | null }>();
  const failedProvisioningByStudent = new Map<string, { applicationId: string; classId: string | null }>();
  for (const application of manualRegistrationsResult.data ?? []) {
    if (!application.student_id) continue;
    if (application.status === 'admitted' && application.application_details?.guardian_not_required === true
      && !pendingPlacementByStudent.has(application.student_id)) {
      const requestedGrade = application.application_details.requested_grade_level;
      const requestedYear = application.application_details.requested_academic_year_id;
      pendingPlacementByStudent.set(application.student_id, {
        gradeLevel: typeof requestedGrade === 'string' ? requestedGrade : null,
        academicYearId: typeof requestedYear === 'string' ? requestedYear : null,
      });
    }
    if (application.status === 'approved' && application.account_provisioning_status === 'failed'
      && !failedProvisioningByStudent.has(application.student_id)) {
      failedProvisioningByStudent.set(application.student_id, {
        applicationId: application.id,
        classId: application.assigned_class_id,
      });
    }
  }
  const selectedStudentId = queryValue(searchParams, 'student');
  const isNewStudent = queryValue(searchParams, 'new') === '1';
  const selectedStudent = (studentsResult.data ?? []).find((student) => student.id === selectedStudentId);
  const activeClasses = (classesResult.data ?? [])
    .filter((classRow) => classRow.is_active && ['Grade 10', 'Grade 11', 'Grade 12'].includes(classRow.grade_level ?? ''))
    .map((classRow) => ({
      id: classRow.id,
      name: classRow.name,
      grade: classRow.grade_level ?? '',
      year: years.get(classRow.academic_year_id) ?? '',
      yearId: classRow.academic_year_id,
      stream: classRow.stream,
    }));
  const academicYears = (yearsResult.data ?? []).map((year) => ({
    id: year.id,
    name: year.name,
    isCurrent: year.is_current,
  }));
  const subjectsById = new Map((subjectsResult.data ?? []).map((subject) => [subject.id, subject]));
  const registrationSubjects = (offeringsResult.data ?? []).flatMap((offering) => {
    const subject = subjectsById.get(offering.subject_id);
    return subject
      ? [{ id: subject.id, name: subject.name, grade: offering.grade_level, yearId: offering.academic_year_id }]
      : [];
  });
  const gradeOptions = ['Grade 10', 'Grade 11', 'Grade 12'];

  if (isNewStudent) {
    return (
      <div className="mx-auto max-w-6xl space-y-5">
        <header><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Shared student management</p><h1 className="mt-2 text-3xl font-extrabold text-navy">Register a student</h1><p className="mt-2 text-sm text-slate-600">Uses the existing admissions and secure account-provisioning workflow; admission numbers are generated by the database unless an authorized administrator supplies an unused number.</p></header>
        <ManualStudentRegistrationForm classes={activeClasses} academicYears={academicYears} subjects={registrationSubjects} cancelHref={baseHref} />
        <StudentExcelImportForm classes={activeClasses} academicYears={academicYears} subjects={registrationSubjects} />
      </div>
    );
  }

  const search = queryValue(searchParams, 'q').trim().toLowerCase();
  const gradeFilter = queryValue(searchParams, 'grade');
  const yearFilter = queryValue(searchParams, 'year');
  const placementFilter = queryValue(searchParams, 'placement');
  const filteredStudents = (studentsResult.data ?? []).filter((student) => {
    const classRow = classes.get(student.class_id ?? '');
    const pendingPlacement = pendingPlacementByStudent.get(student.id);
    const grade = classRow?.grade_level ?? pendingPlacement?.gradeLevel;
    const academicYearId = classRow?.academic_year_id ?? pendingPlacement?.academicYearId;
    const fullName = `${student.first_name} ${student.middle_name ?? ''} ${student.last_name} ${student.admission_number}`.toLowerCase();
    return (!search || fullName.includes(search))
      && (!gradeFilter || grade === gradeFilter)
      && (!yearFilter || academicYearId === yearFilter)
      && (!placementFilter || (placementFilter === 'unallocated' ? !classRow : !!classRow));
  });

  let studentProfileSection = null;
  if (selectedStudent) {
    const classRow = classes.get(selectedStudent.class_id ?? '');
    if (!classRow) {
      const pendingPlacement = pendingPlacementByStudent.get(selectedStudent.id);
      studentProfileSection = (
        <section className="space-y-4 rounded-2xl border border-amber-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Pending academic placement</p>
              <h2 className="mt-1 text-xl font-extrabold text-navy">{selectedStudent.first_name} {selectedStudent.middle_name ?? ''} {selectedStudent.last_name} · {selectedStudent.admission_number}</h2>
              <p className="mt-1 text-sm text-slate-600">This shared student record is registered for {pendingPlacement?.gradeLevel ?? 'a grade pending confirmation'} · {years.get(pendingPlacement?.academicYearId ?? '') ?? 'academic year pending confirmation'}. Stream placement is pending; pathway and subject selections can be updated after placement.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(role === 'admissions_admin' || role === 'system_super_admin') && selectedStudent.profile_id
                && <AccountPasswordResetButton profileId={selectedStudent.profile_id} accountRole="student" accountName={`${selectedStudent.first_name} ${selectedStudent.last_name}`} />}
              <Link href={baseHref} className="text-sm font-semibold text-navy underline">Close profile</Link>
            </div>
          </div>
          <StudentPlacementForm
            studentId={selectedStudent.id}
            classId=""
            boardingStatus={selectedStudent.boarding_status}
            classes={activeClasses}
          />
          <StudentStatusForm
            studentId={selectedStudent.id}
            studentName={`${selectedStudent.first_name} ${selectedStudent.last_name}`}
            currentStatus={selectedStudent.status}
          />
        </section>
      );
    } else {
      const [historyResult, selectionsResult] = await Promise.all([
        supabase.from('student_enrollment_history')
          .select('id,academic_year_id,class_id,pathway_id,track_id,status,created_at,change_reason')
          .eq('student_id', selectedStudent.id).order('created_at', { ascending: false }),
        supabase.from('student_subject_selections')
          .select('id,subject_id,academic_year_id,pathway_id,status,effective_from,effective_to,change_reason')
          .eq('student_id', selectedStudent.id).order('created_at', { ascending: false }),
      ]);
      if (historyResult.error) throw new Error(`Could not load pathway history: ${historyResult.error.message}`);
      if (selectionsResult.error) throw new Error(`Could not load subject history: ${selectionsResult.error.message}`);

      const currentEnrollment = (historyResult.data ?? []).find((row) =>
        row.status === 'current' && row.academic_year_id === classRow.academic_year_id);
      const [tracksResult, subjectsResult, offeringsResult, assignmentsResult] = await Promise.all([
        supabase.from('academic_tracks').select('id,name,pathway_id,grade_level,is_active')
          .eq('is_active', true).eq('grade_level', classRow.grade_level ?? ''),
        supabase.from('subjects').select('id,name,code,is_active').order('name'),
        supabase.from('grade_subject_offerings')
          .select('subject_id,is_active')
          .eq('academic_year_id', classRow.academic_year_id)
          .eq('grade_level', classRow.grade_level ?? '')
          .eq('is_active', true),
        supabase.from('curriculum_subject_assignments')
          .select('subject_id,pathway_id,track_id')
          .eq('grade_level', classRow.grade_level ?? ''),
      ]);
      if (tracksResult.error) throw new Error(`Could not load grade pathways and tracks: ${tracksResult.error.message}`);
      if (subjectsResult.error) throw new Error(`Could not load subjects: ${subjectsResult.error.message}`);
      if (offeringsResult.error) throw new Error(`Could not load approved subject offerings: ${offeringsResult.error.message}`);
      if (assignmentsResult.error) throw new Error(`Could not load pathway subject mappings: ${assignmentsResult.error.message}`);

      const currentSelections = (selectionsResult.data ?? []).filter((selection) =>
        selection.status === 'current' && selection.academic_year_id === classRow.academic_year_id);
      const subjectNames = new Map((subjectsResult.data ?? []).map((subject) => [subject.id, `${subject.name} (${subject.code})`]));
      const pathwayNames = new Map((pathwaysResult.data ?? []).map((pathway) => [pathway.id, pathway.name]));
      studentProfileSection = (
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Student profile · academic details</p>
              <h2 className="mt-1 text-xl font-extrabold text-navy">{selectedStudent.first_name} {selectedStudent.middle_name ?? ''} {selectedStudent.last_name} · {selectedStudent.admission_number}</h2>
              <p className="mt-1 text-sm text-slate-600">{classRow.grade_level} · {classRow.name}{classRow.stream ? ` · ${classRow.stream}` : ''} · {years.get(classRow.academic_year_id) ?? 'Academic year unavailable'}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(role === 'admissions_admin' || role === 'system_super_admin') && selectedStudent.profile_id
                && <AccountPasswordResetButton profileId={selectedStudent.profile_id} accountRole="student" accountName={`${selectedStudent.first_name} ${selectedStudent.last_name}`} />}
              <Link href={baseHref} className="text-sm font-semibold text-navy underline">Close profile</Link>
            </div>
          </div>
          <p className="text-sm text-slate-700">Current pathway: <strong>{currentEnrollment?.pathway_id ? pathwayNames.get(currentEnrollment.pathway_id) ?? 'Pathway unavailable' : 'Not configured'}</strong></p>
          <section className="space-y-2 rounded-xl border border-slate-200 p-4">
            <h3 className="font-bold">Class and grade placement</h3>
            <p className="text-sm text-slate-600">A confirmed move updates the current allocation and retains the previous placement in enrollment history.</p>
            <StudentPlacementForm
              studentId={selectedStudent.id}
              classId={classRow.id}
              boardingStatus={selectedStudent.boarding_status}
              classes={activeClasses}
            />
          </section>
          <StudentStatusForm
            studentId={selectedStudent.id}
            studentName={`${selectedStudent.first_name} ${selectedStudent.last_name}`}
            currentStatus={selectedStudent.status}
          />
          <StudentPathwayForm
            studentId={selectedStudent.id}
            gradeLevel={classRow.grade_level ?? ''}
            academicYearName={years.get(classRow.academic_year_id) ?? 'Academic year unavailable'}
            pathwayId={currentEnrollment?.pathway_id ?? ''}
            trackId={currentEnrollment?.track_id ?? ''}
            currentSubjectIds={currentSelections.map((selection) => selection.subject_id)}
            pathways={pathwaysResult.data ?? []}
            tracks={tracksResult.data ?? []}
            subjects={subjectsResult.data ?? []}
            offerings={offeringsResult.data ?? []}
            assignments={assignmentsResult.data ?? []}
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 p-4">
              <h3 className="font-bold">Selected subjects · {years.get(classRow.academic_year_id) ?? 'Current year'}</h3>
              {!currentSelections.length
                ? <p className="mt-2 text-sm text-slate-500">No current subjects are recorded.</p>
                : <ul className="mt-2 space-y-1 text-sm">{currentSelections.map((selection) => <li key={selection.id}>{subjectNames.get(selection.subject_id) ?? 'Subject unavailable'}</li>)}</ul>}
            </section>
            <section className="rounded-xl border border-slate-200 p-4">
              <h3 className="font-bold">Pathway history</h3>
              {!historyResult.data?.length
                ? <p className="mt-2 text-sm text-slate-500">No pathway or enrollment history is recorded.</p>
                : <ul className="mt-2 space-y-2 text-sm">{historyResult.data.map((entry) => <li key={entry.id} className="border-t border-slate-100 pt-2">{years.get(entry.academic_year_id) ?? 'Academic year'} · {pathwayNames.get(entry.pathway_id ?? '') ?? 'Pathway not set'} · {entry.status}{entry.change_reason ? <span className="block text-xs text-slate-500">Reason: {entry.change_reason}</span> : null}</li>)}</ul>}
            </section>
          </div>
          <section className="overflow-x-auto rounded-xl border border-slate-200 p-4">
            <h3 className="font-bold">Subject selection history</h3>
            {!selectionsResult.data?.length
              ? <p className="mt-2 text-sm text-slate-500">No subject selections are recorded.</p>
              : <table className="mt-3 w-full min-w-[600px] text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Subject</th><th className="py-2">Year</th><th className="py-2">Pathway</th><th className="py-2">Status</th><th className="py-2">Reason</th></tr></thead><tbody className="divide-y divide-slate-100">{selectionsResult.data.map((selection) => <tr key={selection.id}><td className="py-2">{subjectNames.get(selection.subject_id) ?? 'Subject unavailable'}</td><td className="py-2">{years.get(selection.academic_year_id) ?? 'Academic year unavailable'}</td><td className="py-2">{pathwayNames.get(selection.pathway_id ?? '') ?? '—'}</td><td className="py-2 capitalize">{selection.status}</td><td className="py-2">{selection.change_reason ?? '—'}</td></tr>)}</tbody></table>}
          </section>
        </section>
      );
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Shared Supabase student records</p><h1 className="mt-2 text-3xl font-extrabold text-navy">Student management</h1><p className="mt-2 text-sm text-slate-600">Manage class placement and pathway-based subjects using the school&apos;s existing student and admissions records.</p></div>
        <Link href={`${baseHref}?new=1`} className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white">Register student</Link>
      </header>
      {studentProfileSection}
      <form method="get" className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <input name="q" defaultValue={search} placeholder="Search name or admission number" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <select name="grade" defaultValue={gradeFilter} className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="">All grades</option>{gradeOptions.map((grade) => <option key={grade}>{grade}</option>)}</select>
        <select name="year" defaultValue={yearFilter} className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="">All academic years</option>{(yearsResult.data ?? []).map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</select>
        <select name="placement" defaultValue={placementFilter} className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="">All placement statuses</option><option value="unallocated">Awaiting placement</option><option value="allocated">Class assigned</option></select>
        <button className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-navy">Filter students</button>
      </form>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[1250px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr>{['Admission number','Student','Grade / class','Academic year','Status','Recovery','Profile','Actions'].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{filteredStudents.map((student) => {
            const classRow = classes.get(student.class_id ?? '');
            const studentName = `${student.first_name} ${student.middle_name ?? ''} ${student.last_name}`.replace(/\s+/g, ' ').trim();
            const failedProvisioning = failedProvisioningByStudent.get(student.id);
            const canRetryProvisioning = !!failedProvisioning
              && failedProvisioning.classId === student.class_id;
            return <tr key={student.id}>
              <td className="px-4 py-3 font-mono">{student.admission_number}</td>
              <td className="px-4 py-3">{studentName}</td>
              <td className="px-4 py-3">{classRow ? `${classRow.grade_level ?? 'Grade not set'} · ${classRow.name}` : 'No class assigned'}</td>
              <td className="px-4 py-3">{classRow ? years.get(classRow.academic_year_id) ?? '—' : '—'}</td>
              <td className="px-4 py-3 capitalize">{student.status}{!classRow ? ' · awaiting placement' : ''}</td>
              <td className="px-4 py-3">{failedProvisioning ? <span className="font-semibold text-rose-700">Provisioning failed</span> : <span className="text-slate-500">—</span>}</td>
              <td className="space-y-2 px-4 py-3"><Link href={`${baseHref}?student=${student.id}`} className="block font-bold text-navy underline">Academic details</Link>{canRetryProvisioning && <StudentAccountProvisioningButton applicationId={failedProvisioning.applicationId} classId={failedProvisioning.classId} studentName={studentName} />}{failedProvisioning && !canRetryProvisioning && <span className="text-xs text-amber-800">Account recovery needs placement review.</span>}</td>
              <td className="px-4 py-3">{role === 'admissions_admin' ? '—' : <StudentManagementActions studentId={student.id} studentName={studentName} admissionNumber={student.admission_number} assessmentNumber={student.knec_assessment_number} status={student.status} allowPermanentDelete={role === 'system_super_admin'} />}</td>
            </tr>;
          })}{!filteredStudents.length && <tr><td colSpan={8} className="p-5 text-center text-slate-500">No student records match these filters.</td></tr>}</tbody>
        </table>
      </div>
    </div>
  );
}
