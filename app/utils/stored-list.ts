export interface RestoredList<T> {
  /** Every stored entry that is (after migration) a valid item. */
  items: T[];
  /** True when storage held anything besides exactly `items` — corrupt JSON,
   * a non-array, dropped entries, or migrated records — so the caller should
   * write the cleaned list back. */
  storageIsStale: boolean;
}

/**
 * Parses one localStorage value into a validated list.
 *
 * `migrate` runs on each raw entry before validation: return an upgraded
 * record for stored shapes from older app versions, or anything that fails
 * `isItem` (e.g. null) to drop the entry.
 */
export function restoreStoredList<T>(
  raw: string,
  isItem: (value: unknown) => value is T,
  migrate?: (value: unknown) => unknown,
): RestoredList<T> {
  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return { items: [], storageIsStale: true };
  }

  if (!Array.isArray(parsed)) {
    return { items: [], storageIsStale: true };
  }

  const migrated = migrate ? parsed.map(migrate) : parsed;

  const items = migrated.filter(isItem);

  // Dropped entries change the length; a migration that upgraded a record in
  // place changes its identity.
  const storageIsStale =
    items.length !== parsed.length ||
    migrated.some((record, index) => record !== parsed[index]);

  return { items, storageIsStale };
}
