'use client';

import { useState, type FormEvent } from 'react';

export type AnnouncementRecord = {
  id: string;
  title: string;
  body: string;
  audience: string;
  published_at: string | null;
  created_at: string;
};

const inputClass = 'mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10';

async function submitAnnouncementRequest(payload: Record<string, unknown>) {
  const response = await fetch('/api/system-admin/announcements', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = await response.json() as { announcement?: AnnouncementRecord; error?: string; success?: boolean };
  if (!response.ok) throw new Error(result.error || 'Announcement request failed.');
  return result;
}

export default function AnnouncementsManager({ initialAnnouncements }: { initialAnnouncements: AnnouncementRecord[] }) {
  const [announcements, setAnnouncements] = useState(initialAnnouncements);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [publishNow, setPublishNow] = useState(true);

  async function createAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    const form = event.currentTarget;
    const formData = new FormData(form);
    try {
      const result = await submitAnnouncementRequest({
        operation: 'create',
        title: formData.get('title'),
        body: formData.get('body'),
        audience: formData.get('audience'),
        publish: publishNow,
      });
      if (!result.announcement) throw new Error('The server did not return the saved announcement.');
      const created = result.announcement;
      setAnnouncements((current) => [created, ...current]);
      setMessage(publishNow ? 'Announcement published to the public website.' : 'Announcement saved as a draft.');
      form.reset();
      setPublishNow(true);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Announcement could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  async function togglePublished(announcement: AnnouncementRecord) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await submitAnnouncementRequest({
        operation: 'publish',
        id: announcement.id,
        published: !announcement.published_at,
      });
      if (!result.announcement) throw new Error('The server did not return the updated announcement.');
      const updated = result.announcement;
      setAnnouncements((current) => current.map((item) => item.id === updated.id ? updated : item));
      setMessage(updated.published_at ? 'Announcement published to the public website.' : 'Announcement returned to drafts.');
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Announcement status could not be updated.');
    } finally {
      setBusy(false);
    }
  }

  async function removeAnnouncement(announcement: AnnouncementRecord) {
    if (!window.confirm(`Delete "${announcement.title}"? This will remove it from the public website.`)) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await submitAnnouncementRequest({ operation: 'delete', id: announcement.id });
      setAnnouncements((current) => current.filter((item) => item.id !== announcement.id));
      setMessage('Announcement deleted.');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Announcement could not be deleted.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">School communications</p>
        <h1 className="mt-2 text-2xl font-extrabold text-navy sm:text-3xl">Website announcements</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Published notices for “Everyone” appear on the public homepage and News &amp; Events page without requiring sign-in.</p>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold text-navy">Add an announcement</h2>
        <form onSubmit={(event) => void createAnnouncement(event)} className="mt-5 space-y-4">
          <label className="block text-sm font-semibold text-slate-700">Title<input name="title" required minLength={3} maxLength={160} className={inputClass} /></label>
          <label className="block text-sm font-semibold text-slate-700">Message<textarea name="body" required minLength={5} maxLength={5000} rows={5} className={inputClass} /></label>
          <label className="block text-sm font-semibold text-slate-700">Who can see it?
            <select name="audience" defaultValue="all" className={inputClass}>
              <option value="all">Everyone (public website)</option>
              <option value="students">Students</option>
              <option value="parents">Parents</option>
              <option value="teachers">Teachers</option>
              <option value="staff">Staff</option>
            </select>
          </label>
          <label className="flex items-start gap-3 text-sm text-slate-700"><input type="checkbox" checked={publishNow} onChange={(event) => setPublishNow(event.target.checked)} className="mt-1 h-4 w-4 rounded border-slate-300 accent-amber-700" /><span><span className="font-semibold">Publish immediately</span><span className="mt-1 block text-xs text-slate-500">When “Everyone” is selected, this makes the announcement visible without sign-in.</span></span></label>
          {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
          {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
          <button type="submit" disabled={busy} className="rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60">{busy ? 'Saving…' : publishNow ? 'Publish announcement' : 'Save draft'}</button>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold text-navy">Recent announcements</h2>
        <div className="mt-4 divide-y divide-slate-100">
          {announcements.length ? announcements.map((item) => <article key={item.id} className="flex flex-wrap items-start justify-between gap-4 py-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-slate-900">{item.title}</h3><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${item.published_at ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{item.published_at ? 'Published' : 'Draft'}</span><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold capitalize text-blue-800">{item.audience === 'all' ? 'Everyone' : item.audience}</span></div>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.body}</p>
              <time className="mt-2 block text-xs text-slate-500" dateTime={item.created_at}>{new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.created_at))}</time>
            </div>
            <div className="flex shrink-0 gap-2">
              <button type="button" disabled={busy} onClick={() => void togglePublished(item)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-navy hover:bg-slate-50 disabled:opacity-50">{item.published_at ? 'Unpublish' : 'Publish'}</button>
              <button type="button" disabled={busy} onClick={() => void removeAnnouncement(item)} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-800 hover:bg-red-50 disabled:opacity-50">Delete</button>
            </div>
          </article>) : <p className="py-6 text-sm text-slate-500">No announcements yet. Add one above to share an update.</p>}
        </div>
      </section>
    </div>
  );
}
