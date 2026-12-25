'use client';

import { useState } from 'react';

type SubjectOption = { id: string; name: string; code?: string | null };

export default function SubjectMultiSelect({
  name,
  subjects,
  emptyLabel = 'No subjects available',
}: {
  name: string;
  subjects: SubjectOption[];
  emptyLabel?: string;
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const allSelected = subjects.length > 0 && selectedIds.length === subjects.length;

  function toggleSubject(subjectId: string) {
    setSelectedIds((current) => current.includes(subjectId)
      ? current.filter((id) => id !== subjectId)
      : [...current, subjectId]);
  }

  return (
    <details className="group relative">
      <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal marker:hidden">
        <span>{selectedIds.length ? `${selectedIds.length} subject${selectedIds.length === 1 ? '' : 's'} selected` : subjects.length ? 'Select subjects' : emptyLabel}</span>
        <span aria-hidden="true" className="text-slate-500 transition group-open:rotate-180">v</span>
      </summary>
      {subjects.length > 0 && <div className="absolute z-20 mt-1 max-h-64 w-full min-w-64 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
        <label className="flex cursor-pointer items-center gap-2 rounded-md border-b border-slate-100 px-2 py-2 text-sm font-semibold text-navy">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={(event) => setSelectedIds(event.target.checked ? subjects.map((subject) => subject.id) : [])}
          />
          Select all subjects
        </label>
        {subjects.map((subject) => <label key={subject.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-slate-50">
          <input
            type="checkbox"
            name={name}
            value={subject.id}
            checked={selectedIds.includes(subject.id)}
            onChange={() => toggleSubject(subject.id)}
          />
          <span>{subject.name}{subject.code ? ` (${subject.code})` : ''}</span>
        </label>)}
      </div>}
    </details>
  );
}
