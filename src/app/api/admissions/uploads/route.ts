import { isSameOriginJsonPost } from '@/lib/supabase/route-security';
import {
  allowAdmissionUploadRequest,
  createAdmissionUploadIntent,
  getAdmissionUploadSigningSecret,
  removeUnreferencedAdmissionUploads,
  verifyAdmissionUploadIntent,
} from '@/lib/security/admission-uploads';

const noStoreHeaders = { 'Cache-Control': 'no-store, private' };

export async function POST(request: Request) {
  if (!isSameOriginJsonPost(request)) return Response.json({ error: 'Request rejected.' }, { status: 403 });
  if (Number(request.headers.get('content-length') ?? 0) > 64 * 1024) return Response.json({ error: 'Upload request is too large.' }, { status: 413 });

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: 'Provide valid upload details.' }, { status: 400 });
  }
  if (typeof input !== 'object' || input === null) return Response.json({ error: 'Provide valid upload details.' }, { status: 400 });
  const data = input as Record<string, unknown>;
  const admin = await allowAdmissionUploadRequest(request, data.operation === 'cleanup' ? 'cleanup' : 'authorize');
  if (!admin) return Response.json({ error: 'Uploads are temporarily unavailable. Try again later.' }, { status: 429, headers: noStoreHeaders });
  const secret = getAdmissionUploadSigningSecret();
  if (!secret) return Response.json({ error: 'Secure uploads are temporarily unavailable.' }, { status: 503, headers: noStoreHeaders });

  if (data.operation === 'cleanup') {
    const intents = data.intents;
    if (!Array.isArray(intents) || intents.length > 6 || !intents.every((intent) => verifyAdmissionUploadIntent(intent, secret))) {
      return Response.json({ error: 'Upload cleanup request is invalid.' }, { status: 400 });
    }
    return removeUnreferencedAdmissionUploads(admin, intents);
  }
  const result = await createAdmissionUploadIntent(admin, data, secret);
  if (result instanceof Response) return result;
  return Response.json({ intent: result.intent, signedUpload: result.signedUpload }, { headers: noStoreHeaders });
}