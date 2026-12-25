import Link from 'next/link';

export default function PortalConfigurationNotice({ portal }: { portal: 'Teacher' | 'Student' }) {
  return (
    <main className="grid min-h-screen place-items-center bg-mist px-4 py-10">
      <section className="max-w-xl rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-extrabold text-navy">{portal} portal unavailable</h1>
        <p role="alert" className="mt-3 text-sm leading-6 text-slate-600">
          This portal needs a configured Supabase connection. Demo records are not shown in place of school data.
        </p>
        <Link href="/login" className="mt-5 inline-block rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white">Return to login</Link>
      </section>
    </main>
  );
}
