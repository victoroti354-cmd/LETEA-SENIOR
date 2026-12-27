export type SchoolRole =
  | 'admin'
  | 'system_super_admin'
  | 'principal_admin'
  | 'academics_admin'
  | 'hod'
  | 'finance_admin'
  | 'admissions_admin'
  | 'deputy_principal'
  | 'director_of_studies'
  | 'ict_admin'
  | 'teacher'
  | 'student'
  | 'parent';
export type RecordStatus = 'active' | 'inactive' | 'graduated' | 'transferred';
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';
export type AnnouncementAudience = 'all' | 'students' | 'parents' | 'teachers' | 'staff';

export type PortalPath =
  | '/system-admin'
  | '/teacher'
  | '/student'
  | '/login';

export const completeAdministratorRoles: readonly SchoolRole[] = [
  'system_super_admin',
  'principal_admin',
  'deputy_principal',
  'director_of_studies',
];

export const accountOwnerRoles: readonly SchoolRole[] = ['system_super_admin'];

export function isCompleteAdministratorRole(role: SchoolRole): boolean {
  return completeAdministratorRoles.includes(role);
}

export const adminPortalRoles: readonly SchoolRole[] = [
  'admin',
  'system_super_admin',
  'principal_admin',
  'academics_admin',
  'hod',
  'finance_admin',
  'admissions_admin',
  'deputy_principal',
  'director_of_studies',
  'ict_admin',
];

export function rolesForPortal(role: SchoolRole): readonly SchoolRole[] {
  return role === 'system_super_admin' ? adminPortalRoles : [role];
}

export const portalForRole: Record<SchoolRole, PortalPath> = {
  admin: '/system-admin',
  system_super_admin: '/system-admin',
  principal_admin: '/system-admin',
  academics_admin: '/system-admin',
  hod: '/system-admin',
  finance_admin: '/system-admin',
  admissions_admin: '/system-admin',
  deputy_principal: '/system-admin',
  director_of_studies: '/system-admin',
  ict_admin: '/system-admin',
  teacher: '/teacher',
  student: '/student',
  parent: '/login',
};

export function isSchoolRole(role: unknown): role is SchoolRole {
  return typeof role === 'string' && [
    'admin',
    'system_super_admin',
    'principal_admin',
    'academics_admin',
    'hod',
    'finance_admin',
    'admissions_admin',
    'deputy_principal',
    'director_of_studies',
    'ict_admin',
    'teacher',
    'student',
    'parent',
  ].includes(role);
}

export type SchoolEntityBase = {
  id: string;
  createdAt: string;
  updatedAt: string;
};

export type UserProfile = SchoolEntityBase & {
  fullName: string;
  phone: string | null;
  role: SchoolRole;
};

export type Student = SchoolEntityBase & {
  profileId: string | null;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  classId: string | null;
  status: RecordStatus;
};

export type Guardian = SchoolEntityBase & {
  profileId: string;
};

export type StudentGuardianLink = SchoolEntityBase & {
  studentId: string;
  guardianProfileId: string;
  relationship: string;
};

export type StaffMember = SchoolEntityBase & {
  profileId: string;
  staffNumber: string;
  employmentType: 'teaching' | 'non-teaching';
  department: string | null;
};

export type SchoolClass = SchoolEntityBase & {
  name: string;
  stream: string | null;
  academicYearId: string;
  classTeacherProfileId: string | null;
};

export type Subject = SchoolEntityBase & {
  code: string;
  name: string;
};

export type ClassSubject = SchoolEntityBase & {
  classId: string;
  subjectId: string;
  teacherProfileId: string | null;
};

export type AcademicYear = SchoolEntityBase & {
  name: string;
  startsOn: string;
  endsOn: string;
  isCurrent: boolean;
};

export type AcademicTerm = SchoolEntityBase & {
  academicYearId: string;
  name: string;
  startsOn: string;
  endsOn: string;
};

export type Assessment = SchoolEntityBase & {
  classId: string;
  subjectId: string;
  termId: string;
  name: string;
  maxScore: number;
  assessedOn: string;
};

export type ExaminationMark = SchoolEntityBase & {
  assessmentId: string;
  studentId: string;
  score: number;
  recordedBy: string;
};

export type AttendanceRecord = SchoolEntityBase & {
  studentId: string;
  attendanceDate: string;
  status: AttendanceStatus;
  recordedBy: string;
  note: string | null;
};

export type TimetableEntry = SchoolEntityBase & {
  classId: string;
  subjectId: string;
  teacherProfileId: string;
  weekday: number;
  startsAt: string;
  endsAt: string;
  room: string | null;
};

export type FeeStructure = SchoolEntityBase & {
  academicYearId: string;
  termId: string;
  classId: string;
  item: string;
  amountKes: number;
};

export type FeeAccount = SchoolEntityBase & {
  studentId: string;
  feeStructureId: string;
  amountDueKes: number;
};

export type FeePayment = SchoolEntityBase & {
  feeAccountId: string;
  receiptNumber: string;
  amountKes: number;
  method: 'cash' | 'bank_transfer' | 'cheque' | 'other';
  reference: string | null;
  receivedAt: string;
  recordedBy: string;
};

export type AdmissionApplication = SchoolEntityBase & {
  applicationNumber: string;
  applicantName: string;
  requestedClass: string;
  guardianEmail: string;
  guardianPhone: string;
  status: 'received' | 'under_review' | 'accepted' | 'declined';
  reviewNote: string | null;
};

export type Announcement = SchoolEntityBase & {
  title: string;
  body: string;
  audience: AnnouncementAudience;
  publishedAt: string | null;
  createdBy: string;
};

export type SchoolEvent = SchoolEntityBase & {
  title: string;
  body: string | null;
  location: string | null;
  startsAt: string;
  endsAt: string | null;
  publishedAt: string | null;
  createdBy: string;
};

export type LearningMaterial = SchoolEntityBase & {
  classId: string;
  subjectId: string;
  title: string;
  storagePath: string;
  mimeType: string;
  createdBy: string;
  publishedAt: string | null;
};

export type UserNotification = SchoolEntityBase & {
  profileId: string;
  title: string;
  body: string;
  readAt: string | null;
};

export type AuditLogEntry = SchoolEntityBase & {
  actorProfileId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  details: Record<string, unknown>;
};

export type SchoolEntityMap = {
  profiles: UserProfile;
  students: Student;
  guardians: Guardian;
  studentGuardians: StudentGuardianLink;
  staff: StaffMember;
  classes: SchoolClass;
  subjects: Subject;
  classSubjects: ClassSubject;
  academicYears: AcademicYear;
  terms: AcademicTerm;
  assessments: Assessment;
  examinationMarks: ExaminationMark;
  attendance: AttendanceRecord;
  timetable: TimetableEntry;
  feeStructures: FeeStructure;
  feeAccounts: FeeAccount;
  feePayments: FeePayment;
  admissions: AdmissionApplication;
  announcements: Announcement;
  events: SchoolEvent;
  learningMaterials: LearningMaterial;
  notifications: UserNotification;
  auditLogs: AuditLogEntry;
};

export type SchoolRepository<T extends SchoolEntityBase> = {
  list(): Promise<T[]>;
  getById(id: string): Promise<T | null>;
  create(record: Omit<T, keyof SchoolEntityBase>): Promise<T>;
  update(id: string, changes: Partial<Omit<T, 'id' | 'createdAt'>>): Promise<T>;
  delete(id: string): Promise<void>;
};

export type FeePaymentCommand = {
  feeAccountId: string;
  amountKes: number;
  method: FeePayment['method'];
  reference?: string | null;
};

type ReadOnlySchoolRepository<T extends SchoolEntityBase> =
  Pick<SchoolRepository<T>, 'list' | 'getById'>;

export type SchoolDataProvider = {
  [K in keyof SchoolEntityMap]:
    K extends 'feePayments'
      ? ReadOnlySchoolRepository<SchoolEntityMap[K]> & { recordPayment(command: FeePaymentCommand): Promise<string> }
      : K extends 'auditLogs'
        ? ReadOnlySchoolRepository<SchoolEntityMap[K]>
        : SchoolRepository<SchoolEntityMap[K]>;
};
