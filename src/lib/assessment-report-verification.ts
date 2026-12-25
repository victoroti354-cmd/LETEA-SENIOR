import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

type AssessmentReportFingerprint = {
  studentId: string;
  marks: Array<{
    markId: string;
    assessmentId: string;
    subjectId: string;
    maxScore: number | null;
    score: number;
    grade: string | null;
    points: number | null;
    publishedAt: string | null;
  }>;
};

export type AssessmentReportClaims = {
  studentId: string;
  gradeLevel: string | null;
  digest: string;
};

const gradeCodes: Record<string, number> = {
  'Grade 10': 1,
  'Grade 11': 2,
  'Grade 12': 3,
};

const gradesByCode: Record<number, string | null> = {
  0: null,
  1: 'Grade 10',
  2: 'Grade 11',
  3: 'Grade 12',
};

function uuidToBytes(uuid: string) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(uuid)) {
    throw new Error('Assessment report verification received an invalid record ID.');
  }
  return Buffer.from(uuid.replaceAll('-', ''), 'hex');
}

function getSigningSecret() {
  const secret = process.env.ASSESSMENT_REPORT_SIGNING_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Assessment report verification is not configured. Set ASSESSMENT_REPORT_SIGNING_SECRET on the server.');
  return secret;
}

function getEncryptionKey() {
  return createHash('sha256').update(getSigningSecret()).digest();
}

export function createAssessmentReportFingerprintDigest(fingerprint: AssessmentReportFingerprint) {
  return createHash('sha256').update(JSON.stringify(fingerprint)).digest('hex');
}

export function createAssessmentReportToken(fingerprint: AssessmentReportFingerprint, gradeLevel?: string) {
  const digest = createAssessmentReportFingerprintDigest(fingerprint);
  const gradeCode = gradeLevel ? gradeCodes[gradeLevel] : 0;
  if (gradeCode === undefined) throw new Error('Assessment report verification received an unsupported grade.');
  const reportClaims = Buffer.concat([
    uuidToBytes(fingerprint.studentId),
    Buffer.from([gradeCode]),
    Buffer.from(digest, 'hex'),
  ]);
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getEncryptionKey(), nonce);
  cipher.setAAD(Buffer.from('v1'));
  const ciphertext = Buffer.concat([cipher.update(reportClaims), cipher.final()]);
  return `v1.${Buffer.concat([nonce, ciphertext, cipher.getAuthTag()]).toString('base64url')}`;
}

export function verifyAssessmentReportToken(token: string): AssessmentReportClaims | null {
  const [version, payload, extra] = token.split('.');
  if (version !== 'v1' || !/^[A-Za-z0-9_-]+$/.test(payload ?? '') || extra) return null;
  const encryptedClaims = Buffer.from(payload, 'base64url');
  if (encryptedClaims.length !== 77 || encryptedClaims.toString('base64url') !== payload) return null;
  const nonce = encryptedClaims.subarray(0, 12);
  const ciphertext = encryptedClaims.subarray(12, -16);
  const authTag = encryptedClaims.subarray(-16);
  let claims: Buffer;
  try {
    const decipher = createDecipheriv('aes-256-gcm', getEncryptionKey(), nonce);
    decipher.setAAD(Buffer.from(version));
    decipher.setAuthTag(authTag);
    claims = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    return null;
  }
  const gradeLevel = gradesByCode[claims[16]];
  if (claims.length !== 49 || gradeLevel === undefined) return null;
  const studentId = claims.subarray(0, 16).toString('hex').replace(
    /^(.{8})(.{4})(.{4})(.{4})(.{12})$/,
    '$1-$2-$3-$4-$5',
  );
  return { studentId, gradeLevel, digest: claims.subarray(17).toString('hex') };
}

export function getAssessmentReportVerificationCode(token: string) {
  const claims = verifyAssessmentReportToken(token);
  return claims?.digest.slice(0, 12).toUpperCase() ?? '';
}
