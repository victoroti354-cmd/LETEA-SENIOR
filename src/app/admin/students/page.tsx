import { requireSchoolRole } from '@/lib/supabase/auth';

export default async function PrincipalStudentsPage() {
  const { supabase } = await requireSchoolRole(['principal_admin', 'admin']);
  const { data, error } = await supabase
    .from('students')
    .select('id,admission_number,first_name,last_name,status,class_id')
    .order('last_name')
    .limit(250);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Principal oversight</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">Students</h1>
      </div>
      {error ? (
        <section role="alert" className="rounded-2xl border border-rose-200 bg-white p-6 text-sm text-rose-700">{error.message}</section>
      ) : !data?.length ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="font-bold text-navy">No student records are available.</p>
          <p className="mt-2 text-sm text-slate-500">Admissions and student provisioning records will appear here when they exist.</p>
        </section>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[720px] text-left">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Admission number</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((student) => <tr key={student.id}><td className="px-4 py-3 text-sm font-semibold">{student.admission_number}</td><td className="px-4 py-3 text-sm">{student.first_name} {student.last_name}</td><td className="px-4 py-3 text-sm">{student.status}</td></tr>)}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
