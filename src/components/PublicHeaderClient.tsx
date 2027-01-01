'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import SchoolLogo from '@/components/SchoolLogo';
import { useBrowserPathname } from '@/lib/use-browser-pathname';

const links = [
  ['About', '/about', 'about'],
  ['Academics', '/academics', 'academics'],
  ['Student life', '/student-life', 'student-life'],
  ['Facilities', '/facilities', 'facilities'],
  ['Admissions', '/admissions', 'admissions'],
  ['News & events', '/news', 'news'],
  ['Gallery', '/gallery', 'gallery'],
  ['Learning Resources', '/learning-resources', 'learning-resources'],
  ['Contact', '/contact', 'contact'],
] as const;

export default function PublicHeaderClient({
  navigationVisibility,
  logoSrc,
}: {
  navigationVisibility: Record<string, boolean>;
  logoSrc?: string;
}) {
  const pathname = useBrowserPathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const visibleLinks = links.filter(([, , key]) => navigationVisibility[key] !== false);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5">
        <Link href="/" className="flex items-center gap-3" aria-label="LETEA Senior School home" onClick={() => setMenuOpen(false)}>
          <SchoolLogo height={48} src={logoSrc} />
          <div><div className="font-extrabold tracking-wide text-navy">LETEA</div><div className="text-[9px] font-bold tracking-[.2em] text-slate-500">SENIOR SCHOOL</div></div>
        </Link>
        <nav aria-label="Main navigation" className="hidden items-center gap-5 text-[13px] font-semibold text-slate-600 xl:flex">
          {visibleLinks.map(([label, url]) => <Link key={url} href={url} aria-current={pathname === url ? 'page' : undefined} className={`nav-link transition hover:text-amber-800 ${pathname === url ? 'text-navy after:scale-x-100' : ''}`}>{label}</Link>)}
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/login" className="button-gold rounded-full px-5 py-2.5 text-xs font-bold text-navy">Login</Link>
          <button type="button" className="grid h-10 w-10 place-items-center rounded-full border border-slate-200 text-navy xl:hidden" aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menuOpen} aria-controls="mobile-navigation" onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </div>
      <nav id="mobile-navigation" aria-label="Mobile navigation" aria-hidden={!menuOpen} className={`${menuOpen ? 'fixed' : 'hidden'} right-3 top-[76px] z-40 w-[min(18rem,calc(100vw-1.5rem))] max-h-[min(28rem,calc(100dvh-5.5rem))] overflow-y-auto rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-[0_16px_30px_rgba(20,43,67,.14)] sm:right-5 sm:px-4 xl:hidden`}>
        <div className="grid gap-1">
          {visibleLinks.map(([label, url]) => <Link key={url} href={url} aria-current={pathname === url ? 'page' : undefined} onClick={() => setMenuOpen(false)} className={`rounded-lg px-3 py-2.5 text-sm font-semibold hover:bg-mist hover:text-navy ${pathname === url ? 'bg-mist text-navy' : 'text-slate-700'}`}>{label}</Link>)}
          <Link href="/login" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-semibold text-navy hover:bg-mist">Login</Link>
        </div>
      </nav>
    </header>
  );
}
