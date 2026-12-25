import Link from 'next/link';
import Image from 'next/image';
import PrintAdmissionLetter from '@/components/admissions/PrintAdmissionLetter';
import { schoolIdentity } from '@/lib/school-config';
import { requireSchoolRole } from '@/lib/supabase/auth';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

export default async function AdmissionLetterPage({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = await params;
  const { supabase } = await requireSchoolRole(['admissions_admin']);
  if (!uuidPattern.test(applicationId)) return <p className="p-8 text-rose-800">Admission letter not found.</p>;
  const { data: application, error } = await supabase.from('admission_applications').select('id,application_number,applicant_name,academic_year,admission_number,status,student_id,application_details').eq('id', applicationId).maybeSingle();
  if (error || !application || application.status !== 'admitted' || !application.student_id) return <main className="p-8"><p role="alert" className="text-sm text-rose-800">An admission letter is available only after enrollment is complete{error ? `: ${error.message}` : '.'}</p></main>;
  const [studentResult, letterResult] = await Promise.all([
    supabase.from('students').select('first_name,last_name,class_id').eq('id', application.student_id).single(),
    supabase.from('admission_letter_records').select('letter_reference,issued_at').eq('application_id', application.id).maybeSingle(),
  ]);
  if (studentResult.error || letterResult.error || !studentResult.data || !letterResult.data) return <main className="p-8"><p role="alert" className="text-sm text-rose-800">The admission letter record is incomplete. Contact technical support before issuing a replacement.</p></main>;
  const classResult = studentResult.data.class_id ? await supabase.from('classes').select('name,grade_level,academic_year_id').eq('id', studentResult.data.class_id).maybeSingle() : { data: null, error: null };
  if (classResult.error || !classResult.data) return <main className="p-8"><p role="alert" className="text-sm text-rose-800">The student class placement could not be verified.</p></main>;
  const yearResult = await supabase.from('academic_years').select('name').eq('id', classResult.data.academic_year_id).single();
  if (yearResult.error) return <main className="p-8"><p role="alert" className="text-sm text-rose-800">The academic year could not be verified: {yearResult.error.message}</p></main>;
  const detail = application.application_details && typeof application.application_details === 'object' && !Array.isArray(application.application_details)
    ? application.application_details as Record<string, unknown> : {};

  return (
    <main className="min-h-screen bg-mist px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden"><Link href="/admissions-admin/letters" className="text-sm font-bold text-navy underline">← Admission letters</Link><PrintAdmissionLetter /></div>
        <article className="min-h-[10in] rounded-lg border border-slate-200 bg-white p-8 shadow-sm print:min-h-0 print:border-0 print:p-0 print:shadow-none sm:p-12">
          <header className="border-b-2 border-navy pb-6 text-center">
            <Image src={schoolIdentity.crestPath} alt={`${schoolIdentity.name} crest`} width={88} height={88} className="mx-auto mb-3 h-20 w-20 object-contain" priority />
            <p className="text-xs font-bold uppercase tracking-[.2em] text-amber-800">{schoolIdentity.name}</p>
            <p className="mt-1 text-xs text-slate-600">{schoolIdentity.motto} · {schoolIdentity.postalAddress}</p>
            <p className="mt-1 text-xs text-slate-600">Tel: {schoolIdentity.telephone} · Email: {schoolIdentity.email}</p>
            <h1 className="mt-3 text-2xl font-extrabold text-navy">Letter of Admission</h1>
            <p className="mt-2 text-sm text-slate-600">Reference: {letterResult.data.letter_reference}</p>
          </header>
          <div className="mt-8 flex justify-between gap-4 text-sm"><p>Date: {new Date(letterResult.data.issued_at).toLocaleDateString('en-KE')}</p><p className="font-mono">Application: {application.application_number}</p></div>
          <p className="mt-8 text-sm">Dear Parent / Guardian,</p>
          <p className="mt-4 text-sm leading-7">We are pleased to confirm the admission of <strong>{studentResult.data.first_name} {studentResult.data.last_name}</strong> to {schoolIdentity.name}.</p>
          <dl className="mt-6 grid gap-4 rounded-xl bg-slate-50 p-5 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-slate-500">Admission number</dt><dd className="mt-1 font-mono font-bold">{application.admission_number}</dd></div>
            <div><dt className="text-xs text-slate-500">Grade</dt><dd className="mt-1 font-semibold">{classResult.data.grade_level ?? 'Not recorded'}</dd></div>
            <div><dt className="text-xs text-slate-500">Class / stream</dt><dd className="mt-1 font-semibold">{classResult.data.name}</dd></div>
            <div><dt className="text-xs text-slate-500">Academic year</dt><dd className="mt-1 font-semibold">{yearResult.data.name}</dd></div>
            <div><dt className="text-xs text-slate-500">Requested term</dt><dd className="mt-1 font-semibold">{typeof detail.admission_term === 'string' ? detail.admission_term : 'To be confirmed'}</dd></div>
          </dl>
          <h2 className="mt-8 font-bold text-navy">Reporting and joining requirements</h2>
          <p className="mt-2 text-sm leading-7">Please contact the school at {schoolIdentity.telephone} or {schoolIdentity.email} to confirm the reporting date, joining instructions, and any outstanding documents. Financial arrangements should be confirmed with the Finance Office.</p>
          <p className="mt-6 text-sm leading-7">We look forward to welcoming your learner to our school community.</p>
          <div className="mt-12 grid gap-8 sm:grid-cols-2">
            <div className="border-t border-slate-400 pt-2 text-sm">Principal / Authorized Officer</div>
            <div className="border-t border-slate-400 pt-2 text-sm">Parent / Guardian acknowledgement</div>
          </div>
          <footer className="mt-10 border-t border-slate-200 pt-4 text-center text-xs text-slate-500">Official admission record · {letterResult.data.letter_reference}</footer>
        </article>
      </div>
      <style>{'@media print { body { background: white; } @page { margin: 0.6in; } }'}</style>
    </main>
  );
}
