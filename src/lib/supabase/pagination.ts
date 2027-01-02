export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
  options: { pageSize?: number; errorMessage: string },
): Promise<T[]> {
  const pageSize = options.pageSize ?? 1000;
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new Error('Page size must be a positive integer.');
  }

  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) throw new Error(`${options.errorMessage}: ${error.message}`);
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export async function sumExactCountsForBatches<T>(
  items: T[],
  fetchCount: (batch: T[]) => PromiseLike<{ count: number | null; error: { message: string } | null }>,
  options: { batchSize?: number; concurrency?: number; errorMessage: string },
): Promise<number> {
  const batchSize = options.batchSize ?? 100;
  const concurrency = options.concurrency ?? 4;
  if (!Number.isInteger(batchSize) || batchSize < 1 || !Number.isInteger(concurrency) || concurrency < 1) {
    throw new Error('Batch size and concurrency must be positive integers.');
  }

  let total = 0;
  for (let start = 0; start < items.length; start += batchSize * concurrency) {
    const batchResults = await Promise.all(
      Array.from({ length: Math.min(concurrency, Math.ceil((items.length - start) / batchSize)) }, (_, index) => {
        const from = start + index * batchSize;
        return fetchCount(items.slice(from, from + batchSize));
      }),
    );
    for (const result of batchResults) {
      if (result.error) throw new Error(`${options.errorMessage}: ${result.error.message}`);
      total += result.count ?? 0;
    }
  }
  return total;
}

export async function fetchRowsForBatches<TItem, TRow>(
  items: TItem[],
  fetchBatch: (batch: TItem[]) => Promise<TRow[]>,
  options: { batchSize?: number; concurrency?: number },
): Promise<TRow[]> {
  const batchSize = options.batchSize ?? 100;
  const concurrency = options.concurrency ?? 4;
  if (!Number.isInteger(batchSize) || batchSize < 1 || !Number.isInteger(concurrency) || concurrency < 1) {
    throw new Error('Batch size and concurrency must be positive integers.');
  }

  const rows: TRow[] = [];
  for (let start = 0; start < items.length; start += batchSize * concurrency) {
    const batchRows = await Promise.all(
      Array.from({ length: Math.min(concurrency, Math.ceil((items.length - start) / batchSize)) }, (_, index) => {
        const from = start + index * batchSize;
        return fetchBatch(items.slice(from, from + batchSize));
      }),
    );
    for (const batch of batchRows) {
      for (const row of batch) rows.push(row);
    }
  }
  return rows;
}