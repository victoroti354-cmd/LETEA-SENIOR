export type UploadKind = 'pdf' | 'doc' | 'docx' | 'ppt' | 'pptx' | 'jpeg' | 'png' | 'webp' | 'text';

const formats: Record<UploadKind, { extension: string; mimeType: string }> = {
  pdf: { extension: '.pdf', mimeType: 'application/pdf' },
  doc: { extension: '.doc', mimeType: 'application/msword' },
  docx: { extension: '.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  ppt: { extension: '.ppt', mimeType: 'application/vnd.ms-powerpoint' },
  pptx: { extension: '.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
  jpeg: { extension: '.jpg', mimeType: 'image/jpeg' },
  png: { extension: '.png', mimeType: 'image/png' },
  webp: { extension: '.webp', mimeType: 'image/webp' },
  text: { extension: '.txt', mimeType: 'text/plain' },
};

export async function validateUploadedFile(
  file: File,
  allowedKinds: readonly UploadKind[],
  maximumBytes: number,
): Promise<{ kind: UploadKind; safeName: string }> {
  if (file.size < 1 || file.size > maximumBytes) throw new Error('The selected file is empty or exceeds the allowed size.');
  const normalizedName = file.name.replaceAll('\\', '/').split('/').pop() ?? '';
  const extension = `.${normalizedName.split('.').pop()?.toLowerCase() ?? ''}`;
  const kind = allowedKinds.find((candidate) => formats[candidate].extension === extension);
  if (!kind || file.type !== formats[kind].mimeType) {
    throw new Error('The file extension and declared file type do not match an allowed format.');
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!hasExpectedSignature(kind, bytes)) throw new Error('The file contents do not match the selected file type.');

  return { kind, safeName: sanitizeUploadName(normalizedName, formats[kind].extension) };
}

export function sanitizeUploadName(name: string, expectedExtension: string): string {
  const leaf = name.replaceAll('\\', '/').split('/').pop() ?? '';
  const withoutExtension = leaf.slice(0, Math.max(0, leaf.length - expectedExtension.length));
  const safeStem = withoutExtension
    .replace(/[^A-Za-z0-9._() -]/g, '_')
    .replace(/\.{2,}/g, '_')
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 100);
  return `${safeStem || 'upload'}${expectedExtension}`;
}

function hasExpectedSignature(kind: UploadKind, bytes: Uint8Array): boolean {
  switch (kind) {
    case 'pdf':
      return startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]);
    case 'doc':
      return startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    case 'docx':
      return isOfficeZip(bytes, 'word/document.xml');
    case 'pptx':
      return isOfficeZip(bytes, 'ppt/presentation.xml');
    case 'ppt':
      return startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    case 'jpeg':
      return startsWith(bytes, [0xff, 0xd8, 0xff]);
    case 'png':
      return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'webp':
      return startsWith(bytes, [0x52, 0x49, 0x46, 0x46])
        && asciiAt(bytes, 8, 'WEBP');
    case 'text':
      try {
        new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        return !bytes.includes(0);
      } catch {
        return false;
      }
  }
}

function isOfficeZip(bytes: Uint8Array, requiredEntry: string): boolean {
  return startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])
    && containsAscii(bytes, '[Content_Types].xml')
    && containsAscii(bytes, requiredEntry);
}

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((byte, index) => bytes[index] === byte);
}

function asciiAt(bytes: Uint8Array, offset: number, expected: string): boolean {
  return [...expected].every((character, index) => bytes[offset + index] === character.charCodeAt(0));
}

function containsAscii(bytes: Uint8Array, expected: string): boolean {
  const needle = [...expected].map((character) => character.charCodeAt(0));
  for (let offset = 0; offset <= bytes.length - needle.length; offset += 1) {
    if (needle.every((byte, index) => bytes[offset + index] === byte)) return true;
  }
  return false;
}