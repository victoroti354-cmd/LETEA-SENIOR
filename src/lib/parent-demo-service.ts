import { loadAdminDemoStore, type AdminRecord } from '@/lib/admin-demo-service';
import { loadTeacherDemoStore, type TeacherMaterial, type TeacherTimetableEntry } from '@/lib/teacher-demo-service';
import type { StudentDemoProfile, StudentFeeAccount } from '@/lib/student-demo-service';

export type ParentDemoProfile = {
  reference: string;
  displayName: string;
  email: string;
};

export type ParentChildView = {
  profile: StudentDemoProfile;
  marks: AdminRecord[];
  attendance: AdminRecord[];
  feeAccounts: StudentFeeAccount[];
  timetable: TeacherTimetableEntry[];
  materials: TeacherMaterial[];
};

export type ParentSchoolView = {
  guardian: ParentDemoProfile;
  children: ParentChildView[];
  announcements: AdminRecord[];
  events: AdminRecord[];
};

export const demoParent: ParentDemoProfile = {
  reference: 'DEMO-P01',
  displayName: 'Demo Parent / Guardian',
  email: 'parent@example.test',
};

const linkedDemoChildren = ['DEMO-1001', 'DEMO-1004'];

function classNameFromGroup(group: string): string {
  return group.replace(/^(Form \d+) · (.+)$/, '$1 $2');
}

export function loadParentSchoolView(): ParentSchoolView {
  const schoolStore = loadAdminDemoStore();
  const children = linkedDemoChildren.map((reference) => {
    const student = schoolStore.students.find((record) =>
      record.reference === reference && record.status === 'Active');
    if (!student) {
      throw new Error(`A linked fictional learner (${reference}) is unavailable. Reset the administrator demo data and reload.`);
    }

    const ownFeeRecords = schoolStore.fees.filter((fee) => fee.reference === student.reference);
    const className = classNameFromGroup(student.group);
    const teacherStore = loadTeacherDemoStore();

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
      timetable: teacherStore.timetable.filter((entry) => entry.className === className),
      materials: teacherStore.materials.filter((material) => material.className === className),
    };
  });

  return {
    guardian: demoParent,
    children,
    announcements: schoolStore.announcements.filter((item) =>
      item.status === 'Published' && ['All users', 'Parents'].includes(item.group)),
    events: schoolStore.events.filter((item) => item.status === 'Published'),
  };
}

export function formatParentKes(amount: number): string {
  return new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: 'KES',
    maximumFractionDigits: 0,
  }).format(amount);
}
