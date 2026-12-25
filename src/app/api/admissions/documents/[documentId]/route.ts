import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireSchoolRole } from '@/lib/supabase/auth';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ documentId: string }> }) {
  const { profile } = await requireSchoolRole(['admissions_admin']);
  if (!profile.is_active || profile.account_status !== 'active') {
    return Response.json({ error: 'Your account is not active.' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  const { documentId } = await params;
  if (!uuidPattern.test(documentId)) return Response.json({ error: 'Document not found.' }, { status: 404 });

  const admin = createSupabaseAdminClient();
  const { data: document, error: documentError } = await admin
    .from('admission_documents')
    .select('storage_path,application_id')
    .eq('id', documentId)
    .maybeSingle();
  if (documentError) return Response.json({ error: 'The application document could not be verified.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  if (!document) return Response.json({ error: 'Document not found.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const { error: auditError } = await admin.from('audit_logs').insert({
    actor_profile_id: profile.id,
    action: 'admission_document_opened',
    entity: 'admission_documents',
    entity_id: documentId,
    details: { application_id: document.application_id },
  });
  if (auditError) return Response.json({ error: 'Document access could not be audited.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });

  const { data: signed, error: signedError } = await admin.storage
    .from('school-admission-documents')
    .createSignedUrl(document.storage_path, 120);
  if (signedError || !signed?.signedUrl) {
    return Response.json({ error: 'The private document could not be opened.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
  return new Response(null, {
    status: 302,
    headers: { Location: signed.signedUrl, 'Cache-Control': 'no-store, private', 'Referrer-Policy': 'no-referrer' },
  });
}
