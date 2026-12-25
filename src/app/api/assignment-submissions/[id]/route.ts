import { notFound, redirect } from 'next/navigation';
import { requireSchoolRole } from '@/lib/supabase/auth';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireSchoolRole(['teacher', 'student']);
  const { data: submission, error } = await supabase.from('assignment_submissions')
    .select('storage_path').eq('id', id).single();
  if (error || !submission?.storage_path) notFound();
  const { data: file, error: signedError } = await supabase.storage
    .from('academic-assignment-files').createSignedUrl(submission.storage_path, 60);
  if (signedError) throw new Error(`Could not create an authorized submission download: ${signedError.message}`);
  redirect(file.signedUrl);
}
