import {
  createAuditEntry,
  loadAdminDemoStore,
  saveAdminDemoStore,
  type AdminDemoStore,
  type AdminRecord,
} from '@/lib/admin-demo-service';

export type TeacherAssignment = {
  className: string;
  subjectNames: string[];
};

export type TeacherTimetableEntry = {
  id: string;
  day: string;
  start: string;
  end: string;
  className: string;
  subjectName: string;
  room: string;
};

export type TeacherMaterial = {
  id: string;
  title: string;
  className: string;
  subjectName: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  createdAt: string;
};

export type TeacherDemoStore = {
  materials: TeacherMaterial[];
  timetable: TeacherTimetableEntry[];
};

export type TeacherSchoolView = {
  students: AdminRecord[];
  classes: AdminRecord[];
  marks: AdminRecord[];
  attendance: AdminRecord[];
  announcements: AdminRecord[];
  events: AdminRecord[];
};

export const demoTeacherName = 'Wanjiku Njeri';
export const teacherAssignments: TeacherAssignment[] = [
  { className: 'Form 1 East', subjectNames: ['English', 'Kiswahili'] },
  { className: 'Form 2 East', subjectNames: ['English', 'Kiswahili'] },
];

const STORAGE_KEY = 'lettea-teacher-demo-v1';

function teacherGroupName(className: string): string {
  return className.replace(/^(Form \d+) (.+)$/, '$1 · $2');
}

export function getTeacherStudents(schoolStore: TeacherSchoolView, className: string): AdminRecord[] {
  const assignment = teacherAssignments.find((item) => item.className === className);
  if (!assignment) return [];
  const expectedGroup = teacherGroupName(className);
  return schoolStore.students.filter((student) => student.status === 'Active' && student.group === expectedGroup);
}

export function loadTeacherSchoolView(): TeacherSchoolView {
  const schoolStore = loadAdminDemoStore();
  const allowedClassNames = new Set(teacherAssignments.map((assignment) => assignment.className));
  const allowedGroups = new Set(teacherAssignments.map((assignment) => teacherGroupName(assignment.className)));
  const students = schoolStore.students.filter((student) =>
    student.status === 'Active' && allowedGroups.has(student.group));
  const studentReferences = new Set(students.map((student) => student.reference));
  const allowedSubjectsByGroup = new Map(teacherAssignments.map((assignment) => [
    teacherGroupName(assignment.className),
    assignment.subjectNames,
  ]));

  return {
    students,
    classes: schoolStore.classes.filter((item) => allowedClassNames.has(item.name)),
    marks: schoolStore.marks.filter((mark) => {
      if (!studentReferences.has(mark.reference)) return false;
      const separator = mark.group.lastIndexOf(' · ');
      if (separator < 0) return false;
      const classGroup = mark.group.slice(0, separator);
      const subject = mark.group.slice(separator + 3);
      return allowedSubjectsByGroup.get(classGroup)?.includes(subject) ?? false;
    }),
    attendance: schoolStore.attendance.filter((record) =>
      studentReferences.has(record.reference) && allowedGroups.has(record.group)),
    announcements: schoolStore.announcements.filter((item) =>
      item.status === 'Published' && getTeacherAnnouncementAudience(item.group)),
    events: schoolStore.events.filter((item) => item.status === 'Published'),
  };
}

export function saveTeacherAttendanceRecords(records: AdminRecord[]): TeacherSchoolView {
  if (!records.length) throw new Error('No assigned student attendance records were provided.');
  const schoolStore = loadAdminDemoStore();
  for (const record of records) {
    const className = getTeacherClassNameFromGroup(record.group);
    const student = schoolStore.students.find((item) =>
      item.reference === record.reference && item.group === record.group && item.status === 'Active');
    if (!className || !student || record.name !== student.name
      || !['Present', 'Absent', 'Late', 'Excused'].includes(record.status)
      || !/^\d{4}-\d{2}-\d{2}$/.test(record.detail)
      || Number.isNaN(Date.parse(`${record.detail}T00:00:00.000Z`))
      || new Date(`${record.detail}T00:00:00.000Z`).toISOString().slice(0, 10) !== record.detail) {
      throw new Error('Attendance update includes an invalid student, date or status.');
    }
  }

  const nextAttendance = [...schoolStore.attendance];
  for (const record of records) {
    const existingIndex = nextAttendance.findIndex((item) =>
      item.reference === record.reference && item.group === record.group && item.detail === record.detail);
    const updatedRecord = existingIndex >= 0
      ? { ...record, id: nextAttendance[existingIndex].id }
      : { ...record, id: crypto.randomUUID() };
    if (existingIndex >= 0) nextAttendance.splice(existingIndex, 1, updatedRecord);
    else nextAttendance.unshift(updatedRecord);
  }

  const nextStore: AdminDemoStore = {
    ...schoolStore,
    attendance: nextAttendance,
    audit: [createAuditEntry('attendance saved', 'teacher demo', `Saved assigned class attendance for ${records[0].detail}.`), ...schoolStore.audit].slice(0, 100),
  };
  saveAdminDemoStore(nextStore);
  return loadTeacherSchoolView();
}

export function saveTeacherMarkRecord(record: AdminRecord, previousRecordId?: string): TeacherSchoolView {
  const schoolStore = loadAdminDemoStore();
  const classGroup = record.group.slice(0, record.group.lastIndexOf(' · '));
  const subject = record.group.slice(record.group.lastIndexOf(' · ') + 3);
  const className = teacherAssignments.find((assignment) =>
    teacherGroupName(assignment.className) === classGroup && assignment.subjectNames.includes(subject))?.className;
  const student = className
    ? schoolStore.students.find((item) =>
      item.reference === record.reference
      && item.group === classGroup
      && item.name === record.name
      && item.status === 'Active')
    : undefined;
  const score = record.score;
  const maxScore = record.maxScore;

  if (!className || !student || !record.detail.trim()
    || !Number.isFinite(score) || !Number.isFinite(maxScore)
    || (score ?? -1) < 0 || (maxScore ?? 0) <= 0 || (score ?? 0) > (maxScore ?? 0)
    || record.status !== gradeTeacherMark(score ?? 0, maxScore ?? 1)) {
    throw new Error('The mark is outside your assigned classes or failed validation.');
  }

  const duplicate = schoolStore.marks.find((item) =>
    item.id !== previousRecordId
    && item.reference === record.reference
    && item.group === record.group
    && item.detail === record.detail);
  if (duplicate) throw new Error('This student already has a mark for the selected assessment.');

  const previous = previousRecordId
    ? schoolStore.marks.find((item) => item.id === previousRecordId)
    : undefined;
  const previousSeparator = previous?.group.lastIndexOf(' · ') ?? -1;
  const previousClassGroup = previousSeparator > 0 ? previous?.group.slice(0, previousSeparator) : '';
  const previousSubject = previousSeparator > 0 ? previous?.group.slice(previousSeparator + 3) : '';
  const previousAssignment = teacherAssignments.find((assignment) =>
    teacherGroupName(assignment.className) === previousClassGroup && assignment.subjectNames.includes(previousSubject ?? ''));
  if (previousRecordId && (!previous || !previousAssignment)) {
    throw new Error('The mark selected for editing is not in your assigned classes.');
  }
  const nextRecord = { ...record, id: previousRecordId ?? record.id };
  const nextMarks = previousRecordId
    ? schoolStore.marks.map((item) => item.id === previousRecordId ? nextRecord : item)
    : [nextRecord, ...schoolStore.marks];
  const nextStore: AdminDemoStore = {
    ...schoolStore,
    marks: nextMarks,
    audit: [createAuditEntry('mark saved', 'teacher demo', `Saved ${subject} mark for ${student.name}.`), ...schoolStore.audit].slice(0, 100),
  };
  saveAdminDemoStore(nextStore);
  return loadTeacherSchoolView();
}

export function getTeacherTimetableSeed(): TeacherTimetableEntry[] {
  return [
    { id: 'schedule-demo-1', day: 'Monday', start: '08:00', end: '08:40', className: 'Form 1 East', subjectName: 'English', room: 'Room 1 · demo' },
    { id: 'schedule-demo-2', day: 'Monday', start: '10:20', end: '11:00', className: 'Form 2 East', subjectName: 'Kiswahili', room: 'Room 2 · demo' },
    { id: 'schedule-demo-3', day: 'Tuesday', start: '09:00', end: '09:40', className: 'Form 1 East', subjectName: 'Kiswahili', room: 'Room 1 · demo' },
    { id: 'schedule-demo-4', day: 'Wednesday', start: '11:20', end: '12:00', className: 'Form 2 East', subjectName: 'English', room: 'Room 2 · demo' },
    { id: 'schedule-demo-5', day: 'Thursday', start: '08:40', end: '09:20', className: 'Form 1 East', subjectName: 'English', room: 'Room 1 · demo' },
    { id: 'schedule-demo-6', day: 'Friday', start: '10:20', end: '11:00', className: 'Form 2 East', subjectName: 'Kiswahili', room: 'Room 2 · demo' },
  ];
}

export function createSeedTeacherStore(): TeacherDemoStore {
  return { materials: [], timetable: getTeacherTimetableSeed() };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isTeacherMaterial(value: unknown): value is TeacherMaterial {
  return isObject(value)
    && isString(value.id)
    && isString(value.title)
    && isString(value.className)
    && isString(value.subjectName)
    && teacherAssignments.some((assignment) =>
      assignment.className === value.className && assignment.subjectNames.includes(String(value.subjectName)))
    && isString(value.fileName)
    && value.mimeType === 'application/pdf'
    && isString(value.dataUrl)
    && value.dataUrl.startsWith('data:application/pdf;base64,')
    && /^[A-Za-z0-9+/]+={0,2}$/.test(value.dataUrl.slice('data:application/pdf;base64,'.length))
    && isString(value.createdAt)
    && value.dataUrl.length <= 1_000_000;
}

function isTimetableEntry(value: unknown): value is TeacherTimetableEntry {
  if (!isObject(value)) return false;
  return isString(value.id)
    && isString(value.day)
    && isString(value.start)
    && isString(value.end)
    && isString(value.className)
    && isString(value.subjectName)
    && isString(value.room)
    && /^\d{2}:\d{2}$/.test(value.start)
    && /^\d{2}:\d{2}$/.test(value.end)
    && value.start < value.end
    && teacherAssignments.some((assignment) =>
      assignment.className === value.className && assignment.subjectNames.includes(String(value.subjectName)));
}

function isTeacherStore(value: unknown): value is TeacherDemoStore {
  return isObject(value)
    && Array.isArray(value.materials)
    && value.materials.every(isTeacherMaterial)
    && Array.isArray(value.timetable)
    && value.timetable.every(isTimetableEntry);
}

export function loadTeacherDemoStore(): TeacherDemoStore {
  if (typeof window === 'undefined') throw new Error('Teacher demo data can only be loaded in a browser.');
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (!saved) return createSeedTeacherStore();
  const parsed: unknown = JSON.parse(saved);
  if (!isTeacherStore(parsed)) {
    throw new Error('Saved teacher demo data is invalid. Clear this site’s local storage and reload the teacher demo.');
  }
  return parsed;
}

export function saveTeacherDemoStore(store: TeacherDemoStore): void {
  if (typeof window === 'undefined') throw new Error('Teacher demo data can only be saved in a browser.');
  if (!isTeacherStore(store)) throw new Error('Teacher demo data did not pass validation.');
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export function getTeacherClassNameFromGroup(group: string): string | undefined {
  return teacherAssignments.find((assignment) => teacherGroupName(assignment.className) === group)?.className;
}

export function gradeTeacherMark(score: number, maxScore: number): string {
  const percentage = score / maxScore * 100;
  if (percentage >= 80) return 'A';
  if (percentage >= 65) return 'B';
  if (percentage >= 50) return 'C';
  return 'Needs review';
}

export function getTeacherAnnouncementAudience(audience: string): boolean {
  return audience === 'All users' || audience === 'Teachers' || audience === 'Staff';
}
