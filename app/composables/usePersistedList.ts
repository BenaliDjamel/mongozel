/**
 * An array of items shared via useState and persisted to localStorage.
 * Self-loads once on the client, validating every stored item — corrupt or
 * foreign entries are dropped and the storage self-heals. The server render
 * always sees an empty list, so render consumers inside <ClientOnly>.
 */
export function usePersistedList<T>(
  stateKey: string,
  storageKey: string,
  isItem: (value: unknown) => value is T,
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
        valid = parsed.filter(isItem);
        dirty = valid.length !== parsed.length;
      }
    } catch {
      // dirty stays true; fall through to an empty list
    }

    items.value = valid;
    if (dirty) persist(); // self-heal storage only when something was invalid
  }

  if (import.meta.client && !loaded.value) {
    loaded.value = true;
    load();
  }

  return { items, persist };
}
