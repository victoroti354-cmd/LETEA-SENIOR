import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchAllPages, fetchRowsForBatches, sumExactCountsForBatches } from './pagination.ts';

for (const rowCount of [150, 250, 600, 1200, 2501]) {
  test(`collects every row once for a ${rowCount}-row result`, async () => {
    const source = Array.from({ length: rowCount }, (_, index) => ({ id: index + 1 }));
    const ranges = [];
    const rows = await fetchAllPages(async (from, to) => {
      ranges.push([from, to]);
      return { data: source.slice(from, to + 1), error: null };
    }, { pageSize: 1000, errorMessage: 'Could not load rows' });

    assert.deepEqual(rows, source);
    assert.equal(new Set(rows.map((row) => row.id)).size, rowCount);
    assert.equal(ranges.length, Math.ceil(rowCount / 1000));
    assert.deepEqual(ranges.at(-1), [Math.floor((rowCount - 1) / 1000) * 1000, Math.ceil(rowCount / 1000) * 1000 - 1]);
  });
}

test('preserves the caller error context when a page fails', async () => {
  await assert.rejects(
    fetchAllPages(async () => ({ data: null, error: { message: 'permission denied' } }), {
      pageSize: 100,
      errorMessage: 'Could not load assessment records',
    }),
    /Could not load assessment records: permission denied/,
  );
});

test('rejects invalid page sizes', async () => {
  await assert.rejects(
    fetchAllPages(async () => ({ data: [], error: null }), { pageSize: 0, errorMessage: 'Could not load rows' }),
    /positive integer/,
  );
});

test('sums exact counts across bounded assessment-id batches', async () => {
  const assessmentIds = Array.from({ length: 250 }, (_, index) => index + 1);
  let largestBatch = 0;
  const total = await sumExactCountsForBatches(
    assessmentIds,
    async (batch) => {
      largestBatch = Math.max(largestBatch, batch.length);
      return { count: batch.reduce((sum, id) => sum + (id % 4), 0), error: null };
    },
    { batchSize: 50, concurrency: 3, errorMessage: 'Could not count marks' },
  );

  assert.equal(total, assessmentIds.reduce((sum, id) => sum + (id % 4), 0));
  assert.equal(largestBatch, 50);
});

test('preserves count-query errors', async () => {
  await assert.rejects(
    sumExactCountsForBatches([1], async () => ({ count: null, error: { message: 'count denied' } }), {
      errorMessage: 'Could not count marks',
    }),
    /Could not count marks: count denied/,
  );
});

test('fetches rows for 1200 IDs in bounded batches without changing order', async () => {
  const ids = Array.from({ length: 1200 }, (_, index) => index + 1);
  const batchSizes = [];
  const rows = await fetchRowsForBatches(ids, async (batch) => {
    batchSizes.push(batch.length);
    return batch.map((id) => ({ id, record: `record-${id}` }));
  }, { batchSize: 100, concurrency: 4 });

  assert.deepEqual(rows.map((row) => row.id), ids);
  assert.equal(new Set(rows.map((row) => row.id)).size, 1200);
  assert.equal(batchSizes.length, 12);
  assert.ok(batchSizes.every((size) => size <= 100));
});

test('appends large result batches without exceeding the argument limit', async () => {
  const expected = Array.from({ length: 150_000 }, (_, id) => ({ id }));
  const rows = await fetchRowsForBatches([1], async () => expected, { batchSize: 1, concurrency: 1 });

  assert.deepEqual(rows, expected);
});