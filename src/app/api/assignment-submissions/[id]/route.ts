import { notFound, redirect } from 'next/navigation';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { completeAdministratorRoles } from '@/lib/school-domain';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireSchoolRole(['teacher', 'student', ...completeAdministratorRoles]);
  const { data: submission, error } = await supabase.from('assignment_submissions')
    .select('storage_path').eq('id', id).single();
  if (error || !submission?.storage_path) notFound();
  const { data: file, error: signedError } = await supabase.storage
    .from('academic-assignment-files').createSignedUrl(submission.storage_path, 60);
  if (signedError) {
    console.error('[academic-download]', { operation: 'submission-signed-url', code: signedError.name });
    return Response.json({ error: 'The submission file could not be opened securely.' }, { status: 500, headers: { 'Cache-Control': 'no-store, private' } });
  }
  redirect(file.signedUrl);
}
