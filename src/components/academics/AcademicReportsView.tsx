import AcademicPerformanceAnalysisView from './AcademicPerformanceAnalysisView';

type ReportFilters = {
  year?: string;
  term?: string;
  grade?: string;
  classId?: string;
  assessmentId?: string;
  subject?: string;
  studentId?: string;
};

export default function AcademicReportsView({
  filters,
  role = 'academics_admin',
}: {
  filters: ReportFilters;
  role?: 'academics_admin' | 'system_super_admin';
}) {
  return <AcademicPerformanceAnalysisView role={role} filters={filters} />;
}
