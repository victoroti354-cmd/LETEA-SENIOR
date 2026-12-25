import { loadAdminDemoStore, type AdminRecord } from '@/lib/admin-demo-service';
import { loadTeacherDemoStore, type TeacherMaterial, type TeacherTimetableEntry } from '@/lib/teacher-demo-service';

export type StudentDemoProfile = Pick<AdminRecord, 'reference' | 'name' | 'group' | 'detail' | 'status'>;

export type StudentFeeAccount = {
  id: string;
  group: string;
  amountDue: number;
  amountPaid: number;
  balance: number;
  status: string;
  paymentHistory: Array<{
    receiptNumber: string;
    amount: number;
    method: string;
    paidAt: string;
  }>;
};

export type StudentSchoolView = {
  profile: StudentDemoProfile;
  marks: AdminRecord[];
  attendance: AdminRecord[];
  feeAccounts: StudentFeeAccount[];
  announcements: AdminRecord[];
  events: AdminRecord[];
  timetable: TeacherTimetableEntry[];
  materials: TeacherMaterial[];
};

export const demoStudentReference = 'DEMO-1001';

function classNameFromGroup(group: string): string {
  return group.replace(/^(Form \d+) · (.+)$/, '$1 $2');
}

export function loadStudentSchoolView(): StudentSchoolView {
  const schoolStore = loadAdminDemoStore();
  const student = schoolStore.students.find((record) =>
    record.reference === demoStudentReference && record.status === 'Active');
  if (!student) {
    throw new Error('The fictional demo student record is unavailable. Reset the administrator demo data and try again.');
  }

  const ownFeeRecords = schoolStore.fees.filter((fee) => fee.reference === student.reference);
  const teacherStore = loadTeacherDemoStore();
  const className = classNameFromGroup(student.group);

  return {
    profile: {
      reference: student.reference,
      name: student.name,
      group: student.group,
      detail: student.detail,
      status: student.status,
    },
    marks: schoolStore.marks.filter((mark) => mark.reference === student.reference),
    attendance: schoolStore.attendance.filter((record) => record.reference === student.reference),
    feeAccounts: ownFeeRecords.map((fee) => {
      const payments = schoolStore.payments.filter((payment) => payment.feeRecordId === fee.id);
      return {
        id: fee.id,
        group: fee.group,
        amountDue: fee.amountDue ?? 0,
        amountPaid: fee.amountPaid ?? 0,
        balance: Math.max(0, (fee.amountDue ?? 0) - (fee.amountPaid ?? 0)),
        status: fee.status,
        paymentHistory: payments.map((payment) => ({
          receiptNumber: payment.receiptNumber,
          amount: payment.amount,
          method: payment.method,
          paidAt: payment.paidAt,
        })),
      };
    }),
    announcements: schoolStore.announcements.filter((item) =>
      item.status === 'Published' && ['All users', 'Students'].includes(item.group)),
    events: schoolStore.events.filter((item) => item.status === 'Published'),
    timetable: teacherStore.timetable.filter((entry) => entry.className === className),
    materials: teacherStore.materials.filter((material) => material.className === className),
  };
}

export function formatStudentKes(amount: number): string {
  return new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: 'KES',
    maximumFractionDigits: 0,
  }).format(amount);
}
