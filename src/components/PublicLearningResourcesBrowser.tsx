'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';

export type PublicResourceCard = {
  id: string;
  title: string;
  description: string;
  resource_type: string;
  grade_level: string;
  subject_name: string;
  topic: string | null;
  file_name: string;
  file_size_bytes: number;
  published_at: string;
};

const typeLabels: Record<string, string> = {
  notes: 'Learning notes',
  revision: 'Revision',
  questions: 'Revision questions',
  exam_preparation: 'Exam preparation',
  assignment: 'Assignments',
  guide: 'Guides',
  other: 'Other resources',
};

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function PublicLearningResourcesBrowser({ resources }: { resources: PublicResourceCard[] }) {
  const [query, setQuery] = useState('');
  const [grade, setGrade] = useState('');
  const [subject, setSubject] = useState('');
  const [type, setType] = useState('');
  const [sort, setSort] = useState('newest');
  const grades = useMemo(() => Array.from(new Set(resources.map((resource) => resource.grade_level))).sort(), [resources]);
  const subjects = useMemo(() => Array.from(new Set(resources.map((resource) => resource.subject_name))).sort(), [resources]);
  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return resources.filter((resource) => {
      const matchesSearch = !search || [resource.title, resource.description, resource.subject_name, resource.topic, resource.grade_level, ...resource.title.split(/\s+/)]
        .some((value) => value?.toLowerCase().includes(search));
      return matchesSearch && (!grade || resource.grade_level === grade)
        && (!subject || resource.subject_name === subject)
        && (!type || resource.resource_type === type);
    }).sort((first, second) => sort === 'oldest'
      ? first.published_at.localeCompare(second.published_at)
      : first.published_at.localeCompare(second.published_at) * -1);
  }, [resources, query, grade, subject, type, sort]);

  return (
    <div>
      <form className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:grid-cols-2 xl:grid-cols-5" onSubmit={(event) => event.preventDefault()}>
        <label className="grid gap-1 text-xs font-bold text-slate-700 xl:col-span-2">Search resources<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Title, subject, topic or keyword" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
        <label className="grid gap-1 text-xs font-bold text-slate-700">Grade<select value={grade} onChange={(event) => setGrade(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="">All grades</option>{grades.map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="grid gap-1 text-xs font-bold text-slate-700">Subject<select value={subject} onChange={(event) => setSubject(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="">All subjects</option>{subjects.map((value) => <option key={value}>{value}</option>)}</select></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1 text-xs font-bold text-slate-700">Type<select value={type} onChange={(event) => setType(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="">All types</option>{Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="grid gap-1 text-xs font-bold text-slate-700">Sort<select value={sort} onChange={(event) => setSort(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"><option value="newest">Newest</option><option value="oldest">Oldest</option></select></label>
        </div>
      </form>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
        <p>{filtered.length} published {filtered.length === 1 ? 'resource' : 'resources'} · Free downloads, no login required.</p>
        {(query || grade || subject || type) && <button type="button" onClick={() => { setQuery(''); setGrade(''); setSubject(''); setType(''); }} className="font-bold text-navy underline">Clear filters</button>}
      </div>

      {!filtered.length ? <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">{resources.length ? 'No resources match those filters.' : 'Public learning resources will appear here after they have been reviewed and published.'}</p> : (
        <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((resource) => (
            <article key={resource.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
              <p className="text-xs font-bold uppercase tracking-wide text-amber-800">{typeLabels[resource.resource_type] ?? 'Learning resource'}</p>
              <h2 className="mt-2 text-lg font-bold text-navy">{resource.title}</h2>
              <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">{resource.description || 'Free learning material published by LETEA Senior School.'}</p>
              <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-100 pt-4 text-xs">
                <div><dt className="text-slate-500">Grade</dt><dd className="mt-0.5 font-semibold text-slate-800">{resource.grade_level}</dd></div>
                <div><dt className="text-slate-500">Subject</dt><dd className="mt-0.5 font-semibold text-slate-800">{resource.subject_name}</dd></div>
                {resource.topic && <div><dt className="text-slate-500">Topic</dt><dd className="mt-0.5 font-semibold text-slate-800">{resource.topic}</dd></div>}
                <div><dt className="text-slate-500">File</dt><dd className="mt-0.5 font-semibold text-slate-800">{resource.file_name.split('.').pop()?.toUpperCase()} · {formatBytes(resource.file_size_bytes)}</dd></div>
              </dl>
              <p className="mt-3 text-xs text-slate-500">Published {new Date(resource.published_at).toLocaleDateString('en-KE')}</p>
              <div className="mt-auto flex gap-2 pt-5">
                <Link href={`/learning-resources/${resource.id}`} className="flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-center text-xs font-bold text-navy hover:bg-slate-50">Details</Link>
                <a href={`/api/public-learning-resources/${resource.id}/download`} className="flex-1 rounded-lg bg-navy px-3 py-2.5 text-center text-xs font-bold text-white hover:bg-slate-800">Download</a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
