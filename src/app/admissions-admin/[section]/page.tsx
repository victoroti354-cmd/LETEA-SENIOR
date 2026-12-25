import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import LivePortalShell from '@/components/live/LivePortalShell';
import LiveRecordsView, { type LiveTableName } from '@/components/live/LiveRecordsView';
import StudentAccountProvisioningButton from '@/components/admissions/StudentAccountProvisioningButton';
import StudentPlacementForm from '@/components/admissions/StudentPlacementForm';
import { requireSchoolRole } from '@/lib/supabase/auth';

export default async function AdmissionsModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { section } = await params;
  const query = await searchParams ?? {};
  const value = (key: string) => typeof query[key] === 'string' ? query[key] as string : '';
  if (section === 'applications' || section === 'documents') notFound();
  if (section === 'register') redirect('/system-admin/students?new=1');
  if (section === 'student-register') {
    const { supabase } = await requireSchoolRole(['admissions_admin']);
    const [studentsResult, classesResult, yearsResult, failedRegistrationsResult] = await Promise.all([
      supabase.from('students').select('id,profile_id,admission_number,first_name,middle_name,last_name,gender,class_id,status,boarding_status,created_at').order('created_at', { ascending: false }).limit(2000),
      supabase.from('classes').select('id,name,stream,grade_level,academic_year_id').order('name'),
      supabase.from('academic_years').select('id,name').order('name', { ascending: false }),
      supabase.from('admission_applications')
        .select('id,student_id,assigned_class_id')
        .eq('application_details->>manual_registration', 'true')
        .eq('status', 'approved')
        .eq('account_provisioning_status', 'failed')
        .not('student_id', 'is', null)
        .limit(2000),
    ]);
    const error = studentsResult.error ?? classesResult.error ?? yearsResult.error ?? failedRegistrationsResult.error;
    const classes = new Map((classesResult.data ?? []).map((row) => [row.id, row]));
    const failedApplications = new Map((failedRegistrationsResult.data ?? [])
      .filter((application) => application.student_id)
      .map((application) => [application.student_id as string, application]));
    const search = value('q').trim().toLowerCase();
    const students = (studentsResult.data ?? []).filter((student) => {
      const classRow = classes.get(student.class_id ?? '');
      return (!search || `${student.first_name} ${student.middle_name ?? ''} ${student.last_name} ${student.admission_number}`.toLowerCase().includes(search))
        && (!value('grade') || classRow?.grade_level === value('grade'))
        && (!value('year') || classRow?.academic_year_id === value('year'))
        && (!value('stream') || classRow?.stream === value('stream'));
    });
    const selected = students.find((student) => student.id === value('student'));
    const guardianLinks = selected ? await supabase.from('student_guardians').select('guardian_profile_id,relationship').eq('student_id', selected.id) : null;
    const guardianIds = (guardianLinks?.data ?? []).map((link) => link.guardian_profile_id);
    const guardiansResult = guardianIds.length ? await supabase.from('guardians').select('profile_id,full_name,email,phone,account_provisioning_status').in('profile_id', guardianIds) : { data: [], error: null };
    const guardianById = new Map((guardiansResult.data ?? []).map((guardian) => [guardian.profile_id, guardian]));
    return <main className="min-h-screen bg-mist px-4 py-8 sm:px-6"><div className="mx-auto max-w-7xl space-y-5"><header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Enrolled learners</p><h1 className="mt-2 text-3xl font-extrabold text-navy">Student Register</h1></div><Link href="/admissions-admin/register" className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white">Register Student</Link></header>
      {(error || guardianLinks?.error || guardiansResult.error) && <p role="alert" className="rounded-xl bg-white p-4 text-sm text-rose-800">{(error ?? guardianLinks?.error ?? guardiansResult.error)?.message}</p>}
      {selected && <section className="rounded-xl border border-slate-200 bg-white p-5"><div className="flex justify-between"><h2 className="font-bold">{selected.first_name} {selected.middle_name ?? ''} {selected.last_name} · {selected.admission_number}</h2><Link href="/admissions-admin/student-register" className="text-sm underline">Close</Link></div><p className="mt-2 text-sm text-slate-600">Account: {selected.profile_id ? 'Linked' : 'Not provisioned'} · Status: {selected.status}</p><h3 className="mt-4 font-semibold">Linked guardians</h3>{guardianIds.map((id) => <p key={id} className="mt-1 text-sm text-slate-600">{guardianById.get(id)?.full_name ?? 'Guardian'} · {guardianLinks?.data?.find((link) => link.guardian_profile_id === id)?.relationship} · {guardianById.get(id)?.phone ?? 'No phone'} · {guardianById.get(id)?.account_provisioning_status ?? 'Account not found'}</p>)}{!guardianIds.length && <p className="mt-1 text-sm text-slate-500">No linked guardians.</p>}</section>}
      <form method="get" className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"><input name="q" defaultValue={value('q')} placeholder="Search name or admission number" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><select name="grade" defaultValue={value('grade')} className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="">All grades</option>{['Grade 10','Grade 11','Grade 12'].map((grade) => <option key={grade}>{grade}</option>)}</select><select name="year" defaultValue={value('year')} className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="">All academic years</option>{(yearsResult.data ?? []).map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</select><select name="stream" defaultValue={value('stream')} className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="">All streams</option>{Array.from(new Set((classesResult.data ?? []).map((row) => row.stream).filter((stream): stream is string => !!stream))).map((stream) => <option key={stream}>{stream}</option>)}</select><button className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white sm:col-span-2 lg:col-span-4">Filter register</button></form>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[1000px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr>{['Admission Number','Student Name','Gender','Grade','Stream','Admission Date','Status','Actions'].map((heading) => <th key={heading} className="px-3 py-3">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{students.map((student) => {const classRow=classes.get(student.class_id ?? '');const failedApplication=failedApplications.get(student.id);const canActivate=!student.profile_id&&failedApplication&&(failedApplication.assigned_class_id===student.class_id);return <tr key={student.id}><td className="px-3 py-3 font-mono">{student.admission_number}</td><td className="px-3 py-3">{student.first_name} {student.middle_name ?? ''} {student.last_name}</td><td className="px-3 py-3 capitalize">{student.gender ?? '—'}</td><td className="px-3 py-3">{classRow?.grade_level ?? '—'}</td><td className="px-3 py-3">{classRow?.stream ?? '—'}</td><td className="px-3 py-3">{new Date(student.created_at).toLocaleDateString('en-KE')}</td><td className="px-3 py-3 capitalize">{student.status}</td><td className="space-y-2 px-3 py-3"><Link href={`/admissions-admin/student-register?student=${student.id}`} className="block font-bold text-navy underline">View</Link>{canActivate&&<StudentAccountProvisioningButton applicationId={failedApplication.id} classId={failedApplication.assigned_class_id} studentName={`${student.first_name} ${student.last_name}`} />}{failedApplication&&!canActivate&&<span className="text-xs text-amber-800">Account recovery needs record review.</span>}</td></tr>})}{!error && !students.length && <tr><td colSpan={8} className="p-5 text-center text-slate-500">No students match these filters.</td></tr>}</tbody></table></div></div></main>;
  }
  if (section === 'records') {
    const { supabase } = await requireSchoolRole(['admissions_admin']);
    const { data, error } = await supabase.from('admission_applications').select('id,application_number,applicant_name,admission_number,academic_year,assigned_class_id,account_provisioning_status,created_at').eq('application_details->>manual_registration', 'true').order('created_at', { ascending: false }).limit(500);
    return <main className="min-h-screen bg-mist px-4 py-8 sm:px-6"><div className="mx-auto max-w-6xl"><h1 className="text-3xl font-extrabold text-navy">Admission Records</h1><p className="mt-2 text-sm text-slate-600">In-person registrations and account provisioning history.</p>{error && <p role="alert" className="mt-4 text-rose-800">{error.message}</p>}<div className="mt-5 divide-y rounded-xl border border-slate-200 bg-white">{(data ?? []).map((row)=><article key={row.id} className="flex flex-wrap justify-between gap-2 p-4 text-sm"><span><strong>{row.admission_number ?? row.application_number}</strong> · {row.applicant_name}<span className="block text-xs text-slate-500">{row.academic_year} · {row.account_provisioning_status}</span></span><time className="text-xs text-slate-500">{new Date(row.created_at).toLocaleDateString('en-KE')}</time></article>)}{!data?.length && <p className="p-5 text-sm text-slate-500">No manual admission records yet.</p>}</div></div></main>;
  }
  if (section === 'documents') {
    const { supabase } = await requireSchoolRole(['admissions_admin']);
    const { data: documents, error } = await supabase.from('admission_documents').select('id,application_id,document_type,original_name,status,created_at').order('created_at', { ascending: false }).limit(300);
    const applicationIds = Array.from(new Set((documents ?? []).map((document) => document.application_id)));
    const applicationsResult = applicationIds.length
      ? await supabase.from('admission_applications').select('id,application_number,applicant_name').in('id', applicationIds)
      : { data: [], error: null };
    const applications = new Map((applicationsResult.data ?? []).map((application) => [application.id, application]));
    return <main className="min-h-screen bg-mist px-4 py-8 sm:px-6"><div className="mx-auto max-w-6xl"><h1 className="text-3xl font-extrabold text-navy">Admission documents</h1><p className="mt-2 text-sm text-slate-600">Private uploads and document verification status.</p>{(error || applicationsResult.error) && <p role="alert" className="mt-4 rounded-xl bg-white p-4 text-sm text-rose-800">{(error ?? applicationsResult.error)?.message}</p>}<div className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">{(documents ?? []).map((document) => { const application = applications.get(document.application_id); return <article key={document.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold text-slate-800">{document.original_name}</p><p className="mt-1 text-xs capitalize text-slate-500">{document.document_type.replaceAll('_', ' ')} · {document.status} · {application?.application_number ?? 'Application unavailable'} · {application?.applicant_name ?? ''}</p></div><div className="flex gap-3"><Link href={`/api/admissions/documents/${document.id}`} target="_blank" rel="noreferrer" className="text-xs font-bold text-navy underline">Open private file</Link>{application && <Link href={`/admissions-admin/applications/${application.id}`} className="text-xs font-bold text-navy underline">Review application</Link>}</div></article>})}{!error && !documents?.length && <p className="p-5 text-sm text-slate-500">No admission documents have been uploaded.</p>}</div></div></main>;
  }
  if (section === 'placement') {
    const { supabase } = await requireSchoolRole(['admissions_admin']);
    const { data, error } = await supabase.from('student_enrollment_history').select('id,student_id,application_id,academic_year_id,class_id,pathway_id,track_id,status,enrolled_at').order('created_at', { ascending: false }).limit(300);
    const studentIds = Array.from(new Set((data ?? []).map((row) => row.student_id)));
    const [studentsResult, classesResult, yearsResult] = await Promise.all([
      studentIds.length ? supabase.from('students').select('id,admission_number,first_name,last_name,class_id,boarding_status').in('id', studentIds) : Promise.resolve({ data: [], error: null }),
      supabase.from('classes').select('id,name,grade_level,academic_year_id,stream').order('name'),
      supabase.from('academic_years').select('id,name').order('name', { ascending: false }),
    ]);
    const students = new Map((studentsResult.data ?? []).map((row) => [row.id, row]));
    const classes = new Map((classesResult.data ?? []).map((row) => [row.id, row]));
    const years = new Map((yearsResult.data ?? []).map((row) => [row.id, row.name]));
    const placementOptions = (classesResult.data ?? [])
      .filter((row) => ['Grade 10', 'Grade 11', 'Grade 12'].includes(row.grade_level ?? ''))
      .map((row) => ({
        id: row.id,
        name: row.name,
        grade: row.grade_level,
        year: years.get(row.academic_year_id) ?? '',
        stream: row.stream,
      }));
    const dataError = error ?? studentsResult.error ?? classesResult.error ?? yearsResult.error;
    return <main className="min-h-screen bg-mist px-4 py-8 sm:px-6"><div className="mx-auto max-w-7xl"><h1 className="text-3xl font-extrabold text-navy">Enrollment and grade placement</h1><p className="mt-2 text-sm text-slate-600">Update current placement using configured academic years, grades and streams; previous placements remain in history.</p>{dataError && <p role="alert" className="mt-4 rounded-xl bg-white p-4 text-sm text-rose-800">{dataError.message}</p>}<div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[1150px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr>{['Student', 'Admission number', 'Grade / class', 'Academic year', 'Status', 'Enrolled', 'Placement actions'].map((title) => <th key={title} className="px-4 py-3">{title}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{(data ?? []).map((row) => { const student = students.get(row.student_id); const classRow = classes.get(row.class_id); return <tr key={row.id}><td className="px-4 py-3">{student ? `${student.first_name} ${student.last_name}` : 'Student unavailable'}</td><td className="px-4 py-3 font-mono">{student?.admission_number ?? '—'}</td><td className="px-4 py-3">{classRow ? `${classRow.grade_level ?? ''} ${classRow.name}` : 'Unassigned'}</td><td className="px-4 py-3">{years.get(row.academic_year_id) ?? '—'}</td><td className="px-4 py-3 capitalize">{row.status}</td><td className="px-4 py-3">{row.enrolled_at ? new Date(row.enrolled_at).toLocaleDateString('en-KE') : 'Pending'}</td><td className="px-4 py-3">{row.status === 'current' && student ? <StudentPlacementForm studentId={student.id} classId={student.class_id ?? row.class_id} boardingStatus={student.boarding_status} classes={placementOptions} /> : 'History only'}</td></tr>})}{!dataError && !data?.length && <tr><td colSpan={7} className="p-5 text-slate-500">No enrollment placements are recorded.</td></tr>}</tbody></table></div></div></main>;
  }
  if (section === 'reports') {
    return <LivePortalShell role="admissions_admin" title="Admissions reports" subtitle="Download live admission registers and current workflow reports." navigation={[]} metrics={[{ label: 'Applications', table: 'admission_applications' }]} />;
  }
  const tableMap: Record<string, LiveTableName> = { guardians: 'guardians' };
  const table = tableMap[section];
  if (table) return <LiveRecordsView role="admissions_admin" title={`Admissions · ${section.replaceAll('-', ' ')}`} table={table} backHref="/admissions-admin" />;
  return <LivePortalShell role="admissions_admin" title="Admissions Admin" subtitle={`Module: ${section.replaceAll('-', ' ')}`} navigation={[]} metrics={[{ label: 'Applications', table: 'admission_applications' }, { label: 'Students', table: 'students' }, { label: 'Guardians', table: 'guardians' }]} />;
}
