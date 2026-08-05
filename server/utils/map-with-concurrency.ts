/**
 * Maps `items` through async `transform` with at most `concurrencyLimit`
 * calls in flight, preserving input order in the result. The first rejection
 * stops new calls from starting and rejects the returned promise with that
 * error (calls already in flight are left to settle on their own).
 */
export async function mapWithConcurrency<Item, Result>(
  items: readonly Item[],
  concurrencyLimit: number,
  transform: (item: Item, index: number) => Promise<Result>,
): Promise<Result[]> {
  const results = new Array<Result>(items.length);

  let nextIndex = 0;
  let failed = false;

  async function runWorker(): Promise<void> {
    while (!failed && nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;

      try {
        results[index] = await transform(items[index]!, index);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }

  const workerCount = Math.min(
    Math.max(1, Math.floor(concurrencyLimit)),
    items.length,
  );

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

  return results;
}
