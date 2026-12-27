import 'server-only';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { resolveRateLimitAddress } from '@/lib/security/client-ip';
import { sanitizeUploadName, validateUploadedFile, type UploadKind } from '@/lib/security/file-validation';

export const admissionDocumentTypes = new Set(['birth_certificate', 'previous_school_report', 'transfer_certificate', 'photograph', 'identification', 'other']);
export const admissionDocumentMimeTypes: Record<string, UploadKind> = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'image/jpeg': 'jpeg',
  'image/png': 'png',
};
export const admissionMaxFileBytes = 12 * 1024 * 1024;
export const admissionMaxTotalBytes = 30 * 1024 * 1024;
const bucket = 'school-admission-documents';
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getAdmissionUploadSigningSecret() {
  return process.env.ADMISSIONS_UPLOAD_SIGNING_SECRET?.trim()
    || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    || null;
}

export type AdmissionUploadIntent = {
  path: string;
  token: string;
  documentType: string;
  fileName: string;
  mimeType: string;
  size: number;
  expiresAt: number;
  signature: string;
};

type UnsignedAdmissionUploadIntent = Omit<AdmissionUploadIntent, 'signature'>;

export function signAdmissionUploadIntent(intent: UnsignedAdmissionUploadIntent, secret: string) {
  const payload = [intent.path, intent.token, intent.documentType, intent.fileName, intent.mimeType, intent.size, intent.expiresAt].join('\n');
  return createHmac('sha256', secret).update(payload).digest('hex');
}

export function verifyAdmissionUploadIntent(value: unknown, secret: string): value is AdmissionUploadIntent {
  if (typeof value !== 'object' || value === null) return false;
  const intent = value as Partial<AdmissionUploadIntent>;
  if (typeof intent.path !== 'string' || !new RegExp(`^${uuidPattern.source}/[A-Za-z0-9._-]{1,140}$`, 'i').test(intent.path)
    || typeof intent.token !== 'string' || intent.token.length < 16 || intent.token.length > 4096
    || typeof intent.documentType !== 'string' || !admissionDocumentTypes.has(intent.documentType)
    || typeof intent.fileName !== 'string' || intent.fileName.length < 1 || intent.fileName.length > 140
    || typeof intent.mimeType !== 'string' || !admissionDocumentMimeTypes[intent.mimeType]
    || typeof intent.size !== 'number' || !Number.isInteger(intent.size) || intent.size < 1 || intent.size > admissionMaxFileBytes
    || typeof intent.expiresAt !== 'number' || intent.expiresAt <= Date.now()
    || typeof intent.signature !== 'string' || !/^[a-f0-9]{64}$/.test(intent.signature)) return false;
  const expected = signAdmissionUploadIntent(intent as UnsignedAdmissionUploadIntent, secret);
  return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(intent.signature, 'hex'));
}

export async function allowAdmissionUploadRequest(request: Request, operation: string) {
  const admin = createSupabaseAdminClient();
  const address = resolveRateLimitAddress(request.headers);
  const bucketKey = createHash('sha256').update(`admissions-upload\n${operation}\n${address}`).digest('hex');
  const { data, error } = await admin.rpc('consume_school_login_attempt', {
    attempt_bucket_key: bucketKey,
    attempt_limit: 80,
    window_seconds: 900,
  });
  if (error) console.error('[admissions-upload]', { operation, reason: 'rate_limit_unavailable', code: error.code });
  return !error && data === true ? admin : null;
}

export async function createAdmissionUploadIntent(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  data: Record<string, unknown>,
  secret: string,
) {
  const documentType = typeof data.documentType === 'string' ? data.documentType : '';
  const fileNameInput = typeof data.fileName === 'string' ? data.fileName : '';
  const mimeType = typeof data.mimeType === 'string' ? data.mimeType : '';
  const size = typeof data.size === 'number' ? data.size : 0;
  const kind = admissionDocumentMimeTypes[mimeType];
  const extension = kind === 'jpeg' ? '.jpg' : kind ? `.${kind}` : '';
  if (!admissionDocumentTypes.has(documentType) || !kind || !Number.isInteger(size) || size < 1 || size > admissionMaxFileBytes
    || fileNameInput.length < 1 || fileNameInput.length > 255
    || `.${fileNameInput.split('.').pop()?.toLowerCase()}` !== extension) {
    return Response.json({ error: 'Choose a supported document under 12 MB with a matching file type.' }, { status: 400 });
  }

  const safeName = sanitizeUploadName(fileNameInput, extension).replace(/[^A-Za-z0-9._-]/g, '_');
  const unsigned = {
    path: `${randomUUID()}/${randomUUID()}-${safeName}`,
    documentType,
    fileName: safeName,
    mimeType,
    size,
    expiresAt: Date.now() + 30 * 60 * 1000,
  };
  const { data: signedUpload, error } = await admin.storage.from(bucket).createSignedUploadUrl(unsigned.path, { upsert: false });
  if (error || !signedUpload?.token) {
    console.error('[admissions-upload]', { operation: 'authorize', reason: 'signed_upload_failed', code: error?.name });
    return Response.json({ error: 'A secure upload could not be prepared.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  const intent: AdmissionUploadIntent = { ...unsigned, token: signedUpload.token, signature: signAdmissionUploadIntent({ ...unsigned, token: signedUpload.token }, secret) };
  return { intent, signedUpload };
}

export async function removeUnreferencedAdmissionUploads(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  intents: AdmissionUploadIntent[],
) {
  const paths = intents.map((intent) => intent.path);
  if (!paths.length) return Response.json({ ok: true });
  const { data: referenced, error } = await admin.from('admission_documents').select('storage_path').in('storage_path', paths);
  if (error) {
    console.error('[admissions-upload]', { operation: 'cleanup', reason: 'reference_check_failed', code: error.code });
    return Response.json({ error: 'Unused uploads could not be removed.' }, { status: 500 });
  }
  const referencedPaths = new Set((referenced ?? []).map((row) => row.storage_path));
  const unusedPaths = paths.filter((path) => !referencedPaths.has(path));
  if (unusedPaths.length) {
    const { error: removeError } = await admin.storage.from(bucket).remove(unusedPaths);
    if (removeError) {
      console.error('[admissions-upload]', { operation: 'cleanup', reason: 'remove_failed', code: removeError.name });
      return Response.json({ error: 'Unused uploads could not be removed.' }, { status: 500 });
    }
  }
  return Response.json({ ok: true });
}

export async function verifyAndFinalizeAdmissionUploads(request: Request, input: unknown) {
  const secret = getAdmissionUploadSigningSecret();
  if (!secret) return new Response(JSON.stringify({ error: 'Secure admissions submission is temporarily unavailable.' }), { status: 503 });
  if (typeof input !== 'object' || input === null) return new Response(JSON.stringify({ error: 'Provide a valid application.' }), { status: 400 });
  const documents = (input as Record<string, unknown>).documents;
  if (!Array.isArray(documents) || documents.length > 6 || !documents.every((item) => verifyAdmissionUploadIntent(item, secret))) {
    return new Response(JSON.stringify({ error: 'One or more uploaded documents could not be verified.' }), { status: 400 });
  }
  const intents = documents as AdmissionUploadIntent[];
  if (intents.reduce((total, intent) => total + intent.size, 0) > admissionMaxTotalBytes) {
    return new Response(JSON.stringify({ error: 'Application documents must total 30 MB or less.' }), { status: 400 });
  }
  const admin = await allowAdmissionUploadRequest(request, 'finalize');
  if (!admin) return new Response(JSON.stringify({ error: 'Admissions submission is temporarily unavailable. Try again later.' }), { status: 429 });

  for (const intent of intents) {
    const { data: download, error } = await admin.storage.from(bucket).download(intent.path);
    if (error || !download || download.size !== intent.size) {
      console.error('[admissions-upload]', { operation: 'finalize', reason: 'uploaded_file_unavailable_or_size_mismatch', code: error?.name });
      return new Response(JSON.stringify({ error: 'One or more uploaded documents could not be verified.' }), { status: 400 });
    }
    try {
      await validateUploadedFile(new File([download], intent.fileName, { type: intent.mimeType }), [admissionDocumentMimeTypes[intent.mimeType]], admissionMaxFileBytes);
    } catch {
      return new Response(JSON.stringify({ error: 'One or more uploaded documents have invalid file contents.' }), { status: 400 });
    }
  }

  return { admin, intents };
}