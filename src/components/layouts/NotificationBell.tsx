'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, LoaderCircle, Megaphone, X } from 'lucide-react';

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
};

type Inbox = {
  notifications: NotificationItem[];
  unreadCount: number;
};

export default function NotificationBell({ unreadCount }: { unreadCount: number | null }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(unreadCount ?? 0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: MouseEvent | KeyboardEvent) {
      if (event instanceof KeyboardEvent && event.key === 'Escape') setOpen(false);
      if (event instanceof MouseEvent && !containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', dismiss);
    document.addEventListener('keydown', dismiss);
    return () => {
      document.removeEventListener('mousedown', dismiss);
      document.removeEventListener('keydown', dismiss);
    };
  }, [open]);

  async function loadInbox() {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/notifications/inbox', { credentials: 'same-origin', cache: 'no-store' });
      const result = await response.json() as Inbox & { error?: string };
      if (!response.ok) throw new Error(result.error || 'Notifications could not be loaded.');
      setItems(result.notifications);
      setUnread(result.unreadCount);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Notifications could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  async function markRead(notificationId?: string) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/notifications/inbox', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(notificationId ? { notificationId } : { markAll: true }),
      });
      const result = await response.json() as Inbox & { error?: string };
      if (!response.ok) throw new Error(result.error || 'Notifications could not be updated.');
      setItems(result.notifications);
      setUnread(result.unreadCount);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Notifications could not be updated.');
    } finally {
      setBusy(false);
    }
  }

  function toggle() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) void loadInbox();
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        aria-controls="notification-popover"
        title="Notifications"
        onClick={toggle}
        className="relative grid h-9 w-9 place-items-center rounded-lg border border-[#647A8D] text-white hover:bg-[#243F58]"
      >
        <Bell size={16} />
        {unread > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-red-600 px-1 text-center text-[9px] font-bold leading-4 text-white">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && <section id="notification-popover" aria-label="Recent notifications" className="absolute right-0 top-12 z-50 w-[min(92vw,400px)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <header className="flex items-center justify-between border-b border-gold bg-[#F8F4EB] px-4 py-3">
          <div><h2 className="text-sm font-bold text-navy">Notifications</h2><p className="text-xs text-slate-500">{unread} unread</p></div>
          <div className="flex items-center gap-1">
            {unread > 0 && <button type="button" disabled={busy} onClick={() => void markRead()} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-navy hover:bg-slate-50 disabled:opacity-50"><CheckCheck size={14} /> Read all</button>}
            <button type="button" onClick={() => setOpen(false)} aria-label="Close notifications" className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><X size={16} /></button>
          </div>
        </header>
        {error && <p role="alert" className="m-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-800">{error}</p>}
        <div className="max-h-[min(60vh,480px)] overflow-y-auto">
          {loading ? <p role="status" className="flex items-center justify-center gap-2 p-8 text-sm text-slate-500"><LoaderCircle size={16} className="animate-spin" /> Loading notifications…</p>
            : items.length ? <ul className="divide-y divide-slate-100">{items.map((item) => <li key={item.id} className={`px-4 py-3 ${item.read_at ? '' : 'bg-amber-50/50'}`}>
              <div className="flex items-start gap-2">
                {!item.read_at && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-amber-600" />}
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-slate-800">{item.title}</h3>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-600">{item.body}</p>
                  <time className="mt-2 block text-[10px] text-slate-500" dateTime={item.created_at}>{new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.created_at))}</time>
                </div>
                {!item.read_at && <button type="button" disabled={busy} onClick={() => void markRead(item.id)} className="shrink-0 rounded-md px-2 py-1 text-[10px] font-bold text-navy hover:bg-white disabled:opacity-50">Read</button>}
              </div>
            </li>)}</ul>
              : <div className="px-5 py-8 text-center"><Bell size={22} className="mx-auto text-slate-400" /><p className="mt-2 text-sm font-bold text-slate-800">You’re all caught up</p><p className="mt-1 text-xs text-slate-500">New account notifications will appear here.</p></div>}
        </div>
        <footer className="flex items-center justify-between border-t border-gold px-4 py-3">
          <Link href="/news" onClick={() => setOpen(false)} className="inline-flex items-center gap-1 text-xs font-semibold text-navy hover:underline"><Megaphone size={14} /> Public school updates</Link>
          <span className="text-[10px] text-slate-500">Latest 8 account updates</span>
        </footer>
      </section>}
    </div>
  );
}
