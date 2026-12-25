export type AdminCollection =
  | 'students'
  | 'staff'
  | 'classes'
  | 'subjects'
  | 'terms'
  | 'exams'
  | 'marks'
  | 'attendance'
  | 'feeStructures'
  | 'fees'
  | 'admissions'
  | 'announcements'
  | 'events';

export type AdminRecord = {
  id: string;
  reference: string;
  name: string;
  group: string;
  detail: string;
  status: string;
  amountDue?: number;
  amountPaid?: number;
  score?: number;
  maxScore?: number;
};

export type AdminAuditEntry = {
  id: string;
  action: string;
  entity: string;
  summary: string;
  createdAt: string;
};

export type AdminPayment = {
  id: string;
  feeRecordId: string;
  receiptNumber: string;
  amount: number;
  method: 'Cash' | 'Bank transfer' | 'Cheque' | 'Other';
  reference: string;
  paidAt: string;
};

export type AdminRole =
  | 'system_super_admin'
  | 'principal_admin'
  | 'academics_admin'
  | 'hod'
  | 'finance_admin'
  | 'admissions_admin'
  | 'deputy_principal'
  | 'ict_admin'
  | 'teacher'
  | 'student'
  | 'parent';
export type AdminDemoUser = {
  id: string;
  displayName: string;
  demoEmail: string;
  role: AdminRole;
};

export type AdminSettings = {
  schoolName: string;
  phone: string;
  email: string;
  location: string;
  academicYear: string;
  currentTerm: string;
};

export type AdminDemoStore = Record<AdminCollection, AdminRecord[]> & {
  audit: AdminAuditEntry[];
  payments: AdminPayment[];
  users: AdminDemoUser[];
  settings: AdminSettings;
};

export const adminCollections: AdminCollection[] = [
  'students',
  'staff',
  'classes',
  'subjects',
  'terms',
  'exams',
  'marks',
  'attendance',
  'feeStructures',
  'fees',
  'admissions',
  'announcements',
  'events',
];

const STORAGE_KEY = 'lettea-admin-demo-v1';

function sampleRecords(records: Array<Omit<AdminRecord, 'id'>>): AdminRecord[] {
  return records.map((record, index) => ({ id: `demo-${index + 1}`, ...record }));
}

export function createSeedAdminStore(): AdminDemoStore {
  return {
    students: sampleRecords([
      { reference: 'DEMO-1001', name: 'Amani Wekesa', group: 'Form 1 · East', detail: 'Enrolled 2026', status: 'Active' },
      { reference: 'DEMO-1002', name: 'Nia Kamau', group: 'Form 1 · West', detail: 'Enrolled 2026', status: 'Active' },
      { reference: 'DEMO-1003', name: 'Baraka Otieno', group: 'Form 2 · East', detail: 'Enrolled 2025', status: 'Active' },
      { reference: 'DEMO-1004', name: 'Zuri Muthoni', group: 'Form 2 · West', detail: 'Enrolled 2025', status: 'Active' },
      { reference: 'DEMO-1005', name: 'Kito Njoroge', group: 'Form 3 · East', detail: 'Enrolled 2024', status: 'Active' },
      { reference: 'DEMO-1006', name: 'Imani Achieng', group: 'Form 4 · West', detail: 'Enrolled 2023', status: 'Active' },
      { reference: 'DEMO-1007', name: 'Taji Mwangi', group: 'Form 4 · East', detail: 'Record review required', status: 'Inactive' },
    ]),
    staff: sampleRecords([
      { reference: 'DEMO-T01', name: 'Wanjiku Njeri', group: 'Teacher · Languages', detail: 'English, Kiswahili', status: 'Active' },
      { reference: 'DEMO-T02', name: 'Peter Kiptoo', group: 'Teacher · Sciences', detail: 'Biology, Chemistry', status: 'Active' },
      { reference: 'DEMO-T03', name: 'Asha Mohamed', group: 'Teacher · Mathematics', detail: 'Mathematics', status: 'Active' },
      { reference: 'DEMO-S01', name: 'Daniel Barasa', group: 'Non-teaching · Administration', detail: 'Office support', status: 'Active' },
    ]),
    classes: sampleRecords([
      { reference: 'F1-E', name: 'Form 1 East', group: 'Form 1', detail: 'Class teacher: Demo staff', status: 'Active' },
      { reference: 'F1-W', name: 'Form 1 West', group: 'Form 1', detail: 'Class teacher: Demo staff', status: 'Active' },
      { reference: 'F2-E', name: 'Form 2 East', group: 'Form 2', detail: 'Class teacher: Demo staff', status: 'Active' },
      { reference: 'F2-W', name: 'Form 2 West', group: 'Form 2', detail: 'Class teacher: Demo staff', status: 'Active' },
      { reference: 'F3-E', name: 'Form 3 East', group: 'Form 3', detail: 'Class teacher: Demo staff', status: 'Active' },
      { reference: 'F4-W', name: 'Form 4 West', group: 'Form 4', detail: 'Class teacher: Demo staff', status: 'Active' },
    ]),
    subjects: sampleRecords([
      { reference: 'ENG', name: 'English', group: 'Languages', detail: 'Teacher: Demo staff', status: 'Active' },
      { reference: 'KIS', name: 'Kiswahili', group: 'Languages', detail: 'Teacher: Demo staff', status: 'Active' },
      { reference: 'MAT', name: 'Mathematics', group: 'Mathematics', detail: 'Teacher: Demo staff', status: 'Active' },
      { reference: 'BIO', name: 'Biology', group: 'Sciences', detail: 'Teacher: Demo staff', status: 'Active' },
      { reference: 'CHE', name: 'Chemistry', group: 'Sciences', detail: 'Teacher: Demo staff', status: 'Active' },
    ]),
    terms: sampleRecords([
      { reference: '2026', name: 'Term 1', group: '2026-01-05', detail: '2026-04-03', status: 'Completed' },
      { reference: '2026', name: 'Term 2', group: '2026-05-04', detail: '2026-08-07', status: 'Completed' },
      { reference: '2026', name: 'Term 3', group: '2026-08-31', detail: '2026-11-27', status: 'Current' },
    ]),
    exams: sampleRecords([
      { reference: 'EX-DEMO-01', name: 'Term 3 Assessment', group: 'Form 1', detail: 'Mathematics · 2026-11-12', status: 'Completed' },
      { reference: 'EX-DEMO-02', name: 'Term 3 Assessment', group: 'Form 2', detail: 'English · 2026-11-13', status: 'Completed' },
      { reference: 'EX-DEMO-03', name: 'Practice Examination', group: 'Form 4', detail: 'Mathematics · 2026-12-14', status: 'Scheduled' },
    ]),
    marks: sampleRecords([
      { reference: 'DEMO-1001', name: 'Amani Wekesa', group: 'Form 1 · Mathematics', detail: 'Term 3 Assessment', score: 78, maxScore: 100, status: 'B' },
      { reference: 'DEMO-1002', name: 'Nia Kamau', group: 'Form 1 · Mathematics', detail: 'Term 3 Assessment', score: 86, maxScore: 100, status: 'A' },
      { reference: 'DEMO-1003', name: 'Baraka Otieno', group: 'Form 2 · English', detail: 'Term 3 Assessment', score: 69, maxScore: 100, status: 'B' },
      { reference: 'DEMO-1005', name: 'Kito Njoroge', group: 'Form 3 · Mathematics', detail: 'Term 3 Assessment', score: 58, maxScore: 100, status: 'C' },
      { reference: 'DEMO-1006', name: 'Imani Achieng', group: 'Form 4 · Mathematics', detail: 'Term 3 Assessment', score: 91, maxScore: 100, status: 'A' },
    ]),
    attendance: sampleRecords([
      { reference: 'DEMO-1001', name: 'Amani Wekesa', group: 'Form 1 · East', detail: '2026-12-10', status: 'Present' },
      { reference: 'DEMO-1002', name: 'Nia Kamau', group: 'Form 1 · West', detail: '2026-12-10', status: 'Present' },
      { reference: 'DEMO-1003', name: 'Baraka Otieno', group: 'Form 2 · East', detail: '2026-12-10', status: 'Late' },
      { reference: 'DEMO-1004', name: 'Zuri Muthoni', group: 'Form 2 · West', detail: '2026-12-10', status: 'Absent' },
      { reference: 'DEMO-1005', name: 'Kito Njoroge', group: 'Form 3 · East', detail: '2026-12-10', status: 'Present' },
      { reference: 'DEMO-1006', name: 'Imani Achieng', group: 'Form 4 · West', detail: '2026-12-10', status: 'Present' },
    ]),
    feeStructures: sampleRecords([
      { reference: 'F1-T3', name: 'Form 1 · Term 3', group: 'Tuition', detail: 'Illustrative amount; verify with school', amountDue: 42000, status: 'Active' },
      { reference: 'F2-T3', name: 'Form 2 · Term 3', group: 'Tuition', detail: 'Illustrative amount; verify with school', amountDue: 45000, status: 'Active' },
      { reference: 'F3-T3', name: 'Form 3 · Term 3', group: 'Tuition', detail: 'Illustrative amount; verify with school', amountDue: 46000, status: 'Active' },
      { reference: 'F4-T3', name: 'Form 4 · Term 3', group: 'Tuition', detail: 'Illustrative amount; verify with school', amountDue: 48000, status: 'Active' },
    ]),
    fees: sampleRecords([
      { reference: 'DEMO-1001', name: 'Amani Wekesa', group: 'Form 1 · Term 3', detail: 'Manual ledger demo', amountDue: 42000, amountPaid: 32000, status: 'Part paid' },
      { reference: 'DEMO-1002', name: 'Nia Kamau', group: 'Form 1 · Term 3', detail: 'Manual ledger demo', amountDue: 42000, amountPaid: 42000, status: 'Paid' },
      { reference: 'DEMO-1003', name: 'Baraka Otieno', group: 'Form 2 · Term 3', detail: 'Manual ledger demo', amountDue: 45000, amountPaid: 30000, status: 'Part paid' },
      { reference: 'DEMO-1004', name: 'Zuri Muthoni', group: 'Form 2 · Term 3', detail: 'Manual ledger demo', amountDue: 45000, amountPaid: 15000, status: 'Part paid' },
      { reference: 'DEMO-1006', name: 'Imani Achieng', group: 'Form 4 · Term 3', detail: 'Manual ledger demo', amountDue: 48000, amountPaid: 48000, status: 'Paid' },
    ]),
    admissions: sampleRecords([
      { reference: 'APP-DEMO-021', name: 'Demo Applicant A', group: 'Form 1', detail: 'Received · 2026-12-08', status: 'Received' },
      { reference: 'APP-DEMO-020', name: 'Demo Applicant B', group: 'Form 2', detail: 'Under review · 2026-12-06', status: 'Under review' },
      { reference: 'APP-DEMO-019', name: 'Demo Applicant C', group: 'Form 1', detail: 'Received · 2026-12-03', status: 'Received' },
    ]),
    announcements: sampleRecords([
      { reference: 'ANN-DEMO-04', name: 'End-of-term reminder', group: 'All users', detail: 'Check the school calendar for verified dates.', status: 'Published' },
      { reference: 'ANN-DEMO-03', name: 'Library hours update', group: 'Students', detail: 'Demo notice for portal preview.', status: 'Draft' },
    ]),
    events: sampleRecords([
      { reference: 'EVT-DEMO-02', name: 'School community meeting', group: 'Main hall · demo', detail: '2026-12-18 10:00', status: 'Published' },
      { reference: 'EVT-DEMO-01', name: 'Term planning session', group: 'Staff · demo', detail: '2026-12-15 14:00', status: 'Draft' },
    ]),
    audit: [
      { id: 'audit-3', action: 'seeded', entity: 'Demo records', summary: 'Loaded sample administrator workspace', createdAt: '2026-12-10T07:00:00.000Z' },
    ],
    payments: [
      { id: 'payment-demo-1', feeRecordId: 'demo-1', receiptNumber: 'DEMO-RCPT-001', amount: 12000, method: 'Bank transfer', reference: 'DEMO-REF-001', paidAt: '2026-10-12T09:30:00.000Z' },
      { id: 'payment-demo-2', feeRecordId: 'demo-1', receiptNumber: 'DEMO-RCPT-002', amount: 20000, method: 'Cash', reference: 'DEMO-REF-002', paidAt: '2026-11-06T09:30:00.000Z' },
      { id: 'payment-demo-3', feeRecordId: 'demo-3', receiptNumber: 'DEMO-RCPT-003', amount: 30000, method: 'Bank transfer', reference: 'DEMO-REF-003', paidAt: '2026-11-09T09:30:00.000Z' },
      { id: 'payment-demo-4', feeRecordId: 'demo-4', receiptNumber: 'DEMO-RCPT-004', amount: 15000, method: 'Cash', reference: 'DEMO-REF-004', paidAt: '2026-11-12T09:30:00.000Z' },
      { id: 'payment-demo-5', feeRecordId: 'demo-2', receiptNumber: 'DEMO-RCPT-005', amount: 42000, method: 'Bank transfer', reference: 'DEMO-REF-005', paidAt: '2026-11-14T09:30:00.000Z' },
      { id: 'payment-demo-6', feeRecordId: 'demo-5', receiptNumber: 'DEMO-RCPT-006', amount: 48000, method: 'Cash', reference: 'DEMO-REF-006', paidAt: '2026-11-18T09:30:00.000Z' },
    ],
    users: [
      { id: 'user-demo-1', displayName: 'Demo Principal / School Admin', demoEmail: 'admin@example.test', role: 'principal_admin' },
      { id: 'user-demo-2', displayName: 'Demo Teacher', demoEmail: 'teacher@example.test', role: 'teacher' },
      { id: 'user-demo-3', displayName: 'Demo Student', demoEmail: 'student@example.test', role: 'student' },
      { id: 'user-demo-4', displayName: 'Demo Parent', demoEmail: 'parent@example.test', role: 'parent' },
    ],
    settings: {
      schoolName: 'LETEA SENIOR SCHOOL (Demo)',
      phone: '',
      email: '',
      location: '',
      academicYear: '2026',
      currentTerm: 'Term 3',
    },
  };
}

function isAdminDemoStore(value: unknown): value is AdminDemoStore {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<AdminDemoStore>;
  const validRecords = adminCollections.every((collection) => {
    const records = candidate[collection];
    return Array.isArray(records) && records.every(isAdminRecord);
  });
  const validAudit = Array.isArray(candidate.audit) && candidate.audit.every((entry) =>
    isObject(entry) && isString(entry.id) && isString(entry.action) && isString(entry.entity) && isString(entry.summary) && isString(entry.createdAt));
  const validPayments = Array.isArray(candidate.payments) && candidate.payments.every((payment) =>
    isObject(payment)
    && isString(payment.id)
    && isString(payment.feeRecordId)
    && isString(payment.receiptNumber)
    && typeof payment.amount === 'number'
    && Number.isFinite(payment.amount)
    && ['Cash', 'Bank transfer', 'Cheque', 'Other'].includes(String(payment.method))
    && isString(payment.reference)
    && isString(payment.paidAt));
  const validUsers = Array.isArray(candidate.users) && candidate.users.every((user) =>
    isObject(user)
    && isString(user.id)
    && isString(user.displayName)
    && isString(user.demoEmail)
    && [
      'system_super_admin',
      'principal_admin',
      'academics_admin',
      'hod',
      'finance_admin',
      'admissions_admin',
      'deputy_principal',
      'ict_admin',
      'teacher',
      'student',
      'parent',
    ].includes(String(user.role)));
  const settings = candidate.settings;
  const validSettings = isObject(settings)
    && isString(settings.schoolName)
    && isString(settings.phone)
    && isString(settings.email)
    && isString(settings.location)
    && isString(settings.academicYear)
    && isString(settings.currentTerm);
  return validRecords && validAudit && validPayments && validUsers && validSettings;
}

function isAdminRecord(value: unknown): value is AdminRecord {
  return isObject(value)
    && isString(value.id)
    && isString(value.reference)
    && isString(value.name)
    && isString(value.group)
    && isString(value.detail)
    && isString(value.status)
    && ['amountDue', 'amountPaid', 'score', 'maxScore'].every((key) => {
      const number = value[key];
      return number === undefined || (typeof number === 'number' && Number.isFinite(number));
    });
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

export function loadAdminDemoStore(): AdminDemoStore {
  if (typeof window === 'undefined') throw new Error('Administrator demo data can only be loaded in a browser.');
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (!saved) return createSeedAdminStore();

  const parsed: unknown = JSON.parse(saved);
  if (!isAdminDemoStore(parsed)) {
    throw new Error('Saved administrator demo data is invalid. Clear this site’s local storage to restart the demo.');
  }
  return parsed;
}

export function saveAdminDemoStore(store: AdminDemoStore): void {
  if (typeof window === 'undefined') throw new Error('Administrator demo data can only be saved in a browser.');
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export function createAuditEntry(action: string, entity: string, summary: string): AdminAuditEntry {
  return {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    action,
    entity,
    summary,
    createdAt: new Date().toISOString(),
  };
}
