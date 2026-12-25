import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';

export default async function AdmissionLettersPage() {
  const { supabase } = await requireSchoolRole(['admissions_admin']);
  const { data, error } = await supabase.from('admission_letter_records').select('id,application_id,letter_reference,issued_at').order('issued_at', { ascending: false }).limit(200);
  return (
    <main className="min-h-screen bg-mist px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <header><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Admissions documents</p><h1 className="mt-2 text-3xl font-extrabold text-navy">Admission letters</h1><p className="mt-2 text-sm text-slate-600">Letters created from confirmed enrollment records. Use print-to-PDF for a downloadable copy.</p></header>
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-white p-4 text-sm text-rose-800">Letters could not be loaded: {error.message}</p>}
        {!error && !data?.length && <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">No admission letters have been issued.</p>}
        {!!data?.length && <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Issued</th><th className="px-4 py-3">Letter</th></tr></thead><tbody className="divide-y divide-slate-100">{data.map((letter) => <tr key={letter.id}><td className="px-4 py-3 font-mono">{letter.letter_reference}</td><td className="px-4 py-3">{new Date(letter.issued_at).toLocaleDateString('en-KE')}</td><td className="px-4 py-3"><Link className="font-bold text-navy underline" href={`/admissions-admin/letters/${letter.application_id}`}>Open / reprint</Link></td></tr>)}</tbody></table></div>}
      </div>
    </main>
  );
}
