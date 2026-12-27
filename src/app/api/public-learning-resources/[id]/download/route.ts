import { notFound, redirect } from 'next/navigation';
import { createPublicSupabaseServerClient } from '@/lib/supabase/public';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = createPublicSupabaseServerClient();
  const { data: resource, error } = await supabase.from('public_learning_resources')
    .select('storage_path,file_name')
    .eq('id', id)
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .maybeSingle();
  if (error || !resource) notFound();

  const { data, error: signedUrlError } = await supabase.storage
    .from('public-learning-resources')
    .createSignedUrl(resource.storage_path, 120, { download: resource.file_name });
  if (signedUrlError) {
    console.error('[public-resource-download]', { operation: 'signed-url', code: signedUrlError.name });
    return Response.json({ error: 'The published learning resource could not be opened.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
  redirect(data.signedUrl);
}
