'use client';

import { useState, type FormEvent } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { validateUploadedFile } from '@/lib/security/file-validation';

const fieldClass = 'mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10';

function LiveNotice() {
  return (
    <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-950">
      <strong>Secure submission:</strong> application documents are stored privately and are visible only to authorized admissions staff.
    </p>
  );
}

function FormFeedback({ error, success }: { error: string; success: string }) {
  if (error) return <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>;
  if (success) return <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{success}</p>;
  return null;
}

export function ContactEnquiryForm() {
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const name = String(values.get('name') ?? '').trim();
    const email = String(values.get('email') ?? '').trim();
    const message = String(values.get('message') ?? '').trim();
    setError('');
    setSuccess('');

    if (!name || !email || message.length < 10) {
      setError('Enter your name, a valid email address and a message of at least 10 characters.');
      return;
    }

    setBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: submitError } = await supabase.rpc('submit_public_enquiry', {
        enquiry_name: name,
        enquiry_email: email,
        enquiry_topic: String(values.get('topic') ?? 'General enquiry'),
        enquiry_message: message,
      });
      if (submitError) throw submitError;
      form.reset();
      setSuccess('Your enquiry was submitted securely for school review.');
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : 'We could not submit this enquiry. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <LiveNotice />
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-slate-700">Your name
          <input className={fieldClass} name="name" autoComplete="name" required maxLength={100} />
        </label>
        <label className="block text-sm font-semibold text-slate-700">Email address
          <input className={fieldClass} name="email" type="email" autoComplete="email" required maxLength={254} />
        </label>
      </div>
      <label className="block text-sm font-semibold text-slate-700">Enquiry topic
        <select className={fieldClass} name="topic" defaultValue="General enquiry">
          <option>General enquiry</option>
          <option>Admissions</option>
          <option>Academics</option>
          <option>School visit</option>
        </select>
      </label>
      <label className="block text-sm font-semibold text-slate-700">Message
        <textarea className={`${fieldClass} min-h-32 resize-y`} name="message" required minLength={10} maxLength={2000} />
      </label>
      <FormFeedback error={error} success={success} />
      <button type="submit" disabled={busy} className="button-gold rounded-full bg-gold px-6 py-3 text-sm font-bold text-navy disabled:opacity-60">{busy ? 'Submitting…' : 'Submit enquiry'}</button>
    </form>
  );
}

export type PublicAdmissionOptions = {
  years: Array<{ id: string; name: string }>;
  pathways: Array<{ id: string; name: string }>;
  tracks: Array<{ id: string; name: string; grade_level: string; pathway_id: string }>;
  subjects: Array<{ id: string; name: string; grade_level: string; pathway_id: string | null; track_id: string | null }>;
  requirements: Array<{ grade_level: string; document_type: string; label: string; is_required: boolean }>;
};

const admissionDocumentFields = [
  ['birth_certificate', 'Birth certificate', 'birth_certificate'],
  ['previous_school_report', 'Previous school report', 'previous_school_report'],
  ['transfer_certificate', 'Leaving / transfer certificate', 'transfer_certificate'],
  ['photograph', 'Passport-size photograph', 'photograph'],
  ['identification', 'Identification document', 'identification'],
  ['other_document', 'Other supporting document', 'other'],
] as const;

const emptyAdmissionOptions: PublicAdmissionOptions = {
  years: [],
  pathways: [],
  tracks: [],
  subjects: [],
  requirements: [],
};

export function AdmissionsApplicationForm({
  options = emptyAdmissionOptions,
}: {
  options?: PublicAdmissionOptions;
}) {
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [application, setApplication] = useState<{ applicationNumber: string; trackingToken: string } | null>(null);
  const [grade, setGrade] = useState('');
  const [pathway, setPathway] = useState('');
  const [track, setTrack] = useState('');
  const [trackingToken, setTrackingToken] = useState('');
  const [trackingResult, setTrackingResult] = useState('');
  const [trackingError, setTrackingError] = useState('');
  const [busy, setBusy] = useState(false);
  const [trackingBusy, setTrackingBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setError('');
    setSuccess('');
    setApplication(null);
    setTrackingResult('');
    if (!grade || !values.get('academicYear') || !values.get('declarationAcknowledged')) {
      setError('Select a grade and academic year, then confirm the applicant declaration.');
      return;
    }

    setBusy(true);
    const intents: Array<Record<string, unknown>> = [];
    try {
      const supabase = createSupabaseBrowserClient();
      for (const [field, , documentType] of admissionDocumentFields) {
        const file = values.get(field);
        if (!(file instanceof File) || file.size === 0) continue;
        if (file.size > 12 * 1024 * 1024) throw new Error('Supporting documents must be 12 MB or smaller.');
        const validation = await validateUploadedFile(file, ['pdf', 'doc', 'docx', 'jpeg', 'png'], 12 * 1024 * 1024);
        const authorizeResponse = await fetch('/api/admissions/uploads', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            documentType,
            fileName: validation.safeName,
            mimeType: file.type,
            size: file.size,
          }),
        });
        const authorized = await authorizeResponse.json() as {
          intent?: Record<string, unknown> & { path: string; token: string; mimeType: string };
          signedUpload?: { path: string; token: string };
          error?: string;
        };
        if (!authorizeResponse.ok || !authorized.intent || !authorized.signedUpload) {
          throw new Error(authorized.error ?? 'A supporting document could not be prepared securely.');
        }
        const { error: uploadError } = await supabase.storage
          .from('school-admission-documents')
          .uploadToSignedUrl(authorized.intent.path, authorized.intent.token, file, {
            cacheControl: '300',
            contentType: authorized.intent.mimeType,
            upsert: false,
          });
        if (uploadError) throw new Error('A supporting document could not be uploaded. Please try again.');
        intents.push(authorized.intent);
      }

      const applicationPayload: Record<string, unknown> = {};
      for (const [key, maximum] of Object.entries({
        applicantName: 100,
        dateOfBirth: 10,
        gender: 32,
        requestedGrade: 16,
        academicYear: 30,
        admissionTerm: 30,
        pathwayPreference: 36,
        trackPreference: 36,
        guardianName: 100,
        guardianRelationship: 50,
        guardianEmail: 254,
        guardianPhone: 30,
        guardianAddress: 300,
        guardianOccupation: 100,
        previousSchoolName: 150,
        previousSchoolLocation: 150,
        previousSchoolContact: 100,
        previousGrade: 40,
        nationality: 80,
        county: 80,
        subcounty: 100,
        residentialAddress: 300,
        studentContact: 30,
        birthCertificateReference: 100,
        secondGuardianName: 100,
        secondGuardianRelationship: 50,
        secondGuardianPhone: 30,
        secondGuardianEmail: 254,
      })) {
        const value = values.get(key);
        applicationPayload[key] = typeof value === 'string' ? value : '';
        if (typeof applicationPayload[key] === 'string' && applicationPayload[key].length > maximum) {
          throw new Error('Some application details exceed the allowed length.');
        }
      }
      applicationPayload.subjectPreferences = values.getAll('subjectPreferences');
      applicationPayload.declarationAcknowledged = values.get('declarationAcknowledged') === 'on';
      applicationPayload.documents = intents;

      const response = await fetch('/api/admissions/applications', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(applicationPayload),
      });
      const data = await response.json() as { applicationNumber?: string; trackingToken?: string; error?: string };
      if (!response.ok) throw new Error(data.error ?? 'The application could not be submitted.');
      if (!data.applicationNumber || !data.trackingToken) throw new Error('The application was submitted but private tracking details were not returned.');
      form.reset();
      setGrade('');
      setPathway('');
      setTrack('');
      setSuccess('Application submitted securely. Save the private tracking token below; it will not be shown again.');
      setApplication({ applicationNumber: data.applicationNumber, trackingToken: data.trackingToken });
    } catch (submissionError) {
      if (intents.length) {
        try {
          await fetch('/api/admissions/uploads', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ operation: 'cleanup', intents }),
          });
        } catch {
          // Cleanup is best-effort; the signed intent prevents orphan overwrite.
        }
      }
      setError(submissionError instanceof Error ? submissionError.message : 'We could not submit this application. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function lookupApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTrackingError('');
    setTrackingResult('');
    setTrackingBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error: lookupError } = await supabase.rpc('lookup_admission_application', {
        tracking_token: trackingToken.trim(),
      });
      if (lookupError) throw lookupError;
      const result = data?.[0];
      if (!result) {
        setTrackingError('No application matched that private tracking token.');
        return;
      }
      setTrackingResult(`${result.application_number} · ${result.status.replaceAll('_', ' ')} · submitted ${new Date(result.submitted_at).toLocaleDateString('en-KE')}`);
    } catch (lookupError) {
      setTrackingError(lookupError instanceof Error ? lookupError.message : 'Application status could not be checked.');
    } finally {
      setTrackingBusy(false);
    }
  }

  const availableTracks = options.tracks.filter((item) => item.grade_level === grade && item.pathway_id === pathway);
  const availableSubjects = options.subjects.filter((item) =>
    item.grade_level === grade
    && (!item.pathway_id || item.pathway_id === pathway)
    && (!item.track_id || item.track_id === track),
  ).filter((item, index, list) => list.findIndex((subject) => subject.id === item.id) === index);
  const requiredDocumentTypes = new Set(
    options.requirements.filter((item) => item.grade_level === grade && item.is_required).map((item) => item.document_type),
  );

  return (
    <div className="space-y-8">
      <form onSubmit={submit} className="space-y-5">
      <LiveNotice />
      <fieldset className="space-y-4 rounded-xl border border-slate-200 p-4 sm:p-5">
        <legend className="px-2 text-sm font-bold text-navy">Learner information</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">Full name<input className={fieldClass} name="applicantName" autoComplete="name" required maxLength={100} /></label>
          <label className="text-sm font-semibold text-slate-700">Date of birth<input className={fieldClass} name="dateOfBirth" type="date" required max={new Date().toISOString().slice(0, 10)} /></label>
          <label className="text-sm font-semibold text-slate-700">Gender<select className={fieldClass} name="gender" defaultValue="" required><option value="" disabled>Select</option><option value="female">Female</option><option value="male">Male</option><option value="prefer_not_to_say">Prefer not to say</option></select></label>
          <label className="text-sm font-semibold text-slate-700">Nationality<input className={fieldClass} name="nationality" maxLength={80} defaultValue="Kenyan" /></label>
          <label className="text-sm font-semibold text-slate-700">County<input className={fieldClass} name="county" maxLength={80} /></label>
          <label className="text-sm font-semibold text-slate-700">Subcounty<input className={fieldClass} name="subcounty" maxLength={100} /></label>
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Physical / residential address<input className={fieldClass} name="residentialAddress" maxLength={300} /></label>
          <label className="text-sm font-semibold text-slate-700">Learner contact (optional)<input className={fieldClass} name="studentContact" type="tel" maxLength={30} /></label>
          <label className="text-sm font-semibold text-slate-700">Birth certificate / ID reference (optional)<input className={fieldClass} name="birthCertificateReference" maxLength={100} /></label>
        </div>
      </fieldset>

      <fieldset className="space-y-4 rounded-xl border border-slate-200 p-4 sm:p-5">
        <legend className="px-2 text-sm font-bold text-navy">Previous school</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">School name<input className={fieldClass} name="previousSchoolName" maxLength={150} /></label>
          <label className="text-sm font-semibold text-slate-700">School location<input className={fieldClass} name="previousSchoolLocation" maxLength={150} /></label>
          <label className="text-sm font-semibold text-slate-700">School contact details<input className={fieldClass} name="previousSchoolContact" maxLength={100} /></label>
          <label className="text-sm font-semibold text-slate-700">Last completed grade<input className={fieldClass} name="previousGrade" maxLength={40} /></label>
        </div>
      </fieldset>

      <fieldset className="space-y-4 rounded-xl border border-slate-200 p-4 sm:p-5">
        <legend className="px-2 text-sm font-bold text-navy">Admission preferences</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">Requested grade<select className={fieldClass} name="requestedGrade" value={grade} onChange={(event) => { setGrade(event.target.value); setTrack(''); }} required><option value="">Select</option>{['Grade 10','Grade 11','Grade 12'].map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="text-sm font-semibold text-slate-700">Preferred academic year<select className={fieldClass} name="academicYear" defaultValue="" required><option value="">Select a configured academic year</option>{options.years.map((year) => <option key={year.id} value={year.name}>{year.name}</option>)}</select></label>
          <label className="text-sm font-semibold text-slate-700">Preferred admission term<select className={fieldClass} name="admissionTerm" defaultValue=""><option value="">No preference</option>{['Term 1','Term 2','Term 3'].map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="text-sm font-semibold text-slate-700">Pathway preference<select className={fieldClass} name="pathwayPreference" value={pathway} onChange={(event) => { setPathway(event.target.value); setTrack(''); }}><option value="">No preference</option>{options.pathways.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Track preference<select className={fieldClass} name="trackPreference" value={track} onChange={(event) => setTrack(event.target.value)} disabled={!grade || !pathway}><option value="">No preference</option>{availableTracks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        </div>
        {availableSubjects.length > 0 && <fieldset className="rounded-lg bg-slate-50 p-4"><legend className="text-sm font-semibold text-slate-700">Subject preferences (optional)</legend><div className="mt-2 grid gap-2 sm:grid-cols-2">{availableSubjects.map((subject) => <label key={subject.id} className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" name="subjectPreferences" value={subject.id} className="accent-amber-700" />{subject.name}</label>)}</div></fieldset>}
        {!options.years.length && <p role="status" className="text-xs text-amber-800">There are no configured future academic years available for applications.</p>}
      </fieldset>

      <fieldset className="space-y-4 rounded-xl border border-slate-200 p-4 sm:p-5">
        <legend className="px-2 text-sm font-bold text-navy">Parent / guardian</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">Full name<input className={fieldClass} name="guardianName" required maxLength={100} /></label>
          <label className="text-sm font-semibold text-slate-700">Relationship<select className={fieldClass} name="guardianRelationship" defaultValue="" required><option value="" disabled>Select</option><option>Mother</option><option>Father</option><option>Guardian</option><option>Other caregiver</option></select></label>
          <label className="text-sm font-semibold text-slate-700">Email<input className={fieldClass} name="guardianEmail" type="email" autoComplete="email" required maxLength={254} /></label>
          <label className="text-sm font-semibold text-slate-700">Telephone<input className={fieldClass} name="guardianPhone" type="tel" autoComplete="tel" required maxLength={30} /></label>
          <label className="text-sm font-semibold text-slate-700">Residential address<input className={fieldClass} name="guardianAddress" maxLength={300} /></label>
          <label className="text-sm font-semibold text-slate-700">Occupation (optional)<input className={fieldClass} name="guardianOccupation" maxLength={100} /></label>
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Emergency contact<input className={fieldClass} name="emergencyContact" type="tel" maxLength={30} /></label>
        </div>
      </fieldset>

      <details className="rounded-xl border border-slate-200 p-4">
        <summary className="cursor-pointer text-sm font-bold text-navy">Add a second guardian (optional)</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">Full name<input className={fieldClass} name="secondGuardianName" maxLength={100} /></label>
          <label className="text-sm font-semibold text-slate-700">Relationship<input className={fieldClass} name="secondGuardianRelationship" maxLength={50} /></label>
          <label className="text-sm font-semibold text-slate-700">Telephone<input className={fieldClass} name="secondGuardianPhone" type="tel" maxLength={30} /></label>
          <label className="text-sm font-semibold text-slate-700">Email (optional)<input className={fieldClass} name="secondGuardianEmail" type="email" maxLength={254} /></label>
        </div>
      </details>

      <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4 sm:p-5">
        <legend className="px-2 text-sm font-bold text-navy">Supporting documents</legend>
        <p className="text-xs leading-5 text-slate-600">PDF, Word, JPEG or PNG; maximum 12 MB each and 30 MB total. Only authorized admissions staff can access uploads.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {admissionDocumentFields.map(([field, label, documentType]) => (
            <label key={field} className="text-sm font-semibold text-slate-700">
              {options.requirements.find((item) => item.grade_level === grade && item.document_type === documentType)?.label ?? label}{requiredDocumentTypes.has(documentType) && <span className="ml-1 text-red-700">*</span>}
              <input className={`${fieldClass} file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-xs`} name={field} type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" required={requiredDocumentTypes.has(documentType)} />
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex items-start gap-3 text-sm leading-6 text-slate-700">
        <input className="mt-1 h-4 w-4 shrink-0 accent-amber-700" name="declarationAcknowledged" type="checkbox" required />
        <span>I declare that the information is accurate and consent to its secure use for school admissions and enrollment. I have read the school privacy notice.</span>
      </label>
      <FormFeedback error={error} success={success} />
      {application && (
        <div role="status" className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
          <p>Application number: <strong>{application.applicationNumber}</strong></p>
          <p className="break-all">Private tracking token: <strong>{application.trackingToken}</strong></p>
          <p className="text-xs">Anyone with this token can view the application status. Keep it private.</p>
        </div>
      )}
      <button type="submit" disabled={busy || !options.years.length} className="button-gold rounded-full bg-gold px-6 py-3 text-sm font-bold text-navy disabled:opacity-60">{busy ? 'Submitting…' : 'Submit application'}</button>
      </form>

      <form onSubmit={lookupApplication} className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-5">
        <div>
          <h3 className="font-bold text-navy">Check application status</h3>
          <p className="mt-1 text-xs leading-5 text-slate-600">Enter the private tracking token you received when you submitted the application.</p>
        </div>
        <label className="block text-sm font-semibold text-slate-700">Private tracking token
          <input className={fieldClass} name="trackingToken" value={trackingToken} onChange={(event) => setTrackingToken(event.target.value)} required minLength={64} maxLength={64} autoComplete="off" />
        </label>
        {trackingError && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{trackingError}</p>}
        {trackingResult && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{trackingResult}</p>}
        <button type="submit" disabled={trackingBusy} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-navy disabled:opacity-60">{trackingBusy ? 'Checking…' : 'Check status'}</button>
      </form>
    </div>
  );
}
