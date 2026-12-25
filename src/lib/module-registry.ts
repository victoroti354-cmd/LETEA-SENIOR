import type { SchoolRole } from '@/lib/school-domain';

export type ModuleIcon =
  | 'overview'
  | 'users'
  | 'graduation'
  | 'school'
  | 'calendar'
  | 'attendance'
  | 'reports'
  | 'settings'
  | 'finance'
  | 'admissions'
  | 'exam'
  | 'departments'
  | 'announcements'
  | 'approval'
  | 'profile'
  | 'shield';

export type ModuleRegistryEntry = {
  id: string;
  name: string;
  route: string;
  owner: SchoolRole;
  roles: SchoolRole[];
  icon: ModuleIcon;
  enabled: boolean;
};

export const moduleRegistry: ModuleRegistryEntry[] = [
  { id: 'system_overview', name: 'Overview', route: '/system-admin', owner: 'system_super_admin', roles: ['system_super_admin'], icon: 'overview', enabled: true },
  { id: 'system_users', name: 'User accounts', route: '/system-admin/users', owner: 'system_super_admin', roles: ['system_super_admin'], icon: 'users', enabled: true },
  { id: 'system_security', name: 'Security', route: '/system-admin/security', owner: 'system_super_admin', roles: ['system_super_admin'], icon: 'shield', enabled: true },
  { id: 'system_academics', name: 'Academic overview', route: '/system-admin/academics', owner: 'system_super_admin', roles: ['system_super_admin'], icon: 'exam', enabled: true },
  { id: 'system_admissions', name: 'Admissions overview', route: '/system-admin/admissions', owner: 'system_super_admin', roles: ['system_super_admin'], icon: 'admissions', enabled: true },

  { id: 'principal_overview', name: 'Overview', route: '/admin', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'overview', enabled: true },
  { id: 'principal_teaching', name: 'My teaching', route: '/admin/teaching', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'exam', enabled: true },
  { id: 'staff_management', name: 'Staff and HR', route: '/admin/staff', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'users', enabled: true },
  { id: 'student_oversight', name: 'Student oversight', route: '/admin/students', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'graduation', enabled: true },
  { id: 'school_structure', name: 'School structure', route: '/admin/classes', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'school', enabled: true },
  { id: 'classes_streams', name: 'Classes and streams', route: '/admin/classes', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'school', enabled: true },
  { id: 'departments', name: 'Departments', route: '/admin/departments', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'departments', enabled: true },
  { id: 'school_calendar', name: 'School calendar', route: '/admin/events', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'calendar', enabled: true },
  { id: 'staff_attendance', name: 'Staff attendance', route: '/admin/staff-attendance', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'attendance', enabled: true },
  { id: 'student_attendance_oversight', name: 'Student attendance oversight', route: '/admin/attendance', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'attendance', enabled: true },
  { id: 'school_reports', name: 'School reports', route: '/admin/reports', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'reports', enabled: true },
  { id: 'principal_admissions', name: 'Admissions oversight', route: '/admin/admissions', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'admissions', enabled: true },
  { id: 'announcements', name: 'Announcements', route: '/admin/announcements', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'announcements', enabled: true },
  { id: 'administrative_approvals', name: 'Administrative approvals', route: '/admin/approvals', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'approval', enabled: true },
  { id: 'principal_profile', name: 'My profile', route: '/profile', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'profile', enabled: true },
  { id: 'principal_settings', name: 'Settings', route: '/admin/settings', owner: 'principal_admin', roles: ['principal_admin', 'admin'], icon: 'settings', enabled: true },

  { id: 'academics_overview', name: 'Overview', route: '/academics-admin', owner: 'academics_admin', roles: ['academics_admin'], icon: 'overview', enabled: true },
  { id: 'examinations', name: 'Exams', route: '/academics-admin/assessments', owner: 'academics_admin', roles: ['academics_admin'], icon: 'exam', enabled: true },
  { id: 'academic_years', name: 'Academic years', route: '/academics-admin/academic-years', owner: 'academics_admin', roles: ['academics_admin'], icon: 'calendar', enabled: true },
  { id: 'subject_management', name: 'Subject catalogue', route: '/academics-admin/subjects', owner: 'academics_admin', roles: ['academics_admin'], icon: 'departments', enabled: true },
  { id: 'classes', name: 'Classes', route: '/academics-admin/classes', owner: 'academics_admin', roles: ['academics_admin'], icon: 'school', enabled: true },
  { id: 'student_management', name: 'Student management', route: '/academics-admin/students', owner: 'academics_admin', roles: ['academics_admin'], icon: 'users', enabled: true },
  { id: 'grade_management', name: 'Grade management', route: '/academics-admin/grades', owner: 'academics_admin', roles: ['academics_admin'], icon: 'graduation', enabled: true },
  { id: 'academic_performance', name: 'Performance analytics', route: '/academics-admin/performance', owner: 'academics_admin', roles: ['academics_admin'], icon: 'reports', enabled: true },
  { id: 'subject_performance', name: 'Subject performance', route: '/academics-admin/subjects-performance', owner: 'academics_admin', roles: ['academics_admin'], icon: 'reports', enabled: true },
  { id: 'assessment_progress', name: 'Assessment progress', route: '/academics-admin/assessment-progress', owner: 'academics_admin', roles: ['academics_admin'], icon: 'exam', enabled: true },
  { id: 'pending_marks', name: 'Pending marks', route: '/academics-admin/marks', owner: 'academics_admin', roles: ['academics_admin'], icon: 'approval', enabled: true },
  { id: 'pathways_tracks', name: 'Pathways and tracks', route: '/academics-admin/pathways', owner: 'academics_admin', roles: ['academics_admin'], icon: 'departments', enabled: true },
  { id: 'subject_allocations', name: 'Subject availability', route: '/academics-admin/subject-allocations', owner: 'academics_admin', roles: ['academics_admin'], icon: 'exam', enabled: true },
  { id: 'teacher_allocations', name: 'Teacher-subject allocation', route: '/academics-admin/teacher-allocations', owner: 'academics_admin', roles: ['academics_admin'], icon: 'users', enabled: true },
  { id: 'learning_outcomes', name: 'Learning outcomes', route: '/academics-admin/outcomes', owner: 'academics_admin', roles: ['academics_admin'], icon: 'reports', enabled: true },
  { id: 'competency_progress', name: 'Competency progress', route: '/academics-admin/competencies', owner: 'academics_admin', roles: ['academics_admin'], icon: 'reports', enabled: true },
  { id: 'results', name: 'Results', route: '/academics-admin/results', owner: 'academics_admin', roles: ['academics_admin'], icon: 'exam', enabled: true },
  { id: 'academic_reports', name: 'Academic reports', route: '/academics-admin/reports', owner: 'academics_admin', roles: ['academics_admin'], icon: 'reports', enabled: true },
  { id: 'learning_centre', name: 'Digital Learning Centre', route: '/academics-admin/resources', owner: 'academics_admin', roles: ['academics_admin'], icon: 'school', enabled: true },
  { id: 'assignments', name: 'Assignments', route: '/academics-admin/assignments', owner: 'academics_admin', roles: ['academics_admin'], icon: 'exam', enabled: true },
  { id: 'academic_calendar', name: 'Academic calendar', route: '/academics-admin/calendar', owner: 'academics_admin', roles: ['academics_admin'], icon: 'calendar', enabled: true },
  { id: 'exam_timetable', name: 'Examination timetable', route: '/academics-admin/exam-timetable', owner: 'academics_admin', roles: ['academics_admin'], icon: 'calendar', enabled: true },
  { id: 'academic_approvals', name: 'Academic approvals', route: '/academics-admin/approvals', owner: 'academics_admin', roles: ['academics_admin'], icon: 'approval', enabled: true },
  { id: 'academic_announcements', name: 'Academic announcements', route: '/academics-admin/announcements', owner: 'academics_admin', roles: ['academics_admin'], icon: 'announcements', enabled: true },
  { id: 'academic_settings', name: 'Academic settings', route: '/academics-admin/settings', owner: 'academics_admin', roles: ['academics_admin'], icon: 'settings', enabled: true },

  { id: 'finance_overview', name: 'Overview', route: '/finance-admin', owner: 'finance_admin', roles: ['finance_admin'], icon: 'overview', enabled: true },
  { id: 'fee_accounts', name: 'Fee accounts', route: '/finance-admin/accounts', owner: 'finance_admin', roles: ['finance_admin'], icon: 'finance', enabled: true },
  { id: 'fee_payments', name: 'Payments', route: '/finance-admin/payments', owner: 'finance_admin', roles: ['finance_admin'], icon: 'finance', enabled: true },

  { id: 'admissions_overview', name: 'Overview', route: '/admissions-admin', owner: 'admissions_admin', roles: ['admissions_admin'], icon: 'overview', enabled: true },
  { id: 'admission_register', name: 'Register Student', route: '/admissions-admin/register', owner: 'admissions_admin', roles: ['admissions_admin'], icon: 'graduation', enabled: true },
  { id: 'admission_student_register', name: 'Student Register', route: '/admissions-admin/student-register', owner: 'admissions_admin', roles: ['admissions_admin'], icon: 'users', enabled: true },
  { id: 'admission_placement', name: 'Student Placement', route: '/admissions-admin/placement', owner: 'admissions_admin', roles: ['admissions_admin'], icon: 'school', enabled: true },
  { id: 'admission_guardians', name: 'Guardian Management', route: '/admissions-admin/guardians', owner: 'admissions_admin', roles: ['admissions_admin'], icon: 'users', enabled: true },
  { id: 'admission_records', name: 'Admission Records', route: '/admissions-admin/records', owner: 'admissions_admin', roles: ['admissions_admin'], icon: 'reports', enabled: true },
  { id: 'admission_reports', name: 'Reports', route: '/admissions-admin/reports', owner: 'admissions_admin', roles: ['admissions_admin'], icon: 'reports', enabled: true },
  { id: 'admission_settings', name: 'Settings', route: '/admissions-admin/settings', owner: 'admissions_admin', roles: ['admissions_admin'], icon: 'settings', enabled: true },

  { id: 'hod_overview', name: 'Overview', route: '/hod', owner: 'hod', roles: ['hod'], icon: 'overview', enabled: true },
  { id: 'department_modules', name: 'Department', route: '/hod/department', owner: 'hod', roles: ['hod'], icon: 'departments', enabled: true },

  { id: 'deputy_overview', name: 'Overview', route: '/deputy-principal', owner: 'deputy_principal', roles: ['deputy_principal'], icon: 'overview', enabled: true },
  { id: 'deputy_teaching', name: 'My teaching', route: '/deputy-principal/teaching', owner: 'deputy_principal', roles: ['deputy_principal'], icon: 'exam', enabled: true },
  { id: 'deputy_attendance', name: 'Attendance oversight', route: '/deputy-principal/attendance', owner: 'deputy_principal', roles: ['deputy_principal'], icon: 'attendance', enabled: true },

  { id: 'ict_overview', name: 'Overview', route: '/ict-admin', owner: 'ict_admin', roles: ['ict_admin'], icon: 'overview', enabled: true },
  { id: 'ict_assets', name: 'ICT assets', route: '/ict-admin/assets', owner: 'ict_admin', roles: ['ict_admin'], icon: 'school', enabled: true },

  { id: 'teacher_overview', name: 'Overview', route: '/teacher', owner: 'teacher', roles: ['teacher'], icon: 'overview', enabled: true },
  { id: 'teacher_classes', name: 'Classes', route: '/teacher/classes', owner: 'teacher', roles: ['teacher'], icon: 'school', enabled: true },
  { id: 'teacher_public_resources', name: 'Submit to Public Learning Resources', route: '/teacher/public-resources', owner: 'teacher', roles: ['teacher'], icon: 'school', enabled: true },
  { id: 'teacher_attendance', name: 'Attendance', route: '/teacher/attendance', owner: 'teacher', roles: ['teacher'], icon: 'attendance', enabled: true },
  { id: 'teacher_marks', name: 'Marks', route: '/teacher/marks', owner: 'teacher', roles: ['teacher'], icon: 'exam', enabled: true },
  { id: 'teacher_materials', name: 'Learning materials', route: '/teacher/materials', owner: 'teacher', roles: ['teacher'], icon: 'school', enabled: true },
  { id: 'teacher_assignments', name: 'Assignments', route: '/teacher/assignments', owner: 'teacher', roles: ['teacher'], icon: 'exam', enabled: true },
  { id: 'teacher_submissions', name: 'Assignment submissions', route: '/teacher/submissions', owner: 'teacher', roles: ['teacher'], icon: 'approval', enabled: true },
  { id: 'teacher_profile', name: 'My profile', route: '/profile', owner: 'teacher', roles: ['teacher'], icon: 'profile', enabled: true },
  { id: 'teacher_progress', name: 'Student progress', route: '/teacher/progress', owner: 'teacher', roles: ['teacher'], icon: 'reports', enabled: true },

  { id: 'student_overview', name: 'Overview', route: '/student', owner: 'student', roles: ['student'], icon: 'overview', enabled: true },
  { id: 'student_profile', name: 'My profile', route: '/profile', owner: 'student', roles: ['student'], icon: 'profile', enabled: true },
  { id: 'student_attendance', name: 'Attendance', route: '/student/attendance', owner: 'student', roles: ['student'], icon: 'attendance', enabled: true },
  { id: 'student_results', name: 'Results', route: '/student/results', owner: 'student', roles: ['student'], icon: 'exam', enabled: true },
  { id: 'student_learning', name: 'My subjects', route: '/student/subjects', owner: 'student', roles: ['student'], icon: 'school', enabled: true },
  { id: 'student_materials', name: 'Learning materials', route: '/student/materials', owner: 'student', roles: ['student'], icon: 'school', enabled: true },
  { id: 'student_assignments', name: 'Assignments', route: '/student/assignments', owner: 'student', roles: ['student'], icon: 'exam', enabled: true },
  { id: 'student_submissions', name: 'My submissions', route: '/student/submissions', owner: 'student', roles: ['student'], icon: 'approval', enabled: true },
  { id: 'student_progress', name: 'My progress', route: '/student/progress', owner: 'student', roles: ['student'], icon: 'reports', enabled: true },
  { id: 'student_announcements', name: 'Academic announcements', route: '/student/announcements', owner: 'student', roles: ['student'], icon: 'announcements', enabled: true },

  { id: 'parent_overview', name: 'Overview', route: '/parent', owner: 'parent', roles: ['parent'], icon: 'overview', enabled: true },
  { id: 'parent_children', name: 'My children', route: '/parent/children', owner: 'parent', roles: ['parent'], icon: 'graduation', enabled: true },
  { id: 'parent_attendance', name: 'Attendance', route: '/parent/attendance', owner: 'parent', roles: ['parent'], icon: 'attendance', enabled: true },
  { id: 'parent_fees', name: 'Fees', route: '/parent/fees', owner: 'parent', roles: ['parent'], icon: 'finance', enabled: true },
  { id: 'parent_results', name: 'Academic progress', route: '/parent/results', owner: 'parent', roles: ['parent'], icon: 'exam', enabled: true },
  { id: 'parent_assignments', name: 'Assigned homework', route: '/parent/assignments', owner: 'parent', roles: ['parent'], icon: 'school', enabled: true },
  { id: 'parent_learning_resources', name: 'Learning resources', route: '/parent/materials', owner: 'parent', roles: ['parent'], icon: 'school', enabled: true },
];

export function modulesForRole(role: SchoolRole) {
  return moduleRegistry.filter((module) => module.enabled && module.roles.includes(role));
}

const sharedAcademicModuleIds = new Set([
  'academics_overview',
  'examinations',
  'academic_years',
  'subject_management',
  'classes',
  'student_management',
  'grade_management',
  'academic_performance',
  'subject_performance',
  'assessment_progress',
  'pending_marks',
  'pathways_tracks',
  'subject_allocations',
  'teacher_allocations',
  'results',
  'academic_reports',
]);

export function academicModulesForRole(role: SchoolRole) {
  return moduleRegistry.filter((module) =>
    module.enabled
    && module.owner === 'academics_admin'
    && module.roles.includes('academics_admin')
    && (role === 'academics_admin' || (role === 'system_super_admin' && sharedAcademicModuleIds.has(module.id))),
  );
}

export function isAuthorizedRoute(role: SchoolRole, pathname: string) {
  const allowedModules = role === 'system_super_admin'
    ? [...modulesForRole(role), ...academicModulesForRole(role)]
    : modulesForRole(role);
  return allowedModules.some((module) =>
    pathname === module.route || pathname.startsWith(`${module.route}/`),
  );
}
