import { isSameOriginJsonPost } from '@/lib/supabase/route-security';
import { verifyAndFinalizeAdmissionUploads } from '@/lib/security/admission-uploads';

const applicationTextLimits: Record<string, number> = {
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
};
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function textValue(data: Record<string, unknown>, key: string, maximum: number) {
  const value = typeof data[key] === 'string' ? data[key].trim() : '';
  if (value.length > maximum) throw new Error('Some application details exceed the allowed length.');
  return value;
}

function noStoreJson(body: unknown, status: number) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

export async function POST(request: Request) {
  if (!isSameOriginJsonPost(request)) return noStoreJson({ error: 'Request rejected.' }, 403);
  if (Number(request.headers.get('content-length') ?? 0) > 64 * 1024) return noStoreJson({ error: 'Application details are too large.' }, 413);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return noStoreJson({ error: 'Provide valid application details.' }, 400);
  }
  if (typeof input !== 'object' || input === null) return noStoreJson({ error: 'Provide valid application details.' }, 400);
  const data = input as Record<string, unknown>;
  let application: Record<string, unknown>;
  try {
    const values = Object.fromEntries(Object.entries(applicationTextLimits).map(([key, maximum]) => [key, textValue(data, key, maximum)]));
    if (!values.applicantName || !values.dateOfBirth || !values.guardianName || !values.guardianRelationship
      || !values.guardianEmail || !values.guardianPhone || !values.requestedGrade || !values.academicYear
      || data.declarationAcknowledged !== true || !['female', 'male', 'prefer_not_to_say'].includes(values.gender)
      || !['Grade 10', 'Grade 11', 'Grade 12'].includes(values.requestedGrade)
      || !/^\d{4}-\d{2}-\d{2}$/.test(values.dateOfBirth)
      || new Date(`${values.dateOfBirth}T00:00:00Z`).getTime() > Date.now()
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.guardianEmail)) {
      return noStoreJson({ error: 'Complete the required learner, guardian, grade, year, and declaration fields.' }, 400);
    }
    const subjectPreferences = Array.isArray(data.subjectPreferences) ? data.subjectPreferences : [];
    if (subjectPreferences.length > 12 || subjectPreferences.some((id) => typeof id !== 'string' || !uuidPattern.test(id))) {
      return noStoreJson({ error: 'Choose valid subject preferences.' }, 400);
    }
    for (const key of ['pathwayPreference', 'trackPreference'] as const) {
      if (values[key] && !uuidPattern.test(values[key])) return noStoreJson({ error: 'Choose valid academic preferences.' }, 400);
    }
    application = {
      applicant_name: values.applicantName,
      date_of_birth: values.dateOfBirth,
      gender: values.gender,
      requested_grade: values.requestedGrade,
      guardian_name: values.guardianName,
      guardian_relationship: values.guardianRelationship,
      guardian_email: values.guardianEmail,
      guardian_phone: values.guardianPhone,
      academic_year: values.academicYear,
      declaration_acknowledged: true,
      previous_school_name: values.previousSchoolName,
      details: {
        nationality: values.nationality,
        county: values.county,
        subcounty: values.subcounty,
        residential_address: values.residentialAddress,
        student_contact: values.studentContact,
        birth_certificate_reference: values.birthCertificateReference,
        previous_school_location: values.previousSchoolLocation,
        previous_school_contact: values.previousSchoolContact,
        previous_grade: values.previousGrade,
        admission_term: values.admissionTerm,
        pathway_preference: values.pathwayPreference || null,
        track_preference: values.trackPreference || null,
        subject_preferences: subjectPreferences,
        guardian_address: values.guardianAddress,
        guardian_occupation: values.guardianOccupation,
        second_guardian: {
          name: values.secondGuardianName,
          relationship: values.secondGuardianRelationship,
          phone: values.secondGuardianPhone,
          email: values.secondGuardianEmail,
        },
      },
    };
  } catch {
    return noStoreJson({ error: 'Some application details are invalid.' }, 400);
  }

  const finalized = await verifyAndFinalizeAdmissionUploads(request, data);
  if (finalized instanceof Response) return finalized;
  const { admin, intents } = finalized;
  const documents = intents.map((intent) => ({
    document_type: intent.documentType,
    storage_path: intent.path,
    original_name: intent.fileName,
    mime_type: intent.mimeType,
    size_bytes: intent.size,
  }));

  try {
    const { data: result, error } = await admin.rpc('submit_full_admission_application', {
      application_data: application,
      document_data: documents,
    });
    if (error || !result || typeof result.application_number !== 'string' || typeof result.tracking_token !== 'string') {
      console.error('[admission-submit]', { reason: 'rpc_failed', code: error?.code });
      if (intents.length) {
        const { error: cleanupError } = await admin.storage.from('school-admission-documents').remove(intents.map((intent) => intent.path));
        if (cleanupError) console.error('[admission-submit]', { reason: 'orphan_cleanup_failed', code: cleanupError.name });
      }
      return noStoreJson({ error: 'The application could not be submitted. Check the details and try again.' }, 400);
    }
    return noStoreJson({
      applicationNumber: result.application_number,
      trackingToken: result.tracking_token,
    }, 201);
  } catch {
    console.error('[admission-submit]', { reason: 'unexpected_failure' });
    return noStoreJson({ error: 'The application could not be submitted. Please try again later.' }, 500);
  }
}