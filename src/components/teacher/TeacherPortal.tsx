'use client';

import Link from 'next/link';
import SignOutButton from '@/components/SignOutButton';
import SchoolLogo from '@/components/SchoolLogo';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useBrowserPathname } from '@/lib/use-browser-pathname';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bell,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  CalendarCheck,
  CalendarDays,
  Clock3,
  Download,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Menu,
  NotebookPen,
  Paperclip,
  UsersRound,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  type AdminRecord,
} from '@/lib/admin-demo-service';
import {
  createSeedTeacherStore,
  demoTeacherName,
  getTeacherAnnouncementAudience,
  getTeacherStudents,
  gradeTeacherMark,
  loadTeacherDemoStore,
  loadTeacherSchoolView,
  saveTeacherAttendanceRecords,
  saveTeacherDemoStore,
  saveTeacherMarkRecord,
  teacherAssignments,
  type TeacherDemoStore,
  type TeacherMaterial,
  type TeacherSchoolView,
  type TeacherTimetableEntry,
} from '@/lib/teacher-demo-service';

const navigation = [
  { title: 'Overview', href: '/teacher', icon: LayoutDashboard },
  { title: 'My classes', href: '/teacher/classes', icon: UsersRound },
  { title: 'Attendance', href: '/teacher/attendance', icon: CalendarCheck },
  { title: 'Examination marks', href: '/teacher/marks', icon: NotebookPen },
  { title: 'Learning materials', href: '/teacher/materials', icon: BookOpen },
  { title: 'Timetable', href: '/teacher/timetable', icon: CalendarDays },
  { title: 'Announcements', href: '/teacher/announcements', icon: Bell },
  { title: 'Class reports', href: '/teacher/reports', icon: BarChart3 },
];

const weekDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const attendanceStatuses = ['Present', 'Absent', 'Late', 'Excused'] as const;
const pageInputClass = 'mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10';

function getSection(pathname: string) {
  return pathname.split('/').filter(Boolean)[1] ?? 'overview';
}

function TeacherNavigation({ pathname, close }: { pathname: string; close?: () => void }) {
  return <nav aria-label="Teacher menu" className="space-y-1">
    {navigation.map(({ title, href, icon: Icon }) => {
      const active = href === '/teacher' ? pathname === '/teacher' : pathname === href || pathname.startsWith(`${href}/`);
      return <Link key={href} href={href} onClick={close} aria-current={active ? 'page' : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${active ? 'bg-[#EAF0F5] text-navy' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
        <Icon size={17} strokeWidth={active ? 2.4 : 1.8} /><span>{title}</span>
      </Link>;
    })}
  </nav>;
}

function gradeStyle(grade: string) {
  if (grade === 'A' || grade === 'B' || grade === 'Present') return 'bg-emerald-50 text-emerald-800';
  if (grade === 'Absent' || grade === 'Needs review') return 'bg-rose-50 text-rose-800';
  if (grade === 'Late' || grade === 'Excused') return 'bg-amber-50 text-amber-800';
  return 'bg-slate-100 text-slate-700';
}

function rateMarks(marks: AdminRecord[]) {
  const rate = marks.length
    ? marks.reduce((sum, mark) => sum + (mark.score ?? 0) / (mark.maxScore || 100) * 100, 0) / marks.length
    : 0;
  return Math.round(rate);
}

function csvEscape(value: string) {
  const safeValue = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

function downloadCsv(filename: string, headings: string[], rows: string[][]) {
  const content = [headings, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function TeacherPortal() {
  const pathname = useBrowserPathname();
  const section = getSection(pathname);
  const [schoolStore, setSchoolStore] = useState<TeacherSchoolView | null>(null);
  const [teacherStore, setTeacherStore] = useState<TeacherDemoStore>(() => createSeedTeacherStore());
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedClass, setSelectedClass] = useState(teacherAssignments[0].className);
  const [selectedSubject, setSelectedSubject] = useState(teacherAssignments[0].subjectNames[0]);
  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().slice(0, 10));
  const [attendanceDraft, setAttendanceDraft] = useState<Record<string, string>>({});
  const [markDialogOpen, setMarkDialogOpen] = useState(false);
  const [editingMark, setEditingMark] = useState<AdminRecord | null>(null);
  const [markStudent, setMarkStudent] = useState('');
  const [markAssessment, setMarkAssessment] = useState('Term 3 assessment');
  const [markScore, setMarkScore] = useState('');
  const [markMaxScore, setMarkMaxScore] = useState('100');
  const [markError, setMarkError] = useState('');
  const [materialTitle, setMaterialTitle] = useState('');
  const [materialClass, setMaterialClass] = useState(teacherAssignments[0].className);
  const [materialSubject, setMaterialSubject] = useState(teacherAssignments[0].subjectNames[0]);
  const [materialError, setMaterialError] = useState('');
  const [materialBusy, setMaterialBusy] = useState(false);

  useEffect(() => {
    try {
      // Local storage is read after hydration so server rendering stays browser-independent.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSchoolStore(loadTeacherSchoolView());
      setTeacherStore(loadTeacherDemoStore());
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Teacher demo data could not be loaded.');
    } finally {
      setReady(true);
    }
  }, []);

  const studentRoster = useMemo(
    () => schoolStore ? getTeacherStudents(schoolStore, selectedClass) : [],
    [schoolStore, selectedClass],
  );

  const classMarks = useMemo(() => {
    if (!schoolStore) return [];
    const assignment = teacherAssignments.find((item) => item.className === selectedClass);
    if (!assignment) return [];
    const allowedStudentRefs = new Set(getTeacherStudents(schoolStore, selectedClass).map((student) => student.reference));
    return schoolStore.marks.filter((mark) =>
      allowedStudentRefs.has(mark.reference)
      && mark.group === `${selectedClass.replace(/^(Form \d+) (.+)$/, '$1 · $2')} · ${selectedSubject}`);
  }, [schoolStore, selectedClass, selectedSubject]);

  const attendanceForClassDate = useMemo(() => {
    if (!schoolStore) return [];
    const allowedRefs = new Set(studentRoster.map((student) => student.reference));
    return schoolStore.attendance.filter((entry) => allowedRefs.has(entry.reference) && entry.detail === attendanceDate);
  }, [schoolStore, studentRoster, attendanceDate]);

  const accessibleAnnouncements = useMemo(() => schoolStore?.announcements.filter((item) =>
    item.status === 'Published' && getTeacherAnnouncementAudience(item.group)) ?? [], [schoolStore]);
  const upcomingEvents = useMemo(() => schoolStore?.events.filter((item) => item.status === 'Published') ?? [], [schoolStore]);

  useEffect(() => {
    if (!schoolStore) return;
    const existing = new Map(attendanceForClassDate.map((record) => [record.reference, record.status]));
    // Reset the editable register when its selected class or date changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAttendanceDraft(Object.fromEntries(studentRoster.map((student) => [student.reference, existing.get(student.reference) ?? 'Present'])));
  }, [attendanceForClassDate, studentRoster, schoolStore]);

  function saveAttendance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!schoolStore || !studentRoster.length) {
      setSaveError('No assigned students are available for this attendance register.');
      return;
    }
    if (studentRoster.some((student) => !attendanceStatuses.some((status) => status === attendanceDraft[student.reference]))) {
      setSaveError('Select a valid attendance status for every assigned student.');
      return;
    }

    const expectedGroup = selectedClass.replace(/^(Form \d+) (.+)$/, '$1 · $2');
    const updatedRecords: AdminRecord[] = studentRoster.map((student, index) => {
      const existing = schoolStore.attendance.find((record) =>
        record.reference === student.reference
        && record.group === expectedGroup
        && record.detail === attendanceDate);
      return {
        id: existing?.id ?? `teacher-attendance-${Date.now()}-${index}`,
        reference: student.reference,
        name: student.name,
        group: expectedGroup,
        detail: attendanceDate,
        status: attendanceDraft[student.reference],
      };
    });
    try {
      setSchoolStore(saveTeacherAttendanceRecords(updatedRecords));
      setSaveError('');
      setNotice(`Attendance saved for ${selectedClass} · ${attendanceDate}.`);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Attendance could not be saved.');
    }
  }

  function openCreateMark() {
    setEditingMark(null);
    setMarkStudent(studentRoster[0]?.reference ?? '');
    setMarkAssessment('Term 3 assessment');
    setMarkScore('');
    setMarkMaxScore('100');
    setMarkError('');
    setMarkDialogOpen(true);
  }

  function openEditMark(mark: AdminRecord) {
    setEditingMark(mark);
    setMarkStudent(mark.reference);
    setMarkAssessment(mark.detail);
    setMarkScore(String(mark.score ?? ''));
    setMarkMaxScore(String(mark.maxScore ?? 100));
    setMarkError('');
    setMarkDialogOpen(true);
  }

  function saveMark(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!schoolStore) return;
    const score = Number(markScore);
    const maxScore = Number(markMaxScore);
    const student = studentRoster.find((item) => item.reference === markStudent);
    const assignment = teacherAssignments.find((item) => item.className === selectedClass);
    if (!assignment || !assignment.subjectNames.includes(selectedSubject) || !student) {
      setMarkError('Choose an assigned class, subject and student.');
      return;
    }
    if (!markAssessment.trim() || !Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0 || score < 0 || score > maxScore) {
      setMarkError('Enter an assessment name and a score from 0 to the maximum score.');
      return;
    }

    const group = `${selectedClass.replace(/^(Form \d+) (.+)$/, '$1 · $2')} · ${selectedSubject}`;
    const existing = schoolStore.marks.find((mark) =>
      mark.reference === student.reference && mark.group === group && mark.detail === markAssessment.trim());
    if (editingMark && existing && existing.id !== editingMark.id) {
      setMarkError('This student already has a mark for the selected assessment.');
      return;
    }
    const grade = gradeTeacherMark(score, maxScore);
    const updated: AdminRecord = {
      id: editingMark?.id ?? existing?.id ?? `teacher-mark-${Date.now()}`,
      reference: student.reference,
      name: student.name,
      group,
      detail: markAssessment.trim(),
      score,
      maxScore,
      status: grade,
    };
    try {
      setSchoolStore(saveTeacherMarkRecord(updated, editingMark?.id ?? existing?.id));
      setSaveError('');
      setNotice(`${editingMark || existing ? 'Updated' : 'Entered'} ${selectedSubject} mark for ${student.name}.`);
      setMarkDialogOpen(false);
      setMarkError('');
    } catch (error) {
      setMarkError(error instanceof Error ? error.message : 'The mark could not be saved.');
    }
  }

  async function saveMaterial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fileInput = form.elements.namedItem('material-file');
    const file = fileInput instanceof HTMLInputElement ? fileInput.files?.[0] : undefined;
    const assignment = teacherAssignments.find((item) => item.className === materialClass);
    setMaterialError('');
    if (!materialTitle.trim() || !assignment || !assignment.subjectNames.includes(materialSubject)) {
      setMaterialError('Provide a title and select an assigned class and subject.');
      return;
    }
    if (!file) {
      setMaterialError('Select a PDF file to add to your local demo materials.');
      return;
    }
    if ((file.type && file.type !== 'application/pdf') || !file.name.toLowerCase().endsWith('.pdf')) {
      setMaterialError('Only PDF materials are supported in this demo.');
      return;
    }
    if (file.size === 0 || file.size > 500 * 1024) {
      setMaterialError('Choose a non-empty PDF smaller than 500 KB for browser storage.');
      return;
    }

    setMaterialBusy(true);
    try {
      const signature = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer());
      if (signature !== '%PDF-') {
        setMaterialError('The selected file does not have a valid PDF signature.');
        return;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('The PDF could not be read.'));
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('The PDF could not be read.'));
        reader.readAsDataURL(file);
      });
      if (!teacherStore.materials.some((material) => material.title.trim().toLowerCase() === materialTitle.trim().toLowerCase() && material.className === materialClass && material.subjectName === materialSubject)) {
        const material: TeacherMaterial = {
          id: `material-${crypto.randomUUID()}`,
          title: materialTitle.trim(),
          className: materialClass,
          subjectName: materialSubject,
          fileName: file.name.slice(0, 160),
          mimeType: 'application/pdf',
          dataUrl,
          createdAt: new Date().toISOString(),
        };
        const next = { ...teacherStore, materials: [material, ...teacherStore.materials] };
        saveTeacherDemoStore(next);
        setTeacherStore(next);
        setMaterialTitle('');
        form.reset();
        setNotice(`Added "${material.title}" to your local demo materials.`);
      } else {
        setMaterialError('A material with this title already exists for the selected class and subject.');
      }
    } catch (error) {
      setMaterialError(error instanceof Error ? error.message : 'The PDF could not be saved to this browser.');
    } finally {
      setMaterialBusy(false);
    }
  }

  function downloadMaterial(material: TeacherMaterial) {
    const anchor = document.createElement('a');
    anchor.href = material.dataUrl;
    anchor.download = material.fileName;
    anchor.click();
  }

  function removeMaterial(material: TeacherMaterial) {
    if (!window.confirm(`Remove "${material.title}" from this local teacher demo?`)) return;
    try {
      const next = { ...teacherStore, materials: teacherStore.materials.filter((item) => item.id !== material.id) };
      saveTeacherDemoStore(next);
      setTeacherStore(next);
      setNotice(`Removed "${material.title}" from the local demo.`);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'The material could not be removed.');
    }
  }

  const announcements = accessibleAnnouncements;
  const recentEvents = upcomingEvents;
  return (
    <div className="min-h-screen bg-[#F5F7F9] text-slate-800">
      <a href="#teacher-main" className="skip-link">Skip to teacher content</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <Link href="/teacher" className="flex items-center gap-3 border-b border-slate-100 px-5 py-5"><SchoolLogo height={48} /><span><span className="block text-sm font-extrabold tracking-wide text-navy">LETEA</span><span className="block text-[9px] font-bold tracking-[.19em] text-slate-500">TEACHER PORTAL</span></span></Link>
        <div className="portal-sidebar-scroll min-h-0 flex-1 px-3 py-4"><p className="mb-3 px-3 text-[10px] font-extrabold uppercase tracking-[.18em] text-slate-400">Teaching workspace</p><TeacherNavigation pathname={pathname} /></div>
        <div className="border-t border-slate-100 p-4"><Link href="/" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} /> View public website</Link></div>
      </aside>

      {mobileMenuOpen && <div className="fixed inset-0 z-50 bg-slate-950/40 lg:hidden" onMouseDown={(event) => { if (event.target === event.currentTarget) setMobileMenuOpen(false); }}>
        <aside className="portal-sidebar-scroll h-full w-[min(19rem,88vw)] bg-white p-4 shadow-2xl">
          <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4"><Link href="/teacher" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3"><SchoolLogo height={44} /><span className="text-sm font-extrabold text-navy">LETEA TEACHER</span></Link><button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close teacher menu" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={19} /></button></div>
          <TeacherNavigation pathname={pathname} close={() => setMobileMenuOpen(false)} />
          <Link href="/" onClick={() => setMobileMenuOpen(false)} className="mt-4 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} /> View public website</Link>
          <SignOutButton className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">Exit portal</SignOutButton>
        </aside>
      </div>}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur"><div className="flex h-[68px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3"><button type="button" onClick={() => setMobileMenuOpen(true)} aria-label="Open teacher menu" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-700 lg:hidden"><Menu size={19} /></button><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">Teaching workspace</p><p className="hidden text-[11px] text-slate-500 sm:block">Teacher portal · Demo mode</p></div></div>
          <div className="flex items-center gap-3"><Link href="/teacher/announcements" aria-label={`${announcements.length} announcements`} title="View announcements" className="relative grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"><Bell size={18} />{announcements.length > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-amber-600 px-1 text-[9px] font-bold text-white">{announcements.length}</span>}</Link><div className="hidden items-center gap-2 sm:flex"><span className="grid h-9 w-9 place-items-center rounded-full bg-navy text-xs font-bold text-white">WN</span><div><p className="text-xs font-bold text-slate-800">{demoTeacherName}</p><p className="text-[10px] text-slate-500">Demo teacher</p></div></div><SignOutButton className="hidden rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 sm:block">Exit demo</SignOutButton></div>
        </div></header>

        <main id="teacher-main" tabIndex={-1} className="mx-auto max-w-[1500px] p-4 sm:p-6 lg:p-8">
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-950"><strong>Teacher demo:</strong> sample updates and materials are stored in this browser only. Supabase can protect portal sign-in when configured, but demo class records are not database-backed or protected. Use sample data only; never upload real learner records or confidential materials.</div>
          {saveError && <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"><span>{saveError}</span><button type="button" onClick={() => setSaveError('')} className="font-bold underline">Dismiss</button></div>}
          {notice && <div role="status" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><span>{notice}</span><button type="button" onClick={() => setNotice('')} aria-label="Dismiss confirmation" className="rounded p-1 hover:bg-emerald-100"><X size={15} /></button></div>}

          {!ready ? <div className="grid min-h-64 place-items-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">Loading teacher demo…</div>
            : loadError || !schoolStore ? <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center"><h1 className="text-xl font-bold text-slate-900">Could not load teacher demo</h1><p role="alert" className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600">{loadError || 'School demo data is unavailable.'}</p><p className="mt-3 text-xs text-slate-500">Reload the page after clearing invalid LETEA demo data from this browser’s local storage.</p><button type="button" onClick={() => window.location.reload()} className="mt-5 inline-flex rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white">Reload teacher demo</button></section>
              : section === 'overview' ? <TeacherOverview schoolStore={schoolStore} teacherStore={teacherStore} />
                : section === 'classes' ? <TeacherClasses schoolStore={schoolStore} />
                  : section === 'attendance' ? <TeacherAttendance schoolStore={schoolStore} selectedClass={selectedClass} setSelectedClass={setSelectedClass} attendanceDate={attendanceDate} setAttendanceDate={setAttendanceDate} studentRoster={studentRoster} attendanceDraft={attendanceDraft} setAttendanceDraft={setAttendanceDraft} onSubmit={saveAttendance} />
                    : section === 'marks' ? <TeacherMarks selectedClass={selectedClass} setSelectedClass={setSelectedClass} selectedSubject={selectedSubject} setSelectedSubject={setSelectedSubject} studentRoster={studentRoster} marks={classMarks} onAdd={openCreateMark} onEdit={openEditMark} onExport={() => downloadCsv('lettea-demo-teacher-marks.csv', ['Student', 'Admission no.', 'Class / subject', 'Assessment', 'Score', 'Maximum score', 'Grade'], classMarks.map((mark) => [mark.name, mark.reference, mark.group, mark.detail, String(mark.score ?? ''), String(mark.maxScore ?? ''), mark.status]))} />
                      : section === 'materials' ? <TeacherMaterials store={teacherStore} title={materialTitle} setTitle={setMaterialTitle} className={materialClass} setClassName={setMaterialClass} subjectName={materialSubject} setSubjectName={setMaterialSubject} error={materialError} busy={materialBusy} onSubmit={saveMaterial} onDownload={downloadMaterial} onDelete={removeMaterial} />
                        : section === 'timetable' ? <TeacherTimetable store={teacherStore} day="" />
                          : weekDays.includes(section) ? <TeacherTimetable store={teacherStore} day={section} />
                            : section === 'announcements' ? <TeacherAnnouncements announcements={announcements} events={recentEvents} />
                              : section === 'reports' ? <TeacherReports schoolStore={schoolStore} />
                                : <section className="rounded-2xl border border-slate-200 bg-white p-8"><h1 className="text-xl font-bold text-slate-900">Teacher page not found</h1><p className="mt-2 text-sm text-slate-600">Choose a module from the teaching menu.</p><Link href="/teacher" className="mt-4 inline-block text-sm font-bold text-navy underline">Return to overview</Link></section>}
        </main>
      </div>

      {markDialogOpen && schoolStore && <TeacherMarkDialog roster={studentRoster} selectedStudent={markStudent} setSelectedStudent={setMarkStudent} assessment={markAssessment} setAssessment={setMarkAssessment} score={markScore} setScore={setMarkScore} maxScore={markMaxScore} setMaxScore={setMarkMaxScore} error={markError} editing={Boolean(editingMark)} onClose={() => setMarkDialogOpen(false)} onSubmit={saveMark} />}
    </div>
  );
}

function TeacherOverview({ schoolStore, teacherStore }: { schoolStore: TeacherSchoolView; teacherStore: TeacherDemoStore }) {
  const classStats = teacherAssignments.map((assignment) => {
    const roster = getTeacherStudents(schoolStore, assignment.className);
    const refs = new Set(roster.map((student) => student.reference));
    const marks = schoolStore.marks.filter((mark) => refs.has(mark.reference) && assignment.subjectNames.some((subject) => mark.group.endsWith(` · ${subject}`)));
    const recentAttendance = schoolStore.attendance.filter((entry) => refs.has(entry.reference));
    return {
      name: assignment.className.replace(/^(Form \d+) (.+)$/, '$1'),
      students: roster.length,
      average: rateMarks(marks),
      attendance: recentAttendance.length ? Math.round(recentAttendance.filter((entry) => entry.status === 'Present' || entry.status === 'Late').length / recentAttendance.length * 100) : 0,
    };
  });
  const assignedRefs = new Set(teacherAssignments.flatMap((assignment) => getTeacherStudents(schoolStore, assignment.className).map((student) => student.reference)));
  const ownMarks = schoolStore.marks.filter((mark) => assignedRefs.has(mark.reference) && teacherAssignments.some((assignment) => assignment.subjectNames.some((subject) => mark.group.endsWith(` · ${subject}`))));
  const ownAttendance = schoolStore.attendance.filter((entry) => assignedRefs.has(entry.reference));
  const upcomingClasses = teacherStore.timetable.slice(0, 4);

  return <div className="space-y-6">
    <div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Teacher overview</p><h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Welcome, {demoTeacherName.split(' ')[0]}</h1><p className="mt-2 text-sm text-slate-500">Here’s your assigned teaching workspace for the local demo.</p></div>
    <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
      <SummaryCard title="Assigned classes" value={teacherAssignments.length} detail="Demo assignments" icon={UsersRound} />
      <SummaryCard title="Assigned subjects" value={new Set(teacherAssignments.flatMap((assignment) => assignment.subjectNames)).size} detail="English and Kiswahili" icon={BookOpenCheck} />
      <SummaryCard title="Rostered students" value={assignedRefs.size} detail="Across assigned classes" icon={GraduationCap} />
      <SummaryCard title="Marks entered" value={ownMarks.length} detail={`${ownAttendance.length} attendance entries`} icon={Activity} />
    </div>
    <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="mb-5"><h2 className="font-bold text-slate-900">Class progress</h2><p className="mt-1 text-xs text-slate-500">Averages calculated from your assigned demo marks.</p></div><div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={classStats} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid stroke="#E8EDF1" vertical={false} /><XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip formatter={(value) => [`${value}%`, 'Average marks']} /><Bar dataKey="average" name="Average" fill="#1D4563" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-slate-900">Next on your timetable</h2><p className="mt-1 text-xs text-slate-500">Sample schedule · confirm with school.</p></div><Link href="/teacher/timetable" className="text-xs font-bold text-navy hover:underline">View timetable</Link></div><div className="space-y-3">{upcomingClasses.map((item) => <div key={item.id} className="flex gap-3 rounded-xl bg-slate-50 p-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-amber-800"><Clock3 size={17} /></span><div className="min-w-0"><p className="text-sm font-semibold text-slate-800">{item.subjectName} · {item.className}</p><p className="mt-1 text-xs text-slate-500">{item.day}, {item.start}–{item.end} · {item.room}</p></div></div>)}</div></section>
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-slate-900">My classes</h2><p className="mt-1 text-xs text-slate-500">Assigned roster access only.</p></div><Link href="/teacher/classes" className="inline-flex items-center gap-1 text-xs font-bold text-navy">View rosters <ArrowRight size={14} /></Link></div>{classStats.map((item) => <div key={item.name} className="flex items-center justify-between border-t border-slate-100 py-3"><p className="text-sm font-semibold text-slate-800">{item.name}</p><span className="text-xs text-slate-500">{item.students} students</span></div>)}</section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-slate-900">Quick actions</h2><p className="mt-1 text-xs text-slate-500">Common classroom workflows.</p></div><NotebookPen size={19} className="text-amber-800" /></div><div className="grid gap-3 sm:grid-cols-2"><QuickLink href="/teacher/attendance" title="Record attendance" icon={CalendarCheck} /><QuickLink href="/teacher/marks" title="Enter examination marks" icon={NotebookPen} /><QuickLink href="/teacher/materials" title="Add learning material" icon={Paperclip} />      <QuickLink href="/teacher/reports" title="View class reports" icon={BarChart3} /></div></section>
    </div>
  </div>;
}

function SummaryCard({ title, value, detail, icon: Icon }: { title: string; value: string | number; detail: string; icon: typeof UsersRound }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between"><div><p className="text-sm font-medium text-slate-500">{title}</p><p className="mt-2 text-2xl font-extrabold text-slate-900">{value}</p></div><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-800"><Icon size={19} /></span></div><p className="mt-3 text-xs text-slate-500">{detail}</p></article>;
}

function QuickLink({ href, title, icon: Icon }: { href: string; title: string; icon: typeof CalendarCheck }) {
  return <Link href={href} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm font-semibold text-slate-700 transition hover:border-navy hover:bg-slate-50"><Icon size={17} className="shrink-0 text-amber-800" />{title}</Link>;
}

function TeacherClasses({ schoolStore }: { schoolStore: TeacherSchoolView }) {
  return <div className="space-y-6"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">My teaching allocation</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">My classes</h1><p className="mt-2 text-sm text-slate-500">Student rosters are limited to the assigned demo classes.</p></div><div className="grid gap-5 xl:grid-cols-2">{teacherAssignments.map((assignment) => {
    const roster = getTeacherStudents(schoolStore, assignment.className);
    return <section key={assignment.className} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-lg font-bold text-slate-900">{assignment.className}</h2><p className="mt-1 text-xs text-slate-500">{assignment.subjectNames.join(' · ')} · {roster.length} assigned learners</p></div><Link href="/teacher/attendance" className="w-fit rounded-lg bg-navy px-3 py-2 text-xs font-bold text-white">Take attendance</Link></div><div className="overflow-x-auto"><table className="w-full min-w-[400px] text-left"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Admission no.</th><th className="px-4 py-3">Learner</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{roster.map((student) => <tr key={student.id}><td className="px-4 py-3 text-xs text-slate-500">{student.reference}</td><td className="px-4 py-3 text-sm font-semibold text-slate-800">{student.name}</td><td className="px-4 py-3"><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800">{student.status}</span></td></tr>)}{!roster.length && <tr><td colSpan={3} className="px-4 py-8 text-center text-sm text-slate-500">No active students are assigned to this class.</td></tr>}</tbody></table></div></section>;
  })}</div></div>;
}

function TeacherAttendance({ schoolStore, selectedClass, setSelectedClass, attendanceDate, setAttendanceDate, studentRoster, attendanceDraft, setAttendanceDraft, onSubmit }: {
  schoolStore: TeacherSchoolView;
  selectedClass: string;
  setSelectedClass: (value: string) => void;
  attendanceDate: string;
  setAttendanceDate: (value: string) => void;
  studentRoster: AdminRecord[];
  attendanceDraft: Record<string, string>;
  setAttendanceDraft: (value: Record<string, string> | ((current: Record<string, string>) => Record<string, string>)) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const present = Object.values(attendanceDraft).filter((value) => value === 'Present' || value === 'Late').length;
  const todaySaved = schoolStore.attendance.filter((record) => record.detail === attendanceDate && record.group === selectedClass.replace(/^(Form \d+) (.+)$/, '$1 · $2')).length;
  return <div className="space-y-6"><div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Class register</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">Record attendance</h1><p className="mt-2 text-sm text-slate-500">Attendance access is limited to assigned class rosters.</p></div><span className="w-fit rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-800">{todaySaved} saved records</span></div>
    <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-end"><label className="block text-sm font-semibold text-slate-700">Assigned class<select value={selectedClass} onChange={(event) => setSelectedClass(event.target.value)} className={pageInputClass}>{teacherAssignments.map((assignment) => <option key={assignment.className}>{assignment.className}</option>)}</select></label><label className="block text-sm font-semibold text-slate-700">Attendance date<input type="date" value={attendanceDate} onChange={(event) => setAttendanceDate(event.target.value)} className={pageInputClass} /></label><p className="text-sm text-slate-500 sm:ml-auto">{present} / {studentRoster.length} present or late</p></div>
    <form onSubmit={onSubmit} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center justify-between border-b border-slate-100 p-4"><div><h2 className="font-bold text-slate-900">{selectedClass} register</h2><p className="mt-1 text-xs text-slate-500">{attendanceDate || 'Select a date'} · {studentRoster.length} learners</p></div><span className="text-[10px] font-semibold text-slate-500">Select a status for each learner</span></div><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Learner</th><th className="px-4 py-3">Admission no.</th><th className="px-4 py-3">Attendance status</th></tr></thead><tbody className="divide-y divide-slate-100">{studentRoster.map((student) => <tr key={student.id}><td className="px-4 py-3 text-sm font-semibold text-slate-800">{student.name}</td><td className="px-4 py-3 text-xs text-slate-500">{student.reference}</td><td className="px-4 py-3"><label className="sr-only" htmlFor={`attendance-${student.reference}`}>Attendance for {student.name}</label><select id={`attendance-${student.reference}`} value={attendanceDraft[student.reference] ?? 'Present'} onChange={(event) => setAttendanceDraft((current) => ({ ...current, [student.reference]: event.target.value }))} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-amber-700">{attendanceStatuses.map((status) => <option key={status}>{status}</option>)}</select></td></tr>)}{!studentRoster.length && <tr><td colSpan={3} className="px-4 py-10 text-center text-sm text-slate-500">No assigned learners found.</td></tr>}</tbody></table></div><div className="flex justify-end border-t border-slate-100 p-4"><button type="submit" disabled={!studentRoster.length} className="rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white disabled:opacity-40">Save attendance</button></div></form>
  </div>;
}

function TeacherMarks({ selectedClass, setSelectedClass, selectedSubject, setSelectedSubject, studentRoster, marks, onAdd, onEdit, onExport }: {
  selectedClass: string;
  setSelectedClass: (value: string) => void;
  selectedSubject: string;
  setSelectedSubject: (value: string) => void;
  studentRoster: AdminRecord[];
  marks: AdminRecord[];
  onAdd: () => void;
  onEdit: (mark: AdminRecord) => void;
  onExport: () => void;
}) {
  const average = marks.length ? rateMarks(marks) : 0;
  const chartData = marks.map((mark) => ({ name: mark.name.split(' ')[0], score: Math.round((mark.score ?? 0) / (mark.maxScore || 100) * 100) }));
  return <div className="space-y-6"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Assessment register</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">Examination marks</h1><p className="mt-2 text-sm text-slate-500">Enter and edit marks only for assigned learners, classes and subjects.</p></div>
    <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-end"><label className="block text-sm font-semibold text-slate-700">Assigned class<select value={selectedClass} onChange={(event) => { setSelectedClass(event.target.value); const assignment = teacherAssignments.find((item) => item.className === event.target.value); if (assignment) setSelectedSubject(assignment.subjectNames[0]); }} className={pageInputClass}>{teacherAssignments.map((assignment) => <option key={assignment.className}>{assignment.className}</option>)}</select></label><label className="block text-sm font-semibold text-slate-700">Assigned subject<select value={selectedSubject} onChange={(event) => setSelectedSubject(event.target.value)} className={pageInputClass}>{teacherAssignments.find((item) => item.className === selectedClass)?.subjectNames.map((subject) => <option key={subject}>{subject}</option>)}</select></label><div className="flex gap-2 sm:ml-auto"><button type="button" onClick={onExport} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"><Download size={16} /> Export</button><button type="button" onClick={onAdd} disabled={!studentRoster.length} className="rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40">Enter marks</button></div></div>
    <div className="grid gap-5 xl:grid-cols-[.8fr_1.2fr]"><section className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm font-semibold text-slate-500">Class average</p><p className="mt-2 text-3xl font-extrabold text-slate-900">{average}%</p><p className="mt-1 text-xs text-slate-500">{marks.length} marks · {studentRoster.length} assigned learners</p></section><section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900">Scores by learner</h2><div className="mt-4 h-48">{chartData.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid stroke="#E8EDF1" vertical={false} /><XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip formatter={(value) => [`${value}%`, 'Score']} /><Bar dataKey="score" fill="#CF9F42" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer> : <div className="grid h-full place-items-center text-sm text-slate-500">No marks entered for this class and subject.</div>}</div></section></div>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 p-4"><h2 className="font-bold text-slate-900">{selectedClass} · {selectedSubject}</h2><p className="mt-1 text-xs text-slate-500">Only the assigned roster and subject marks are shown.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Assessment</th><th className="px-4 py-3">Score</th><th className="px-4 py-3">Grade</th><th className="px-4 py-3 text-right">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{marks.map((mark) => <tr key={mark.id}><td className="px-4 py-3"><p className="text-sm font-semibold text-slate-800">{mark.name}</p><p className="mt-1 text-[10px] text-slate-500">{mark.reference}</p></td><td className="px-4 py-3 text-sm text-slate-600">{mark.detail}</td><td className="px-4 py-3 text-sm font-semibold text-slate-800">{mark.score} / {mark.maxScore}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${gradeStyle(mark.status)}`}>{mark.status}</span></td><td className="px-4 py-3 text-right"><button type="button" onClick={() => onEdit(mark)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">Edit mark</button></td></tr>)}{!marks.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">{studentRoster.length ? 'No marks yet. Use Enter marks to add the first assessment.' : 'No assigned learners found.'}</td></tr>}</tbody></table></div></section>
  </div>;
}

function TeacherMarkDialog({ roster, selectedStudent, setSelectedStudent, assessment, setAssessment, score, setScore, maxScore, setMaxScore, error, editing, onClose, onSubmit }: {
  roster: AdminRecord[];
  selectedStudent: string;
  setSelectedStudent: (value: string) => void;
  assessment: string;
  setAssessment: (value: string) => void;
  score: string;
  setScore: (value: string) => void;
  maxScore: string;
  setMaxScore: (value: string) => void;
  error: string;
  editing: boolean;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section role="dialog" aria-modal="true" aria-labelledby="teacher-mark-title" className="w-full max-w-lg rounded-2xl bg-white shadow-2xl"><div className="flex items-start justify-between border-b border-slate-100 px-6 py-5"><div><h2 id="teacher-mark-title" className="font-bold text-slate-900">{editing ? 'Edit examination mark' : 'Enter examination mark'}</h2><p className="mt-1 text-xs text-slate-500">Assigned class and subject only · local demo</p></div><button type="button" onClick={onClose} aria-label="Close mark form" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button></div><form onSubmit={onSubmit} className="space-y-4 p-6"><label className="block text-sm font-semibold text-slate-700">Assigned student<select value={selectedStudent} onChange={(event) => setSelectedStudent(event.target.value)} required className={pageInputClass}>{roster.map((student) => <option key={student.id} value={student.reference}>{student.name} · {student.reference}</option>)}</select></label><label className="block text-sm font-semibold text-slate-700">Assessment name<input value={assessment} onChange={(event) => setAssessment(event.target.value)} required maxLength={100} className={pageInputClass} /></label><div className="grid grid-cols-2 gap-4"><label className="block text-sm font-semibold text-slate-700">Score<input type="number" value={score} onChange={(event) => setScore(event.target.value)} required min="0" max={maxScore ? Number(maxScore) : undefined} step="any" className={pageInputClass} /></label><label className="block text-sm font-semibold text-slate-700">Maximum score<input type="number" value={maxScore} onChange={(event) => setMaxScore(event.target.value)} required min="1" step="any" className={pageInputClass} /></label></div><p className="rounded-lg bg-blue-50 p-3 text-xs leading-5 text-blue-900">Demo grade uses A: 80%+, B: 65%+, C: 50%+. Confirm official grading and marks policies with school leadership.</p>{error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}<div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={onClose} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700">Cancel</button><button type="submit" className="rounded-xl bg-navy px-5 py-2.5 text-sm font-bold text-white">Save mark</button></div></form></section></div>;
}

function TeacherMaterials({ store, title, setTitle, className, setClassName, subjectName, setSubjectName, error, busy, onSubmit, onDownload, onDelete }: {
  store: TeacherDemoStore;
  title: string;
  setTitle: (value: string) => void;
  className: string;
  setClassName: (value: string) => void;
  subjectName: string;
  setSubjectName: (value: string) => void;
  error: string;
  busy: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onDownload: (material: TeacherMaterial) => void;
  onDelete: (material: TeacherMaterial) => void;
}) {
  return <div className="space-y-6"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Teaching resources</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">Learning materials</h1><p className="mt-2 text-sm text-slate-500">Add and manage PDF resources for your assigned classes and subjects.</p></div><div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><strong>Local demo upload:</strong> PDFs are stored in this browser only (max 500 KB each). Do not upload student information, confidential school materials or files you are not authorised to share.</div><form onSubmit={onSubmit} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-2"><label className="block text-sm font-semibold text-slate-700 md:col-span-2">Material title<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={100} className={pageInputClass} /></label><label className="block text-sm font-semibold text-slate-700">Assigned class<select value={className} onChange={(event) => { setClassName(event.target.value); const assignment = teacherAssignments.find((item) => item.className === event.target.value); if (assignment) setSubjectName(assignment.subjectNames[0]); }} className={pageInputClass}>{teacherAssignments.map((assignment) => <option key={assignment.className}>{assignment.className}</option>)}</select></label><label className="block text-sm font-semibold text-slate-700">Assigned subject<select value={subjectName} onChange={(event) => setSubjectName(event.target.value)} className={pageInputClass}>{teacherAssignments.find((item) => item.className === className)?.subjectNames.map((subject) => <option key={subject}>{subject}</option>)}</select></label><label className="block text-sm font-semibold text-slate-700 md:col-span-2">PDF file<input name="material-file" type="file" accept=".pdf,application/pdf" required className={`${pageInputClass} file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-bold`} /><span className="mt-1 block text-xs font-normal text-slate-500">PDF only · maximum 500 KB · kept in this browser.</span></label>{error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 md:col-span-2">{error}</p>}<div className="md:col-span-2"><button type="submit" disabled={busy} className="rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Saving PDF…' : 'Save demo material'}</button></div></form><section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="border-b border-slate-100 p-5"><h2 className="font-bold text-slate-900">My uploaded materials</h2><p className="mt-1 text-xs text-slate-500">{store.materials.length} demo files saved in this browser</p></div><div className="divide-y divide-slate-100">{store.materials.map((material) => <div key={material.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-800"><FileText size={19} /></span><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{material.title}</p><p className="mt-1 truncate text-xs text-slate-500">{material.className} · {material.subjectName} · {material.fileName}</p><p className="mt-1 text-[10px] text-slate-400">{material.createdAt.slice(0, 10)} · Browser storage</p></div></div><div className="flex shrink-0 gap-2"><button type="button" onClick={() => onDownload(material)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"><Download size={14} /> Download</button><button type="button" onClick={() => onDelete(material)} className="rounded-lg px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50">Remove</button></div></div>)}{!store.materials.length && <p className="p-8 text-center text-sm text-slate-500">No materials uploaded in this demo yet.</p>}</div></section></div>;
}

function TeacherTimetable({ store, day }: { store: TeacherDemoStore; day: string }) {
  const entries = store.timetable.filter((entry) => !day || entry.day === day);
  return <div className="space-y-6"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Weekly schedule</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">{day || 'My timetable'}</h1><p className="mt-2 text-sm text-slate-500">Illustrative teaching schedule for the assigned demo classes. Confirm the official timetable with school leadership.</p></div><div className="flex flex-wrap gap-2">{weekDays.map((weekday) => <Link key={weekday} href={`/teacher/${weekday}`} aria-current={day === weekday ? 'page' : undefined} className={`rounded-full px-4 py-2 text-xs font-bold ${day === weekday ? 'bg-navy text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{weekday}</Link>)}<Link href="/teacher/timetable" className={`rounded-full px-4 py-2 text-xs font-bold ${!day ? 'bg-navy text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>Full week</Link></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{entries.map((entry) => <TimetableCard key={entry.id} entry={entry} />)}{!entries.length && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">No classes scheduled for this day in the demo timetable.</div>}</div></div>;
}

function TimetableCard({ entry }: { entry: TeacherTimetableEntry }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><span className="rounded-full bg-amber-50 px-3 py-1 text-[10px] font-bold text-amber-800">{entry.day}</span><Clock3 size={17} className="text-slate-400" /></div><h2 className="mt-4 text-lg font-bold text-slate-900">{entry.subjectName}</h2><p className="mt-1 text-sm text-slate-600">{entry.className}</p><div className="mt-4 border-t border-slate-100 pt-4 text-xs text-slate-500">{entry.start}–{entry.end} · {entry.room}</div></article>;
}

function TeacherAnnouncements({ announcements, events }: { announcements: AdminRecord[]; events: AdminRecord[] }) {
  return <div className="space-y-6"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">School communications</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">Announcements & events</h1><p className="mt-2 text-sm text-slate-500">Published school notices and events visible to teachers in the demo.</p></div><section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="mb-4 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-amber-800"><Bell size={19} /></span><div><h2 className="font-bold text-slate-900">Announcements</h2><p className="text-xs text-slate-500">Published notices for teachers, staff or everyone</p></div></div><div className="divide-y divide-slate-100">{announcements.map((item) => <article key={item.id} className="py-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-slate-800">{item.name}</h3><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-800">{item.group}</span></div><p className="mt-2 text-sm leading-6 text-slate-600">{item.detail}</p></article>)}{!announcements.length && <p className="py-7 text-center text-sm text-slate-500">No published teacher announcements.</p>}</div></section><section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="mb-4 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-800"><CalendarDays size={19} /></span><div><h2 className="font-bold text-slate-900">Published school events</h2><p className="text-xs text-slate-500">Check details with school leadership.</p></div></div><div className="divide-y divide-slate-100">{events.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><h3 className="font-semibold text-slate-800">{item.name}</h3><p className="mt-1 text-xs text-slate-500">{item.group}</p></div><span className="text-xs font-semibold text-slate-600">{item.detail}</span></article>)}{!events.length && <p className="py-7 text-center text-sm text-slate-500">No published events.</p>}</div></section></div>;
}

function TeacherReports({ schoolStore }: { schoolStore: TeacherSchoolView }) {
  const reportRows = teacherAssignments.flatMap((assignment) => {
    const students = getTeacherStudents(schoolStore, assignment.className);
    return assignment.subjectNames.map((subject) => {
      const records = schoolStore.marks.filter((mark) => students.some((student) => student.reference === mark.reference) && mark.group === `${assignment.className.replace(/^(Form \d+) (.+)$/, '$1 · $2')} · ${subject}`);
      return { className: assignment.className, subject, marks: records.length, average: rateMarks(records) };
    });
  });
  function exportReport() {
    downloadCsv('lettea-demo-teacher-class-report.csv', ['Class', 'Subject', 'Marks recorded', 'Average percentage'], reportRows.map((row) => [row.className, row.subject, String(row.marks), `${row.average}%`]));
  }
  return <div className="space-y-6"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Teaching insights</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">Class & subject reports</h1><p className="mt-2 text-sm text-slate-500">Summary from marks in your assigned classes and subjects only.</p></div><button type="button" onClick={exportReport} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"><Download size={16} /> Export report</button></div><div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><strong>Demo report:</strong> grades use an illustrative percentage scale and are not official student reports.</div><section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white"><table className="w-full min-w-[650px] text-left"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3">Assigned class</th><th className="px-5 py-3">Subject</th><th className="px-5 py-3">Marks recorded</th><th className="px-5 py-3">Class average</th><th className="px-5 py-3">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{reportRows.map((row) => <tr key={`${row.className}-${row.subject}`}><td className="px-5 py-4 text-sm font-semibold text-slate-800">{row.className}</td><td className="px-5 py-4 text-sm text-slate-600">{row.subject}</td><td className="px-5 py-4 text-sm text-slate-600">{row.marks}</td><td className="px-5 py-4 text-sm font-bold text-slate-800">{row.marks ? `${row.average}%` : '—'}</td><td className="px-5 py-4"><Link href="/teacher/marks" className="text-xs font-bold text-navy underline">View marks</Link></td></tr>)}</tbody></table></section></div>;
}
