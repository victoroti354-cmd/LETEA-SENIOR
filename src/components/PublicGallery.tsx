'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

type GalleryImage = {
  id: string;
  title: string;
  category: string | null;
  signedMediaUrl: string | null;
  mediaUrl: string | null;
  alt: string | null;
};

export default function PublicGallery({ images }: { images: GalleryImage[] }) {
  const categories = ['All images', ...Array.from(new Set(images.map((image) => image.category).filter((value): value is string => !!value)))];
  const [category, setCategory] = useState('All images');
  const [selected, setSelected] = useState<GalleryImage | null>(null);
  const filtered = category === 'All images' ? images : images.filter((image) => image.category === category);

  useEffect(() => {
    if (!selected) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setSelected(null);
    }
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selected]);

  if (!images.length) return <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">School-approved gallery photographs and videos will appear here when published.</p>;

  return <>
    <div className="flex flex-wrap gap-2" aria-label="Filter gallery images">
      {categories.map((item) => <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)} className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${category === item ? 'border-navy bg-navy text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-navy hover:text-navy'}`}>{item}</button>)}
    </div>
    <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {filtered.map((image) => <article key={image.id} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-soft transition hover:-translate-y-1 hover:shadow-lg">
        {image.signedMediaUrl && <button type="button" onClick={() => setSelected(image)} aria-label={`View ${image.title}`} className="block w-full"><div role="img" aria-label={image.alt || image.title} className="aspect-[4/3] bg-cover bg-center transition duration-500 group-hover:scale-[1.02]" style={{ backgroundImage: `linear-gradient(0deg, rgba(20,43,67,.28), transparent 50%), url("${image.signedMediaUrl}")` }} /></button>}
        <div className="flex items-center justify-between gap-3 p-4"><div><h2 className="font-bold text-navy">{image.title}</h2><p className="mt-1 text-xs text-slate-500">{image.category || 'School gallery'}</p></div>{image.mediaUrl ? <a href={image.mediaUrl} target="_blank" rel="noreferrer" className="text-xs font-bold text-amber-800 hover:underline">Watch</a> : <button type="button" onClick={() => setSelected(image)} className="text-xs font-bold text-amber-800 hover:underline">View</button>}</div>
      </article>)}
    </div>
    {selected && <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/85 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="gallery-dialog-title" className="relative w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl">
        <button type="button" onClick={() => setSelected(null)} aria-label="Close image preview" className="absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full bg-white/95 text-slate-800 shadow hover:bg-white"><X size={20} /></button>
        {selected.signedMediaUrl && <div role="img" aria-label={selected.alt || selected.title} className="aspect-[4/3] max-h-[72vh] bg-cover bg-center" style={{ backgroundImage: `url("${selected.signedMediaUrl}")` }} />}
        <div className="flex flex-wrap items-center justify-between gap-3 p-5"><div><h2 id="gallery-dialog-title" className="font-bold text-navy">{selected.title}</h2>{selected.alt && <p className="mt-1 text-xs text-slate-500">{selected.alt}</p>}</div><span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900">LETEA SENIOR SCHOOL</span></div>
      </section>
    </div>}
  </>;
}
