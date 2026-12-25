import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateMeritListMetrics,
  comparableConfiguredBands,
  configuredBandForPercent,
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
