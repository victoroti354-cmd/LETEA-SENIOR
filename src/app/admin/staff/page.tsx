import { requireSchoolRole } from '@/lib/supabase/auth';
import { createStaff, recordStaffAttendance, updateLeaveStatus, updateStaff } from './actions';

type StaffRow = {
  id: string;
  profile_id: string;
  staff_number: string;
  employment_type: string;
  department: string | null;
  job_title: string | null;
  employment_status: string;
  phone: string | null;
  email: string | null;
  qualifications: string | null;
  employment_history: string | null;
  profiles: { full_name: string | null; role: string | null } | null;
};

export default async function StaffManagementPage() {
  const { supabase } = await requireSchoolRole(['principal_admin', 'admin']);
  const [staffResult, profilesResult, departmentsResult, leaveResult, attendanceResult] = await Promise.all([
    supabase.from('staff').select('*,profiles(full_name,role)').order('staff_number'),
    supabase.from('profiles').select('id,full_name,role').order('full_name'),
    supabase.from('departments').select('id,name').order('name'),
    supabase.from('staff_leave_requests').select('*').order('created_at', { ascending: false }).limit(100),
    supabase.from('staff_attendance').select('*').order('attendance_date', { ascending: false }).limit(100),
  ]);

  if (staffResult.error) throw new Error(staffResult.error.message);
  const staff = (staffResult.data ?? []) as unknown as StaffRow[];
  const profiles = (profilesResult.data ?? []).filter((profile) =>
    profile.role !== 'student' && profile.role !== 'parent',
  );
  const departments = departmentsResult.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Principal oversight</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">Staff and HR</h1>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-slate-900">Register staff</h2>
        <form action={createStaff} className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className="text-xs font-bold text-slate-600">Account
            <select name="profile_id" required className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm">
              <option value="">Select staff account</option>
              {profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.full_name || profile.id}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600">Staff number
            <input name="staff_number" required className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
          </label>
          <label className="text-xs font-bold text-slate-600">Employment category
            <select name="employment_type" className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm">
              <option value="teaching">Teaching</option>
              <option value="non-teaching">Non-teaching</option>
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600">Department
            <select name="department" className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm">
              <option value="">Unassigned</option>
              {departments.map((department) => <option key={department.id} value={department.name}>{department.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600">Job title
            <input name="job_title" className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
          </label>
          <label className="text-xs font-bold text-slate-600">Employment status
            <select name="employment_status" className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm">
              {['active','probation','suspended','leave','terminated','retired'].map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600">Phone
            <input name="phone" className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
          </label>
          <label className="text-xs font-bold text-slate-600">Email
            <input name="email" type="email" className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
          </label>
          <label className="text-xs font-bold text-slate-600 md:col-span-2">Qualifications
            <textarea name="qualifications" rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="text-xs font-bold text-slate-600 md:col-span-2">Employment history
            <textarea name="employment_history" rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <div className="md:col-span-2 xl:col-span-4"><button className="rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white">Register staff</button></div>
        </form>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4"><h2 className="font-bold text-slate-900">Staff records ({staff.length})</h2></div>
        {staff.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No staff records have been entered.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Name','Staff number','Job title','Department','Category','Status','Contact'].map((heading) => <th key={heading} className="px-4 py-3">{heading}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {staff.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-800">{row.profiles?.full_name || row.profile_id}</td>
                    <td className="px-4 py-3 text-sm">{row.staff_number}</td>
                    <td className="px-4 py-3 text-sm">{row.job_title || '—'}</td>
                    <td className="px-4 py-3 text-sm">{row.department || '—'}</td>
                    <td className="px-4 py-3 text-sm">{row.employment_type}</td>
                    <td className="px-4 py-3 text-sm">{row.employment_status}</td>
                    <td className="px-4 py-3 text-sm">{row.phone || row.email || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {staff.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">Edit staff records</h2>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            {staff.map((row) => (
              <details key={row.id} className="rounded-xl border border-slate-200 p-4">
                <summary className="cursor-pointer text-sm font-bold text-navy">{row.profiles?.full_name || row.staff_number} · {row.staff_number}</summary>
                <form action={updateStaff} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="id" value={row.id} />
                  <label className="text-xs font-bold text-slate-600">Staff number<input name="staff_number" defaultValue={row.staff_number} required className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" /></label>
                  <label className="text-xs font-bold text-slate-600">Job title<input name="job_title" defaultValue={row.job_title ?? ''} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" /></label>
                  <label className="text-xs font-bold text-slate-600">Department<select name="department" defaultValue={row.department ?? ''} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"><option value="">Unassigned</option>{departments.map((department) => <option key={department.id} value={department.name}>{department.name}</option>)}</select></label>
                  <label className="text-xs font-bold text-slate-600">Employment category<select name="employment_type" defaultValue={row.employment_type} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"><option value="teaching">Teaching</option><option value="non-teaching">Non-teaching</option></select></label>
                  <label className="text-xs font-bold text-slate-600">Employment status<select name="employment_status" defaultValue={row.employment_status} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm">{['active','probation','suspended','leave','terminated','retired'].map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
                  <label className="text-xs font-bold text-slate-600">Phone<input name="phone" defaultValue={row.phone ?? ''} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" /></label>
                  <label className="text-xs font-bold text-slate-600">Email<input name="email" type="email" defaultValue={row.email ?? ''} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" /></label>
                  <label className="text-xs font-bold text-slate-600 sm:col-span-2">Qualifications<textarea name="qualifications" defaultValue={row.qualifications ?? ''} rows={2} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-bold text-slate-600 sm:col-span-2">Employment history<textarea name="employment_history" defaultValue={row.employment_history ?? ''} rows={2} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></label>
                  <button className="w-fit rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white sm:col-span-2">Save staff changes</button>
                </form>
              </details>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">Recent leave applications</h2>
          {leaveResult.error ? <p className="mt-3 text-sm text-rose-700">{leaveResult.error.message}</p> : (leaveResult.data ?? []).length === 0 ? <p className="mt-3 text-sm text-slate-500">No leave applications.</p> : <ul className="mt-3 space-y-2">{(leaveResult.data ?? []).map((item) => <li key={item.id} className="rounded-lg border border-slate-100 p-3 text-sm"><b>{item.leave_type}</b> · {item.status} · {item.starts_on} to {item.ends_on}{item.status === 'pending' && <form action={updateLeaveStatus} className="mt-2 flex gap-2"><input type="hidden" name="id" value={item.id} /><button name="status" value="approved" className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">Approve</button><button name="status" value="declined" className="rounded-md border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-700">Reject</button></form>}</li>)}</ul>}
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">Recent staff attendance</h2>
          {staff.length > 0 && (
            <form action={recordStaffAttendance} className="mt-3 grid gap-2 sm:grid-cols-2">
              <select name="staff_profile_id" required className="h-10 rounded-lg border border-slate-300 px-3 text-sm"><option value="">Select staff</option>{staff.map((row) => <option key={row.id} value={row.profile_id}>{row.profiles?.full_name || row.staff_number}</option>)}</select>
              <input name="attendance_date" type="date" required className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
              <select name="status" required className="h-10 rounded-lg border border-slate-300 px-3 text-sm"><option value="present">Present</option><option value="absent">Absent</option><option value="late">Late</option><option value="excused">Excused</option><option value="leave">Leave</option></select>
              <input name="note" placeholder="Note" className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
              <button className="w-fit rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white sm:col-span-2">Record attendance</button>
            </form>
          )}
          {attendanceResult.error ? <p className="mt-3 text-sm text-rose-700">{attendanceResult.error.message}</p> : (attendanceResult.data ?? []).length === 0 ? <p className="mt-3 text-sm text-slate-500">No staff attendance records.</p> : <ul className="mt-3 space-y-2">{(attendanceResult.data ?? []).map((item) => <li key={item.id} className="rounded-lg border border-slate-100 p-3 text-sm"><b>{item.attendance_date}</b> · {item.status}</li>)}</ul>}
        </section>
      </div>
    </div>
  );
}
