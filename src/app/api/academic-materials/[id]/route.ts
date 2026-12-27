import { notFound, redirect } from 'next/navigation';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { completeAdministratorRoles } from '@/lib/school-domain';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireSchoolRole(['teacher', 'student', 'parent', 'academics_admin', ...completeAdministratorRoles]);
  const { data: material, error } = await supabase.from('learning_materials')
    .select('storage_path').eq('id', id).single();
  if (error || !material) notFound();

  const { data: signedFile, error: signedError } = await supabase.storage
    .from('academic-learning-centre').createSignedUrl(material.storage_path, 60);
  if (signedError) {
    console.error('[academic-download]', { operation: 'learning-material-signed-url', code: signedError.name });
    return Response.json({ error: 'The learning resource could not be opened securely.' }, { status: 500, headers: { 'Cache-Control': 'no-store, private' } });
  }
  redirect(signedFile.signedUrl);
}
