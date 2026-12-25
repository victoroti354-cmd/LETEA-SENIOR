'use client';

export default function PrintAdmissionLetter() {
  return <button type="button" onClick={() => window.print()} className="print:hidden rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white">Print / Save as PDF</button>;
}
