import type { AdminCollection, AdminRecord } from '@/lib/admin-demo-service';

export type AdminFieldKey = keyof AdminRecord;
export type AdminField = {
  key: AdminFieldKey;
  label: string;
  kind?: 'text' | 'number' | 'date' | 'select';
  required?: boolean;
  options?: string[];
  placeholder?: string;
  min?: number;
};

export type AdminColumnKey = AdminFieldKey | 'balance' | 'grade';

export type AdminModuleConfig = {
  title: string;
  singular: string;
  description: string;
  columns: Array<{ key: AdminColumnKey; label: string }>;
  fields: AdminField[];
};

const commonStatus = ['Active', 'Inactive'];
const admissionStatus = ['Received', 'Under review', 'Accepted', 'Declined'];
const publishedStatus = ['Draft', 'Published'];

export const moduleConfig: Record<AdminCollection, AdminModuleConfig> = {
  students: {
    title: 'Students',
    singular: 'student',
    description: 'Register learners, assign classes and maintain demo student records.',
    columns: [{ key: 'reference', label: 'Admission no.' }, { key: 'name', label: 'Student' }, { key: 'group', label: 'Class' }, { key: 'detail', label: 'Notes' }, { key: 'status', label: 'Status' }],
    fields: [
      { key: 'reference', label: 'Admission number', placeholder: 'Leave blank to auto-assign demo number', required: false },
      { key: 'name', label: 'Student name' },
      { key: 'group', label: 'Class / stream', placeholder: 'e.g. Form 1 · East' },
      { key: 'detail', label: 'Notes', required: false },
      { key: 'status', label: 'Status', kind: 'select', options: ['Active', 'Inactive', 'Graduated', 'Transferred'] },
    ],
  },
  staff: {
    title: 'Staff',
    singular: 'staff member',
    description: 'Maintain teaching and non-teaching staff demo records, roles and subject assignments.',
    columns: [{ key: 'reference', label: 'Staff no.' }, { key: 'name', label: 'Staff member' }, { key: 'group', label: 'Department / role' }, { key: 'detail', label: 'Subjects / duties' }, { key: 'status', label: 'Status' }],
    fields: [
      { key: 'reference', label: 'Staff number', placeholder: 'Leave blank to auto-assign demo number', required: false },
      { key: 'name', label: 'Staff name' },
      { key: 'group', label: 'Department / role' },
      { key: 'detail', label: 'Subjects / responsibilities', required: false },
      { key: 'status', label: 'Status', kind: 'select', options: commonStatus },
    ],
  },
  classes: {
    title: 'Classes',
    singular: 'class',
    description: 'Create classes and assign streams and class-teacher placeholders.',
    columns: [{ key: 'reference', label: 'Code' }, { key: 'name', label: 'Class' }, { key: 'group', label: 'Year / stream' }, { key: 'detail', label: 'Class teacher' }, { key: 'status', label: 'Status' }],
    fields: [
      { key: 'reference', label: 'Class code' },
      { key: 'name', label: 'Class name' },
      { key: 'group', label: 'Year / stream' },
      { key: 'detail', label: 'Class teacher', required: false },
      { key: 'status', label: 'Status', kind: 'select', options: commonStatus },
    ],
  },
  subjects: {
    title: 'Subjects',
    singular: 'subject',
    description: 'Maintain the subject catalogue and demo teaching assignments.',
    columns: [{ key: 'reference', label: 'Code' }, { key: 'name', label: 'Subject' }, { key: 'group', label: 'Department' }, { key: 'detail', label: 'Assignment' }, { key: 'status', label: 'Status' }],
    fields: [
      { key: 'reference', label: 'Subject code' },
      { key: 'name', label: 'Subject name' },
      { key: 'group', label: 'Department' },
      { key: 'detail', label: 'Teacher / class assignment', required: false },
      { key: 'status', label: 'Status', kind: 'select', options: commonStatus },
    ],
  },
  terms: {
    title: 'Academic years & terms',
    singular: 'term',
    description: 'Configure demo academic years and term dates. Confirm the official school calendar before use.',
    columns: [{ key: 'reference', label: 'Academic year' }, { key: 'name', label: 'Term' }, { key: 'group', label: 'Start date' }, { key: 'detail', label: 'End date' }, { key: 'status', label: 'Status' }],
    fields: [
      { key: 'reference', label: 'Academic year', kind: 'number', min: 2020 },
      { key: 'name', label: 'Term name', placeholder: 'e.g. Term 1' },
      { key: 'group', label: 'Start date', kind: 'date' },
      { key: 'detail', label: 'End date', kind: 'date' },
      { key: 'status', label: 'Status', kind: 'select', options: ['Upcoming', 'Current', 'Completed'] },
    ],
  },
  exams: {
    title: 'Examinations',
    singular: 'examination',
    description: 'Schedule assessment events and manage exam types, classes and dates.',
    columns: [{ key: 'reference', label: 'Exam code' }, { key: 'name', label: 'Examination' }, { key: 'group', label: 'Class' }, { key: 'detail', label: 'Subject / date' }, { key: 'status', label: 'Status' }],
    fields: [
      { key: 'reference', label: 'Exam code', required: false },
      { key: 'name', label: 'Examination name' },
      { key: 'group', label: 'Class' },
      { key: 'detail', label: 'Subject / date' },
      { key: 'status', label: 'Status', kind: 'select', options: ['Scheduled', 'In progress', 'Completed'] },
    ],
  },
  marks: {
    title: 'Examination marks',
    singular: 'mark',
    description: 'Enter and update demo marks. A simple percentage grade is calculated for display only.',
    columns: [{ key: 'reference', label: 'Admission no.' }, { key: 'name', label: 'Student' }, { key: 'group', label: 'Class / subject' }, { key: 'detail', label: 'Assessment' }, { key: 'score', label: 'Score' }, { key: 'grade', label: 'Grade' }],
    fields: [
      { key: 'reference', label: 'Student admission number' },
      { key: 'name', label: 'Student name' },
      { key: 'group', label: 'Class / subject' },
      { key: 'detail', label: 'Assessment name' },
      { key: 'score', label: 'Score', kind: 'number', min: 0 },
      { key: 'maxScore', label: 'Maximum score', kind: 'number', min: 1 },
    ],
  },
  attendance: {
    title: 'Attendance',
    singular: 'attendance record',
    description: 'Record and review daily learner attendance by date and class.',
    columns: [{ key: 'reference', label: 'Admission no.' }, { key: 'name', label: 'Student' }, { key: 'group', label: 'Class' }, { key: 'detail', label: 'Date' }, { key: 'status', label: 'Attendance' }],
    fields: [
      { key: 'reference', label: 'Student admission number' },
      { key: 'name', label: 'Student name' },
      { key: 'group', label: 'Class' },
      { key: 'detail', label: 'Attendance date', kind: 'date' },
      { key: 'status', label: 'Attendance', kind: 'select', options: ['Present', 'Absent', 'Late', 'Excused'] },
    ],
  },
  feeStructures: {
    title: 'Fee structures',
    singular: 'fee structure',
    description: 'Set illustrative class and term fee amounts. Confirm all approved fees with school leadership.',
    columns: [{ key: 'reference', label: 'Structure code' }, { key: 'name', label: 'Class / term' }, { key: 'group', label: 'Fee item' }, { key: 'amountDue', label: 'Amount (KES)' }, { key: 'detail', label: 'Notes' }, { key: 'status', label: 'Status' }],
    fields: [
      { key: 'reference', label: 'Structure code' },
      { key: 'name', label: 'Class / term' },
      { key: 'group', label: 'Fee item' },
      { key: 'amountDue', label: 'Amount (KES)', kind: 'number', min: 0 },
      { key: 'detail', label: 'Notes', required: false },
      { key: 'status', label: 'Status', kind: 'select', options: commonStatus },
    ],
  },
  fees: {
    title: 'Fees & balances',
    singular: 'fee account',
    description: 'Review balances and record manual payments. M-Pesa integration is not enabled.',
    columns: [{ key: 'reference', label: 'Admission no.' }, { key: 'name', label: 'Student' }, { key: 'group', label: 'Class / term' }, { key: 'amountDue', label: 'Amount due' }, { key: 'amountPaid', label: 'Paid' }, { key: 'balance', label: 'Balance' }, { key: 'status', label: 'Status' }],
    fields: [
      { key: 'reference', label: 'Student admission number' },
      { key: 'name', label: 'Student name' },
      { key: 'group', label: 'Class / term' },
      { key: 'amountDue', label: 'Amount due (KES)', kind: 'number', min: 0 },
      { key: 'detail', label: 'Notes', required: false },
    ],
  },
  admissions: {
    title: 'Admissions',
    singular: 'application',
    description: 'Review demo applications and record admission decisions.',
    columns: [{ key: 'reference', label: 'Application no.' }, { key: 'name', label: 'Applicant' }, { key: 'group', label: 'Requested class' }, { key: 'detail', label: 'Application note' }, { key: 'status', label: 'Decision' }],
    fields: [
      { key: 'reference', label: 'Application number', required: false },
      { key: 'name', label: 'Applicant name' },
      { key: 'group', label: 'Requested class' },
      { key: 'detail', label: 'Review note', required: false },
      { key: 'status', label: 'Application status', kind: 'select', options: admissionStatus },
    ],
  },
  announcements: {
    title: 'Announcements',
    singular: 'announcement',
    description: 'Draft or publish demo notices for selected audiences.',
    columns: [{ key: 'reference', label: 'Notice ID' }, { key: 'name', label: 'Title' }, { key: 'group', label: 'Audience' }, { key: 'detail', label: 'Message' }, { key: 'status', label: 'Status' }],
    fields: [
      { key: 'reference', label: 'Notice ID', required: false },
      { key: 'name', label: 'Announcement title' },
      { key: 'group', label: 'Audience', kind: 'select', options: ['All users', 'Students', 'Parents', 'Teachers', 'Staff'] },
      { key: 'detail', label: 'Message' },
      { key: 'status', label: 'Status', kind: 'select', options: publishedStatus },
    ],
  },
  events: {
    title: 'Events',
    singular: 'event',
    description: 'Add school events to the demo calendar and choose whether to publish them.',
    columns: [{ key: 'reference', label: 'Event ID' }, { key: 'name', label: 'Event' }, { key: 'group', label: 'Location / audience' }, { key: 'detail', label: 'Date & time' }, { key: 'status', label: 'Status' }],
    fields: [
      { key: 'reference', label: 'Event ID', required: false },
      { key: 'name', label: 'Event title' },
      { key: 'group', label: 'Location / audience' },
      { key: 'detail', label: 'Date & time' },
      { key: 'status', label: 'Status', kind: 'select', options: publishedStatus },
    ],
  },
};

export const moduleBySection: Partial<Record<string, AdminCollection>> = {
  students: 'students',
  staff: 'staff',
  classes: 'classes',
  subjects: 'subjects',
  terms: 'terms',
  examinations: 'exams',
  marks: 'marks',
  attendance: 'attendance',
  'fee-structures': 'feeStructures',
  fees: 'fees',
  admissions: 'admissions',
  announcements: 'announcements',
  events: 'events',
};

export function getAdminRecordValue(record: AdminRecord, key: AdminColumnKey): string {
  if (key === 'balance') {
    return formatKes(Math.max(0, (record.amountDue ?? 0) - (record.amountPaid ?? 0)));
  }
  if (key === 'grade') {
    return record.status;
  }
  if (key === 'amountDue' || key === 'amountPaid') {
    return formatKes(record[key] ?? 0);
  }
  if (key === 'score') {
    return `${record.score ?? 0} / ${record.maxScore ?? 0}`;
  }
  return String(record[key] ?? '—');
}

export function formatKes(amount: number): string {
  return new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 }).format(amount);
}
