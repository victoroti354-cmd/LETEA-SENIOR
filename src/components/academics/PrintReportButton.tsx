'use client';

export default function PrintReportButton() {
  return <button type="button" onClick={() => window.print()} className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white print:hidden">Print / Save as PDF</button>;
}
