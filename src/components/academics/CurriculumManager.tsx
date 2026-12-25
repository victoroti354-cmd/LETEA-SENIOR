'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

type LearningArea = {
  id: string;
  code: string;
  name: string;
  grade_level: string;
  department_id: string | null;
};
type Strand = { id: string; learning_area_id: string; name: string; description: string | null; sort_order: number };
type SubStrand = { id: string; strand_id: string; name: string; description: string | null; sort_order: number };
type Outcome = { id: string; sub_strand_id: string; code: string | null; description: string };
type Department = { id: string; name: string };
type MutationResult = { error: { message: string } | null };
type Mutation = () => PromiseLike<MutationResult>;

const fieldClass = 'mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10';
const gradeLevels = ['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'];

export default function CurriculumManager() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [areas, setAreas] = useState<LearningArea[]>([]);
  const [strands, setStrands] = useState<Strand[]>([]);
  const [subStrands, setSubStrands] = useState<SubStrand[]>([]);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedAreaId, setSelectedAreaId] = useState('');
  const [selectedStrandId, setSelectedStrandId] = useState('');
  const [selectedSubStrandId, setSelectedSubStrandId] = useState('');
  const [editingAreaId, setEditingAreaId] = useState('');
  const [editingStrandId, setEditingStrandId] = useState('');
  const [editingSubStrandId, setEditingSubStrandId] = useState('');
  const [editingOutcomeId, setEditingOutcomeId] = useState('');
  const [areaCode, setAreaCode] = useState('');
  const [areaName, setAreaName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('Grade 7');
  const [departmentId, setDepartmentId] = useState('');
  const [strandName, setStrandName] = useState('');
  const [strandDescription, setStrandDescription] = useState('');
  const [strandOrder, setStrandOrder] = useState('0');
  const [subStrandName, setSubStrandName] = useState('');
  const [subStrandDescription, setSubStrandDescription] = useState('');
  const [subStrandOrder, setSubStrandOrder] = useState('0');
  const [outcomeCode, setOutcomeCode] = useState('');
  const [outcomeDescription, setOutcomeDescription] = useState('');
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadCurriculum = useCallback(async () => {
    setError('');
    const [areaResult, strandResult, subStrandResult, outcomeResult, departmentResult] = await Promise.all([
      supabase.from('curriculum_learning_areas').select('id, code, name, grade_level, department_id').order('grade_level').order('name'),
      supabase.from('curriculum_strands').select('id, learning_area_id, name, description, sort_order').order('sort_order').order('name'),
      supabase.from('curriculum_sub_strands').select('id, strand_id, name, description, sort_order').order('sort_order').order('name'),
      supabase.from('curriculum_learning_outcomes').select('id, sub_strand_id, code, description').order('code'),
      supabase.from('departments').select('id, name').order('name'),
    ]);
    const failed = [areaResult, strandResult, subStrandResult, outcomeResult, departmentResult].find((result) => result.error);
    if (failed?.error) throw failed.error;
    setAreas(areaResult.data ?? []);
    setStrands(strandResult.data ?? []);
    setSubStrands(subStrandResult.data ?? []);
    setOutcomes(outcomeResult.data ?? []);
    setDepartments(departmentResult.data ?? []);
  }, [supabase]);

  useEffect(() => {
    let active = true;
    // Load persisted records after mount; state updates occur only after the network request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadCurriculum()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Curriculum records could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [loadCurriculum]);

  const selectedArea = areas.find((area) => area.id === selectedAreaId);
  const selectedStrand = strands.find((strand) => strand.id === selectedStrandId);
  const selectedSubStrand = subStrands.find((item) => item.id === selectedSubStrandId);
  const visibleAreas = areas.filter((area) => {
    const query = filter.trim().toLowerCase();
    return !query || `${area.code} ${area.name} ${area.grade_level}`.toLowerCase().includes(query);
  });
  const visibleStrands = strands.filter((strand) => strand.learning_area_id === selectedAreaId);
  const visibleSubStrands = subStrands.filter((item) => item.strand_id === selectedStrandId);
  const visibleOutcomes = outcomes.filter((item) => item.sub_strand_id === selectedSubStrandId);

  function chooseArea(area: LearningArea) {
    setSelectedAreaId(area.id);
    setSelectedStrandId('');
    setSelectedSubStrandId('');
    setEditingAreaId(area.id);
    setAreaCode(area.code);
    setAreaName(area.name);
    setGradeLevel(area.grade_level);
    setDepartmentId(area.department_id ?? '');
    setEditingStrandId('');
    setEditingSubStrandId('');
    setEditingOutcomeId('');
  }

  function chooseStrand(strand: Strand) {
    setSelectedStrandId(strand.id);
    setSelectedSubStrandId('');
    setEditingStrandId(strand.id);
    setStrandName(strand.name);
    setStrandDescription(strand.description ?? '');
    setStrandOrder(String(strand.sort_order));
    setEditingSubStrandId('');
    setEditingOutcomeId('');
  }

  function chooseSubStrand(item: SubStrand) {
    setSelectedSubStrandId(item.id);
    setEditingSubStrandId(item.id);
    setSubStrandName(item.name);
    setSubStrandDescription(item.description ?? '');
    setSubStrandOrder(String(item.sort_order));
    setEditingOutcomeId('');
  }

  function clearNotice() {
    setError('');
    setNotice('');
  }

  async function saveRecord(
    event: FormEvent<HTMLFormElement>,
    insert: Mutation,
    update: Mutation,
    isEditing: boolean,
    successText: string,
  ) {
    event.preventDefault();
    setBusy(true);
    clearNotice();
    try {
      const result = await (isEditing ? update() : insert());
      if (result.error) throw new Error(result.error.message);
      setNotice(successText);
      await loadCurriculum();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'The curriculum record could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  function newArea() {
    setEditingAreaId('');
    setAreaCode('');
    setAreaName('');
    setGradeLevel('Grade 7');
    setDepartmentId('');
    setSelectedAreaId('');
    setSelectedStrandId('');
    setSelectedSubStrandId('');
  }

  function newStrand() {
    setEditingStrandId('');
    setStrandName('');
    setStrandDescription('');
    setStrandOrder('0');
    setSelectedStrandId('');
    setSelectedSubStrandId('');
  }

  function newSubStrand() {
    setEditingSubStrandId('');
    setSubStrandName('');
    setSubStrandDescription('');
    setSubStrandOrder('0');
    setSelectedSubStrandId('');
  }

  function newOutcome() {
    setEditingOutcomeId('');
    setOutcomeCode('');
    setOutcomeDescription('');
  }

  const inputField = (label: string, value: string, onChange: (value: string) => void, required = true, maxLength = 200, type = 'text') => (
    <label className="block text-xs font-semibold text-slate-700">{label}
      <input className={fieldClass} type={type} min={type === 'number' ? 0 : undefined} step={type === 'number' ? 1 : undefined} value={value} onChange={(event) => onChange(event.target.value)} required={required} maxLength={type === 'text' ? maxLength : undefined} />
    </label>
  );

  if (loading) {
    return <main className="min-h-screen bg-mist p-8"><p role="status" className="mx-auto max-w-6xl text-sm text-slate-600">Loading authorised curriculum records…</p></main>;
  }

  return (
    <main className="min-h-screen bg-mist px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1600px]">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Academics Admin · Curriculum</p>
            <h1 className="mt-2 text-2xl font-extrabold text-navy">CBE curriculum structures</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">Maintain school curriculum records from learning areas through strands, sub-strands and specific learning outcomes. No curriculum content is preloaded or invented.</p>
          </div>
          <Link href="/academics-admin" className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-navy">Back to Academics</Link>
        </div>

        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</p>}

        <section className="grid gap-4 xl:grid-cols-4">
          <article className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-navy">Learning areas</h2>
              <button type="button" onClick={newArea} className="text-xs font-bold text-amber-800 underline">New</button>
            </div>
            <label htmlFor="curriculum-filter" className="sr-only">Filter learning areas</label>
            <input id="curriculum-filter" className={fieldClass} placeholder="Filter by code, name or grade" value={filter} onChange={(event) => setFilter(event.target.value)} />
            <div className="mt-3 max-h-56 space-y-1 overflow-y-auto">
              {visibleAreas.map((area) => (
                <button key={area.id} type="button" onClick={() => chooseArea(area)} className={`w-full rounded-lg px-3 py-2 text-left text-sm ${area.id === selectedAreaId ? 'bg-navy text-white' : 'hover:bg-slate-100'}`}>
                  <span className="block font-semibold">{area.name}</span><span className="text-xs opacity-75">{area.code} · {area.grade_level}</span>
                </button>
              ))}
              {visibleAreas.length === 0 && <p className="px-2 py-3 text-xs text-slate-500">No matching learning areas.</p>}
            </div>
            <form onSubmit={(event) => void saveRecord(
              event,
              () => supabase.from('curriculum_learning_areas').insert({ code: areaCode.trim(), name: areaName.trim(), grade_level: gradeLevel, department_id: departmentId || null }).select('id').single(),
              () => supabase.from('curriculum_learning_areas').update({ code: areaCode.trim(), name: areaName.trim(), grade_level: gradeLevel, department_id: departmentId || null }).eq('id', editingAreaId).select('id').single(),
              Boolean(editingAreaId),
              'Learning area saved.',
            )} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
              <p className="text-xs font-bold uppercase text-slate-500">{editingAreaId ? 'Edit learning area' : 'Add learning area'}</p>
              {inputField('Code', areaCode, setAreaCode, true, 50)}
              {inputField('Name', areaName, setAreaName, true, 150)}
              <label className="block text-xs font-semibold text-slate-700">Grade
                <select className={fieldClass} value={gradeLevel} onChange={(event) => setGradeLevel(event.target.value)}>
                  {gradeLevels.map((grade) => <option key={grade}>{grade}</option>)}
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-700">Department (optional)
                <select className={fieldClass} value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
                  <option value="">Not assigned</option>
                  {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                </select>
              </label>
              <SaveButton busy={busy} text={editingAreaId ? 'Save area changes' : 'Add learning area'} />
            </form>
          </article>

          <CurriculumLevel
            title="Strands"
            subtitle={selectedArea?.name ?? 'Select a learning area'}
            records={visibleStrands.map((strand) => ({ id: strand.id, label: strand.name, detail: `Order ${strand.sort_order}` }))}
            selectedId={selectedStrandId}
            onSelect={(id) => {
              const strand = visibleStrands.find((item) => item.id === id);
              if (strand) chooseStrand(strand);
            }}
            onNew={newStrand}
            disabled={!selectedAreaId}
            form={<form onSubmit={(event) => void saveRecord(
              event,
              () => supabase.from('curriculum_strands').insert({ learning_area_id: selectedAreaId, name: strandName.trim(), description: strandDescription.trim() || null, sort_order: Number(strandOrder) }).select('id').single(),
              () => supabase.from('curriculum_strands').update({ name: strandName.trim(), description: strandDescription.trim() || null, sort_order: Number(strandOrder) }).eq('id', editingStrandId).select('id').single(),
              Boolean(editingStrandId),
              'Strand saved.',
            )} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
              <p className="text-xs font-bold uppercase text-slate-500">{editingStrandId ? 'Edit strand' : 'Add strand'}</p>
              {inputField('Name', strandName, setStrandName, true, 150)}
              <label className="block text-xs font-semibold text-slate-700">Description
                <textarea className={`${fieldClass} min-h-20 resize-y`} value={strandDescription} onChange={(event) => setStrandDescription(event.target.value)} maxLength={2000} />
              </label>
              {inputField('Display order', strandOrder, setStrandOrder, true, 6, 'number')}
              <SaveButton busy={busy} text={editingStrandId ? 'Save strand changes' : 'Add strand'} />
            </form>}
          />

          <CurriculumLevel
            title="Sub-strands"
            subtitle={selectedStrand?.name ?? 'Select a strand'}
            records={visibleSubStrands.map((item) => ({ id: item.id, label: item.name, detail: `Order ${item.sort_order}` }))}
            selectedId={selectedSubStrandId}
            onSelect={(id) => {
              const item = visibleSubStrands.find((candidate) => candidate.id === id);
              if (item) chooseSubStrand(item);
            }}
            onNew={newSubStrand}
            disabled={!selectedStrandId}
            form={<form onSubmit={(event) => void saveRecord(
              event,
              () => supabase.from('curriculum_sub_strands').insert({ strand_id: selectedStrandId, name: subStrandName.trim(), description: subStrandDescription.trim() || null, sort_order: Number(subStrandOrder) }).select('id').single(),
              () => supabase.from('curriculum_sub_strands').update({ name: subStrandName.trim(), description: subStrandDescription.trim() || null, sort_order: Number(subStrandOrder) }).eq('id', editingSubStrandId).select('id').single(),
              Boolean(editingSubStrandId),
              'Sub-strand saved.',
            )} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
              <p className="text-xs font-bold uppercase text-slate-500">{editingSubStrandId ? 'Edit sub-strand' : 'Add sub-strand'}</p>
              {inputField('Name', subStrandName, setSubStrandName, true, 150)}
              <label className="block text-xs font-semibold text-slate-700">Description
                <textarea className={`${fieldClass} min-h-20 resize-y`} value={subStrandDescription} onChange={(event) => setSubStrandDescription(event.target.value)} maxLength={2000} />
              </label>
              {inputField('Display order', subStrandOrder, setSubStrandOrder, true, 6, 'number')}
              <SaveButton busy={busy} text={editingSubStrandId ? 'Save sub-strand changes' : 'Add sub-strand'} />
            </form>}
          />

          <CurriculumLevel
            title="Learning outcomes"
            subtitle={selectedSubStrand?.name ?? 'Select a sub-strand'}
            records={visibleOutcomes.map((item) => ({ id: item.id, label: item.code || 'Uncoded outcome', detail: item.description }))}
            selectedId={editingOutcomeId}
            onSelect={(id) => {
              const item = visibleOutcomes.find((candidate) => candidate.id === id);
              if (item) {
                setEditingOutcomeId(item.id);
                setOutcomeCode(item.code ?? '');
                setOutcomeDescription(item.description);
              }
            }}
            onNew={newOutcome}
            disabled={!selectedSubStrandId}
            form={<form onSubmit={(event) => void saveRecord(
              event,
              () => supabase.from('curriculum_learning_outcomes').insert({ sub_strand_id: selectedSubStrandId, code: outcomeCode.trim() || null, description: outcomeDescription.trim() }).select('id').single(),
              () => supabase.from('curriculum_learning_outcomes').update({ code: outcomeCode.trim() || null, description: outcomeDescription.trim() }).eq('id', editingOutcomeId).select('id').single(),
              Boolean(editingOutcomeId),
              'Learning outcome saved.',
            )} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
              <p className="text-xs font-bold uppercase text-slate-500">{editingOutcomeId ? 'Edit outcome' : 'Add outcome'}</p>
              {inputField('Outcome code (optional)', outcomeCode, setOutcomeCode, false, 50)}
              <label className="block text-xs font-semibold text-slate-700">Specific learning outcome
                <textarea className={`${fieldClass} min-h-28 resize-y`} value={outcomeDescription} onChange={(event) => setOutcomeDescription(event.target.value)} required maxLength={4000} />
              </label>
              <SaveButton busy={busy} text={editingOutcomeId ? 'Save outcome changes' : 'Add learning outcome'} />
            </form>}
          />
        </section>
        <p className="mt-4 text-xs leading-5 text-slate-500">Curriculum records can be created and edited under database permissions. Deletion is intentionally unavailable because parent records cascade to subordinate curriculum. Official core competencies, values and P&amp;CI records are not yet represented in the existing schema.</p>
      </div>
    </main>
  );
}

function CurriculumLevel({
  title,
  subtitle,
  records,
  selectedId,
  onSelect,
  onNew,
  disabled,
  form,
}: {
  title: string;
  subtitle: string;
  records: Array<{ id: string; label: string; detail: string }>;
  selectedId: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  disabled: boolean;
  form: ReactNode;
}) {
  return (
    <article className={`rounded-2xl border border-slate-200 bg-white p-4 ${disabled ? 'opacity-60' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold text-navy">{title}</h2>
        <button type="button" disabled={disabled} onClick={onNew} className="text-xs font-bold text-amber-800 underline disabled:cursor-not-allowed">New</button>
      </div>
      <p className="mt-1 truncate text-xs text-slate-500">{subtitle}</p>
      <div className="mt-3 max-h-56 space-y-1 overflow-y-auto">
        {records.map((record) => (
          <button key={record.id} type="button" disabled={disabled} onClick={() => onSelect(record.id)} className={`w-full rounded-lg px-3 py-2 text-left ${record.id === selectedId ? 'bg-navy text-white' : 'hover:bg-slate-100'}`}>
            <span className="block text-sm font-semibold">{record.label}</span><span className="block truncate text-xs opacity-75">{record.detail}</span>
          </button>
        ))}
        {records.length === 0 && <p className="px-2 py-3 text-xs text-slate-500">{disabled ? 'Select the parent record first.' : 'No records yet.'}</p>}
      </div>
      <fieldset disabled={disabled} className="mt-1 disabled:pointer-events-none">{form}</fieldset>
    </article>
  );
}

function SaveButton({ busy, text }: { busy: boolean; text: string }) {
  return <button type="submit" disabled={busy} className="w-full rounded-lg bg-navy px-3 py-2.5 text-xs font-bold text-white disabled:opacity-60">{busy ? 'Saving…' : text}</button>;
}
