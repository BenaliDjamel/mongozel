/**
 * An array of items shared via useState and persisted to localStorage.
 * Self-loads once on the client, validating every stored item — corrupt or
 * foreign entries are dropped and the storage self-heals. The server render
 * always sees an empty list, so render consumers inside <ClientOnly>.
 *
 * `migrate` runs on each raw entry before validation: return an upgraded
 * record for stored shapes from older app versions, or anything that fails
 * `isItem` (e.g. null) to drop the entry. Any change it makes marks the
 * storage dirty, so migrations persist their result.
 */
export function usePersistedList<T>(
  stateKey: string,
  storageKey: string,
  isItem: (value: unknown) => value is T,
  migrate?: (value: unknown) => unknown,
) {
  const items = useState<T[]>(stateKey, () => []);
  const loaded = useState(`${stateKey}:loaded`, () => false);

  function persist() {
    if (!import.meta.client) return;

    try {
      localStorage.setItem(storageKey, JSON.stringify(items.value));
    } catch {
      // Storage unavailable (quota exceeded, private mode, cookies blocked) —
      // keep in-memory state only.
    }
  }

  function load() {
    let raw: string | null = null;

    try {
      raw = localStorage.getItem(storageKey);
    } catch {
      // Storage unavailable — start with an empty in-memory list.
      return;
    }

    // Nothing stored yet — the list starts empty.
    if (raw === null) return;

    let valid: T[] = [];
    let dirty = true; // assume corrupt until proven otherwise

    try {
      const parsed: unknown = JSON.parse(raw);

      if (Array.isArray(parsed)) {
        const migrated = migrate ? parsed.map(migrate) : parsed;

        valid = migrated.filter(isItem);
        dirty =
          valid.length !== parsed.length ||
          migrated.some((record, index) => record !== parsed[index]);
      }
    } catch {
      // dirty stays true; fall through to an empty list
    }

    items.value = valid;
    if (dirty) persist(); // self-heal storage only when something was invalid
  }

  // Self-initialize once per app on the client. The flag is set before
  // load() so a failing attempt is never retried in a loop.
  if (import.meta.client && !loaded.value) {
    loaded.value = true;
    load();
  }

  return { items, persist };
}
