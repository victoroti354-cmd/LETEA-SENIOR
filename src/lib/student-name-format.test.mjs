import assert from 'node:assert/strict';
import test from 'node:test';
import { capitalizeNameWords } from './student-name-format.ts';

test('capitalizes each part of a multiword student name', () => {
  assert.equal(capitalizeNameWords("  mARY   jANE o'NEIL  "), "Mary   Jane O'Neil");
  assert.equal(capitalizeNameWords('jean-pierre élodie'), 'Jean-Pierre Élodie');
});

test('keeps a trailing space while formatting active name entry', () => {
  assert.equal(capitalizeNameWords('mary jane ', false), 'Mary Jane ');
});
