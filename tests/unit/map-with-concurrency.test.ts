import { describe, it, expect } from "vitest";

import { mapWithConcurrency } from "~~/server/utils/map-with-concurrency";

function createDeferred() {
  let resolve!: () => void;
  let reject!: (reason: unknown) => void;

  const promise = new Promise<void>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });

  return { promise, resolve, reject };
}

/** setTimeout(0) drains every pending microtask chain before returning. */
function settlePendingWork(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("mapWithConcurrency", () => {
  it("resolves to an empty array for an empty input", async () => {
    await expect(
      mapWithConcurrency([], 8, async (item) => item),
    ).resolves.toEqual([]);
  });

  it("preserves input order even when later items finish first", async () => {
    const items = ["a", "b", "c", "d"];
    const deferreds = items.map(() => createDeferred());

    const resultPromise = mapWithConcurrency(items, 4, async (item, index) => {
      await deferreds[index]!.promise;

      return item.toUpperCase();
    });

    for (const deferred of [...deferreds].reverse()) {
      deferred.resolve();
    }

    await expect(resultPromise).resolves.toEqual(["A", "B", "C", "D"]);
  });

  it("never has more calls in flight than the limit", async () => {
    const items = [0, 1, 2, 3, 4];
    const deferreds = items.map(() => createDeferred());
    const startedIndexes: number[] = [];

    const resultPromise = mapWithConcurrency(items, 2, async (item, index) => {
      startedIndexes.push(index);
      await deferreds[index]!.promise;

      return item;
    });

    await settlePendingWork();
    expect(startedIndexes).toEqual([0, 1]);

    deferreds[0]!.resolve();
    await settlePendingWork();
    expect(startedIndexes).toEqual([0, 1, 2]);

    deferreds[1]!.resolve();
    deferreds[2]!.resolve();
    await settlePendingWork();
    expect(startedIndexes).toEqual([0, 1, 2, 3, 4]);

    deferreds[3]!.resolve();
    deferreds[4]!.resolve();
    await expect(resultPromise).resolves.toEqual(items);
  });

  it("rejects with the first error and stops starting new calls", async () => {
    const startedItems: number[] = [];
    const failure = new Error("count blew up");

    const resultPromise = mapWithConcurrency([1, 2, 3, 4], 1, async (item) => {
      startedItems.push(item);

      if (item === 2) {
        throw failure;
      }

      return item;
    });

    await expect(resultPromise).rejects.toBe(failure);
    expect(startedItems).toEqual([1, 2]);
  });

  it("runs everything at once when the limit exceeds the item count", async () => {
    const deferreds = [createDeferred(), createDeferred()];
    const startedIndexes: number[] = [];

    const resultPromise = mapWithConcurrency([10, 20], 8, async (item, index) => {
      startedIndexes.push(index);
      await deferreds[index]!.promise;

      return item;
    });

    await settlePendingWork();
    expect(startedIndexes).toEqual([0, 1]);

    deferreds[0]!.resolve();
    deferreds[1]!.resolve();
    await expect(resultPromise).resolves.toEqual([10, 20]);
  });

  it("clamps a non-positive limit up to one worker instead of stalling", async () => {
    await expect(
      mapWithConcurrency([1, 2, 3], 0, async (item) => item * 2),
    ).resolves.toEqual([2, 4, 6]);
  });
});
