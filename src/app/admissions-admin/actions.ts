'use server';

import 'server-only';
import type { User } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { capitalizeNameWords } from '@/lib/student-name-format';

class RegistrationDatabaseError extends Error {
  constructor(readonly databaseError: { message: string; code?: string }) {
    super(databaseError.message);
  }
}

class RegistrationAuthError extends Error {
  constructor(readonly authError: { message: string; code?: string; status?: number }) {
    super(authError.message);
  }
}

function createInitialPassword() {
  return randomBytes(24).toString('hex');
}

async function findAuthUserByEmail(email: string): Promise<User | null> {
  const admin = createSupabaseAdminClient();
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) {
      console.error('[student-registration] Supabase Auth listUsers failed', {
        code: error.code,
        status: error.status,
        message: error.message,
      });
      throw new Error('Existing account lookup failed. Ask technical support to review provisioning.');
    }
    const match = data.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
    if (match) return match;
    if (data.users.length < 1000) return null;
  }
  throw new Error('Account lookup reached its safety limit. Ask technical support to review provisioning.');
}

async function createOrFindAuthUser(email: string, password: string, fullName: string, metadata: Record<string, string> = {}) {
  const admin = createSupabaseAdminClient();
  const existing = await findAuthUserByEmail(email);
  if (existing) return { user: existing, created: false };
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName, ...metadata },
  });
  if (error || !data.user) {
    const authError = error ?? { message: 'Supabase Auth returned no user after account creation.' };
    console.error('[student-registration] Supabase Auth createUser failed', {
      code: 'code' in authError ? authError.code : undefined,
      status: 'status' in authError ? authError.status : undefined,
      message: authError.message,
    });
    throw new RegistrationAuthError({
      message: authError.message,
      code: 'code' in authError ? authError.code : undefined,
      status: 'status' in authError ? authError.status : undefined,
    });
  }
  return { user: data.user, created: true };
}

async function ensureLoginAlias(profileId: string, role: 'student' | 'parent', username: string) {
  const normalizedUsername = username.toLowerCase();
  const admin = createSupabaseAdminClient();
  const { data: existing, error: lookupError } = await admin
    .from('profile_login_aliases')
    .select('profile_id')
    .eq('role', role)
    .eq('username', normalizedUsername)
    .maybeSingle();
  if (lookupError) {
    logRegistrationError('Could not verify account login mapping', lookupError);
    throw new RegistrationDatabaseError(lookupError);
  }
  if (existing) {
    if (existing.profile_id !== profileId) throw new Error('This admission number is already linked to another account.');
    return;
  }
  const { error } = await admin.from('profile_login_aliases').insert({ profile_id: profileId, role, username: normalizedUsername });
  if (error) {
    logRegistrationError('Could not save account login mapping', error);
    throw new RegistrationDatabaseError(error);
  }
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

export type ManualStudentRegistrationState = {
  ok?: boolean;
  error?: string;
  admissionNumber?: string;
  studentCredentialsAvailable?: boolean;
  initialStudentPassword?: string;
  guardianCredentialsAvailable?: boolean;
  initialGuardianPassword?: string;
  placementPending?: boolean;
  resetForm?: boolean;
  warning?: string;
};

function safeRegistrationError(error: { message: string; code?: string }) {
  const message = error.message.toLowerCase();
  if (error.code === '23505' && message.includes('admission')) {
    return 'Admission number already exists. Enter a different number or leave it blank to generate one.';
  }
  if (error.code === '23505' && message.includes('already registered')) {
    return 'A student with these identity details is already registered. Verify the record before trying again.';
  }
  if (error.code === '23505' && message.includes('current class enrollment')) {
    return 'This student already has an active enrollment for the academic year. The existing enrollment was preserved; an administrator must reconcile the enrollment before retrying access activation.';
  }
  if (error.code === '23505') {
    return 'A registration record with these details already exists. Verify the student record before trying again.';
  }
  if (message.includes('class') && (message.includes('active') || message.includes('available') || message.includes('configured'))) {
    return 'Selected class is unavailable. Choose a current configured class or register without placement.';
  }
  if (error.code === '23503') {
    return 'A linked school record is unavailable. Recheck the selected academic year, grade, class and subject selections.';
  }
  if (error.code === '23502') {
    return 'A required registration field is missing. Complete all fields marked required and try again.';
  }
  if (error.code === '23514' || error.code === '22023' || error.code === '22P02') {
    return 'Some registration details do not match the school requirements. Review the selected options and required fields.';
  }
  if (error.code === '42501') {
    if (message.includes('permission denied')) {
      return 'The secure registration service is missing a database permission. Contact support with error code 42501.';
    }
    return 'Your account is not authorized to complete this registration. Sign in with an authorized admissions account.';
  }
  if (error.code === '42702' || error.code === 'PGRST203') {
    return 'The registration database has an ambiguous field or function definition. Contact support with error code ' + error.code + '.';
  }
  if (error.code === 'PGRST202') {
    return 'The registration database function is missing or outdated. Contact support with error code PGRST202.';
  }
  if (error.code === '42703' || error.code === '42P01' || error.code === 'PGRST204') {
    return 'The registration database schema is missing a required field or table. Contact support with error code ' + error.code + '.';
  }
  if (message.includes('incomplete') || message.includes('invalid')) {
    return 'Student information is incomplete. Check the required fields and try again.';
  }
  if (message.includes('registration token')) {
    return 'This registration was already started with different details. Refresh the form and retry.';
  }
  return error.code
    ? `Registration failed during a database operation (error code ${error.code}). The server log contains the operation details; contact support with this code.`
    : 'Registration could not be completed during account provisioning. The server log contains the failure details; contact support.';
}

function safeAuthRegistrationError(error: { message: string; code?: string }) {
  const message = error.message.toLowerCase();
  if (error.code === 'weak_password' || message.includes('password should be at least')) {
    return 'The school authentication service rejected the initial password. Retry the registration; if it continues, contact support with the server log time.';
  }
  if (error.code === 'email_exists' || message.includes('already been registered')) {
    return 'The login identity is already in use and could not be linked safely. Contact support to verify the existing account.';
  }
  return error.code
    ? `Registration failed while creating a secure login (Auth error code ${error.code}). Contact support with this code.`
    : 'Registration failed while creating a secure login. The server log contains the Auth error details; contact support.';
}

function logRegistrationError(context: string, error: { message: string; code?: string }) {
  console.error(`[student-registration] ${context}`, { code: error.code, message: error.message });
}

export async function transitionAdmissionApplication(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const { supabase } = await requireSchoolRole(['admissions_admin']);
  if (!input || typeof input !== 'object') return { ok: false, error: 'Select an application and decision.' };
  const values = input as Record<string, unknown>;
  const applicationId = typeof values.applicationId === 'string' ? values.applicationId : '';
  const status = typeof values.status === 'string' ? values.status : '';
  const note = typeof values.note === 'string' ? values.note.trim() : '';
  if (!uuidPattern.test(applicationId) || !['under_review', 'shortlisted', 'approved', 'rejected', 'waitlisted', 'withdrawn'].includes(status)) {
    return { ok: false, error: 'Select a valid application decision.' };
  }
  if (note.length > 2000 || (status === 'rejected' && note.length < 3)) {
    return { ok: false, error: 'Provide a rejection reason between 3 and 2000 characters.' };
  }
  const { error } = await supabase.rpc('transition_admission_application', {
    target_application_id: applicationId,
    target_status: status,
    decision_note: note || null,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath('/admissions-admin');
  revalidatePath('/admissions-admin/applications');
  revalidatePath(`/admissions-admin/applications/${applicationId}`);
  revalidatePath('/admin/admissions');
  revalidatePath('/system-admin/admissions');
  return { ok: true };
}

export async function reviewAdmissionDocument(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const { supabase } = await requireSchoolRole(['admissions_admin']);
  if (!input || typeof input !== 'object') return { ok: false, error: 'Select a document review decision.' };
  const values = input as Record<string, unknown>;
  const documentId = typeof values.documentId === 'string' ? values.documentId : '';
  const status = typeof values.status === 'string' ? values.status : '';
  const note = typeof values.note === 'string' ? values.note.trim() : '';
  if (!uuidPattern.test(documentId) || !['verified', 'missing', 'rejected'].includes(status) || note.length > 1000) {
    return { ok: false, error: 'The document review details are invalid.' };
  }
  const { error } = await supabase.rpc('review_admission_document', {
    target_document_id: documentId,
    review_status: status,
    review_note: note || null,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath('/admissions-admin/applications');
  return { ok: true };
}

export async function updateAdmissionNumberSettings(formData: FormData) {
  const { supabase } = await requireSchoolRole(['admissions_admin']);
  const prefix = String(formData.get('prefix') ?? '').trim().toUpperCase();
  const padding = Number(formData.get('padding'));
  if (!/^[A-Z0-9-]{2,12}$/.test(prefix) || !Number.isInteger(padding) || padding < 3 || padding > 8) {
    throw new Error('Use an uppercase prefix of 2–12 letters or numbers and 3–8 digit padding.');
  }
  const { error } = await supabase.rpc('update_admission_settings', { target_prefix: prefix, target_padding: padding });
  if (error) throw new Error(error.message);
  revalidatePath('/admissions-admin/settings');
}

export async function updateAdmissionDocumentRequirement(formData: FormData) {
  const { supabase } = await requireSchoolRole(['admissions_admin']);
  const gradeLevel = String(formData.get('grade_level') ?? '');
  const documentType = String(formData.get('document_type') ?? '');
  const label = String(formData.get('label') ?? '').trim();
  const isRequired = formData.get('is_required') === 'on';
  const isActive = formData.get('is_active') === 'on';
  if (!['Grade 10', 'Grade 11', 'Grade 12'].includes(gradeLevel)
    || !['birth_certificate', 'previous_school_report', 'transfer_certificate', 'photograph', 'identification', 'other'].includes(documentType)
    || label.length < 2 || label.length > 100) {
    throw new Error('Choose a supported grade, document type, and label.');
  }
  const { error } = await supabase.rpc('configure_admission_document_requirement', {
    target_grade_level: gradeLevel,
    target_document_type: documentType,
    target_label: label,
    target_is_required: isRequired,
    target_is_active: isActive,
  });
  if (error) throw new Error(error.message);
  revalidatePath('/admissions-admin/settings');
  revalidatePath('/admissions');
}

export async function enrollAdmission(input: unknown): Promise<{
  ok: boolean;
  error?: string;
  admissionNumber?: string;
  studentCredentialsAvailable?: boolean;
  initialStudentPassword?: string;
  guardianCredentialsAvailable?: boolean;
  initialGuardianPassword?: string;
  placementPending?: boolean;
}> {
  const { supabase } = await requireSchoolRole(['admissions_admin', 'academics_admin', 'system_super_admin']);
  if (!input || typeof input !== 'object') return { ok: false, error: 'Choose a class placement for this approved application.' };
  const values = input as Record<string, unknown>;
  const applicationId = typeof values.applicationId === 'string' ? values.applicationId : '';
  const classId = typeof values.classId === 'string' ? values.classId : '';
  const manualRegistration = values.manualRegistration === true;
  const allowUnallocated = values.allowUnallocated === true;
  const rawSubjectIds = values.subjectIds ?? [];
  if (!Array.isArray(rawSubjectIds) || rawSubjectIds.some((id) => typeof id !== 'string' || !uuidPattern.test(id))) {
    return { ok: false, error: 'Choose valid subject selections.' };
  }
  const subjectIds = rawSubjectIds as string[];
  if (!uuidPattern.test(applicationId) || (classId && !uuidPattern.test(classId))
    || (!manualRegistration && !uuidPattern.test(classId))
    || (manualRegistration && !classId && !allowUnallocated)) {
    return { ok: false, error: 'Choose a valid application and class placement, or select pending placement for a manual registration.' };
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return { ok: false, error: 'Secure account provisioning is not configured. Contact the system administrator.' };
  }

  const admin = createSupabaseAdminClient();
  let prepared: { student_id: string; admission_number: string } | null = null;
  let application: {
    applicant_name: string;
    guardian_name: string | null;
    guardian_relationship: string | null;
    guardian_email: string | null;
    guardian_phone: string | null;
    admission_number: string | null;
    status: string;
    student_id: string | null;
    assigned_class_id: string | null;
    account_provisioning_status: string;
    application_details: Record<string, unknown>;
  } | null = null;

  if (manualRegistration) {
    const { data, error } = await admin.from('admission_applications')
      .select('applicant_name,guardian_name,guardian_relationship,guardian_email,guardian_phone,admission_number,status,student_id,assigned_class_id,account_provisioning_status,application_details')
      .eq('id', applicationId)
      .single();
    if (error || !data || data.application_details?.manual_registration !== true
      || !data.student_id || !data.admission_number
      || !['approved', 'admitted'].includes(data.status)
      || (classId && data.assigned_class_id !== classId)
      || (!classId && data.assigned_class_id !== null)) {
      if (error) logRegistrationError('Could not verify prepared manual registration', error);
      return {
        ok: false,
        error: error
          ? safeRegistrationError(error)
          : 'Student registration could not be prepared. Verify the selected placement and try again.',
      };
    }
    application = data;
    prepared = { student_id: data.student_id, admission_number: data.admission_number };

    if (data.status === 'admitted' && data.account_provisioning_status === 'created') {
      const { data: student } = await admin.from('students').select('profile_id').eq('id', data.student_id).maybeSingle();
      const { data: link } = await admin.from('student_guardians').select('id')
        .eq('student_id', data.student_id).limit(1).maybeSingle();
      const guardianRequired = data.application_details?.guardian_not_required !== true;
      if (student?.profile_id && (guardianRequired ? Boolean(link) : !link)) {
        return {
          ok: true,
          admissionNumber: data.admission_number,
          studentCredentialsAvailable: false,
          guardianCredentialsAvailable: false,
          placementPending: !data.assigned_class_id,
        };
      }
    }
  } else {
    const { data: preparedRows, error: prepareError } = await supabase.rpc('prepare_admission_enrollment', {
      target_application_id: applicationId,
      target_class_id: classId,
    });
    if (prepareError) {
      logRegistrationError('Could not prepare admission enrollment', prepareError);
      return { ok: false, error: safeRegistrationError(prepareError) };
    }
    prepared = preparedRows?.[0] ?? null;
  }
  if (!prepared) return { ok: false, error: 'Enrollment could not be prepared. Review the application and placement.' };

  let createdStudentAuthId: string | null = null;
  let createdGuardianAuthId: string | null = null;
  let guardianCredentialsAvailable = false;
  let initialStudentPassword: string | undefined;
  let initialGuardianPassword: string | undefined;
  let studentEnrollmentCompleted = false;
  let studentPasswordChangeRequired = false;
  let databaseFailure: { message: string; code?: string } | null = null;
  try {
    if (!application) {
      const { data, error: applicationError } = await admin
        .from('admission_applications')
        .select('applicant_name,guardian_name,guardian_relationship,guardian_email,guardian_phone,admission_number,status,student_id,assigned_class_id,account_provisioning_status,application_details')
        .eq('id', applicationId)
        .single();
      if (applicationError || !data || data.status !== 'approved' || data.student_id !== prepared.student_id) {
        if (applicationError) logRegistrationError('Could not verify approved admission details', applicationError);
        throw new Error('The approved admission details could not be verified.');
      }
      application = data;
    }

    const admissionNumber = prepared.admission_number;
    const studentEmail = `student-${prepared.student_id}@accounts.invalid`;
    const studentInitialPassword = admissionNumber;
    const studentAccount = await createOrFindAuthUser(
      studentEmail,
      studentInitialPassword,
      `${application.applicant_name}`,
      { account_type: 'student', managed_student_id: prepared.student_id, initial_password_type: 'admission_number' },
    );
    if (studentAccount.created) createdStudentAuthId = studentAccount.user.id;
    if (!studentAccount.created && studentAccount.user.user_metadata?.managed_student_id !== prepared.student_id) {
      throw new Error('An existing Auth account is not verified as belonging to this student record.');
    }
    if (!studentAccount.created) {
      const { error: passwordResetError } = await admin.auth.admin.updateUserById(studentAccount.user.id, {
        password: studentInitialPassword,
        user_metadata: {
          ...studentAccount.user.user_metadata,
          account_type: 'student',
          managed_student_id: prepared.student_id,
          initial_password_type: 'admission_number',
        },
      });
      if (passwordResetError) {
        console.error('[student-registration] Could not initialize the existing student account', {
          code: passwordResetError.code,
          status: passwordResetError.status,
          message: passwordResetError.message,
        });
        throw new RegistrationAuthError({
          message: passwordResetError.message,
          code: passwordResetError.code,
          status: passwordResetError.status,
        });
      }
    }
    studentPasswordChangeRequired = true;
    initialStudentPassword = studentInitialPassword;
    const { error: studentProfileError } = await admin.from('profiles').upsert({
      id: studentAccount.user.id,
      full_name: application.applicant_name,
      phone: null,
      role: 'student',
      username: admissionNumber.toLowerCase(),
      is_active: false,
      account_status: 'disabled',
      password_change_required: studentPasswordChangeRequired,
      password_change_required_at: studentPasswordChangeRequired ? new Date().toISOString() : null,
    }, { onConflict: 'id' });
    if (studentProfileError) {
      logRegistrationError('Could not link student account profile', studentProfileError);
      databaseFailure = studentProfileError;
      throw new Error('Student account profile linkage failed.');
    }
    await ensureLoginAlias(studentAccount.user.id, 'student', admissionNumber);

    const guardianRequired = !manualRegistration || application.application_details?.guardian_not_required !== true;
    let guardianProfileId: string | null = null;
    if (guardianRequired) {
      const guardianEmail = application.guardian_email;
      if (!guardianEmail || !application.guardian_name || !application.guardian_phone) {
        throw new Error('The approved admission is missing required guardian details.');
      }
      const guardianNationalId = typeof application.application_details.guardian_national_id === 'string'
        ? application.application_details.guardian_national_id.trim()
        : '';
      const guardianHasGeneratedEmail = guardianEmail.toLowerCase().endsWith('@accounts.invalid');
      let guardianLookup = admin.from('guardians').select('id, profile_id');
      if (!guardianHasGeneratedEmail) {
        guardianLookup = guardianLookup.eq('email', guardianEmail.toLowerCase());
      } else if (guardianNationalId) {
        guardianLookup = guardianLookup.eq('national_id_number', guardianNationalId);
      } else {
        guardianLookup = guardianLookup.eq('phone', application.guardian_phone);
      }
      const { data: existingGuardian, error: guardianLookupError } = await guardianLookup.maybeSingle();
      if (guardianLookupError) {
        logRegistrationError('Could not look up guardian record', guardianLookupError);
        databaseFailure = guardianLookupError;
        throw new Error('The guardian record could not be verified.');
      }

      if (existingGuardian) {
        guardianProfileId = existingGuardian.profile_id;
        const { data: profileData, error: profileLookupError } = await admin
          .from('profiles')
          .select('role, username, is_active, account_status')
          .eq('id', guardianProfileId)
          .single();
        if (profileLookupError) {
          logRegistrationError('Could not verify existing guardian account', profileLookupError);
          databaseFailure = profileLookupError;
        }
        if (profileLookupError || profileData.role !== 'parent' || !profileData.is_active || profileData.account_status !== 'active') {
          throw new Error('The existing guardian account is inactive and must be restored by an administrator before enrollment.');
        }
      } else {
        const guardianInitialPassword = createInitialPassword();
        const guardianAccount = await createOrFindAuthUser(
          guardianEmail,
          guardianInitialPassword,
          application.guardian_name,
          { account_type: 'guardian' },
        );
        if (!guardianAccount.created && guardianAccount.user.user_metadata?.account_type !== 'guardian') {
          throw new Error('An Auth account already uses this guardian email but has no verified guardian record. Admissions approval is required before linking it.');
        }
        guardianProfileId = guardianAccount.user.id;
        if (guardianAccount.created) createdGuardianAuthId = guardianAccount.user.id;
        guardianCredentialsAvailable = guardianAccount.created;
        if (guardianAccount.created) initialGuardianPassword = guardianInitialPassword;
        if (guardianProfileId === studentAccount.user.id) throw new Error('Student and guardian identities must be separate accounts.');

        const { error: guardianProfileError } = await admin.from('profiles').upsert({
          id: guardianProfileId,
          full_name: application.guardian_name,
          phone: application.guardian_phone,
          role: 'parent',
          username: admissionNumber.toLowerCase(),
          is_active: false,
          account_status: 'disabled',
          password_change_required: true,
          password_change_required_at: new Date().toISOString(),
        }, { onConflict: 'id' });
        if (guardianProfileError) {
          logRegistrationError('Could not link guardian account profile', guardianProfileError);
          databaseFailure = guardianProfileError;
          throw new Error('Guardian account profile linkage failed.');
        }
      }

      await ensureLoginAlias(guardianProfileId, 'parent', admissionNumber);
    }

    let completionResult;
    if (manualRegistration && !guardianRequired) {
      completionResult = await supabase.rpc('complete_manual_student_registration_without_guardian', {
        target_application_id: applicationId,
        target_student_profile_id: studentAccount.user.id,
        target_subject_ids: subjectIds,
      });
    } else {
      if (!guardianProfileId) throw new Error('A guardian account is required for this approved admission.');
      completionResult = manualRegistration
        ? await supabase.rpc('complete_manual_student_registration', {
          target_application_id: applicationId,
          target_student_profile_id: studentAccount.user.id,
          target_guardian_profile_id: guardianProfileId,
        })
        : await supabase.rpc('complete_admission_enrollment', {
          target_application_id: applicationId,
          target_student_profile_id: studentAccount.user.id,
          target_guardian_profile_id: guardianProfileId,
        });
    }
    if (completionResult.error) {
      logRegistrationError('Could not complete student enrollment', completionResult.error);
      databaseFailure = completionResult.error;
      throw new Error(completionResult.error.message);
    }
    studentEnrollmentCompleted = true;
    if (studentPasswordChangeRequired) {
      const { error: passwordRequirementError } = await admin.from('profiles')
        .update({
          password_change_required: true,
          password_change_required_at: new Date().toISOString(),
        })
        .eq('id', studentAccount.user.id);
      if (passwordRequirementError) {
        logRegistrationError('Could not require the student to change the admission-number password', passwordRequirementError);
        databaseFailure = passwordRequirementError;
        const { error: disableError } = await admin.from('profiles')
          .update({ is_active: false, account_status: 'disabled' })
          .eq('id', studentAccount.user.id);
        if (disableError) {
          logRegistrationError('Could not disable the student account after password setup failed', disableError);
        }
        throw new RegistrationDatabaseError(passwordRequirementError);
      }
    }

    revalidatePath('/admissions-admin');
    revalidatePath('/admissions-admin/applications');
    revalidatePath(`/admissions-admin/applications/${applicationId}`);
    revalidatePath('/admissions-admin/register');
    revalidatePath('/admin/admissions');
    revalidatePath('/system-admin/admissions');
    revalidatePath('/admissions-admin/student-register');
    revalidatePath('/admissions-admin/placement');
    revalidatePath('/academics-admin/students');
    revalidatePath('/system-admin/students');
    revalidatePath('/academics-admin/assessments');
    revalidatePath('/system-admin/assessments');
    return {
      ok: true,
      admissionNumber,
      studentCredentialsAvailable: studentPasswordChangeRequired,
      initialStudentPassword,
      guardianCredentialsAvailable,
      initialGuardianPassword,
      placementPending: manualRegistration && !classId,
    };
  } catch (error) {
    console.error('[student-registration] Account provisioning failed', error);
    if (!studentEnrollmentCompleted) {
      for (const profileId of [createdGuardianAuthId, createdStudentAuthId]) {
        if (!profileId) continue;
        const { error: deleteError } = await admin.auth.admin.deleteUser(profileId);
        if (deleteError) {
          await admin.from('profiles').update({
            is_active: false,
            account_status: 'disabled',
            password_change_required: true,
            password_change_required_at: new Date().toISOString(),
          }).eq('id', profileId);
        }
      }
    }
    const { error: statusError } = await supabase.rpc('set_admission_provisioning_status', {
      target_application_id: applicationId,
      target_status: 'failed',
    });
    if (statusError) {
      console.error('Could not mark admission provisioning as failed:', statusError.message);
    }
    return {
      ok: false,
      error: error instanceof RegistrationAuthError
        ? safeAuthRegistrationError(error.authError)
        : safeRegistrationError(databaseFailure
          ?? (error instanceof RegistrationDatabaseError ? error.databaseError : {
            message: error instanceof Error ? error.message : 'Unknown account provisioning error.',
          })),
    };
  }
}

async function registerManualStudentCore(formData: FormData): Promise<ManualStudentRegistrationState> {
  const { supabase } = await requireSchoolRole(['admissions_admin', 'academics_admin', 'system_super_admin']);
  const registrationId = String(formData.get('registration_id') ?? '');
  const classId = String(formData.get('class_id') ?? '');
  const academicYearId = String(formData.get('academic_year_id') ?? '');
  const gradeLevel = String(formData.get('grade_level') ?? '');
  const firstName = capitalizeNameWords(String(formData.get('first_name') ?? ''));
  const middleName = capitalizeNameWords(String(formData.get('middle_name') ?? '')) || null;
  const lastName = capitalizeNameWords(String(formData.get('last_name') ?? ''));
  const admissionNumber = String(formData.get('admission_number') ?? '').trim().toUpperCase();
  const nationality = String(formData.get('nationality') ?? '').trim();
  const birthCertificateNumber = String(formData.get('birth_certificate_number') ?? '').trim();
  const previousSchool = String(formData.get('previous_school') ?? '').trim();
  const boardingStatus = String(formData.get('boarding_status') ?? 'day_scholar');
  const gender = String(formData.get('gender') ?? '');
  const dateOfBirth = String(formData.get('date_of_birth') ?? '');
  const rawSubjectIds = formData.getAll('subject_ids').map((value) => String(value).trim()).filter(Boolean);
  const registerAnother = formData.get('register_another') === 'true';
  if (!uuidPattern.test(registrationId) || (classId && !uuidPattern.test(classId))
    || (academicYearId && !uuidPattern.test(academicYearId))
    || (gradeLevel && !['Grade 10', 'Grade 11', 'Grade 12'].includes(gradeLevel))
    || rawSubjectIds.length > 30 || rawSubjectIds.some((id) => !uuidPattern.test(id))
    || new Set(rawSubjectIds).size !== rawSubjectIds.length) {
    return { error: 'Choose a valid registration token, academic placement and subject selection.' };
  }
  if (rawSubjectIds.length && (!academicYearId || !gradeLevel)) {
    return { error: 'Select an academic year and grade before choosing subjects.' };
  }
  if (!academicYearId || !gradeLevel) {
    return { error: 'Select an academic year and grade to register the student.' };
  }
  const parsedDateOfBirth = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (admissionNumber && !/^[A-Z0-9][A-Z0-9/_-]{1,39}$/.test(admissionNumber)) {
    return { error: 'Admission number must use 2–40 letters, numbers, slashes, underscores or hyphens.' };
  }
  if (firstName.length < 1 || firstName.length > 100 || lastName.length < 1 || lastName.length > 100
    || (middleName?.length ?? 0) > 100 || !['female', 'male', 'prefer_not_to_say'].includes(gender)
    || nationality.length < 1 || nationality.length > 80
    || birthCertificateNumber.length > 50 || previousSchool.length > 150
    || !['day_scholar', 'boarder'].includes(boardingStatus)
    || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || Number.isNaN(parsedDateOfBirth.getTime())
    || parsedDateOfBirth.toISOString().slice(0, 10) !== dateOfBirth || parsedDateOfBirth.getTime() > Date.now()) {
    return { error: 'Complete the required student details and ensure each value is within its allowed length.' };
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return { error: 'Secure account provisioning is not configured. Contact the system administrator.' };
  }
  if (rawSubjectIds.length) {
    const { data: offeredSubjects, error: offeringsError } = await supabase.from('grade_subject_offerings')
      .select('subject_id')
      .eq('academic_year_id', academicYearId)
      .eq('grade_level', gradeLevel)
      .eq('is_active', true)
      .in('subject_id', rawSubjectIds);
    if (offeringsError) {
      logRegistrationError('Could not validate student subject selections', offeringsError);
      return { error: safeRegistrationError(offeringsError) };
    }
    if ((offeredSubjects ?? []).length !== rawSubjectIds.length) {
      return { error: 'One or more selected subjects are not offered for the chosen grade and academic year.' };
    }
  }
  if (classId) {
    const { data: selectedClass, error: classLookupError } = await supabase.from('classes')
      .select('id,is_active,grade_level,academic_year_id').eq('id', classId).maybeSingle();
    if (classLookupError) {
      logRegistrationError('Could not verify selected class', classLookupError);
      return { error: safeRegistrationError(classLookupError) };
    }
    if (!selectedClass || !selectedClass.is_active || !selectedClass.grade_level
      || (academicYearId && selectedClass.academic_year_id !== academicYearId)
      || (gradeLevel && selectedClass.grade_level !== gradeLevel)) {
      return { error: 'Selected class is unavailable for the chosen academic year and grade.' };
    }
  }

  const registrationArguments = {
    target_registration_id: registrationId,
    target_class_id: classId || null,
    target_academic_year_id: academicYearId || null,
    target_grade_level: gradeLevel || null,
    target_first_name: firstName,
    target_middle_name: middleName,
    target_last_name: lastName,
    target_gender: gender,
    target_date_of_birth: dateOfBirth,
    target_nationality: nationality,
    target_birth_certificate_number: birthCertificateNumber || null,
    target_previous_school: previousSchool || null,
    target_boarding_status: boardingStatus,
  };
  const { data: prepared, error: prepareError } = await supabase.rpc('prepare_manual_student_registration_without_guardian', {
    ...registrationArguments,
    target_admission_number: admissionNumber || null,
  });
  if (prepareError) {
    logRegistrationError('Could not prepare manual student registration', prepareError);
    return { error: safeRegistrationError(prepareError) };
  }
  if (!prepared?.[0]) {
    console.error('[student-registration] Registration preparation returned no application record');
    return { error: 'Registration could not be prepared. Refresh the form and retry; contact support if it continues.' };
  }

  const enrollment = await enrollAdmission({
    applicationId: prepared[0].application_id,
    classId,
    manualRegistration: true,
    allowUnallocated: !classId,
    subjectIds: rawSubjectIds,
  });
  if (!enrollment.ok) return { error: enrollment.error ?? 'Student account provisioning failed. Retry using this form.' };

  revalidatePath('/admissions-admin');
  revalidatePath('/admissions-admin/register');
  revalidatePath('/admissions-admin/student-register');
  revalidatePath('/admissions-admin/placement');
  revalidatePath('/student');
  revalidatePath('/parent');
  return {
    ok: true,
    admissionNumber: enrollment.admissionNumber,
    studentCredentialsAvailable: enrollment.studentCredentialsAvailable,
    initialStudentPassword: enrollment.initialStudentPassword,
    guardianCredentialsAvailable: enrollment.guardianCredentialsAvailable,
    initialGuardianPassword: enrollment.initialGuardianPassword,
    placementPending: enrollment.placementPending,
    resetForm: registerAnother,
  };
}

export async function registerManualStudent(
  _previousState: ManualStudentRegistrationState,
  formData: FormData,
): Promise<ManualStudentRegistrationState> {
  return registerManualStudentCore(formData);
}

export type StudentImportResult = {
  row: number;
  status: 'imported' | 'duplicate' | 'failed';
  admissionNumber?: string;
  initialStudentPassword?: string;
  message?: string;
};

export type StudentImportState = {
  summary?: { total: number; imported: number; duplicates: number; failed: number };
  results?: StudentImportResult[];
  error?: string;
};

export async function checkStudentImportDuplicates(recordsJson: string): Promise<{ duplicateRows: number[]; error?: string }> {
  try {
    const { supabase } = await requireSchoolRole(['admissions_admin', 'academics_admin', 'system_super_admin']);
    if (recordsJson.length > 2_000_000) return { duplicateRows: [], error: 'The import preview is too large.' };
    const parsed: unknown = JSON.parse(recordsJson);
    if (!Array.isArray(parsed) || parsed.length > 500) return { duplicateRows: [], error: 'The import preview is invalid.' };

    const rowKeys: Array<{ row: number; nameKey: string; certificateKey: string; admissionKey: string }> = [];
    parsed.forEach((value, index) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return;
      const record = value as Record<string, unknown>;
      const text = (key: string) => typeof record[key] === 'string' ? record[key].trim() : '';
      const firstName = text('first_name').toLowerCase();
      const middleName = text('middle_name').toLowerCase();
      const lastName = text('last_name').toLowerCase();
      const dateOfBirth = text('date_of_birth');
      const certificateKey = text('birth_certificate_number').toLowerCase();
      const admissionKey = text('admission_number').toUpperCase();
      if (!firstName || !lastName || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return;
      const sourceRow = typeof record.source_row === 'number' && Number.isInteger(record.source_row) && record.source_row >= 2
        ? record.source_row
        : index + 2;
      const nameKey = `${firstName}|${middleName}|${lastName}|${dateOfBirth}`;
      rowKeys.push({ row: sourceRow, nameKey, certificateKey, admissionKey });
    });

    if (!rowKeys.length) return { duplicateRows: [] };
    const existingNames = new Set<string>();
    const existingCertificates = new Set<string>();
    const existingAdmissionNumbers = new Set<string>();
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.from('students')
        .select('first_name,middle_name,last_name,date_of_birth,birth_certificate_number,admission_number')
        .order('id')
        .range(offset, offset + pageSize - 1);
      if (error) return { duplicateRows: [], error: `Could not check existing student records: ${error.message}` };
      for (const student of data ?? []) {
        existingNames.add(
          `${student.first_name.trim().toLowerCase()}|${(student.middle_name ?? '').trim().toLowerCase()}|${student.last_name.trim().toLowerCase()}|${student.date_of_birth ?? ''}`,
        );
        if (student.birth_certificate_number) existingCertificates.add(student.birth_certificate_number.trim().toLowerCase());
        existingAdmissionNumbers.add(student.admission_number.toUpperCase());
      }
      if ((data?.length ?? 0) < pageSize) break;
    }

    return {
      duplicateRows: rowKeys
        .filter((record) => existingNames.has(record.nameKey)
          || (!!record.certificateKey && existingCertificates.has(record.certificateKey))
          || (!!record.admissionKey && existingAdmissionNumbers.has(record.admissionKey)))
        .map((record) => record.row),
    };
  } catch (error) {
    return { duplicateRows: [], error: error instanceof Error ? error.message : 'Could not check existing student records.' };
  }
}

export async function importStudentsFromSpreadsheet(
  _previousState: StudentImportState,
  formData: FormData,
): Promise<StudentImportState> {
  try {
    const { supabase } = await requireSchoolRole(['admissions_admin', 'academics_admin', 'system_super_admin']);
    const rawRows = String(formData.get('records_json') ?? '');
    if (!rawRows || rawRows.length > 2_000_000) return { error: 'The import data is empty or too large. Upload at most 500 validated rows.' };
    const records: unknown = JSON.parse(rawRows);
    if (!Array.isArray(records) || records.length === 0 || records.length > 500) {
      return { error: 'Import between 1 and 500 student rows at a time.' };
    }

    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const validDate = (value: string) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const date = new Date(`${value}T00:00:00.000Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && date.getTime() <= Date.now();
    };
    const normalized = records.map((value, index) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return { row: index + 2, fields: null, error: 'The row is not a valid record.' };
      }
      const row = value as Record<string, unknown>;
      const invalidSubjectIds = row.subject_ids !== undefined
        && (!Array.isArray(row.subject_ids) || row.subject_ids.some((id) => typeof id !== 'string'));
      const sourceRow = typeof row.source_row === 'number' && Number.isInteger(row.source_row) && row.source_row >= 2
        ? row.source_row
        : index + 2;
      const text = (key: string) => typeof row[key] === 'string' ? row[key].trim() : '';
      const fields = {
        registration_id: text('registration_id'),
        admission_number: text('admission_number').toUpperCase(),
        class_id: text('class_id'),
        academic_year_id: text('academic_year_id'),
        grade_level: text('grade_level'),
        subject_ids: Array.isArray(row.subject_ids)
          ? row.subject_ids.filter((id): id is string => typeof id === 'string').map((id) => id.trim())
          : [],
        first_name: capitalizeNameWords(text('first_name')),
        middle_name: capitalizeNameWords(text('middle_name')),
        last_name: capitalizeNameWords(text('last_name')),
        gender: text('gender'),
        date_of_birth: text('date_of_birth'),
        nationality: text('nationality') || 'Kenyan',
        birth_certificate_number: text('birth_certificate_number'),
        previous_school: text('previous_school'),
        boarding_status: text('boarding_status') || 'day_scholar',
      };
      if (!uuid.test(fields.registration_id) || (fields.class_id && !uuid.test(fields.class_id))
        || !uuid.test(fields.academic_year_id)
        || !['Grade 10', 'Grade 11', 'Grade 12'].includes(fields.grade_level)
        || invalidSubjectIds
        || fields.subject_ids.length > 30 || fields.subject_ids.some((id) => !uuid.test(id))
        || new Set(fields.subject_ids).size !== fields.subject_ids.length
        || fields.first_name.length < 1 || fields.first_name.length > 100
        || fields.middle_name.length > 100 || fields.last_name.length < 1 || fields.last_name.length > 100
        || (fields.admission_number && !/^[A-Z0-9][A-Z0-9/_-]{1,39}$/.test(fields.admission_number))
        || !['female', 'male', 'prefer_not_to_say'].includes(fields.gender)
        || !validDate(fields.date_of_birth)
        || (fields.boarding_status !== 'day_scholar' && fields.boarding_status !== 'boarder')) {
        return { row: sourceRow, fields, error: 'Required fields are missing or invalid.' };
      }
      return { row: sourceRow, fields, error: null };
    });

    const existingStudents: Array<{
      first_name: string;
      middle_name: string | null;
      last_name: string;
      date_of_birth: string | null;
      birth_certificate_number: string | null;
      admission_number: string;
    }> = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.from('students')
        .select('first_name,middle_name,last_name,date_of_birth,birth_certificate_number,admission_number')
        .order('id')
        .range(offset, offset + pageSize - 1);
      if (error) return { error: `Could not check for duplicate student records: ${error.message}` };
      existingStudents.push(...(data ?? []));
      if ((data?.length ?? 0) < pageSize) break;
    }
    const existingNames = new Set(existingStudents.map((student) =>
      `${student.first_name.trim().toLowerCase()}|${(student.middle_name ?? '').trim().toLowerCase()}|${student.last_name.trim().toLowerCase()}|${student.date_of_birth ?? ''}`));
    const existingCertificates = new Set(existingStudents
      .map((student) => student.birth_certificate_number?.trim().toLowerCase())
      .filter((value): value is string => !!value));
    const existingAdmissionNumbers = new Set(existingStudents.map((student) => student.admission_number.toUpperCase()));
    const seenNames = new Set<string>();
    const seenCertificates = new Set<string>();
    const seenAdmissionNumbers = new Set<string>();
    const results: StudentImportResult[] = [];

    for (const item of normalized) {
      if (!item.fields || item.error) {
        results.push({ row: item.row, status: 'failed', message: item.error ?? 'Invalid row.' });
        continue;
      }
      const fields = item.fields;
      const nameKey = `${fields.first_name.toLowerCase()}|${fields.middle_name.toLowerCase()}|${fields.last_name.toLowerCase()}|${fields.date_of_birth}`;
      const certificateKey = fields.birth_certificate_number.toLowerCase();
      const admissionKey = fields.admission_number;
      if (existingNames.has(nameKey) || (certificateKey && existingCertificates.has(certificateKey))
        || (admissionKey && existingAdmissionNumbers.has(admissionKey))
        || seenNames.has(nameKey) || (certificateKey && seenCertificates.has(certificateKey))
        || (admissionKey && seenAdmissionNumbers.has(admissionKey))) {
        results.push({ row: item.row, status: 'duplicate', message: 'A student with the same name and date of birth, birth certificate number or admission number already exists in this school or file.' });
        continue;
      }
      seenNames.add(nameKey);
      if (certificateKey) seenCertificates.add(certificateKey);
      if (admissionKey) seenAdmissionNumbers.add(admissionKey);

      const rowForm = new FormData();
      const { subject_ids: subjectIdsForRow, ...textFields } = fields;
      for (const [key, value] of Object.entries(textFields)) rowForm.set(key, value);
      for (const subjectId of subjectIdsForRow) rowForm.append('subject_ids', subjectId);
      const result = await registerManualStudentCore(rowForm);
      if (!result.ok || !result.admissionNumber) {
        results.push({ row: item.row, status: 'failed', message: result.error ?? 'Student registration failed.' });
      } else {
        existingNames.add(nameKey);
        if (certificateKey) existingCertificates.add(certificateKey);
        if (admissionKey) existingAdmissionNumbers.add(admissionKey);
        results.push({
          row: item.row,
          status: 'imported',
          admissionNumber: result.admissionNumber,
          initialStudentPassword: result.initialStudentPassword,
        });
      }
    }

    const imported = results.filter((result) => result.status === 'imported').length;
    const duplicates = results.filter((result) => result.status === 'duplicate').length;
    return {
      summary: { total: results.length, imported, duplicates, failed: results.length - imported - duplicates },
      results,
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'The student spreadsheet import could not be completed.' };
  }
}

export type StudentPlacementState = { ok?: boolean; error?: string };

export async function updateStudentPlacement(
  _previousState: StudentPlacementState,
  formData: FormData,
): Promise<StudentPlacementState> {
  const { supabase } = await requireSchoolRole(['admissions_admin', 'academics_admin', 'system_super_admin']);
  const studentId = String(formData.get('student_id') ?? '');
  const classId = String(formData.get('class_id') ?? '');
  const boardingStatus = String(formData.get('boarding_status') ?? '');
  if (!uuidPattern.test(studentId) || !uuidPattern.test(classId) || !['day_scholar', 'boarder'].includes(boardingStatus)) {
    return { error: 'Choose a valid student, configured class and boarding status.' };
  }
  const { error } = await supabase.rpc('update_manual_student_placement', {
    target_student_id: studentId,
    target_class_id: classId,
    target_boarding_status: boardingStatus,
  });
  if (error) return { error: `Could not update student placement: ${error.message}` };
  revalidatePath('/admissions-admin/placement');
  revalidatePath('/admissions-admin/student-register');
  revalidatePath('/academics-admin/students');
  revalidatePath('/system-admin/students');
  revalidatePath('/student');
  revalidatePath('/parent');
  return { ok: true };
}

export async function rejectAdmissionApplication(input: unknown): Promise<{ ok: boolean; error?: string }> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Select an application and provide a reason.' };
  const values = input as Record<string, unknown>;
  return transitionAdmissionApplication({
    applicationId: values.applicationId,
    status: 'rejected',
    note: values.reason,
  });
}
