import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateMeritListMetrics,
  comparableConfiguredBands,
  configuredBandForPercent,
  groupRowsBy,
  lowerPerformanceBandLabels,
  mean,
  median,
  normalizePercent,
  reportSubjectCategory,
  trendDirection,
} from './academic-performance.ts';

test('categorizes approved core subjects by name or subject code', () => {
  assert.equal(reportSubjectCategory('English'), 'Core');
  assert.equal(reportSubjectCategory('Kiswahili / KSL'), 'Core');
  assert.equal(reportSubjectCategory('Community Service Learning (CSL)'), 'Core');
  assert.equal(reportSubjectCategory('Core Mathematics'), 'Core');
  assert.equal(reportSubjectCategory('Essential Mathematics'), 'Core');
  assert.equal(reportSubjectCategory('Biology', 'BIO'), 'Elective');
  assert.equal(reportSubjectCategory('Additional English Literature', 'ENG-LIT'), 'Elective');
});

test('normalizes scores with different maximums and rejects invalid maxima', () => {
  assert.equal(normalizePercent(10, 20), 50);
  assert.equal(normalizePercent(50, 100), 50);
  assert.equal(normalizePercent(1, 0), null);
  assert.equal(normalizePercent(21, 20), null);
});

test('mean and median use only supplied observations and return null when empty', () => {
  assert.equal(mean([50, 100]), 75);
  assert.equal(mean([]), null);
  assert.equal(median([100, 25, 50]), 50);
  assert.equal(median([25, 100]), 62.5);
  assert.equal(median([]), null);
});

test('merit list totals use published observations, normalize marks, and rank ties within streams', () => {
  const metrics = calculateMeritListMetrics(
    [
      { studentId: 'a', streamId: 'stream-1' },
      { studentId: 'b', streamId: 'stream-1' },
      { studentId: 'c', streamId: 'stream-1' },
      { studentId: 'd', streamId: 'stream-2' },
      { studentId: 'e', streamId: 'stream-1' },
    ],
    [
      { studentId: 'a', subjectId: 'math', score: 40, maximum: 50, points: 6 },
      { studentId: 'a', subjectId: 'english', score: 80, maximum: 100, points: 8 },
      { studentId: 'a', subjectId: 'science', score: 50, maximum: 50, points: null },
      { studentId: 'b', subjectId: 'math', score: 75, maximum: 100, points: 7 },
      { studentId: 'c', subjectId: 'math', score: 60, maximum: 100, points: 5 },
      { studentId: 'd', subjectId: 'math', score: 50, maximum: 100, points: 4 },
    ],
  );

  assert.deepEqual(metrics.get('a'), {
    subjectsDone: 3,
    totalMarks: 170,
    maximumMarks: 200,
    meanMarks: 260 / 3,
    totalPoints: 14,
    pointsCount: 2,
    meanPoints: 7,
    streamPosition: 1,
    streamSize: 3,
  });
  assert.equal(metrics.get('b')?.streamPosition, 1);
  assert.equal(metrics.get('c')?.streamPosition, 3);
  assert.equal(metrics.get('d')?.streamPosition, 1);
  assert.equal(metrics.get('e')?.subjectsDone, 0);
  assert.equal(metrics.get('e')?.streamPosition, null);
});

test('maps percentages only to configured grading bands', () => {
  const bands = [
    { label: 'EE1', minPercent: 90, maxPercent: 100, sortOrder: 1 },
    { label: 'ME1', minPercent: 58, maxPercent: 74, sortOrder: 3 },
  ];
  assert.equal(configuredBandForPercent(95, bands)?.label, 'EE1');
  assert.equal(configuredBandForPercent(80, bands), null);
});

test('allows an overall configured band only when all linked scales are comparable', () => {
  const bands = [
    { label: 'EE1', minPercent: 90, maxPercent: 100, sortOrder: 1 },
    { label: 'EE2', minPercent: 75, maxPercent: 89, sortOrder: 2 },
  ];
  assert.deepEqual(comparableConfiguredBands([bands, [...bands]]), bands);
  assert.equal(comparableConfiguredBands([bands, []]), null);
  assert.equal(comparableConfiguredBands([bands, [{ ...bands[0], minPercent: 92 }, bands[1]]]), null);
});

test('derives lower bands from configured ordering and compares recent trend points', () => {
  const bands = Array.from({ length: 8 }, (_, index) => ({
    label: `Band ${index + 1}`,
    minPercent: 0,
    maxPercent: 100,
    sortOrder: index + 1,
  }));
  assert.deepEqual([...lowerPerformanceBandLabels(bands)], ['Band 5', 'Band 6', 'Band 7', 'Band 8']);
  assert.equal(trendDirection([42, 48, 48.04]), 'stable');
  assert.equal(trendDirection([42, 48, 53]), 'improving');
  assert.equal(trendDirection([53, 48]), 'declining');
  assert.equal(trendDirection([53]), 'insufficient');
});

test('narrow published-mark projections preserve multi-year analysis and chart inputs', () => {
  const assessments = new Map([
    ['a1', { year: '2025', term: 'Term 1', grade: 'Grade 10', subject: 'math', date: '2025-03-10', kind: 'opener', maximum: 100 }],
    ['a2', { year: '2025', term: 'Term 2', grade: 'Grade 10', subject: 'math', date: '2025-08-10', kind: 'end_term', maximum: 100 }],
    ['a3', { year: '2026', term: 'Term 1', grade: 'Grade 10', subject: 'english', date: '2026-03-10', kind: 'opener', maximum: 100 }],
    ['a4', { year: '2026', term: 'Term 1', grade: 'Grade 10', subject: 'math', date: '2026-03-11', kind: 'opener', maximum: 100 }],
    ['a5', { year: '2026', term: 'Term 2', grade: 'Grade 11', subject: 'math', date: '2026-08-10', kind: 'end_term', maximum: 100 }],
    ['a6', { year: '2026', term: 'Term 2', grade: 'Grade 11', subject: 'english', date: '2026-08-11', kind: 'end_term', maximum: 100 }],
    ['a7', { year: '2026', term: 'Term 2', grade: 'Grade 12', subject: 'math', date: '2026-08-12', kind: 'end_term', maximum: 100 }],
    ['a8', { year: '2027', term: 'Term 1', grade: 'Grade 12', subject: 'english', date: '2027-03-10', kind: 'opener', maximum: 100 }],
  ]);
  const fullRows = [
    { id: 'm1', assessment_id: 'a1', student_id: 's1', score: 80, workflow_status: 'published', grade_label: 'EE1', grade_points: 8, published_at: '2025-03-12' },
    { id: 'm1b', assessment_id: 'a1', student_id: 's2', score: 60, workflow_status: 'published', grade_label: 'ME2', grade_points: 5, published_at: '2025-03-12' },
    { id: 'm2', assessment_id: 'a2', student_id: 's1', score: 70, workflow_status: 'published', grade_label: 'ME1', grade_points: 6, published_at: '2025-08-12' },
    { id: 'm3', assessment_id: 'a3', student_id: 's1', score: 90, workflow_status: 'published', grade_label: 'EE1', grade_points: 8, published_at: '2026-03-12' },
    { id: 'm4', assessment_id: 'a4', student_id: 's2', score: 60, workflow_status: 'published', grade_label: 'ME2', grade_points: 5, published_at: '2026-03-13' },
    { id: 'm5', assessment_id: 'a5', student_id: 's3', score: 55, workflow_status: 'published', grade_label: 'AE1', grade_points: 4, published_at: '2026-08-12' },
    { id: 'm6', assessment_id: 'a6', student_id: 's3', score: 75, workflow_status: 'published', grade_label: 'ME1', grade_points: 6, published_at: '2026-08-13' },
    { id: 'm7', assessment_id: 'a7', student_id: 's4', score: 95, workflow_status: 'published', grade_label: 'EE1', grade_points: 9, published_at: '2026-08-14' },
    { id: 'm8', assessment_id: 'a8', student_id: 's4', score: 85, workflow_status: 'published', grade_label: 'EE2', grade_points: 8, published_at: '2027-03-12' },
    { id: 'draft', assessment_id: 'a8', student_id: 's1', score: 100, workflow_status: 'draft', grade_label: null, grade_points: null, published_at: null },
  ];
  const publishedFullRows = fullRows.filter((mark) => mark.workflow_status === 'published');
  const projectedRows = publishedFullRows.map(({ assessment_id, student_id, score, grade_label, grade_points }) => ({
    assessment_id,
    student_id,
    score,
    grade_label,
    grade_points,
  }));

  function snapshot(rows) {
    const records = rows.map((mark) => {
      const assessment = assessments.get(mark.assessment_id);
      return { ...mark, assessment, percent: normalizePercent(mark.score, assessment.maximum) };
    }).filter((record) => record.percent !== null);
    const summarize = (items) => ({
      count: items.length,
      students: new Set(items.map((item) => item.student_id)).size,
      mean: mean(items.map((item) => item.percent)),
      median: median(items.map((item) => item.percent)),
      highest: items.length ? Math.max(...items.map((item) => item.percent)) : null,
      lowest: items.length ? Math.min(...items.map((item) => item.percent)) : null,
    });
    const groupBy = (keyFor) => {
      const groups = new Map();
      for (const record of records) {
        const key = keyFor(record);
        groups.set(key, [...(groups.get(key) ?? []), record]);
      }
      return [...groups.entries()].sort(([first], [second]) => first.localeCompare(second))
        .map(([key, items]) => ({ key, ...summarize(items) }));
    };
    const studentHistory = groupBy((record) => `${record.student_id}:${record.assessment.subject}`)
      .map((group) => {
        const points = records
          .filter((record) => `${record.student_id}:${record.assessment.subject}` === group.key)
          .sort((first, second) => first.assessment.date.localeCompare(second.assessment.date));
        return { ...group, trend: trendDirection(points.slice(-2).map((point) => point.percent)) };
      });
    const bandCounts = groupBy((record) => record.grade_label || 'Unbanded');
    const merit = calculateMeritListMetrics(
      [
        { studentId: 's1', streamId: 'east' },
        { studentId: 's2', streamId: 'east' },
        { studentId: 's3', streamId: 'north' },
        { studentId: 's4', streamId: 'central' },
      ],
      records.map((record) => ({
        studentId: record.student_id,
        subjectId: record.assessment.subject,
        score: record.score,
        maximum: record.assessment.maximum,
        points: record.grade_points,
      })),
    );
    return {
      publishedMarks: records.map(({ assessment_id, student_id, score, grade_label, grade_points }) => ({
        assessment_id, student_id, score, grade_label, grade_points,
      })),
      totals: summarize(records),
      subjects: groupBy((record) => record.assessment.subject),
      grades: groupBy((record) => record.assessment.grade),
      yearTermGradeSubject: groupBy((record) => [record.assessment.year, record.assessment.term, record.assessment.grade, record.assessment.subject].join(':')),
      studentHistory,
      crossYearTrends: groupBy((record) => `${record.assessment.grade}:${record.assessment.subject}:${record.assessment.kind}`),
      gradingOutcomes: bandCounts,
      charts: {
        subject: groupBy((record) => record.assessment.subject).map(({ key, mean: average, students }) => ({ key, average, students })),
        grade: groupBy((record) => record.assessment.grade).map(({ key, mean: average, students }) => ({ key, average, students })),
      },
      merit: [...merit.entries()].sort(([first], [second]) => first.localeCompare(second)),
    };
  }

  const legacySnapshot = snapshot(publishedFullRows);
  const optimizedSnapshot = snapshot(projectedRows);
  assert.deepEqual(optimizedSnapshot, legacySnapshot);
  assert.equal(optimizedSnapshot.totals.count, 9);
  assert.deepEqual(new Set(optimizedSnapshot.grades.map((row) => row.key)), new Set(['Grade 10', 'Grade 11', 'Grade 12']));
  assert.deepEqual(new Set(optimizedSnapshot.yearTermGradeSubject.map((row) => row.key.split(':')[0])), new Set(['2025', '2026', '2027']));
  assert.equal(optimizedSnapshot.studentHistory.length, 7);

  const legacyAssessmentGroups = Array.from(new Set(projectedRows.map((mark) => mark.assessment_id)))
    .map((assessmentId) => [assessmentId, projectedRows.filter((mark) => mark.assessment_id === assessmentId)]);
  const optimizedAssessmentGroups = [...groupRowsBy(projectedRows, (mark) => mark.assessment_id)];
  assert.deepEqual(optimizedAssessmentGroups, legacyAssessmentGroups);

  const averageByAcademicContext = (groups) => groups.map(([assessmentId, marks]) => {
    const assessment = assessments.get(assessmentId);
    return {
      year: assessment.year,
      term: assessment.term,
      grade: assessment.grade,
      subject: assessment.subject,
      students: marks.map((mark) => mark.student_id),
      average: mean(marks.map((mark) => normalizePercent(mark.score, assessment.maximum))),
    };
  });
  assert.deepEqual(averageByAcademicContext(optimizedAssessmentGroups), averageByAcademicContext(legacyAssessmentGroups));
});
