import Link from 'next/link';
import SchoolLogo from '@/components/SchoolLogo';
import { getPublicWebsiteSettings } from '@/lib/website-content';
import { schoolIdentity } from '@/lib/school-config';

const exploreLinks = [
  ['Home', '/'],
  ['About the school', '/about'],
  ['Academics', '/academics'],
  ['Student life', '/student-life'],
  ['Facilities', '/facilities'],
  ['Admissions', '/admissions'],
  ['News & events', '/news'],
  ['Gallery', '/gallery'],
  ['Learning Resources', '/learning-resources'],
];

export default async function Footer() {
  const settings = await getPublicWebsiteSettings();
  const schoolName = settings?.school_name || schoolIdentity.name;
  const telephone = settings?.telephone || schoolIdentity.telephone;
  const email = settings?.email || schoolIdentity.email;
  const postalAddress = settings?.postal_address || schoolIdentity.postalAddress;
  const socialLinks = Object.entries(settings?.social_links ?? {}).filter(([, url]) => !!url);
  return (
    <footer className="bg-navy text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 md:grid-cols-[1.3fr_.8fr_.9fr]">
        <div>
          <Link href="/" className="inline-flex items-center gap-3">
            <SchoolLogo height={48} />
            <span><span className="block font-extrabold tracking-wide">{schoolName}</span><span className="block text-[9px] font-bold tracking-[.2em] text-slate-300">SENIOR SCHOOL</span></span>
          </Link>
          <p className="mt-5 max-w-sm text-sm font-semibold leading-7 text-amber-200">{settings?.footer_text || schoolIdentity.motto}</p>
        </div>
        <div>
          <h2 className="text-sm font-bold text-amber-200">Explore</h2>
          <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 text-sm text-slate-300">{exploreLinks.map(([label, url]) => <Link key={url} href={url} className="transition hover:text-white">{label}</Link>)}</div>
        </div>
        <div>
          <h2 className="text-sm font-bold text-amber-200">Get in touch</h2>
          <address className="mt-4 space-y-2 text-sm not-italic leading-6 text-slate-300">
            <p><a href={`tel:${telephone}`} className="hover:text-white">{telephone}</a></p>
            <p><a href={`mailto:${email}`} className="break-all hover:text-white">{email}</a></p>
            <p>{postalAddress}</p>
            {socialLinks.map(([platform, url]) => <p key={platform}><a href={url} target="_blank" rel="noreferrer" className="capitalize hover:text-white">{platform}</a></p>)}
          </address>
          <Link href="/contact" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">Contact the school</Link>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-5 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {schoolName}. All rights reserved.</p>
          <p>With knowledge, we soar</p>
        </div>
      </div>
    </footer>
  );
}
