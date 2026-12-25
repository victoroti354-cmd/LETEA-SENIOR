import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function PortalBackLink({ href }: { href: '/teacher' | '/student' }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-navy hover:bg-slate-50"
    >
      <ArrowLeft size={16} aria-hidden="true" />
      Back to portal
    </Link>
  );
}
