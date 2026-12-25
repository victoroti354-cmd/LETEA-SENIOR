import { updateAdmissionNumberSettings } from '@/app/admissions-admin/actions';
import { requireSchoolRole } from '@/lib/supabase/auth';

export default async function AdmissionsSettingsPage() {
  const { supabase } = await requireSchoolRole(['admissions_admin']);
  const { data: settings, error } = await supabase.from('admission_settings')
    .select('admission_number_prefix,admission_number_padding').eq('id', 1).maybeSingle();

  return <main className="min-h-screen bg-mist px-4 py-8 sm:px-6 lg:px-8"><div className="mx-auto max-w-5xl space-y-6">
    <header><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Admissions configuration</p><h1 className="mt-2 text-3xl font-extrabold text-navy">Settings</h1><p className="mt-2 text-sm text-slate-600">Admission numbers are generated transactionally; existing numbers cannot be changed.</p></header>
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-white p-4 text-sm text-rose-800">Settings could not be loaded: {error.message}</p>}
    <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900">Admission number format</h2>
      <form action={updateAdmissionNumberSettings} className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="text-sm font-semibold text-slate-700">Prefix<input name="prefix" required minLength={2} maxLength={12} pattern="[A-Z0-9-]{2,12}" defaultValue={settings?.admission_number_prefix ?? 'LSS'} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
        <label className="text-sm font-semibold text-slate-700">Sequence digits<input name="padding" type="number" min={3} max={8} required defaultValue={settings?.admission_number_padding ?? 4} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
        <button type="submit" className="rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white">Save format</button>
      </form>
    </section>
  </div></main>;
}
