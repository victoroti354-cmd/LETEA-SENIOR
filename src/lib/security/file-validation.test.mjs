import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeUploadName, validateUploadedFile } from './file-validation.ts';

const file = (name, type, bytes) => new File([Uint8Array.from(bytes)], name, { type });

test('accepts a correctly signed PDF with matching extension and MIME type', async () => {
  const result = await validateUploadedFile(file('report.pdf', 'application/pdf', [0x25, 0x50, 0x44, 0x46, 0x2d]), ['pdf'], 1024);
  assert.equal(result.kind, 'pdf');
  assert.equal(result.safeName, 'report.pdf');
});

test('rejects mismatched extensions, MIME types, and executable content', async () => {
  await assert.rejects(validateUploadedFile(file('fake.pdf', 'application/pdf', [0x4d, 0x5a, 0, 0]), ['pdf'], 1024));
  await assert.rejects(validateUploadedFile(file('file.exe', 'application/pdf', [0x25, 0x50, 0x44, 0x46, 0x2d]), ['pdf'], 1024));
  await assert.rejects(validateUploadedFile(file('file.pdf', 'image/png', [0x25, 0x50, 0x44, 0x46, 0x2d]), ['pdf'], 1024));
});

test('rejects empty and oversized files', async () => {
  await assert.rejects(validateUploadedFile(file('empty.pdf', 'application/pdf', []), ['pdf'], 1024));
  await assert.rejects(validateUploadedFile(file('large.pdf', 'application/pdf', [0x25, 0x50, 0x44, 0x46, 0x2d]), ['pdf'], 4));
});

test('recognizes Office ZIP documents and rejects a ZIP without the required document entry', async () => {
  const docxBytes = [0x50, 0x4b, 0x03, 0x04, ...Buffer.from('[Content_Types].xml word/document.xml')];
  assert.equal((await validateUploadedFile(file('school.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', docxBytes), ['docx'], 1024)).kind, 'docx');
  await assert.rejects(validateUploadedFile(file('fake.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', [0x50, 0x4b, 0x03, 0x04, ...Buffer.from('readme.txt')]), ['docx'], 1024));
});

test('sanitizes path components, traversal-like names, and unsafe characters', () => {
  assert.equal(sanitizeUploadName('../Learner report?.pdf', '.pdf'), 'Learner report_.pdf');
});