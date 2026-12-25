import { requireSchoolRole } from '@/lib/supabase/auth';
import {
  activateAssessmentGradingScale,
  addAssessmentGradingScaleLevel,
  createAssessmentGradingScale,
  updateAssessmentGradingScaleLevel,
} from '@/app/academics-admin/actions';
import DeleteDraftGradingScaleForm from './DeleteDraftGradingScaleForm';

type GradingLevelRow = {
  id: string;
  grading_scale_id: string;
  label: string;
  description: string | null;
  min_percent: number;
  max_percent: number;
  points: number | null;
  remark: string | null;
  sort_order: number;
};

export default async function GradingScaleManager({ role = 'academics_admin' }: { role?: 'academics_admin' | 'system_super_admin' } = {}) {
  const { supabase } = await requireSchoolRole([role]);
  const grades = ['Grade 10', 'Grade 11', 'Grade 12'];
  const [yearsResult, scalesResult] = await Promise.all([
    supabase.from('academic_years').select('id,name,is_current').order('name', { ascending: false }),
    supabase.from('assessment_grading_scales')
      .select('id,academic_year_id,grade_level,name,version,status')
      .order('created_at', { ascending: false }),
  ]);
  if (yearsResult.error) throw new Error(`Could not load grading-scale academic years: ${yearsResult.error.message}`);
  if (scalesResult.error) throw new Error(`Could not load grading scales: ${scalesResult.error.message}`);
  const years = yearsResult.data ?? [];
  const scales = scalesResult.data ?? [];
  const scaleIds = scales.map((scale) => scale.id);
  const levelsResult = scaleIds.length
    ? await supabase.from('assessment_grading_scale_levels')
        .select('id,grading_scale_id,label,description,min_percent,max_percent,points,remark,sort_order')
        .in('grading_scale_id', scaleIds).order('sort_order')
    : { data: [], error: null };
  if (levelsResult.error) throw new Error(`Could not load grading-scale levels: ${levelsResult.error.message}`);
  const levelsByScale = new Map<string, GradingLevelRow[]>();
  for (const level of levelsResult.data ?? []) {
    const levels = levelsByScale.get(level.grading_scale_id) ?? [];
    levels.push(level);
    levelsByScale.set(level.grading_scale_id, levels);
  }
  const yearNames = new Map(years.map((year) => [year.id, year.name]));
  const currentYear = years.find((year) => year.is_current) ?? years.find((year) => year.name === '2027') ?? years[0];

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Approved school grading</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">Grading scales</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{role === 'system_super_admin'
          ? 'Create grading-scale versions for each academic year and grade. An active scale applies only to that grade and academic year.'
          : 'Review grading bands configured for each grade and academic year. Super Admin manages grading configuration.'}</p>
      </header>

      {role === 'system_super_admin' && <form action={createAssessmentGradingScale} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-4">
        <h2 className="font-bold sm:col-span-2 xl:col-span-4">Create a grading scale</h2>
        <label className="grid gap-1 text-sm font-semibold">Academic year<select name="academic_year_id" required defaultValue={currentYear?.id ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 font-normal">{years.map((year) => <option key={year.id} value={year.id}>{year.name}{year.is_current ? ' · Active' : ''}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Grade<select name="grade_level" required defaultValue="Grade 10" className="rounded-lg border border-slate-300 px-3 py-2 font-normal">{grades.map((grade) => <option key={grade}>{grade}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Scale name<input name="name" required maxLength={100} placeholder="School-approved scale" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <button disabled={!years.length} className="self-end rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Create draft scale</button>
        <p className="text-xs leading-5 text-slate-500 sm:col-span-2 xl:col-span-4">A draft is not used in exam analysis until approved and activated. Activating it replaces the choice for that grade and academic year; exams in other grades and years are unaffected.</p>
      </form>}

      {!scales.length ? <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">No grading scales are configured. Create a version and enter the school-approved bands before creating assessments that can be published.</section> : (
        <div className="space-y-4">
          {scales.map((scale) => {
            const levels = levelsByScale.get(scale.id) ?? [];
            return <section key={scale.id} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <header className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{yearNames.get(scale.academic_year_id) ?? 'Academic year'} · {scale.grade_level} · Version {scale.version}</p><h2 className="mt-1 text-lg font-bold text-slate-900">{scale.name}</h2></div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${scale.status === 'active' ? 'bg-emerald-100 text-emerald-800' : scale.status === 'retired' ? 'bg-slate-100 text-slate-600' : 'bg-amber-100 text-amber-900'}`}>{scale.status === 'active' ? 'Approved & active' : scale.status === 'draft' ? 'Draft · pending approval' : 'Retired'}</span>
                {role === 'system_super_admin' && scale.status === 'draft' && <div className="flex flex-wrap gap-2">
                  <form action={activateAssessmentGradingScale}><input type="hidden" name="grading_scale_id" value={scale.id} /><button disabled={!levels.length} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-navy disabled:opacity-50">Approve and activate</button></form>
                  <DeleteDraftGradingScaleForm gradingScaleId={scale.id} />
                </div>}
              </header>

              {levels.length ? role === 'system_super_admin' ? <div className="space-y-3">
                {levels.map((level) => <form key={level.id} action={updateAssessmentGradingScaleLevel} className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 xl:grid-cols-4">
                  <input type="hidden" name="grading_scale_id" value={scale.id} />
                  <input type="hidden" name="level_id" value={level.id} />
                  <input type="hidden" name="sort_order" value={level.sort_order} />
                  <label className="grid gap-1 text-xs font-semibold">Level label<input name="label" required maxLength={100} defaultValue={level.label} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                  <label className="grid gap-1 text-xs font-semibold">Description<input name="description" maxLength={250} defaultValue={level.description ?? ''} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                  <label className="grid gap-1 text-xs font-semibold">Minimum percent<input name="min_percent" type="number" min="0" max="100" step="0.001" required defaultValue={level.min_percent} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                  <label className="grid gap-1 text-xs font-semibold">Maximum percent<input name="max_percent" type="number" min="0" max="100" step="0.001" required defaultValue={level.max_percent} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                  <label className="grid gap-1 text-xs font-semibold">Points (optional)<input name="points" type="number" min="0" step="0.01" defaultValue={level.points ?? ''} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                  <label className="grid gap-1 text-xs font-semibold">Performance remark<input name="remark" maxLength={250} defaultValue={level.remark ?? ''} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                  <button className="self-end rounded-lg bg-slate-800 px-4 py-2 text-sm font-bold text-white">Save band</button>
                  <p className="self-center text-xs text-slate-500">Band {level.sort_order}</p>
                </form>)}
              </div> : <div className="overflow-x-auto rounded-lg border border-slate-100"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr><th className="p-3">Order</th><th className="p-3">Achievement level</th><th className="p-3">Score range</th><th className="p-3">Points</th><th className="p-3">Remark</th></tr></thead><tbody className="divide-y divide-slate-100">{levels.map((level) => <tr key={level.id}><td className="p-3">{level.sort_order}</td><td className="p-3 font-semibold">{level.label}{level.description && <span className="block text-xs font-normal text-slate-500">{level.description}</span>}</td><td className="p-3">{level.min_percent}% – {level.max_percent}%</td><td className="p-3">{level.points ?? '—'}</td><td className="p-3">{level.remark ?? '—'}</td></tr>)}</tbody></table></div> : <p className="text-sm text-slate-500">No achievement levels configured.</p>}

              {role === 'system_super_admin' && <form action={addAssessmentGradingScaleLevel} className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2 xl:grid-cols-4">
                <input type="hidden" name="grading_scale_id" value={scale.id} />
                <input type="hidden" name="sort_order" value={levels.length + 1} />
                <h3 className="font-bold text-slate-800 sm:col-span-2 xl:col-span-4">Add achievement band</h3>
                <p className="text-xs leading-5 text-slate-600 sm:col-span-2 xl:col-span-4">{scale.status === 'draft'
                  ? 'A band is a result label and the score range it represents (for example, “A” for 80–100%). Add the bands your school uses, then approve this draft to make it available for exams.'
                  : 'A band is a result label and the score range it represents (for example, “A” for 80–100%). Changes affect exams assigned to this scale only.'}</p>
                <label className="grid gap-1 text-xs font-semibold">Level label<input name="label" required maxLength={100} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                <label className="grid gap-1 text-xs font-semibold">Description<input name="description" maxLength={250} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                <label className="grid gap-1 text-xs font-semibold">Minimum percent<input name="min_percent" type="number" min="0" max="100" step="0.001" required className="rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                <label className="grid gap-1 text-xs font-semibold">Maximum percent<input name="max_percent" type="number" min="0" max="100" step="0.001" required className="rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                <label className="grid gap-1 text-xs font-semibold">Points (optional)<input name="points" type="number" min="0" step="0.01" className="rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                <label className="grid gap-1 text-xs font-semibold">Performance remark<input name="remark" maxLength={250} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
                <button className="self-end rounded-lg bg-slate-800 px-4 py-2 text-sm font-bold text-white">Add band</button>
              </form>}
            </section>;
          })}
        </div>
      )}
      <p className="text-xs leading-5 text-slate-500">Range overlap is rejected by the database. Scores outside configured ranges block publication until you adjust a band or assign an appropriate active scale. Published result records keep their saved grade labels.</p>
    </div>
  );
}
