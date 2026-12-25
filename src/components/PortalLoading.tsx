export default function PortalLoading({ portal = 'School' }: { portal?: string }) {
  const workspaceName = portal === 'School' ? 'school workspace' : `${portal} Portal`;
  return (
    <main
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={`Loading ${portal} workspace`}
      className="min-h-screen bg-[#F5F7F9]"
    >
      <span className="sr-only">Loading {portal} workspace. Please wait.</span>
      <div aria-hidden="true" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex items-center gap-4 rounded-2xl bg-navy px-5 py-4 shadow-sm">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/15 text-lg font-extrabold text-white">L</div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-200">LETTEA SENIOR SCHOOL</p>
            <p className="mt-1 text-sm font-semibold text-white/90">Opening {workspaceName}…</p>
          </div>
          <div className="hidden h-9 w-28 animate-pulse rounded-lg bg-white/15 sm:block" />
        </header>

        <section className="mt-8">
          <div className="h-7 w-64 max-w-full animate-pulse rounded-md bg-slate-200" />
          <div className="mt-3 h-4 w-96 max-w-full animate-pulse rounded bg-slate-200" />
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {['one', 'two', 'three', 'four'].map((card) => (
              <div key={card} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
                <div className="mt-4 h-7 w-16 animate-pulse rounded bg-slate-200" />
                <div className="mt-3 h-3 w-32 animate-pulse rounded bg-slate-100" />
              </div>
            ))}
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="h-5 w-44 animate-pulse rounded bg-slate-200" />
            <div className="h-9 w-28 animate-pulse rounded-lg bg-slate-100" />
          </div>
          <div className="mt-4 space-y-4">
            {['row-one', 'row-two', 'row-three', 'row-four'].map((row) => (
              <div key={row} className="grid grid-cols-3 gap-4">
                <div className="h-4 animate-pulse rounded bg-slate-100" />
                <div className="h-4 animate-pulse rounded bg-slate-100" />
                <div className="h-4 animate-pulse rounded bg-slate-100" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
