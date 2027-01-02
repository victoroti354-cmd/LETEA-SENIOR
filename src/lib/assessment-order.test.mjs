import assert from 'node:assert/strict';
import test from 'node:test';
import { sortAssessmentTermGroups } from './assessment-order.ts';

test('orders term cards by the creation date of their newest exam', () => {
  const groups = [
    ['term-one', [
      { subjectAssessments: [{ exam_id: 'exam-old', assessed_on: '2026-12-10' }] },
      { subjectAssessments: [{ exam_id: 'exam-one', assessed_on: '2027-01-10' }] },
    ]],
    ['term-two', [{ subjectAssessments: [{ exam_id: 'exam-two', assessed_on: '2027-04-10' }] }]],
  ];

  const sorted = sortAssessmentTermGroups(
    groups,
    new Map([
      ['exam-old', '2026-12-15T09:00:00Z'],
      ['exam-one', '2027-05-02T09:00:00Z'],
      ['exam-two', '2027-04-15T09:00:00Z'],
    ]),
    new Map([
      ['term-one', '2027-01-01'],
      ['term-two', '2027-04-01'],
    ]),
  );

  assert.deepEqual(sorted.map(([termId]) => termId), ['term-one', 'term-two']);
});

test('uses assessment dates for legacy exams and preserves term-date tie ordering', () => {
  const groups = [
    ['older-term', [{ subjectAssessments: [{ exam_id: null, assessed_on: '2027-02-01' }] }]],
    ['newer-term', [{ subjectAssessments: [{ exam_id: null, assessed_on: '2027-03-01' }] }]],
  ];

  const sorted = sortAssessmentTermGroups(
    groups,
    new Map(),
    new Map([
      ['older-term', '2027-01-01'],
      ['newer-term', '2027-02-01'],
    ]),
  );

  assert.deepEqual(sorted.map(([termId]) => termId), ['newer-term', 'older-term']);
});
