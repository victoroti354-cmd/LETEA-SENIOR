import { notFound, redirect } from 'next/navigation';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { completeAdministratorRoles } from '@/lib/school-domain';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireSchoolRole(['teacher', 'student', 'parent', 'academics_admin', ...completeAdministratorRoles]);
  const { data: assignment, error } = await supabase.from('assignment_records')
    .select('attachment_path').eq('id', id).single();
  if (error || !assignment?.attachment_path) notFound();
  const { data: file, error: signedError } = await supabase.storage
    .from('academic-assignment-files').createSignedUrl(assignment.attachment_path, 60);
  if (signedError) {
    console.error('[academic-download]', { operation: 'assignment-signed-url', code: signedError.name });
    return Response.json({ error: 'The assignment file could not be opened securely.' }, { status: 500, headers: { 'Cache-Control': 'no-store, private' } });
  }
  redirect(file.signedUrl);
}
