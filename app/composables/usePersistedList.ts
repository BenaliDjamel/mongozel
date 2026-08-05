/**
 * An array of items shared via useState and persisted to localStorage.
 * Self-loads once per app; stored entries are validated (and optionally
 * migrated) by `restoreStoredList`, so corrupt or foreign data is dropped
 * and the storage self-heals. Writes from other tabs sync in via the
 * storage event.
 */
export function usePersistedList<T>(
  stateKey: string,
  storageKey: string,
  isItem: (value: unknown) => value is T,
  migrate?: (value: unknown) => unknown,
) {
  const items = useState<T[]>(stateKey, () => []);
  const initialized = useState(`${stateKey}:loaded`, () => false);

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(items.value));
    } catch {
      // Storage unavailable (quota exceeded, private mode, cookies blocked) —
      // keep in-memory state only.
    }
  }

  function load() {
    let raw: string | null;

    try {
      raw = localStorage.getItem(storageKey);
    } catch {
      // Storage unavailable — keep the current in-memory state.
      return;
    }

    // Nothing stored — never yet, or another tab cleared the storage.
    if (raw === null) {
      items.value = [];
      
      return;
    }

    const restored = restoreStoredList(raw, isItem, migrate);

    items.value = restored.items;
    if (restored.storageIsStale) persist();
  }

  // Self-initialize once per app. The flag is set before load() so a
  // failing attempt is never retried in a loop.
  if (!initialized.value) {
    initialized.value = true;
    load();

    // Cross-tab sync: the storage event fires in every same-origin tab except
    // the one that wrote. A null key means the whole storage was cleared.
    // Registered once and never removed — the store lives as long as the page.
    window.addEventListener("storage", (event) => {
      if (event.key === storageKey || event.key === null) load();
    });
  }

  return { items, persist };
}
