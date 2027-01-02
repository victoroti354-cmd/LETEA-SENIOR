export type ConfiguredPerformanceBand = {
  label: string;
  minPercent: number;
  maxPercent: number;
  sortOrder: number;
};

export function reportSubjectCategory(name: string, code = ''): 'Core' | 'Elective' {
  const normalizedName = name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const normalizedCode = code.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const isCore = [
    'english',
    'english language',
    'kiswahili',
    'kiswahili ksl',
    'community service learning',
    'community service learning csl',
    'core mathematics',
    'essential mathematics',
  ].includes(normalizedName)
    || ['eng', 'kis', 'csl', 'coremath', 'essmath'].includes(normalizedCode);
  return isCore ? 'Core' : 'Elective';
}

export function normalizePercent(score: number, maximum: number): number | null {
  if (!Number.isFinite(score) || !Number.isFinite(maximum) || maximum <= 0 || score < 0 || score > maximum) {
    return null;
  }
  return (score / maximum) * 100;
}

export function comparableConfiguredBands(
  bandSets: ConfiguredPerformanceBand[][],
): ConfiguredPerformanceBand[] | null {
  if (!bandSets.length || bandSets.some((bands) => !bands.length)) return null;
  const orderedSets = bandSets.map((bands) => [...bands].sort((first, second) => first.sortOrder - second.sortOrder));
  const firstSignature = JSON.stringify(orderedSets[0].map((band) => [
    band.label,
    band.minPercent,
    band.maxPercent,
    band.sortOrder,
  ]));
  return orderedSets.every((bands) => JSON.stringify(bands.map((band) => [
    band.label,
    band.minPercent,
    band.maxPercent,
    band.sortOrder,
  ])) === firstSignature) ? orderedSets[0] : null;
}

export function mean(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

export function groupRowsBy<T, K>(rows: Iterable<T>, keyFor: (row: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const row of rows) {
    const key = keyFor(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

export type MeritListStudent = {
  studentId: string;
  streamId: string | null;
};

export type MeritListMark = {
  studentId: string;
  subjectId: string;
  score: number;
  maximum: number;
  points: number | null;
};

export type MeritListMetrics = {
  subjectsDone: number;
  totalMarks: number;
  maximumMarks: number;
  meanMarks: number | null;
  totalPoints: number | null;
  pointsCount: number;
  meanPoints: number | null;
  streamPosition: number | null;
  streamSize: number;
};

export function calculateMeritListMetrics(
  students: MeritListStudent[],
  marks: MeritListMark[],
): Map<string, MeritListMetrics> {
  const metrics = new Map<string, MeritListMetrics>();
  const percentages = new Map<string, number[]>();
  const pointsByStudent = new Map<string, number[]>();
  const countedSubjects = new Map<string, Set<string>>();

  for (const student of students) {
    metrics.set(student.studentId, {
      subjectsDone: 0,
      totalMarks: 0,
      maximumMarks: 0,
      meanMarks: null,
      totalPoints: null,
      pointsCount: 0,
      meanPoints: null,
      streamPosition: null,
      streamSize: 0,
    });
    percentages.set(student.studentId, []);
    pointsByStudent.set(student.studentId, []);
    countedSubjects.set(student.studentId, new Set());
  }

  for (const mark of marks) {
    const studentMetrics = metrics.get(mark.studentId);
    const percent = normalizePercent(mark.score, mark.maximum);
    if (!studentMetrics || percent === null) continue;

    const subjects = countedSubjects.get(mark.studentId);
    if (!subjects || subjects.has(mark.subjectId)) continue;
    subjects.add(mark.subjectId);
    studentMetrics.subjectsDone += 1;
    studentMetrics.totalMarks += mark.score;
    studentMetrics.maximumMarks += mark.maximum;
    percentages.get(mark.studentId)?.push(percent);

    if (mark.points !== null && Number.isFinite(mark.points)) {
      pointsByStudent.get(mark.studentId)?.push(mark.points);
      studentMetrics.totalPoints = (studentMetrics.totalPoints ?? 0) + mark.points;
      studentMetrics.pointsCount += 1;
    }
  }

  for (const [studentId, studentMetrics] of metrics) {
    studentMetrics.meanMarks = mean(percentages.get(studentId) ?? []);
    studentMetrics.meanPoints = mean(pointsByStudent.get(studentId) ?? []);
  }

  const studentsByStream = new Map<string, Array<{ studentId: string; meanPoints: number }>>();
  for (const student of students) {
    const studentMetrics = metrics.get(student.studentId);
    if (student.streamId === null || studentMetrics?.meanPoints === null || studentMetrics?.meanPoints === undefined) continue;
    const streamStudents = studentsByStream.get(student.streamId) ?? [];
    streamStudents.push({ studentId: student.studentId, meanPoints: studentMetrics.meanPoints });
    studentsByStream.set(student.streamId, streamStudents);
  }

  for (const streamStudents of studentsByStream.values()) {
    streamStudents.sort((first, second) => second.meanPoints - first.meanPoints);
    let position = 0;
    let previousPoints: number | null = null;
    streamStudents.forEach((student, index) => {
      const roundedPoints = Number(student.meanPoints.toFixed(2));
      if (previousPoints === null || roundedPoints !== previousPoints) position = index + 1;
      const studentMetrics = metrics.get(student.studentId);
      if (studentMetrics) {
        studentMetrics.streamPosition = position;
        studentMetrics.streamSize = streamStudents.length;
      }
      previousPoints = roundedPoints;
    });
  }

  return metrics;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function configuredBandForPercent(
  percent: number,
  bands: ConfiguredPerformanceBand[],
): ConfiguredPerformanceBand | null {
  return [...bands]
    .sort((first, second) => first.sortOrder - second.sortOrder)
    .find((band) => percent >= band.minPercent && percent <= band.maxPercent) ?? null;
}

export function lowerPerformanceBandLabels(bands: ConfiguredPerformanceBand[]): Set<string> {
  const ordered = [...bands].sort((first, second) => first.sortOrder - second.sortOrder);
  const middleOrder = Math.floor(ordered.length / 2);
  return new Set(ordered.filter((band) => band.sortOrder > middleOrder).map((band) => band.label));
}

export function trendDirection(values: number[]): 'improving' | 'declining' | 'stable' | 'insufficient' {
  if (values.length < 2) return 'insufficient';
  const previous = Number(values[values.length - 2].toFixed(1));
  const latest = Number(values[values.length - 1].toFixed(1));
  if (latest > previous) return 'improving';
  if (latest < previous) return 'declining';
  return 'stable';
}
