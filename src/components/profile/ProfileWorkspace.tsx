import { BriefcaseBusiness, GraduationCap, ShieldCheck, UserRound } from 'lucide-react';
import { requireSchoolRole } from '@/lib/supabase/auth';
import ProfileEditForm from './ProfileEditForm';
import ProfilePasswordPanel from './ProfilePasswordPanel';

const profileRoles = [
  'admin',
  'system_super_admin',
  'principal_admin',
  'academics_admin',
  'hod',
  'finance_admin',
  'admissions_admin',
  'deputy_principal',
  'director_of_studies',
  'ict_admin',
  'teacher',
  'student',
  'parent',
] as const;

const roleLabels: Record<(typeof profileRoles)[number], string> = {
  admin: 'School administrator',
  system_super_admin: 'System Super Admin',
  principal_admin: 'Principal',
  academics_admin: 'Academic administrator',
  hod: 'Head of Department',
  finance_admin: 'Finance administrator',
  admissions_admin: 'Admissions administrator',
  deputy_principal: 'Deputy Principal',
  director_of_studies: 'Director of Studies',
  ict_admin: 'ICT administrator',
  teacher: 'Teacher',
  student: 'Student',
  parent: 'Parent / Guardian',
};

function formatLabel(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2.5">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm font-semibold text-slate-800">{value || 'Not recorded'}</dd>
    </div>
  );
}

export default async function ProfileWorkspace() {
  const { user, supabase } = await requireSchoolRole([...profileRoles]);
  const { data: profile, error: profileError } = await supabase.from('profiles')
    .select('id,full_name,phone,role,username,is_active,account_status,password_change_required,created_at,updated_at')
    .eq('id', user.id)
    .single();
  if (profileError) throw new Error(`Could not load your account profile: ${profileError.message}`);

  let staff: {
    staff_number: string;
    employment_type: string;
    department: string | null;
    job_title: string | null;
    employment_status: string;
    qualifications: string | null;
  } | null = null;
  let student: {
    admission_number: string;
    first_name: string;
    middle_name: string | null;
    last_name: string;
    class_id: string | null;
    status: string;
    boarding_status: string;
  } | null = null;
  let studentClass: { name: string; stream: string | null; grade_level: string | null } | null = null;
  let guardian: {
    full_name: string | null;
    email: string | null;
    phone: string | null;
    alternate_phone: string | null;
    physical_address: string | null;
    account_provisioning_status: string;
  } | null = null;

  if (profile.role !== 'student' && profile.role !== 'parent') {
    const staffResult = await supabase.from('staff')
      .select('staff_number,employment_type,department,job_title,employment_status,qualifications')
      .eq('profile_id', user.id)
      .maybeSingle();
    if (staffResult.error) throw new Error(`Could not load your staff profile: ${staffResult.error.message}`);
    staff = staffResult.data;
  } else if (profile.role === 'student') {
    const studentResult = await supabase.from('students')
      .select('admission_number,first_name,middle_name,last_name,class_id,status,boarding_status')
      .eq('profile_id', user.id)
      .maybeSingle();
    if (studentResult.error) throw new Error(`Could not load your learner profile: ${studentResult.error.message}`);
    student = studentResult.data;
    if (student?.class_id) {
      const classResult = await supabase.from('classes')
        .select('name,stream,grade_level')
        .eq('id', student.class_id)
        .maybeSingle();
      if (classResult.error) throw new Error(`Could not load your class details: ${classResult.error.message}`);
      studentClass = classResult.data;
    }
  } else {
    const guardianResult = await supabase.from('guardians')
      .select('full_name,email,phone,alternate_phone,physical_address,account_provisioning_status')
      .eq('profile_id', user.id)
      .maybeSingle();
    if (guardianResult.error) throw new Error(`Could not load your guardian profile: ${guardianResult.error.message}`);
    guardian = guardianResult.data;
  }

  const joinedOn = new Intl.DateTimeFormat('en-KE', { dateStyle: 'long' }).format(new Date(profile.created_at));
  const accountInitials = profile.full_name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'U';
  const accountStatus = profile.is_active ? formatLabel(profile.account_status) : 'Inactive';

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="rounded-2xl bg-navy p-6 text-white sm:p-8">
        <div className="flex flex-wrap items-center gap-4">
          <div className="grid h-16 w-16 place-items-center rounded-full bg-gold text-xl font-extrabold text-navy">{accountInitials}</div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[.16em] text-gold">Account profile</p>
            <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">{profile.full_name || 'Your profile'}</h1>
            <p className="mt-1 text-sm text-white/75">{roleLabels[profile.role]} · Member since {joinedOn}</p>
          </div>
          <ProfilePasswordPanel />
        </div>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-800"><UserRound size={20} /></span>
          <div><h2 className="font-bold text-slate-900">Personal and contact details</h2><p className="mt-0.5 text-sm text-slate-500">Update the name and phone number used on your account.</p></div>
        </div>
        <ProfileEditForm fullName={profile.full_name} phone={profile.phone} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><ShieldCheck size={20} /></span>
            <div><h2 className="font-bold text-slate-900">Account information</h2><p className="mt-0.5 text-sm text-slate-500">Security and sign-in details</p></div>
          </div>
          <dl className="grid gap-2">
            <Detail label="Portal role" value={roleLabels[profile.role]} />
            <Detail label="Sign-in email" value={user.email} />
            {profile.username && <Detail label="Username" value={profile.username} />}
            <Detail label="Account status" value={accountStatus} />
            <Detail label="Password update" value={profile.password_change_required ? 'Change required at next sign-in' : 'No pending change'} />
          </dl>
        </section>

        {profile.role === 'student' ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-amber-800"><GraduationCap size={20} /></span>
              <div><h2 className="font-bold text-slate-900">Learner record</h2><p className="mt-0.5 text-sm text-slate-500">Official admission and placement information</p></div>
            </div>
            {student ? <dl className="grid gap-2 sm:grid-cols-2">
              <Detail label="Admission number" value={student.admission_number} />
              <Detail label="Registered name" value={[student.first_name, student.middle_name, student.last_name].filter(Boolean).join(' ')} />
              <Detail label="Grade and class" value={studentClass ? `${studentClass.grade_level ?? 'Grade pending'} · ${studentClass.name}${studentClass.stream ? ` · ${studentClass.stream}` : ''}` : 'Placement pending'} />
              <Detail label="Student status" value={formatLabel(student.status)} />
              <Detail label="Boarding status" value={formatLabel(student.boarding_status)} />
            </dl> : <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No learner record is linked to this account. Contact Admissions to verify your account.</p>}
          </section>
        ) : profile.role === 'parent' ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-amber-800"><UserRound size={20} /></span>
              <div><h2 className="font-bold text-slate-900">Guardian record</h2><p className="mt-0.5 text-sm text-slate-500">Contact details registered with the school</p></div>
            </div>
            {guardian ? <dl className="grid gap-2">
              <Detail label="Registered name" value={guardian.full_name} />
              <Detail label="Registered email" value={guardian.email} />
              <Detail label="Registered phone" value={guardian.phone} />
              <Detail label="Alternative phone" value={guardian.alternate_phone} />
              <Detail label="Physical address" value={guardian.physical_address} />
              <Detail label="Account setup" value={formatLabel(guardian.account_provisioning_status)} />
            </dl> : <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No guardian record is linked to this account. Contact Admissions to verify your account.</p>}
          </section>
        ) : (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-50 text-violet-800"><BriefcaseBusiness size={20} /></span>
              <div><h2 className="font-bold text-slate-900">Staff record</h2><p className="mt-0.5 text-sm text-slate-500">Official school employment information</p></div>
            </div>
            {staff ? <dl className="grid gap-2 sm:grid-cols-2">
              <Detail label="Staff number" value={staff.staff_number} />
              <Detail label="Job title" value={staff.job_title} />
              <Detail label="Department" value={staff.department} />
              <Detail label="Employment type" value={formatLabel(staff.employment_type)} />
              <Detail label="Employment status" value={formatLabel(staff.employment_status)} />
              <Detail label="Qualifications" value={staff.qualifications} />
            </dl> : <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No staff record is linked to this account. Contact the school administrator to verify your staff details.</p>}
          </section>
        )}
      </div>
      <p className="text-xs leading-5 text-slate-500">Official identity, admission, employment, and guardian records are protected. Contact the relevant school office to correct those records.</p>
    </div>
  );
}
