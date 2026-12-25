import { notFound, redirect } from 'next/navigation';
import { requireSchoolRole } from '@/lib/supabase/auth';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireSchoolRole(['teacher', 'student', 'parent', 'academics_admin', 'system_super_admin']);
  const { data: material, error } = await supabase.from('learning_materials')
    .select('storage_path').eq('id', id).single();
  if (error || !material) notFound();

  const { data: signedFile, error: signedError } = await supabase.storage
    .from('academic-learning-centre').createSignedUrl(material.storage_path, 60);
  if (signedError) throw new Error(`Could not create an authorized learning resource download: ${signedError.message}`);
  redirect(signedFile.signedUrl);
}
