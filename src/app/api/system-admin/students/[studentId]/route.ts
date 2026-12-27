import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isSameOriginJsonPost } from '@/lib/supabase/route-security';
import { createSupabaseRouteClient } from '@/lib/supabase/server';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function DELETE(request: Request, context: { params: Promise<{ studentId: string }> }) {
  if (!isSameOriginJsonPost(request)) return Response.json({ error: 'Request rejected.' }, { status: 403 });

  const { studentId } = await context.params;
  if (!uuidPattern.test(studentId)) return Response.json({ error: 'Choose a valid student record.' }, { status: 400 });

  const supabase = await createSupabaseRouteClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return Response.json({ error: 'Sign in as the System Super Admin first.' }, { status: 401 });

  const { data: actor, error: actorError } = await supabase.from('profiles')
    .select('id,role,is_active,account_status,password_change_required')
    .eq('id', authData.user.id)
    .maybeSingle();
  if (actorError || !actor || actor.role !== 'system_super_admin' || !actor.is_active
    || actor.account_status !== 'active' || actor.password_change_required) {
    return Response.json({ error: 'Only an active System Super Admin can permanently delete students.' }, { status: 403 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: 'Provide a permanent-deletion confirmation.' }, { status: 400 });
  }
  const confirmation = typeof (input as Record<string, unknown>)?.confirmation === 'string'
    ? (input as Record<string, string>).confirmation
    : '';
  if (confirmation !== 'DELETE STUDENT') {
    return Response.json({ error: 'Type DELETE STUDENT to confirm permanent deletion.' }, { status: 400 });
  }

  let admin: ReturnType<typeof createSupabaseAdminClient>;
  try {
    admin = createSupabaseAdminClient();
  } catch {
    return Response.json({ error: 'Permanent deletion is not configured.' }, { status: 503 });
  }

  const { data: student, error: studentError } = await admin.from('students')
    .select('id,profile_id,admission_number,first_name,middle_name,last_name,status')
    .eq('id', studentId)
    .maybeSingle();
  if (studentError || !student) {
    return Response.json({ error: 'The student record could not be verified.' }, { status: 404 });
  }

  const { data: applications } = await admin.from('admission_applications')
    .select('id')
    .eq('student_id', studentId);
  const applicationIds = (applications ?? []).map((application) => application.id);
  const { data: documents } = applicationIds.length
    ? await admin.from('admission_documents').select('storage_path').in('application_id', applicationIds)
    : { data: [] as Array<{ storage_path: string }> };
  const storagePaths = (documents ?? []).map((document) => document.storage_path).filter((path): path is string => Boolean(path));

  const { error: auditError } = await admin.from('audit_logs').insert({
    actor_profile_id: actor.id,
    action: 'student_permanent_delete_requested',
    entity: 'students',
    entity_id: studentId,
    details: {
      admission_number: student.admission_number,
      name: [student.first_name, student.middle_name, student.last_name].filter(Boolean).join(' '),
      previous_status: student.status,
      auth_profile_id: student.profile_id,
    },
  });
  if (auditError) {
    return Response.json({ error: 'Permanent deletion was stopped because the security event could not be recorded.' }, { status: 503 });
  }

  try {
    await admin.from('student_guardians').delete().eq('student_id', studentId);
    await admin.from('student_subject_selections').delete().eq('student_id', studentId);
    await admin.from('assessment_student_roster').delete().eq('student_id', studentId);
    await admin.from('examination_marks').delete().eq('student_id', studentId);
    await admin.from('attendance').delete().eq('student_id', studentId);
    await admin.from('student_enrollment_history').delete().eq('student_id', studentId);
    await admin.from('admission_letter_records').delete().eq('student_id', studentId);
    await admin.from('admission_applications').update({ student_id: null }).eq('student_id', studentId);

    const { data: feeAccounts } = await admin.from('fee_accounts').select('id').eq('student_id', studentId);
    const feeAccountIds = (feeAccounts ?? []).map((account) => account.id);
    if (feeAccountIds.length) await admin.from('fee_payments').delete().in('fee_account_id', feeAccountIds);
    await admin.from('fee_accounts').delete().eq('student_id', studentId);

    if (student.profile_id) {
      await admin.from('assignment_submissions').delete().eq('student_profile_id', student.profile_id);
      await admin.from('notifications').delete().eq('profile_id', student.profile_id);
      await admin.from('profile_login_aliases').delete().eq('profile_id', student.profile_id);
    }

    const { error: deleteError } = await admin.from('students').delete().eq('id', studentId);
    if (deleteError) {
      return Response.json({ error: 'The student record has linked history that prevents permanent deletion. Review and archive the record instead.' }, { status: 409 });
    }

    if (student.profile_id) {
      const { error: authDeleteError } = await admin.auth.admin.deleteUser(student.profile_id);
      if (authDeleteError) {
        return Response.json({ error: 'The student record was deleted, but the sign-in account could not be removed. A temporary retry is required.' }, { status: 500 });
      }
    }

    if (storagePaths.length) {
      const { error: storageError } = await admin.storage.from('school-admission-documents').remove(storagePaths);
      if (storageError) console.error('[student-permanent-delete]', { reason: 'admission_documents_storage_cleanup_failed', code: storageError.name });
    }

    await admin.from('audit_logs').insert({
      actor_profile_id: actor.id,
      action: 'student_permanently_deleted',
      entity: 'students',
      entity_id: studentId,
      details: { admission_number: student.admission_number },
    });

    return Response.json({ ok: true, deletedStudentId: studentId }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[student-permanent-delete]', { reason: 'unexpected_server_error', code: error instanceof Error ? error.name : undefined });
    return Response.json({ error: 'Permanent deletion could not be completed safely.' }, { status: 500 });
  }
}
